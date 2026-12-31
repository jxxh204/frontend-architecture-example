// 진짜 서버 대신 브라우저의 localStorage에 저장하는 가짜 서버예요.
// 저장소를 함께 쓰는 다른 탭은 다른 기기에서 접속한 것처럼 움직여요.
import {
  calculate,
  calculateCart,
  describeChanges,
  findBestPicks,
  getPickError,
  getShippingFees,
  GRADES,
  hasSameAmounts,
  removeInvalidPicks,
} from "./calc";
import { type CancelRequest, isFullyCanceled, previewCancel } from "./cancel";
import { fromKoreanTime, toDate } from "./format";
import { ADDRESSES, COUPONS, PAST_ORDERS, PRODUCTS, START_TIME } from "./seed";
import type {
  Address,
  Cart,
  CartQuote,
  Coupon,
  Grade,
  MyCoupon,
  Order,
  Payment,
  Product,
} from "./types";

const STORAGE_KEY = "coupon-shop";
const DELAY = import.meta.env.MODE === "test" ? 0 : 120;
export const HOLD_TIME = 10 * 60 * 1000;

type StoredCartLine = {
  id: string;
  productId: string;
  optionId: string;
  addedPrice: number;
  quantity: number;
  checked: boolean;
  couponId?: number;
};

type Database = {
  /** 서버 시각에서 실제 시각을 뺀 값 */
  clockOffset: number;
  lastId: number;
  products: Product[];
  coupons: (Coupon & { usedOrderId?: string })[];
  cart: { lines: StoredCartLine[]; couponIds: number[] };
  addresses: Address[];
  defaultAddressId: string;
  payments: Payment[];
  orders: Order[];
};

function createDatabase(): Database {
  const silver = GRADES[1]!;
  const orders = PAST_ORDERS.map((past, i): Order => {
    const product = PRODUCTS.find((p) => p.id === past.productId)!;
    const line = {
      id: `past-line-${i + 1}`,
      productId: product.id,
      optionId: past.optionId,
      name: `${product.name} ${product.options.find((o) => o.id === past.optionId)!.name}`,
      category: product.category,
      couponExcluded: product.couponExcluded,
      unitPrice: product.price,
      quantity: past.quantity,
    };
    const shipping = getShippingFees(false);
    const quote = calculate({ lines: [line], coupons: [], grade: silver, shipping });
    return {
      id: `past-${i + 1}`,
      paidAt: fromKoreanTime(past.paidAt),
      status: "delivered",
      lines: [
        {
          ...line,
          remaining: line.quantity,
          canceledBySeller: false,
          cartCouponsBlocked: false,
        },
      ],
      coupons: [],
      grade: silver,
      shipping,
      address: ADDRESSES[0]!,
      quote,
      paid: quote.total,
      refunds: [],
      removedCouponIds: [],
      returnedCouponIds: [],
    };
  });
  return {
    clockOffset: fromKoreanTime(START_TIME) - Date.now(),
    lastId: 0,
    products: PRODUCTS,
    coupons: COUPONS,
    cart: { lines: [], couponIds: [] },
    addresses: ADDRESSES,
    defaultAddressId: ADDRESSES[0]!.id,
    payments: [],
    orders,
  };
}

function load(): Database {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return JSON.parse(saved);
  const db = structuredClone(createDatabase());
  save(db);
  return db;
}

function save(db: Database) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

const wait = () => new Promise((resolve) => setTimeout(resolve, DELAY));

async function read<T>(fn: (db: Database, now: number) => T) {
  await wait();
  const db = load();
  return fn(db, Date.now() + db.clockOffset);
}

/** fn이 오류를 던지면 아무것도 저장하지 않아요. */
async function write<T>(fn: (db: Database, now: number) => T) {
  await wait();
  const db = load();
  const result = fn(db, Date.now() + db.clockOffset);
  save(db);
  return result;
}

// ---- 저장된 값으로 지금 상태 구하기 ----

/** 10분이 지난 결제는 따로 정리하지 않아도 여기서 빠져요. */
function getActivePayments(db: Database, now: number) {
  return db.payments.filter(
    (p) => p.status === "pending" && now < p.startedAt + HOLD_TIME,
  );
}

function getAvailable(db: Database, now: number, productId: string, optionId: string) {
  const product = db.products.find((p) => p.id === productId)!;
  const { stock } = product.options.find((o) => o.id === optionId)!;
  const held = getActivePayments(db, now)
    .flatMap((p) => p.order.lines)
    .filter((l) => l.productId === productId && l.optionId === optionId)
    .reduce((total, l) => total + l.quantity, 0);
  return Math.max(0, stock - held);
}

function getOrderCoupons(order: Pick<Order, "lines" | "coupons">) {
  return [...order.lines.flatMap((l) => l.coupon ?? []), ...order.coupons];
}

function getCoupons(db: Database, now: number): MyCoupon[] {
  const payingIds = getActivePayments(db, now).flatMap((p) =>
    getOrderCoupons(p.order).map((c) => c.id),
  );
  return db.coupons.map(({ usedOrderId, ...coupon }) => {
    if (usedOrderId) {
      const order = db.orders.find((o) => o.id === usedOrderId)!;
      return { ...coupon, status: "used", usedOn: toDate(order.paidAt) };
    }
    if (payingIds.includes(coupon.id)) return { ...coupon, status: "paying" };
    return { ...coupon, status: toDate(now) > coupon.expiresOn ? "expired" : "usable" };
  });
}

/** 이번 달에서 몇 달 떨어진 달의 1일 0시 (한국 시간) */
function getMonthStart(now: number, monthOffset: number) {
  const [year, month] = toDate(now).split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, month - 1 + monthOffset, 1))
    .toISOString()
    .slice(0, 10);
  return fromKoreanTime(`${date}T00:00`);
}

/** 기간 안에 결제한 금액에서 그 기간이 끝나기 전에 환불한 금액을 빼요. */
function getSpending(db: Database, from: number, to: number) {
  return db.orders
    .filter((o) => o.paidAt >= from && o.paidAt < to)
    .reduce((total, order) => {
      const refunds = order.refunds.filter((r) => r.at < to);
      return total + order.paid - refunds.reduce((t, r) => t + r.amount, 0);
    }, 0);
}

function findGrade(spending: number): Grade {
  return GRADES.findLast((g) => spending >= g.minSpending) ?? GRADES[0]!;
}

/** 등급은 이번 달 1일에 정한 그대로예요. */
function getGrade(db: Database, now: number) {
  return findGrade(getSpending(db, getMonthStart(now, -3), getMonthStart(now, 0)));
}

function getCartView(db: Database, now: number): Cart {
  return {
    couponIds: db.cart.couponIds,
    lines: db.cart.lines.map((line) => {
      const product = db.products.find((p) => p.id === line.productId)!;
      const option = product.options.find((o) => o.id === line.optionId)!;
      return {
        ...line,
        name: `${product.name} ${option.name}`,
        optionName: option.name,
        category: product.category,
        couponExcluded: product.couponExcluded,
        unitPrice: product.price + option.extraPrice,
        available: getAvailable(db, now, product.id, option.id),
      };
    }),
  };
}

/** 고른 목록에서 만료됐거나 등급 장수를 넘은 쿠폰을 실제로 빼요. */
function cleanPicks(db: Database, now: number) {
  const { cart } = removeInvalidPicks(
    getCartView(db, now),
    getCoupons(db, now),
    getGrade(db, now),
  );
  db.cart.couponIds = cart.couponIds;
  for (const line of db.cart.lines) {
    line.couponId = cart.lines.find((l) => l.id === line.id)!.couponId;
  }
}

function getPicked(db: Database, now: number, exceptLineId?: string) {
  const ids = [
    ...db.cart.lines.filter((l) => l.id !== exceptLineId).map((l) => l.couponId),
    ...db.cart.couponIds,
  ];
  return getCoupons(db, now).filter((c) => ids.includes(c.id));
}

function findCartLine(db: Database, lineId: string) {
  const line = db.cart.lines.find((l) => l.id === lineId);
  if (!line) throw new Error("장바구니에서 이미 빠진 상품이에요.");
  return line;
}

function findOrder(db: Database, orderId: string) {
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("없는 주문이에요.");
  return order;
}

// ---- 조회 ----

export type ProductView = Omit<Product, "options"> & {
  options: { id: string; name: string; price: number; available: number }[];
};

export function getProducts() {
  return read((db, now): ProductView[] =>
    db.products.map((product) => ({
      ...product,
      options: product.options.map((option) => ({
        id: option.id,
        name: option.name,
        price: product.price + option.extraPrice,
        available: getAvailable(db, now, product.id, option.id),
      })),
    })),
  );
}

export function getCart() {
  return read(getCartView);
}

export function getMe() {
  return read((db, now) => {
    const grade = getGrade(db, now);
    // 다음 1일에 볼 3개월 가운데 지금까지 결제한 금액
    const spending = getSpending(db, getMonthStart(now, -2), now + 1);
    const nextGrade = GRADES[GRADES.findIndex((g) => g.name === grade.name) + 1];
    return {
      today: toDate(now),
      grade,
      spending,
      nextGradeDate: toDate(getMonthStart(now, 1)),
      gradeIfNow: findGrade(spending).name,
      nextGrade: nextGrade && {
        name: nextGrade.name,
        left: Math.max(0, nextGrade.minSpending - spending),
      },
      addresses: db.addresses,
      defaultAddress: db.addresses.find((a) => a.id === db.defaultAddressId)!,
      coupons: getCoupons(db, now),
    };
  });
}

export function getOrders() {
  return read((db) => db.orders.toSorted((a, b) => b.paidAt - a.paidAt));
}

export function getPendingPayments() {
  return read((db, now) =>
    getActivePayments(db, now).map((p) => ({
      id: p.id,
      total: p.order.paid,
      endsAt: p.startedAt + HOLD_TIME,
      lines: p.order.quote.lines,
    })),
  );
}

// ---- 장바구니 ----

export function addToCart(request: {
  productId: string;
  optionId: string;
  quantity: number;
}) {
  return write((db, now) => {
    const { productId, optionId, quantity } = request;
    const product = db.products.find((p) => p.id === productId)!;
    const option = product.options.find((o) => o.id === optionId)!;
    const available = getAvailable(db, now, productId, optionId);
    const line = db.cart.lines.find(
      (l) => l.productId === productId && l.optionId === optionId,
    );
    if ((line?.quantity ?? 0) + quantity > available) {
      throw new Error(
        line
          ? `이미 ${line.quantity}개를 담았고, 지금 살 수 있는 수량은 ${available}개예요.`
          : `지금 살 수 있는 수량은 ${available}개예요.`,
      );
    }
    const addedPrice = product.price + option.extraPrice;
    if (line) {
      line.quantity += quantity;
      line.checked = true;
      line.addedPrice = addedPrice;
    } else {
      const id = `line-${++db.lastId}`;
      db.cart.lines.push({
        id,
        productId,
        optionId,
        addedPrice,
        quantity,
        checked: true,
      });
    }
  });
}

export function updateCartLine(request: {
  id: string;
  quantity?: number;
  checked?: boolean;
}) {
  return write((db) => {
    const line = findCartLine(db, request.id);
    if (request.quantity !== undefined) line.quantity = Math.max(1, request.quantity);
    if (request.checked !== undefined) line.checked = request.checked;
  });
}

export function removeCartLine(id: string) {
  return write((db) => {
    db.cart.lines = db.cart.lines.filter((l) => l.id !== id);
  });
}

/** 줄에 쓸 상품 쿠폰을 골라요. couponId가 없으면 뺀 거예요. */
export function pickProductCoupon(request: { lineId: string; couponId?: number }) {
  return write((db, now) => {
    cleanPicks(db, now);
    const line = findCartLine(db, request.lineId);
    if (request.couponId !== undefined) {
      const coupon = getCoupons(db, now).find((c) => c.id === request.couponId)!;
      const product = db.products.find((p) => p.id === line.productId)!;
      const picked = getPicked(db, now, line.id);
      const error = getPickError(coupon, picked, getGrade(db, now), product);
      if (error) throw new Error(error);
    }
    line.couponId = request.couponId;
  });
}

/** 장바구니 쿠폰이나 배송비 쿠폰을 고르거나 빼요. */
export function pickCoupon(request: { couponId: number; picked: boolean }) {
  return write((db, now) => {
    cleanPicks(db, now);
    const others = db.cart.couponIds.filter((id) => id !== request.couponId);
    db.cart.couponIds = others;
    if (!request.picked) return;
    const coupon = getCoupons(db, now).find((c) => c.id === request.couponId)!;
    const error = getPickError(coupon, getPicked(db, now), getGrade(db, now));
    if (error) throw new Error(error);
    db.cart.couponIds = [...others, coupon.id];
  });
}

/** 최대 할인 적용. 배송비는 기본 배송지로 계산해요. */
export function pickBestCoupons() {
  return write((db, now) => {
    const { island } = db.addresses.find((a) => a.id === db.defaultAddressId)!;
    const cart = getCartView(db, now);
    const best = findBestPicks(cart, getCoupons(db, now), getGrade(db, now), island);
    for (const line of db.cart.lines) line.couponId = best.byLine[line.id];
    db.cart.couponIds = best.couponIds;
  });
}

// ---- 결제 ----

export type StartPaymentResult =
  | { ok: true; paymentId: string }
  | { ok: false; changes: string[]; previousTotal: number; total: number };

/**
 * 결제하기를 눌렀을 때예요. 서버의 지금 값으로 다시 계산해서 화면에 보인 금액과 비교해요.
 * 같으면 재고와 쿠폰을 10분 동안 잡아 두고, 다르면 달라진 이유를 모두 돌려줘요.
 */
export function startPayment({
  seen,
  addressId,
}: {
  seen: CartQuote;
  addressId: string;
}) {
  return write((db, now): StartPaymentResult => {
    for (const line of db.cart.lines.filter((l) => l.checked)) {
      const available = getAvailable(db, now, line.productId, line.optionId);
      if (available > 0 && line.quantity > available) line.quantity = available;
    }
    const address = db.addresses.find((a) => a.id === addressId)!;
    const grade = getGrade(db, now);
    const coupons = getCoupons(db, now);
    const cart = getCartView(db, now);
    const quote = calculateCart(cart, coupons, grade, address.island);
    cleanPicks(db, now);

    if (!hasSameAmounts(seen, quote)) {
      const changes = describeChanges(seen, quote);
      return { ok: false, changes, previousTotal: seen.total, total: quote.total };
    }
    if (quote.lines.length === 0) throw new Error("살 상품이 없어요.");

    const appliedIds = quote.coupons.filter((c) => !c.reason).map((c) => c.id);
    // 주문에는 할인된 쿠폰만, 상태를 뺀 조건 그대로 남겨요.
    const applied = db.coupons.filter((c) => appliedIds.includes(c.id));
    const id = `payment-${++db.lastId}`;
    db.payments.push({
      id,
      startedAt: now,
      status: "pending",
      order: {
        status: "paid",
        lines: quote.lines.map((quoteLine) => {
          const line = cart.lines.find((l) => l.id === quoteLine.id)!;
          return {
            id: line.id,
            productId: line.productId,
            optionId: line.optionId,
            name: line.name,
            category: line.category,
            couponExcluded: line.couponExcluded,
            unitPrice: line.unitPrice,
            quantity: line.quantity,
            remaining: line.quantity,
            canceledBySeller: false,
            coupon: applied.find((c) => c.id === line.couponId),
            cartCouponsBlocked: quoteLine.cartCouponsBlocked,
          };
        }),
        coupons: applied.filter((c) => c.kind !== "product"),
        grade,
        shipping: getShippingFees(address.island),
        address,
        quote,
        paid: quote.total,
        refunds: [],
        removedCouponIds: [],
        returnedCouponIds: [],
      },
    });
    return { ok: true, paymentId: id };
  });
}

/** 결제 회사에서 결제가 끝났다고 알려 온 거예요. 주문 번호를 돌려줘요. */
export function completePayment(paymentId: string) {
  return write((db, now) => {
    const payment = getActivePayments(db, now).find((p) => p.id === paymentId);
    if (!payment)
      throw new Error("10분이 지나서 결제가 취소됐어요. 돈은 나가지 않았어요.");

    const order: Order = { ...payment.order, id: `order-${++db.lastId}`, paidAt: now };
    payment.status = "done";
    db.orders.push(order);

    for (const line of order.lines) {
      const product = db.products.find((p) => p.id === line.productId)!;
      product.options.find((o) => o.id === line.optionId)!.stock -= line.quantity;
      const cartLine = db.cart.lines.find((l) => l.id === line.id);
      if (cartLine) cartLine.quantity -= line.quantity;
    }
    db.cart.lines = db.cart.lines.filter((l) => l.quantity > 0);

    const usedIds = getOrderCoupons(order).map((c) => c.id);
    for (const coupon of db.coupons) {
      if (usedIds.includes(coupon.id)) coupon.usedOrderId = order.id;
    }
    cleanPicks(db, now);
    return order.id;
  });
}

export function failPayment(paymentId: string) {
  return write((db) => {
    const payment = db.payments.find((p) => p.id === paymentId);
    if (payment?.status === "pending") payment.status = "failed";
  });
}

// ---- 주문 취소 ----

function cancel(db: Database, now: number, order: Order, request: CancelRequest) {
  if (order.status !== "paid") throw new Error("배송이 시작돼서 취소할 수 없어요.");
  const result = previewCancel(order, request, toDate(now));
  if (result.blocked) {
    throw new Error(
      "이만큼만 취소하면 돈을 더 내야 해요. 수량을 바꾸거나 전체를 취소해 주세요.",
    );
  }

  const items = order.lines.flatMap((line) => {
    if (request.by === "seller") {
      return line.id === request.lineId
        ? { name: line.name, quantity: line.remaining }
        : [];
    }
    const quantity = request.quantities[line.id] ?? 0;
    return quantity > 0 ? { name: line.name, quantity } : [];
  });
  order.lines = result.lines;
  order.removedCouponIds = result.removedCouponIds;
  order.returnedCouponIds.push(...result.coupons.map((c) => c.id));
  order.refunds.push({
    at: now,
    by: request.by,
    items,
    amount: result.refund,
    coupons: result.coupons,
  });

  for (const { id, expiresOn } of result.coupons) {
    const coupon = db.coupons.find((c) => c.id === id)!;
    coupon.usedOrderId = undefined;
    coupon.expiresOn = expiresOn;
  }
}

/** refund는 화면에서 미리 본 환불액이에요. 그사이 달라졌으면 취소하지 않아요. */
export function cancelOrder(request: {
  orderId: string;
  quantities: Record<string, number>;
  refund: number;
}) {
  return write((db, now) => {
    const order = findOrder(db, request.orderId);
    const quantities = Object.entries(request.quantities).filter(
      ([, count]) => count > 0,
    );
    if (quantities.length === 0) throw new Error("취소할 수량을 골라 주세요.");
    for (const [lineId, count] of quantities) {
      const line = order.lines.find((l) => l.id === lineId);
      if (!line || line.canceledBySeller || count > line.remaining) {
        throw new Error("이미 취소된 상품이 있어요. 주문을 다시 확인해 주세요.");
      }
    }
    const cancelRequest = { by: "customer" as const, quantities: request.quantities };
    if (previewCancel(order, cancelRequest, toDate(now)).refund !== request.refund) {
      throw new Error("그사이 주문이 달라졌어요. 환불액을 다시 확인해 주세요.");
    }
    cancel(db, now, order, cancelRequest);
    for (const [lineId, count] of quantities) {
      const line = order.lines.find((l) => l.id === lineId)!;
      const product = db.products.find((p) => p.id === line.productId)!;
      product.options.find((o) => o.id === line.optionId)!.stock += count;
    }
  });
}

// ---- 내 정보 ----

export function setDefaultAddress(addressId: string) {
  return write((db) => {
    db.defaultAddressId = addressId;
  });
}

// ---- 연습 도구: 손님이 할 수 없는 일 ----

export function getToolData() {
  return read((db, now) => ({
    now,
    products: db.products,
    orders: db.orders.filter((o) => o.status === "paid" && !isFullyCanceled(o)),
  }));
}

/** "2027-01-10T23:50"처럼 한국 시간으로 넣어요. 그때부터 시계가 다시 흘러요. */
export function setServerTime(time: string) {
  return write((db) => {
    db.clockOffset = fromKoreanTime(time) - Date.now();
  });
}

export function moveServerTime(minutes: number) {
  return write((db) => {
    db.clockOffset += minutes * 60 * 1000;
  });
}

export function setProduct(request: {
  productId: string;
  optionId: string;
  price: number;
  stock: number;
}) {
  return write((db) => {
    const product = db.products.find((p) => p.id === request.productId)!;
    product.price = request.price;
    product.options.find((o) => o.id === request.optionId)!.stock = request.stock;
  });
}

/** 판매자가 품절된 줄을 통째로 취소해요. */
export function cancelBySeller({ orderId, lineId }: { orderId: string; lineId: string }) {
  return write((db, now) => {
    const order = findOrder(db, orderId);
    const line = order.lines.find((l) => l.id === lineId);
    if (!line || line.canceledBySeller || line.remaining === 0) {
      throw new Error("이미 취소된 상품이에요.");
    }
    cancel(db, now, order, { by: "seller", lineId });
  });
}

export function startShipping(orderId: string) {
  return write((db) => {
    findOrder(db, orderId).status = "shipping";
  });
}

export async function resetServer() {
  await wait();
  save(structuredClone(createDatabase()));
}
