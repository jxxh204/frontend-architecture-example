import { won } from "./format";
import type {
  Cart,
  CartLine,
  CartQuote,
  Coupon,
  Grade,
  MyCoupon,
  Quote,
  QuoteCoupon,
  ShippingFees,
} from "./types";

export const GRADES: Grade[] = [
  { name: "일반", minSpending: 0, maxCartCoupons: 1, freeShippingFrom: 50000 },
  { name: "실버", minSpending: 100000, maxCartCoupons: 2, freeShippingFrom: 40000 },
  { name: "골드", minSpending: 300000, maxCartCoupons: 3, freeShippingFrom: 30000 },
];

export function getShippingFees(island: boolean): ShippingFees {
  return { base: 3000, island: island ? 3000 : 0 };
}

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

function getDiscount(coupon: Coupon, amount: number) {
  if (coupon.discount.type === "amount") return Math.min(coupon.discount.amount, amount);
  const discount = Math.floor((amount * coupon.discount.rate) / 1000) * 10;
  return Math.min(discount, coupon.discount.max ?? Infinity);
}

/** 할인액을 금액 비율로 나눠요. 버리고 남은 돈은 큰 금액부터 1원씩 더해요. */
function splitDiscount(discount: number, amounts: number[]) {
  const total = sum(amounts);
  const shares = amounts.map((amount) => Math.floor((discount * amount) / total));
  const biggestFirst = amounts.map((_, i) => i).sort((a, b) => amounts[b]! - amounts[a]!);
  const rest = discount - sum(shares);
  for (const i of biggestFirst.slice(0, rest)) shares[i]! += 1;
  return shares;
}

/** 정률 먼저, 그다음 만료일이 빠른 것, 그다음 번호가 빠른 것 */
function compareCartCoupons(a: Coupon, b: Coupon) {
  if (a.discount.type !== b.discount.type) return a.discount.type === "rate" ? -1 : 1;
  return a.expiresOn.localeCompare(b.expiresOn) || a.id - b.id;
}

type CalcLine = Pick<
  CartLine,
  "id" | "name" | "category" | "couponExcluded" | "unitPrice" | "quantity"
> & {
  coupon?: Coupon;
  /** 주문을 다시 계산할 때만 넣어요. 없으면 상품 쿠폰을 보고 정해요. */
  cartCouponsBlocked?: boolean;
};

type CalcInput = {
  lines: CalcLine[];
  /** 장바구니 쿠폰과 배송비 쿠폰 */
  coupons: Coupon[];
  grade: Grade;
  shipping: ShippingFees;
};

/** 상품 쿠폰, 정률, 정액, 배송비, 배송비 쿠폰 순서로 계산해요. */
export function calculate({ lines: input, coupons, grade, shipping }: CalcInput): Quote {
  const results: QuoteCoupon[] = [];
  const apply = (coupon: Coupon, discount: number, discountByLine = {}) =>
    results.push({
      id: coupon.id,
      name: coupon.name,
      kind: coupon.kind,
      discount,
      discountByLine,
    });
  const reject = (coupon: Coupon, reason: string) =>
    results.push({
      id: coupon.id,
      name: coupon.name,
      kind: coupon.kind,
      discount: 0,
      discountByLine: {},
      reason,
    });

  const canTarget = (coupon: Coupon, line: CalcLine) =>
    !line.couponExcluded && (!coupon.category || coupon.category === line.category);

  // 상품 쿠폰
  const lines = input.map((line) => {
    const amount = line.unitPrice * line.quantity;
    let productDiscount = 0;
    if (line.coupon) {
      if (!canTarget(line.coupon, line)) {
        reject(line.coupon, "이 상품에는 쓸 수 없는 쿠폰이에요.");
      } else if (amount < line.coupon.minAmount) {
        reject(
          line.coupon,
          `이 상품을 ${won(line.coupon.minAmount - amount)} 더 담으면 쓸 수 있어요.`,
        );
      } else {
        productDiscount = getDiscount(line.coupon, amount);
        if (productDiscount === 0) reject(line.coupon, "더 할인할 금액이 없어요.");
        else apply(line.coupon, productDiscount, { [line.id]: productDiscount });
      }
    }
    return {
      ...line,
      amount,
      productDiscount,
      cartDiscount: 0,
      total: amount - productDiscount,
      cartCouponsBlocked:
        line.cartCouponsBlocked ??
        (productDiscount > 0 && Boolean(line.coupon?.blocksCartCoupons)),
    };
  });

  // 장바구니 쿠폰. 최소 금액은 다른 장바구니 쿠폰을 빼기 전 금액으로 봐요.
  const cartCoupons = coupons
    .filter((c) => c.kind === "cart")
    .sort(compareCartCoupons)
    .map((coupon) => {
      const targets = lines.filter((l) => canTarget(coupon, l) && !l.cartCouponsBlocked);
      return { coupon, targets, targetAmount: sum(targets.map((l) => l.total)) };
    });
  for (const { coupon, targets, targetAmount } of cartCoupons) {
    if (targets.length === 0) {
      reject(coupon, "이 쿠폰을 쓸 수 있는 상품이 없어요.");
      continue;
    }
    if (targetAmount < coupon.minAmount) {
      reject(
        coupon,
        `쿠폰 대상 상품을 ${won(coupon.minAmount - targetAmount)} 더 담으면 쓸 수 있어요.`,
      );
      continue;
    }
    const left = targets.map((l) => l.total);
    const discount = getDiscount(coupon, sum(left));
    if (discount === 0) {
      reject(coupon, "더 할인할 금액이 없어요.");
      continue;
    }
    const discountByLine: Record<string, number> = {};
    splitDiscount(discount, left).forEach((share, i) => {
      const line = targets[i]!;
      line.cartDiscount += share;
      line.total -= share;
      discountByLine[line.id] = share;
    });
    apply(coupon, discount, discountByLine);
  }

  // 배송비와 배송비 쿠폰
  const goodsTotal = sum(lines.map((l) => l.total));
  let shippingFee = 0;
  if (lines.length > 0) {
    shippingFee =
      (goodsTotal >= grade.freeShippingFrom ? 0 : shipping.base) + shipping.island;
  }
  let shippingDiscount = 0;
  for (const coupon of coupons.filter((c) => c.kind === "shipping")) {
    if (goodsTotal < coupon.minAmount) {
      reject(
        coupon,
        `상품을 ${won(coupon.minAmount - goodsTotal)} 더 담으면 쓸 수 있어요.`,
      );
    } else if (shippingFee === 0) {
      reject(coupon, "배송비가 0원이라 쓰지 않아도 돼요.");
    } else {
      shippingDiscount = getDiscount(coupon, shippingFee);
      apply(coupon, shippingDiscount);
    }
  }

  return {
    grade: grade.name,
    lines: lines.map((l) => ({
      id: l.id,
      name: l.name,
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      amount: l.amount,
      productDiscount: l.productDiscount,
      cartDiscount: l.cartDiscount,
      total: l.total,
      cartCouponsBlocked: l.cartCouponsBlocked,
    })),
    coupons: results,
    amount: sum(lines.map((l) => l.amount)),
    goodsTotal,
    shippingFee,
    shippingDiscount,
    total: goodsTotal + shippingFee - shippingDiscount,
  };
}

/** 고른 쿠폰 가운데 더는 쓸 수 없는 것을 빼요. */
export function removeInvalidPicks(cart: Cart, coupons: MyCoupon[], grade: Grade) {
  const removed: CartQuote["removedCoupons"] = [];
  let cartCouponCount = 0;

  const isValid = (id: number) => {
    const coupon = coupons.find((c) => c.id === id);
    if (!coupon) return false;
    const remove = (reason: string) => {
      removed.push({ id, name: coupon.name, reason });
      return false;
    };
    if (coupon.status === "expired") return remove("기간이 지나서 빠졌어요.");
    if (coupon.status === "used") return remove("이미 사용해서 빠졌어요.");
    if (coupon.kind === "cart") {
      cartCouponCount += 1;
      if (cartCouponCount > grade.maxCartCoupons) {
        return remove(
          `${grade.name} 등급은 장바구니 쿠폰을 ${grade.maxCartCoupons}장까지 쓸 수 있어서 빠졌어요.`,
        );
      }
    }
    return true;
  };

  return {
    cart: {
      lines: cart.lines.map((line) =>
        line.couponId && !isValid(line.couponId)
          ? { ...line, couponId: undefined }
          : line,
      ),
      couponIds: cart.couponIds.filter(isValid),
    },
    removed,
  };
}

/** 장바구니에서 살 상품만 골라 고른 쿠폰으로 계산해요. */
export function calculateCart(
  originalCart: Cart,
  coupons: MyCoupon[],
  grade: Grade,
  island: boolean,
): CartQuote {
  const { cart, removed } = removeInvalidPicks(originalCart, coupons, grade);
  const checked = cart.lines.filter((l) => l.checked);
  const buying = checked.filter((l) => l.available > 0);

  // 다른 탭에서 결제 중인 쿠폰은 고른 채로 두고 계산에서만 빼요.
  const find = (id?: number) => coupons.find((c) => c.id === id);
  const isPaying = (id?: number) => find(id)?.status === "paying";
  const pickedIds = [...buying.map((l) => l.couponId), ...cart.couponIds];

  const quote = calculate({
    lines: buying.map((l) => ({
      ...l,
      coupon: isPaying(l.couponId) ? undefined : find(l.couponId),
    })),
    coupons: cart.couponIds.filter((id) => !isPaying(id)).map((id) => find(id)!),
    grade,
    shipping: getShippingFees(island),
  });

  return {
    ...quote,
    coupons: [
      ...quote.coupons,
      ...pickedIds.filter(isPaying).map((id) => {
        const { id: couponId, name, kind } = find(id)!;
        const reason = "결제 중인 쿠폰이라 지금은 쓸 수 없어요.";
        return { id: couponId, name, kind, discount: 0, discountByLine: {}, reason };
      }),
    ],
    removedCoupons: removed,
    soldOutLines: checked
      .filter((l) => l.available === 0)
      .map(({ id, name }) => ({ id, name })),
  };
}

/** 이 쿠폰을 고를 수 없는 이유예요. 고를 수 있으면 undefined예요. picked에는 이 쿠폰을 넣지 않아요. */
export function getPickError(
  coupon: MyCoupon,
  picked: MyCoupon[],
  grade: Grade,
  line?: Pick<CartLine, "category" | "couponExcluded">,
) {
  if (coupon.status === "paying") return "결제 중인 쿠폰이에요.";
  if (coupon.status === "used") return "사용한 쿠폰이에요.";
  if (coupon.status === "expired") return "기간이 지난 쿠폰이에요.";
  if (line?.couponExcluded) return "쿠폰 제외 상품이에요.";
  if (line && coupon.category && coupon.category !== line.category) {
    return `${coupon.category}에만 쓸 수 있어요.`;
  }
  if (picked.some((c) => c.id === coupon.id)) return "다른 상품에 고른 쿠폰이에요.";
  if (coupon.event && picked.some((c) => c.event === coupon.event)) {
    return `${coupon.event} 쿠폰은 한 장만 쓸 수 있어요.`;
  }
  if (coupon.kind === "shipping" && picked.some((c) => c.kind === "shipping")) {
    return "배송비 쿠폰은 한 장만 쓸 수 있어요.";
  }
  if (coupon.kind === "cart") {
    const others = picked.filter((c) => c.kind === "cart");
    if (others.some((c) => c.alone)) return "단독 쿠폰을 이미 골랐어요.";
    if (coupon.alone && others.length > 0) {
      return "다른 장바구니 쿠폰과 함께 쓸 수 없어요.";
    }
    if (others.length >= grade.maxCartCoupons) {
      return `${grade.name} 등급은 장바구니 쿠폰을 ${grade.maxCartCoupons}장까지 쓸 수 있어요.`;
    }
  }
}

/** 이 상품만 산다고 보고 가장 싸지는 상품 쿠폰 한 장을 찾아요. */
export function getBestProductPrice(
  line: Pick<CartLine, "category" | "couponExcluded" | "unitPrice" | "quantity">,
  coupons: MyCoupon[],
) {
  const amount = line.unitPrice * line.quantity;
  let best: { price: number; coupon?: MyCoupon } = { price: amount };
  if (line.couponExcluded) return best;
  for (const coupon of coupons) {
    if (coupon.kind !== "product" || coupon.status !== "usable") continue;
    if (coupon.category && coupon.category !== line.category) continue;
    if (amount < coupon.minAmount) continue;
    const price = amount - getDiscount(coupon, amount);
    if (price < best.price) best = { price, coupon };
  }
  return best;
}

type Picks = { byLine: Record<string, number>; couponIds: number[] };

/** 결제 금액이 가장 낮은 쿠폰 조합을 찾아요. 가능한 조합을 모두 계산해 봐요. */
export function findBestPicks(
  cart: Cart,
  coupons: MyCoupon[],
  grade: Grade,
  island: boolean,
): Picks {
  const lines = cart.lines.filter((l) => l.checked && l.available > 0);
  const shipping = getShippingFees(island);
  const usable = coupons.filter((c) => c.status === "usable");
  const productCoupons = usable.filter((c) => c.kind === "product");
  const orderCoupons = usable.filter((c) => c.kind !== "product");

  let best:
    { total: number; picked: Coupon[]; byLine: Record<string, number> } | undefined;

  const isBetter = (total: number, picked: Coupon[]) => {
    if (!best || total !== best.total) return !best || total < best.total;
    if (picked.length !== best.picked.length) return picked.length < best.picked.length;
    const dates = (list: Coupon[]) =>
      list
        .map((c) => c.expiresOn)
        .sort()
        .join();
    return dates(picked) < dates(best.picked);
  };

  // 줄마다 상품 쿠폰을 정하고, 그다음 나머지 쿠폰을 한 장씩 넣거나 빼 봐요.
  const tryOrderCoupons = (
    index: number,
    byLine: Record<string, number>,
    picked: MyCoupon[],
  ) => {
    const coupon = orderCoupons[index];
    if (coupon) {
      tryOrderCoupons(index + 1, byLine, picked);
      if (!getPickError(coupon, picked, grade)) {
        tryOrderCoupons(index + 1, byLine, [...picked, coupon]);
      }
      return;
    }
    const { total } = calculate({
      lines: lines.map((l) => ({
        ...l,
        coupon: picked.find((c) => c.id === byLine[l.id]),
      })),
      coupons: picked.filter((c) => c.kind !== "product"),
      grade,
      shipping,
    });
    if (isBetter(total, picked)) best = { total, picked, byLine };
  };
  const tryProductCoupons = (
    index: number,
    byLine: Record<string, number>,
    picked: MyCoupon[],
  ) => {
    const line = lines[index];
    if (!line) {
      tryOrderCoupons(0, byLine, picked);
      return;
    }
    tryProductCoupons(index + 1, byLine, picked);
    for (const coupon of productCoupons) {
      if (line.unitPrice * line.quantity < coupon.minAmount) continue;
      if (getPickError(coupon, picked, grade, line)) continue;
      tryProductCoupons(index + 1, { ...byLine, [line.id]: coupon.id }, [
        ...picked,
        coupon,
      ]);
    }
  };
  tryProductCoupons(0, {}, []);

  return {
    byLine: best!.byLine,
    couponIds: best!.picked.filter((c) => c.kind !== "product").map((c) => c.id),
  };
}

/** 두 계산에서 무엇이 달라졌는지 모두 문장으로 알려 줘요. */
export function describeChanges(before: CartQuote, after: CartQuote) {
  const changes: string[] = [];

  for (const old of before.lines) {
    const now = after.lines.find((l) => l.id === old.id);
    if (!now) {
      const soldOut = after.soldOutLines.some((l) => l.id === old.id);
      changes.push(`${old.name}: ${soldOut ? "품절됐어요." : "장바구니에서 빠졌어요."}`);
      continue;
    }
    if (now.unitPrice !== old.unitPrice) {
      changes.push(
        `${old.name}: 가격이 ${won(old.unitPrice)}에서 ${won(now.unitPrice)}으로 바뀌었어요.`,
      );
    }
    if (now.quantity !== old.quantity) {
      changes.push(
        `${old.name}: 수량이 ${old.quantity}개에서 ${now.quantity}개로 바뀌었어요.`,
      );
    }
  }
  for (const now of after.lines) {
    if (!before.lines.some((l) => l.id === now.id))
      changes.push(`${now.name}: 새로 담겼어요.`);
  }

  if (before.grade !== after.grade) {
    changes.push(`등급: ${before.grade} 등급이었는데 지금은 ${after.grade} 등급이에요.`);
  }

  for (const old of before.coupons) {
    const now = after.coupons.find((c) => c.id === old.id);
    if (now && !now.reason === !old.reason) continue;
    if (now) {
      changes.push(
        `${old.name} 쿠폰: ${now.reason ? `적용이 풀렸어요. ${now.reason}` : "이제 적용돼요."}`,
      );
      continue;
    }
    const removed = after.removedCoupons.find((c) => c.id === old.id);
    changes.push(`${old.name} 쿠폰: ${removed?.reason ?? "고른 쿠폰에서 빠졌어요."}`);
  }
  for (const now of after.coupons) {
    if (!now.reason && !before.coupons.some((c) => c.id === now.id)) {
      changes.push(`${now.name} 쿠폰: 새로 적용됐어요.`);
    }
  }

  if (before.shippingFee !== after.shippingFee) {
    changes.push(
      `배송비: ${won(before.shippingFee)}에서 ${won(after.shippingFee)}으로 바뀌었어요.`,
    );
  }
  return changes;
}

/** 화면에 보인 금액이 1원까지 모두 같은지 봐요. */
export function hasSameAmounts(a: Quote, b: Quote) {
  const amounts = (q: Quote) =>
    JSON.stringify([
      q.total,
      q.shippingFee,
      q.shippingDiscount,
      q.lines.map((l) => [
        l.id,
        l.unitPrice,
        l.quantity,
        l.productDiscount,
        l.cartDiscount,
      ]),
    ]);
  return amounts(a) === amounts(b);
}
