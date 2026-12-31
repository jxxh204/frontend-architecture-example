// 예시에 없는 규칙과 시간에 따라 달라지는 규칙이에요.
import { beforeEach, describe, expect, it } from "vitest";
import { calculateCart } from "@/calc";
import * as server from "@/server";
import {
  COUPON,
  fillCart,
  getCartLine,
  getCouponState,
  getLatestOrder,
  getOrderLine,
  ITEMS,
} from "./helpers";

async function getScreen() {
  const [cart, me] = [await server.getCart(), await server.getMe()];
  return calculateCart(cart, me.coupons, me.grade, false);
}

async function start(seen?: Awaited<ReturnType<typeof getScreen>>) {
  return server.startPayment({ seen: seen ?? (await getScreen()), addressId: "home" });
}

async function startOk() {
  const result = await start();
  if (!result.ok) throw new Error(result.changes.join());
  return result.paymentId;
}

async function order() {
  await server.completePayment(await startOk());
}

const setHoodie = (price: number, stock: number) =>
  server.setProduct({ productId: "hoodie", optionId: ITEMS.후드티[1], price, stock });

beforeEach(async () => {
  await server.resetServer();
});

describe("쿠폰 고르기", () => {
  it("규칙 1: 상품 쿠폰 한 장을 두 줄에 쓸 수 없다", async () => {
    await fillCart({ 후드티: 1, 양말: 5 }, [], { 후드티: "의류20" });
    await expect(fillCart({}, [], { 양말: "의류20" })).rejects.toThrow(
      "다른 상품에 고른",
    );
  });

  it("규칙 2: 실버는 장바구니 쿠폰을 두 장까지 고른다", async () => {
    await expect(
      fillCart({ 후드티: 2 }, ["장바구니10", "장바구니5000", "장바구니2000"]),
    ).rejects.toThrow("2장까지");
  });

  it("규칙 3, 4: 단독 쿠폰과 같은 행사 쿠폰은 함께 고를 수 없다", async () => {
    await fillCart({ 후드티: 2 }, ["단독15"]);
    await expect(fillCart({}, ["장바구니5000"])).rejects.toThrow("단독");
    await expect(fillCart({}, [], { 후드티: "의류20" })).rejects.toThrow("연말 행사");
    await fillCart({}, ["배송비3000"]);
  });

  it("규칙 5: 쿠폰 제외 상품은 할인하지 않지만 무료배송 금액에는 넣는다", async () => {
    await fillCart({ 양말: 5, 가방: 1 }, ["장바구니2000"]);
    const screen = await getScreen();
    expect(screen.lines.map((l) => l.cartDiscount)).toEqual([2000, 0]);
    expect(screen.shippingFee).toBe(0);
  });

  it("규칙 5: 중복 불가 쿠폰을 쓴 줄은 장바구니 쿠폰 대상에서 빠진다", async () => {
    await fillCart({ 러닝화: 1, 후드티: 1 }, ["장바구니2000"], { 러닝화: "신발15000" });
    const screen = await getScreen();
    expect(screen.lines.map((l) => l.cartDiscount)).toEqual([0, 2000]);
  });

  it("규칙 6: 조건을 다시 채우면 고른 쿠폰이 저절로 적용된다", async () => {
    await fillCart({ 후드티: 1 }, ["장바구니5000"]);
    expect((await getScreen()).coupons[0]?.reason).toBeTruthy();
    await fillCart({ 양말: 1 });
    expect((await getScreen()).coupons[0]?.discount).toBe(5000);
  });

  it("규칙 7: 고른 순서를 바꿔도 금액이 같다", async () => {
    await fillCart({ 후드티: 1, 텀블러: 2 }, ["장바구니5000", "장바구니10"]);
    const first = await getScreen();
    await server.pickCoupon({ couponId: COUPON.장바구니5000, picked: false });
    await server.pickCoupon({ couponId: COUPON.장바구니5000, picked: true });
    const second = await getScreen();
    expect(second.lines).toEqual(first.lines);
  });
});

describe("결제할 때 다시 확인하기", () => {
  it("규칙 13: 달라진 이유를 한 번에 모두 알려 주고 새 금액으로 다시 확인받는다", async () => {
    await fillCart({ 후드티: 1, 텀블러: 3, 양말: 1 }, ["장바구니10"]);
    const seen = await getScreen();
    await server.setServerTime("2027-01-11T00:05");
    await setHoodie(41000, 10);
    await server.setProduct({
      productId: "tumbler",
      optionId: "350",
      price: 18000,
      stock: 1,
    });
    await server.setProduct({
      productId: "socks",
      optionId: "white",
      price: 6900,
      stock: 0,
    });

    const result = await start(seen);
    expect(result).toMatchObject({
      ok: false,
      changes: [
        "후드티 검정 M: 가격이 39,000원에서 41,000원으로 바뀌었어요.",
        "텀블러 350ml: 수량이 3개에서 1개로 바뀌었어요.",
        "양말 흰색: 품절됐어요.",
        "장바구니 10% 쿠폰: 기간이 지나서 빠졌어요.",
      ],
      total: 59000,
    });
    await order();
    expect((await getLatestOrder()).paid).toBe(59000);
  });

  it("규칙 12: 등급이 내려가면 나중에 고른 쿠폰부터 빠진다", async () => {
    await fillCart({ 후드티: 1, 텀블러: 1 }, ["장바구니2000", "장바구니5000"]);
    const { grade, coupons } = await server.getMe();
    const lower = {
      ...grade,
      name: "일반" as const,
      maxCartCoupons: 1,
      freeShippingFrom: 50000,
    };
    const quote = calculateCart(await server.getCart(), coupons, lower, false);
    expect(quote.removedCoupons.map((c) => c.id)).toEqual([COUPON.장바구니5000]);
    expect(quote.total).toBe(55000);
  });

  it("규칙 14: 잡아 둔 쿠폰과 재고는 다른 결제에서 못 쓴다", async () => {
    await setHoodie(39000, 1);
    await fillCart({ 후드티: 1, 텀블러: 1 }, ["장바구니5000"]);
    const seen = await getScreen();
    const paymentId = await startOk();

    expect((await getCouponState("장바구니5000")).status).toBe("paying");
    expect((await getCartLine("후드티")).available).toBe(0);
    expect((await start(seen)).ok).toBe(false);

    await server.failPayment(paymentId);
    expect((await getCouponState("장바구니5000")).status).toBe("usable");
    expect((await getCartLine("후드티")).available).toBe(1);
  });

  it("규칙 14: 10분이 지나면 풀리고, 그때 만료됐으면 다시 못 쓴다", async () => {
    await server.setServerTime("2027-01-10T23:55");
    await fillCart({ 후드티: 1, 텀블러: 1 }, ["장바구니10", "장바구니5000"]);
    const paymentId = await startOk();

    await server.moveServerTime(9);
    expect((await getCouponState("장바구니10")).status).toBe("paying");
    await server.moveServerTime(1);
    expect((await getCouponState("장바구니10")).status).toBe("expired");
    expect((await getCouponState("장바구니5000")).status).toBe("usable");
    await expect(server.completePayment(paymentId)).rejects.toThrow("10분이 지나서");
  });

  it("쿠폰은 만료일 밤 11시 59분까지 쓸 수 있다", async () => {
    await server.setServerTime("2027-01-10T23:59");
    expect((await getCouponState("장바구니10")).status).toBe("usable");
    await server.setServerTime("2027-01-11T00:00");
    expect((await getCouponState("장바구니10")).status).toBe("expired");
  });
});

describe("등급", () => {
  it("매달 1일에 지난 3개월로 다시 정한다", async () => {
    expect((await server.getMe()).grade.name).toBe("실버");
    await server.setServerTime("2027-01-31T23:59");
    expect((await server.getMe()).grade.name).toBe("실버");
    await server.setServerTime("2027-02-01T00:00");
    expect((await server.getMe()).grade.name).toBe("일반");
  });

  it("이번 달에 많이 사도 다음 1일에 오르고, 환불한 금액은 뺀다", async () => {
    await fillCart({ 가방: 2 });
    await order();
    expect((await server.getMe()).grade.name).toBe("실버");
    await server.setServerTime("2027-02-01T00:00");
    // 41,400원 + 258,000원은 30만 원이 안 돼요.
    expect((await server.getMe()).grade.name).toBe("실버");

    const latest = await getLatestOrder();
    const quantities = { [getOrderLine(latest, "가방").id]: 2 };
    await server.setServerTime("2027-01-20T10:00");
    await server.cancelOrder({ orderId: latest.id, quantities, refund: 258000 });
    expect((await server.getMe()).grade.name).toBe("실버");
    await server.setServerTime("2027-02-01T00:00");
    expect((await server.getMe()).grade.name).toBe("일반");
  });
});

describe("주문과 취소", () => {
  it("규칙 15: 나중에 가격이 바뀌어도 주문은 그대로다", async () => {
    await fillCart({ 후드티: 2 });
    await order();
    const before = await getLatestOrder();
    await setHoodie(10000, 5);
    expect(await getLatestOrder()).toEqual(before);

    const quantities = { [getOrderLine(before, "후드티").id]: 1 };
    await server.cancelOrder({ orderId: before.id, quantities, refund: 36000 });
    expect((await getLatestOrder()).refunds[0]?.amount).toBe(36000);
  });

  it("규칙 16: 배송이 시작되면 취소할 수 없다", async () => {
    await fillCart({ 후드티: 1 });
    await order();
    const latest = await getLatestOrder();
    await server.startShipping(latest.id);
    const quantities = { [getOrderLine(latest, "후드티").id]: 1 };
    await expect(
      server.cancelOrder({ orderId: latest.id, quantities, refund: latest.paid }),
    ).rejects.toThrow("배송이 시작돼서");
  });

  it("규칙 19, 20: 판매자가 모두 취소하면 배송비와 쿠폰을 7일 넘게 돌려준다", async () => {
    await fillCart({ 후드티: 1 }, ["장바구니2000"], { 후드티: "의류20" });
    await order();
    const latest = await getLatestOrder();
    expect(latest.paid).toBe(39000 - 7800 - 2000 + 3000);

    await server.setServerTime("2027-01-30T10:00");
    await server.cancelBySeller({ orderId: latest.id, lineId: latest.lines[0]!.id });
    expect((await getLatestOrder()).refunds[0]?.amount).toBe(latest.paid);
    expect(await getCouponState("의류20")).toMatchObject({
      status: "usable",
      expiresOn: "2027-02-06",
    });
    expect(await getCouponState("장바구니2000")).toMatchObject({
      status: "usable",
      expiresOn: "2027-02-28",
    });
  });
});
