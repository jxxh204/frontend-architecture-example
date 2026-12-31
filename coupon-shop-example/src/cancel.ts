import { calculate } from "./calc";
import { addDays } from "./format";
import type { CouponReturn, Order } from "./types";

export function getRefunded(order: Order) {
  return order.refunds.reduce((total, r) => total + r.amount, 0);
}

export function isFullyCanceled(order: Order) {
  return order.lines.every((l) => l.canceledBySeller || l.remaining === 0);
}

const STATUS = { paid: "결제 완료", shipping: "배송 중", delivered: "배송 완료" };

export function getStatusText(order: Order) {
  if (isFullyCanceled(order)) return "취소됨";
  return order.refunds.length > 0
    ? `${STATUS[order.status]}, 일부 취소`
    : STATUS[order.status];
}

export type CancelRequest =
  | { by: "customer"; quantities: Record<string, number> }
  | { by: "seller"; lineId: string };

/** 취소하면 어떻게 되는지 미리 계산해요. 주문은 바꾸지 않아요. */
export function previewCancel(order: Order, request: CancelRequest, today: string) {
  const lines = order.lines.map((line) => {
    if (request.by === "customer") {
      return { ...line, remaining: line.remaining - (request.quantities[line.id] ?? 0) };
    }
    return line.id === request.lineId ? { ...line, canceledBySeller: true } : line;
  });

  // 판매자가 취소한 줄은 계산에 남겨 둬서 다른 상품의 할인이 그대로 유지돼요.
  const isRemoved = (id: number) => order.removedCouponIds.includes(id);
  const quote = calculate({
    lines: lines
      .filter((l) => l.remaining > 0)
      .map((l) => ({
        ...l,
        quantity: l.remaining,
        coupon: l.coupon && !isRemoved(l.coupon.id) ? l.coupon : undefined,
      })),
    coupons: order.coupons.filter((c) => !isRemoved(c.id)),
    grade: order.grade,
    shipping: order.shipping,
  });

  // 받을 상품의 금액만 남기고 나머지는 돌려줘요.
  const receiving = lines
    .filter((l) => l.remaining > 0 && !l.canceledBySeller)
    .map((l) => l.id);
  const newTotal =
    receiving.length === 0
      ? 0
      : quote.lines
          .filter((l) => receiving.includes(l.id))
          .reduce((t, l) => t + l.total, 0) +
        quote.shippingFee -
        quote.shippingDiscount;
  const refund = order.paid - getRefunded(order) - newTotal;

  // 받을 상품 가운데 할인받는 줄이 하나도 없는 쿠폰을 돌려줘요.
  const coupons: CouponReturn[] = [];
  const removedCouponIds = [...order.removedCouponIds];
  const orderCoupons = [...order.lines.flatMap((l) => l.coupon ?? []), ...order.coupons];
  for (const coupon of orderCoupons) {
    const result = quote.coupons.find((c) => c.id === coupon.id);
    const rejected = Boolean(result?.reason);
    if (rejected && !isRemoved(coupon.id)) removedCouponIds.push(coupon.id);
    if (order.returnedCouponIds.includes(coupon.id)) continue;

    const inUse =
      result &&
      !rejected &&
      receiving.length > 0 &&
      (coupon.kind === "shipping" ||
        receiving.some((id) => (result.discountByLine[id] ?? 0) > 0));
    if (inUse) continue;

    if (request.by === "customer" && !removedCouponIds.includes(coupon.id)) {
      removedCouponIds.push(coupon.id);
    }
    const weekLater = addDays(today, 7);
    const expiresOn =
      request.by === "seller" && coupon.expiresOn < weekLater
        ? weekLater
        : coupon.expiresOn;
    coupons.push({
      id: coupon.id,
      name: coupon.name,
      returned: expiresOn >= today,
      expiresOn,
    });
  }

  return {
    lines,
    quote,
    newTotal,
    refund,
    /** 할인이 빠져서 오히려 돈을 더 내야 하는 취소예요. */
    blocked: refund < 0,
    coupons,
    removedCouponIds,
  };
}
