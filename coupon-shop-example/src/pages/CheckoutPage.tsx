import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { calculateCart, describeChanges } from "../calc";
import {
  OrderCouponList,
  ProductCouponSelect,
  RemovedCoupons,
} from "../components/CouponPicker";
import { PendingPayments } from "../components/PendingPayments";
import { PriceSummary } from "../components/PriceSummary";
import { toDateTime, won } from "../format";
import { useAction, useCart, useMe, usePendingPayments } from "../queries";
import { completePayment, failPayment, startPayment } from "../server";
import type { CartQuote } from "../types";

export function CheckoutPage() {
  const [params] = useSearchParams();
  const paymentId = params.get("payment");
  return paymentId ? <PaymentWindow paymentId={paymentId} /> : <CheckoutForm />;
}

function CheckoutForm() {
  const location = useLocation();
  const navigate = useNavigate();
  const cart = useCart();
  const me = useMe();
  const start = useAction(startPayment);
  // 결제에서 바꾼 배송지는 이번 주문에만 써요. 기본 배송지는 내 정보에서 바꿔요.
  const [addressId, setAddressId] = useState(me.defaultAddress.id);

  const address = me.addresses.find((a) => a.id === addressId)!;
  const quote = calculateCart(cart, me.coupons, me.grade, address.island);
  const lines = cart.lines.filter((l) => quote.lines.some((q) => q.id === l.id));

  const cartQuote = (location.state as { cartQuote?: CartQuote } | null)?.cartQuote;
  const changesFromCart = cartQuote ? describeChanges(cartQuote, quote) : [];
  // 멈춘 뒤에 쿠폰을 바꿔서 금액이 또 달라지면 지난 안내는 숨겨요.
  const stopped =
    start.data?.ok === false && start.data.total === quote.total ? start.data : undefined;

  const pay = () =>
    start.mutate(
      { seen: quote, addressId },
      {
        onSuccess: (result) => {
          if (result.ok) navigate(`/checkout?payment=${result.paymentId}`);
        },
      },
    );

  if (lines.length === 0) {
    return (
      <>
        <h1>결제</h1>
        <PendingPayments />
        {stopped && (
          <Changes title="그사이 달라진 점이 있어요." changes={stopped.changes} />
        )}
        <p>
          살 상품이 없어요. <Link to="/cart">장바구니 보기</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>결제</h1>
      <PendingPayments />

      <section>
        <h2>배송지</h2>
        {me.addresses.map((a) => (
          <label key={a.id} className="radio">
            <input
              type="radio"
              name="address"
              checked={a.id === addressId}
              onChange={() => {
                setAddressId(a.id);
                start.reset();
              }}
            />
            {a.name} ({a.text}){a.island && " · 도서산간"}
          </label>
        ))}
      </section>

      <section>
        <h2>살 상품과 쿠폰</h2>
        <ul className="cards">
          {lines.map((line) => {
            const quoteLine = quote.lines.find((l) => l.id === line.id)!;
            return (
              <li key={line.id}>
                <p>
                  <strong>{line.name}</strong> {line.quantity}개 · {won(quoteLine.total)}
                </p>
                <ProductCouponSelect line={line} quote={quote} />
              </li>
            );
          })}
        </ul>
        <RemovedCoupons quote={quote} />
        <OrderCouponList quote={quote} />
      </section>

      <section>
        <PriceSummary quote={quote} totalLabel="최종 결제 금액" />
        {stopped ? (
          <Changes
            title={`결제를 멈췄어요. 금액이 ${won(stopped.previousTotal)}에서 ${won(stopped.total)}으로 달라졌어요.`}
            changes={stopped.changes}
          />
        ) : (
          changesFromCart.length > 0 && (
            <Changes title="장바구니와 달라진 점이에요." changes={changesFromCart} />
          )
        )}
        <button
          type="button"
          className="primary"
          disabled={start.isPending}
          onClick={pay}
        >
          {won(quote.total)} 결제하기
        </button>
        {start.error && (
          <p role="alert" className="error">
            {start.error.message}
          </p>
        )}
      </section>
    </>
  );
}

function Changes({ title, changes }: { title: string; changes: string[] }) {
  return (
    <div className="notice" role="status">
      <p>{title}</p>
      <ul>
        {changes.map((change) => (
          <li key={change}>{change}</li>
        ))}
      </ul>
    </div>
  );
}

/** 진짜 결제 회사의 창 대신 쓰는 화면이에요. */
function PaymentWindow({ paymentId }: { paymentId: string }) {
  const navigate = useNavigate();
  const payment = usePendingPayments().find((p) => p.id === paymentId);
  const complete = useAction(completePayment);
  const fail = useAction(failPayment);

  const isPending = complete.isPending || fail.isPending;

  if (complete.isSuccess) {
    return (
      <>
        <h1>주문이 끝났어요</h1>
        <p>
          <Link to="/orders">주문 내역 보기</Link>
        </p>
      </>
    );
  }
  if (!payment && isPending) return <p>처리하고 있어요.</p>;
  if (!payment) {
    return (
      <>
        <h1>결제</h1>
        <p role="alert" className="error">
          {complete.error?.message ?? "이미 끝났거나 10분이 지난 결제예요."}
        </p>
        <p>
          <Link to="/checkout">다시 결제하기</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>가짜 결제 창</h1>
      <p>
        {toDateTime(payment.endsAt)}까지 재고와 쿠폰을 잡아 둬요. 그 전에 결제를 끝내면
        자정이 지나도 할인은 그대로예요.
      </p>
      <p className="price" data-testid="payment-total">
        {won(payment.total)}
      </p>
      <div className="buttons">
        <button
          type="button"
          className="primary"
          disabled={isPending}
          onClick={() => complete.mutate(paymentId)}
        >
          결제 성공
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() =>
            fail.mutate(paymentId, { onSuccess: () => navigate("/checkout") })
          }
        >
          결제 실패
        </button>
      </div>
      {complete.error && (
        <p role="alert" className="error">
          {complete.error.message}
        </p>
      )}
    </>
  );
}
