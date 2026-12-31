import { getPickError, removeInvalidPicks } from "../calc";
import { useAction, useCart, useMe } from "../queries";
import { pickCoupon, pickProductCoupon } from "../server";
import type { CartLine, CartQuote } from "../types";

/** 지금 고른 쿠폰들이에요. 고를 수 있는지 볼 때 써요. */
function usePicked(exceptLineId?: string) {
  const { coupons, grade } = useMe();
  const { cart } = removeInvalidPicks(useCart(), coupons, grade);
  const ids = [
    ...cart.lines.filter((l) => l.id !== exceptLineId).map((l) => l.couponId),
    ...cart.couponIds,
  ];
  return coupons.filter((c) => ids.includes(c.id));
}

/** 줄 하나에 쓸 상품 쿠폰을 골라요. */
export function ProductCouponSelect({
  line,
  quote,
}: {
  line: CartLine;
  quote: CartQuote;
}) {
  const { coupons, grade } = useMe();
  const picked = usePicked(line.id);
  const pick = useAction(pickProductCoupon);

  if (line.couponExcluded) return <p className="muted">쿠폰 제외 상품이에요.</p>;

  const current = coupons.find((c) => c.id === line.couponId);
  const reason = quote.coupons.find((c) => c.id === current?.id)?.reason;
  const options = coupons.filter(
    (c) => c.kind === "product" && c.status !== "used" && c.status !== "expired",
  );

  return (
    <div>
      <label>
        상품 쿠폰
        <select
          aria-label={`${line.name} 상품 쿠폰`}
          value={options.some((c) => c.id === line.couponId) ? line.couponId : ""}
          disabled={pick.isPending}
          onChange={(e) =>
            pick.mutate({
              lineId: line.id,
              couponId: Number(e.target.value) || undefined,
            })
          }
        >
          <option value="">쓰지 않음</option>
          {options.map((coupon) => {
            const error =
              coupon.id === line.couponId
                ? undefined
                : getPickError(coupon, picked, grade, line);
            return (
              <option key={coupon.id} value={coupon.id} disabled={Boolean(error)}>
                {coupon.name}
                {error && ` (${error})`}
              </option>
            );
          })}
        </select>
      </label>
      {reason && <p className="reason">적용 안 됨: {reason}</p>}
      {pick.error && (
        <p role="alert" className="error">
          {pick.error.message}
        </p>
      )}
    </div>
  );
}

/** 장바구니 쿠폰과 배송비 쿠폰을 골라요. */
export function OrderCouponList({ quote }: { quote: CartQuote }) {
  const { coupons, grade } = useMe();
  const picked = usePicked();
  const pick = useAction(pickCoupon);
  const options = coupons.filter((c) => c.kind !== "product");

  return (
    <fieldset disabled={pick.isPending}>
      <legend>장바구니 쿠폰과 배송비 쿠폰</legend>
      <p className="muted">
        {grade.name} 등급은 장바구니 쿠폰을 {grade.maxCartCoupons}장까지 겹쳐 쓸 수
        있어요.
      </p>
      <ul className="coupons">
        {options.map((coupon) => {
          const isPicked = picked.some((c) => c.id === coupon.id);
          const error = isPicked ? undefined : getPickError(coupon, picked, grade);
          const reason = quote.coupons.find((c) => c.id === coupon.id)?.reason;
          return (
            <li key={coupon.id}>
              <label>
                <input
                  type="checkbox"
                  checked={isPicked}
                  disabled={Boolean(error)}
                  onChange={(e) =>
                    pick.mutate({ couponId: coupon.id, picked: e.target.checked })
                  }
                />
                {coupon.name}
              </label>
              {error && <span className="muted">{error}</span>}
              {reason && <span className="reason">적용 안 됨: {reason}</span>}
            </li>
          );
        })}
      </ul>
      {pick.error && (
        <p role="alert" className="error">
          {pick.error.message}
        </p>
      )}
    </fieldset>
  );
}

/** 만료나 등급 때문에 고른 목록에서 빠진 쿠폰을 알려 줘요. */
export function RemovedCoupons({ quote }: { quote: CartQuote }) {
  if (quote.removedCoupons.length === 0) return null;
  return (
    <ul className="notice">
      {quote.removedCoupons.map((c) => (
        <li key={c.id}>
          {c.name} 쿠폰: {c.reason}
        </li>
      ))}
    </ul>
  );
}
