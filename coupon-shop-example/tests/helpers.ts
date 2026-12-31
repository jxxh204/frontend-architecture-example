import * as server from "@/server";

/** 테스트에서 쓰는 이름. [상품 id, 옵션 id] */
export const ITEMS = {
  후드티: ["hoodie", "black-m"],
  양말: ["socks", "white"],
  텀블러: ["tumbler", "350"],
  러닝화: ["shoes", "270"],
  가방: ["bag", "one"],
} as const;

export const COUPON = {
  의류20: 1,
  신발15000: 2,
  장바구니10: 3,
  장바구니5000: 4,
  장바구니2000: 5,
  단독15: 6,
  배송비3000: 7,
} as const;

export type ItemName = keyof typeof ITEMS;
export type CouponName = keyof typeof COUPON;

function isItem(line: { productId: string; optionId: string }, name: ItemName) {
  return line.productId === ITEMS[name][0] && line.optionId === ITEMS[name][1];
}

export async function getCartLine(name: ItemName) {
  return (await server.getCart()).lines.find((l) => isItem(l, name))!;
}

/** 상품을 담고 쿠폰을 골라요. 예: fillCart({ 후드티: 1 }, ["장바구니10"], { 후드티: "의류20" }) */
export async function fillCart(
  items: Partial<Record<ItemName, number>>,
  coupons: CouponName[] = [],
  productCoupons: Partial<Record<ItemName, CouponName>> = {},
) {
  for (const [name, quantity] of Object.entries(items) as [ItemName, number][]) {
    const [productId, optionId] = ITEMS[name];
    await server.addToCart({ productId, optionId, quantity });
  }
  for (const [name, coupon] of Object.entries(productCoupons) as [
    ItemName,
    CouponName,
  ][]) {
    const line = await getCartLine(name);
    await server.pickProductCoupon({ lineId: line.id, couponId: COUPON[coupon] });
  }
  for (const coupon of coupons) {
    await server.pickCoupon({ couponId: COUPON[coupon], picked: true });
  }
}

export async function getCouponState(name: CouponName) {
  const { coupons } = await server.getMe();
  return coupons.find((c) => c.id === COUPON[name])!;
}

export async function getLatestOrder() {
  return (await server.getOrders())[0]!;
}

export function getOrderLine(
  order: Awaited<ReturnType<typeof getLatestOrder>>,
  name: ItemName,
) {
  return order.lines.find((l) => isItem(l, name))!;
}
