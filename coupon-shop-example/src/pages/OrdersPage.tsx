import { useState } from "react";
import { getRefunded, getStatusText, isFullyCanceled, previewCancel } from "../cancel";
import { PriceSummary } from "../components/PriceSummary";
import { toDateTime, won } from "../format";
import { useAction, useMe, useOrders } from "../queries";
import { cancelOrder } from "../server";
import type { CouponReturn, Order } from "../types";

function getCouponText(coupon: CouponReturn) {
  return coupon.returned
    ? `${coupon.name} 쿠폰이 돌아와요. ${coupon.expiresOn}까지 쓸 수 있어요.`
    : `${coupon.name} 쿠폰은 기간이 지나서 돌아오지 않아요.`;
}

export function OrdersPage() {
  const orders = useOrders();
  return (
    <>
      <h1>주문 내역</h1>
      <ul className="cards">
        {orders.map((order) => (
          <OrderItem key={order.id} order={order} />
        ))}
      </ul>
    </>
  );
}

function OrderItem({ order }: { order: Order }) {
  const refunded = getRefunded(order);
  return (
    <li aria-label={`${toDateTime(order.paidAt)} 주문`}>
      <h2>
        {toDateTime(order.paidAt)} · {getStatusText(order)}
      </h2>
      <p className="muted">
        {order.address.name} ({order.address.text})
      </p>

      <ul>
        {order.lines.map((line) => {
          const quoteLine = order.quote.lines.find((l) => l.id === line.id)!;
          const canceled = line.canceledBySeller
            ? line.quantity
            : line.quantity - line.remaining;
          return (
            <li key={line.id}>
              {line.name} {won(line.unitPrice)} x {line.quantity}
              {quoteLine.productDiscount > 0 &&
                ` · 상품 쿠폰 -${won(quoteLine.productDiscount)}`}
              {quoteLine.cartDiscount > 0 &&
                ` · 장바구니 쿠폰 -${won(quoteLine.cartDiscount)}`}
              {" · "}
              <strong>{won(quoteLine.total)}</strong>
              {canceled > 0 && <span className="reason"> {canceled}개 취소됨</span>}
              {line.canceledBySeller && <span className="reason"> (판매자 품절)</span>}
            </li>
          );
        })}
      </ul>
      <PriceSummary quote={order.quote} totalLabel="결제한 금액" />

      {order.refunds.length > 0 && (
        <>
          <h3>환불 내역</h3>
          <ul>
            {order.refunds.map((refund) => (
              <li key={refund.at}>
                {toDateTime(refund.at)} ·{" "}
                {refund.by === "seller" ? "판매자 취소" : "고객 취소"} ·{" "}
                {refund.items.map((i) => `${i.name} ${i.quantity}개`).join(", ")} ·{" "}
                <strong>{won(refund.amount)}</strong>
                {refund.coupons.map((c) => (
                  <p key={c.id} className="muted">
                    {getCouponText(c)}
                  </p>
                ))}
              </li>
            ))}
          </ul>
          <p>
            환불한 금액 {won(refunded)}, 남은 결제 금액 {won(order.paid - refunded)}
          </p>
        </>
      )}

      {!isFullyCanceled(order) &&
        (order.status === "paid" ? (
          // 취소하고 나면 고른 수량을 비워요.
          <CancelForm key={order.refunds.length} order={order} />
        ) : (
          <p className="muted">배송이 시작돼서 취소할 수 없어요.</p>
        ))}
    </li>
  );
}

function CancelForm({ order }: { order: Order }) {
  const { today } = useMe();
  const cancel = useAction(cancelOrder);
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const lines = order.lines.filter((l) => !l.canceledBySeller && l.remaining > 0);
  const isEmpty = lines.every((l) => !quantities[l.id]);
  const preview = previewCancel(order, { by: "customer", quantities }, today);
  const lostCoupons = preview.quote.coupons.filter((c) => c.reason);

  return (
    <fieldset disabled={cancel.isPending}>
      <legend>취소할 수량</legend>
      <div className="form-row">
        {lines.map((line) => (
          <label key={line.id}>
            {line.name}
            <select
              value={quantities[line.id] ?? 0}
              onChange={(e) => {
                setQuantities({ ...quantities, [line.id]: Number(e.target.value) });
                cancel.reset();
              }}
            >
              {Array.from({ length: line.remaining + 1 }, (_, count) => (
                <option key={count} value={count}>
                  {count}개
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          type="button"
          onClick={() =>
            setQuantities(Object.fromEntries(lines.map((l) => [l.id, l.remaining])))
          }
        >
          전체 고르기
        </button>
      </div>

      {!isEmpty && preview.blocked && (
        <p role="alert" className="error">
          이만큼만 취소하면 할인이 빠져서 {won(-preview.refund)}을 더 내야 해요. 수량을
          바꾸거나 전체를 취소해 주세요.
        </p>
      )}
      {!isEmpty && !preview.blocked && (
        <div className="notice">
          <p>
            환불액 <strong data-testid="refund">{won(preview.refund)}</strong>, 취소하고
            나면 결제 금액은 {won(preview.newTotal)}이에요.
          </p>
          <ul>
            {preview.newTotal > 0 &&
              lostCoupons.map((c) => <li key={c.id}>{c.name} 쿠폰 할인이 빠져요.</li>)}
            {preview.coupons.map((c) => (
              <li key={c.id}>{getCouponText(c)}</li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        disabled={isEmpty || preview.blocked}
        onClick={() =>
          cancel.mutate({ orderId: order.id, quantities, refund: preview.refund })
        }
      >
        취소하기
      </button>
      {cancel.error && (
        <p role="alert" className="error">
          {cancel.error.message}
        </p>
      )}
    </fieldset>
  );
}
