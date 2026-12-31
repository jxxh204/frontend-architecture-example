// 요구사항 문서의 계산 예시 14개예요. 번호는 문서와 같아요.
// 코드 구조를 바꾸면 이 파일 위쪽 함수와 helpers.ts만 고치고, 숫자는 그대로 두면 돼요.
import { beforeEach, describe, expect, it } from "vitest";
import { calculateCart, getBestProductPrice } from "@/calc";
import { previewCancel } from "@/cancel";
import * as server from "@/server";
import {
  COUPON,
  type CouponName,
  fillCart,
  getCartLine,
  getCouponState,
  getLatestOrder,
  getOrderLine,
  type ItemName,
} from "./helpers";

/** 화면에 보이는 금액. 결제에서 고른 배송지가 없으면 기본 배송지로 계산해요. */
async function getScreen(addressId?: string) {
  const [cart, me] = [await server.getCart(), await server.getMe()];
  const address = me.addresses.find((a) => a.id === addressId) ?? me.defaultAddress;
  return calculateCart(cart, me.coupons, me.grade, address.island);
}

async function pay() {
  const { defaultAddress } = await server.getMe();
  return server.startPayment({ seen: await getScreen(), addressId: defaultAddress.id });
}

async function order() {
  const result = await pay();
  if (!result.ok) throw new Error(result.changes.join());
  await server.completePayment(result.paymentId);
}

async function previewCustomerCancel(items: Partial<Record<ItemName, number>>) {
  const latest = await getLatestOrder();
  const quantities = Object.fromEntries(
    Object.entries(items).map(([name, n]) => [
      getOrderLine(latest, name as ItemName).id,
      n,
    ]),
  );
  const { today } = await server.getMe();
  const preview = previewCancel(latest, { by: "customer", quantities }, today);
  return { orderId: latest.id, quantities, ...preview };
}

/** 고객이 취소하고 환불액을 돌려받아요. */
async function cancelByCustomer(items: Partial<Record<ItemName, number>>) {
  const { orderId, quantities, refund } = await previewCustomerCancel(items);
  await server.cancelOrder({ orderId, quantities, refund });
  return (await getLatestOrder()).refunds.at(-1)!;
}

async function cancelBySeller(name: ItemName) {
  const latest = await getLatestOrder();
  await server.cancelBySeller({
    orderId: latest.id,
    lineId: getOrderLine(latest, name).id,
  });
  return (await getLatestOrder()).refunds.at(-1)!;
}

const findCoupon = (quote: Awaited<ReturnType<typeof getScreen>>, name: CouponName) =>
  quote.coupons.find((c) => c.id === COUPON[name])!;

const orderExample1 = async () => {
  await fillCart({ 후드티: 1, 텀블러: 2 }, ["장바구니10", "장바구니5000"], {
    후드티: "의류20",
  });
  await order();
};
const orderExample10 = async () => {
  await fillCart({ 후드티: 1, 양말: 2 }, ["장바구니5000"], { 후드티: "의류20" });
  await order();
};

beforeEach(async () => {
  await server.resetServer();
});

it("예시는 실버 등급에서 시작한다", async () => {
  expect((await server.getMe()).grade.name).toBe("실버");
});

describe("쿠폰 계산", () => {
  it("예시 1: 세 장을 겹쳐 쓰고 줄마다 나눈다", async () => {
    await fillCart({ 후드티: 1, 텀블러: 2 }, ["장바구니10", "장바구니5000"], {
      후드티: "의류20",
    });
    const screen = await getScreen();
    const [hoodie, tumbler] = screen.lines;

    expect(findCoupon(screen, "의류20").discount).toBe(7800);
    expect(findCoupon(screen, "장바구니10").discountByLine).toEqual({
      [hoodie!.id]: 3120,
      [tumbler!.id]: 3600,
    });
    expect(findCoupon(screen, "장바구니5000").discountByLine).toEqual({
      [hoodie!.id]: 2321,
      [tumbler!.id]: 2679,
    });
    expect(hoodie!.total).toBe(25759);
    expect(tumbler!.total).toBe(29721);
    expect(screen.total).toBe(55480);
  });

  it("예시 2: 상품 쿠폰을 빼고 최소 금액을 못 채운 쿠폰은 적용하지 않는다", async () => {
    await fillCart({ 후드티: 1, 양말: 2 }, ["장바구니10", "장바구니5000"], {
      후드티: "의류20",
    });
    const screen = await getScreen();

    expect(findCoupon(screen, "장바구니10").reason).toBeTruthy();
    expect(findCoupon(screen, "장바구니5000").discount).toBe(5000);
    expect(screen.total).toBe(40000);
  });

  it("예시 3: 쿠폰을 쓰면 무료배송이 깨질 수 있다", async () => {
    await fillCart({ 양말: 6 });
    expect((await getScreen()).total).toBe(41400);

    await server.pickCoupon({ couponId: COUPON.장바구니2000, picked: true });
    expect((await getScreen()).total).toBe(42400);
  });

  it("예시 4: 최대 할인 적용은 네 장을 고른다", async () => {
    await fillCart({ 후드티: 1, 양말: 2 });
    await server.pickBestCoupons();

    expect((await getCartLine("후드티")).couponId).toBe(COUPON.의류20);
    expect((await getCartLine("양말")).couponId).toBeUndefined();
    expect((await server.getCart()).couponIds.toSorted()).toEqual([
      COUPON.장바구니5000,
      COUPON.장바구니2000,
      COUPON.배송비3000,
    ]);
    expect((await getScreen()).total).toBe(38000);
  });

  it("예시 5: 상품 상세의 예상가와 장바구니의 최대 할인은 다른 쿠폰일 수 있다", async () => {
    await fillCart({ 러닝화: 2 });
    const { coupons } = await server.getMe();
    const best = getBestProductPrice(await getCartLine("러닝화"), coupons);
    expect(best.coupon?.id).toBe(COUPON.신발15000);
    expect(best.price).toBe(163000);

    await server.pickBestCoupons();
    expect((await server.getCart()).couponIds).toEqual([COUPON.단독15]);
    expect((await getCartLine("러닝화")).couponId).toBeUndefined();
    expect((await getScreen()).total).toBe(158000);
  });
});

describe("결제할 때 다시 확인하기", () => {
  beforeEach(async () => {
    await server.setServerTime("2027-01-10T23:50");
  });

  it("예시 6: 화면을 본 뒤에 쿠폰이 만료되면 주문을 만들지 않는다", async () => {
    await fillCart({ 후드티: 1, 텀블러: 1 }, ["장바구니10", "장바구니5000"]);
    const seen = await getScreen();
    expect(seen.total).toBe(46300);

    await server.setServerTime("2027-01-11T00:05");
    const ordersBefore = await server.getOrders();
    const result = await server.startPayment({ seen, addressId: "home" });

    expect(result).toEqual({
      ok: false,
      previousTotal: 46300,
      total: 52000,
      changes: ["장바구니 10% 쿠폰: 기간이 지나서 빠졌어요."],
    });
    expect(await server.getOrders()).toEqual(ordersBefore);
    expect(await server.getPendingPayments()).toEqual([]);
  });

  it("예시 7: 만료 전에 확인을 통과하면 자정을 넘겨도 할인을 지킨다", async () => {
    await fillCart({ 후드티: 1, 텀블러: 1 }, ["장바구니10", "장바구니5000"]);
    await server.setServerTime("2027-01-10T23:58");
    const result = await pay();
    if (!result.ok) throw new Error("확인을 통과해야 해요.");

    await server.setServerTime("2027-01-11T00:03");
    await server.completePayment(result.paymentId);
    expect((await getLatestOrder()).paid).toBe(46300);
  });
});

it("예시 8: 배송지를 도서산간으로 바꾸면 배송비 쿠폰이 저절로 적용된다", async () => {
  await fillCart({ 후드티: 1, 텀블러: 1 }, ["장바구니5000", "배송비3000"]);

  const before = await getScreen("home");
  expect(before.shippingFee).toBe(0);
  expect(findCoupon(before, "배송비3000").reason).toBeTruthy();
  expect(before.total).toBe(52000);

  const after = await getScreen("island");
  expect(after.shippingFee).toBe(3000);
  expect(findCoupon(after, "배송비3000").discount).toBe(3000);
  expect(after.total).toBe(52000);
});

describe("취소하고 돌려받기", () => {
  it("예시 9: 일부를 취소하면 최소 금액을 못 채운 쿠폰이 빠진다", async () => {
    await orderExample1();
    await server.setServerTime("2027-01-12T10:00");

    expect((await previewCustomerCancel({ 텀블러: 1 })).newTotal).toBe(44200);
    const refund = await cancelByCustomer({ 텀블러: 1 });
    expect(refund.amount).toBe(11280);
    expect(refund.coupons).toMatchObject([{ id: COUPON.장바구니10, returned: false }]);
    expect((await getCouponState("장바구니10")).status).toBe("expired");
  });

  it("예시 10: 돈을 더 내야 하는 부분 취소는 막는다", async () => {
    await orderExample10();
    expect((await getLatestOrder()).paid).toBe(40000);

    const preview = await previewCustomerCancel({ 양말: 1 });
    expect(preview.newTotal).toBe(41100);
    expect(preview.refund).toBe(-1100);
    expect(preview.blocked).toBe(true);
    await expect(cancelByCustomer({ 양말: 1 })).rejects.toThrow("돈을 더 내야 해요");
    expect((await getLatestOrder()).refunds).toEqual([]);
  });

  it("예시 11: 예시 10에서 양말을 모두 취소하면 된다", async () => {
    await orderExample10();
    expect((await previewCustomerCancel({ 양말: 2 })).newTotal).toBe(34200);
    const refund = await cancelByCustomer({ 양말: 2 });

    expect(refund.amount).toBe(5800);
    expect(refund.coupons).toMatchObject([{ id: COUPON.장바구니5000, returned: true }]);
    expect((await getCouponState("장바구니5000")).status).toBe("usable");
    expect((await getCouponState("의류20")).status).toBe("used");
  });

  it("예시 12: 고객이 텀블러를 모두 취소하면 할인이 빠지고 배송비가 붙는다", async () => {
    await orderExample1();
    await server.setServerTime("2027-01-12T10:00");

    const preview = await previewCustomerCancel({ 텀블러: 2 });
    expect(preview.newTotal).toBe(34200);
    expect(preview.quote.shippingFee).toBe(3000);
    expect((await cancelByCustomer({ 텀블러: 2 })).amount).toBe(21280);
  });

  it("예시 13: 판매자가 취소하면 남은 상품의 할인을 지킨다", async () => {
    await orderExample1();
    await server.setServerTime("2027-01-12T10:00");
    const refund = await cancelBySeller("텀블러");

    expect(refund.amount).toBe(29721);
    expect(refund.coupons).toEqual([]);
  });

  it("예시 14: 나눠서 모두 취소하면 환불 합이 결제한 금액과 같다", async () => {
    await orderExample1();
    await server.setServerTime("2027-01-12T10:00");
    const first = await cancelBySeller("텀블러");
    await server.setServerTime("2027-01-13T10:00");
    const second = await cancelByCustomer({ 후드티: 1 });

    expect(second.amount).toBe(25759);
    expect(first.amount + second.amount).toBe(55480);
    expect((await getLatestOrder()).paid).toBe(55480);
  });
});
