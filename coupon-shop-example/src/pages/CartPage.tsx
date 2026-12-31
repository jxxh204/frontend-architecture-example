import { Link, useNavigate } from "react-router";
import { calculateCart } from "../calc";
import {
  OrderCouponList,
  ProductCouponSelect,
  RemovedCoupons,
} from "../components/CouponPicker";
import { PendingPayments } from "../components/PendingPayments";
import { PriceSummary } from "../components/PriceSummary";
import { QuantityStepper } from "../components/QuantityStepper";
import { won } from "../format";
import { useAction, useCart, useMe } from "../queries";
import { pickBestCoupons, removeCartLine, updateCartLine } from "../server";
import type { CartLine, CartQuote } from "../types";

export function CartPage() {
  const navigate = useNavigate();
  const cart = useCart();
  const me = useMe();
  const pickBest = useAction(pickBestCoupons);

  const quote = calculateCart(cart, me.coupons, me.grade, me.defaultAddress.island);
  const tooMany = cart.lines.some(
    (l) => l.checked && l.available > 0 && l.quantity > l.available,
  );

  if (cart.lines.length === 0) {
    return (
      <>
        <h1>장바구니</h1>
        <PendingPayments />
        <p>
          담은 상품이 없어요. <Link to="/products">상품 보기</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>장바구니</h1>
      <PendingPayments />
      <ul className="cards">
        {cart.lines.map((line) => (
          <CartItem key={line.id} line={line} quote={quote} />
        ))}
      </ul>

      <section>
        <button
          type="button"
          disabled={pickBest.isPending || quote.lines.length === 0}
          onClick={() => pickBest.mutate(undefined)}
        >
          최대 할인 적용
        </button>
        <RemovedCoupons quote={quote} />
        <OrderCouponList quote={quote} />
      </section>

      <section>
        <p className="muted">
          {me.defaultAddress.name}({me.defaultAddress.text})으로 받을 때예요.{" "}
          {won(me.grade.freeShippingFrom)}부터 무료배송이에요.
        </p>
        <PriceSummary quote={quote} totalLabel="예상 결제 금액" />
        {tooMany && (
          <p className="error">재고보다 많이 담은 상품의 수량을 줄여 주세요.</p>
        )}
        <button
          type="button"
          className="primary"
          disabled={quote.lines.length === 0 || tooMany}
          onClick={() => navigate("/checkout", { state: { cartQuote: quote } })}
        >
          결제하러 가기
        </button>
      </section>
    </>
  );
}

function CartItem({ line, quote }: { line: CartLine; quote: CartQuote }) {
  const update = useAction(updateCartLine);
  const remove = useAction(removeCartLine);
  const quoteLine = quote.lines.find((l) => l.id === line.id);
  const soldOut = line.available === 0;

  return (
    <li>
      <div className="card-title">
        <label>
          <input
            type="checkbox"
            checked={line.checked && !soldOut}
            disabled={soldOut || update.isPending}
            onChange={(e) => update.mutate({ id: line.id, checked: e.target.checked })}
          />
          <strong>{line.name}</strong>
        </label>
        <button
          type="button"
          disabled={remove.isPending}
          onClick={() => remove.mutate(line.id)}
        >
          삭제
        </button>
      </div>

      <p>
        {won(line.unitPrice)}
        {line.unitPrice !== line.addedPrice && (
          <span className="reason"> 담을 때는 {won(line.addedPrice)}이었어요.</span>
        )}
      </p>
      {soldOut && <p className="error">품절됐어요. 결제 금액에서 뺐어요.</p>}
      {!soldOut && line.quantity > line.available && (
        <p className="error">지금 살 수 있는 수량은 {line.available}개예요.</p>
      )}

      <QuantityStepper
        label={`${line.name} 수량`}
        value={line.quantity}
        max={line.available}
        disabled={update.isPending}
        onChange={(quantity) => update.mutate({ id: line.id, quantity })}
      />

      <ProductCouponSelect line={line} quote={quote} />

      {quoteLine && (
        <p>
          {won(quoteLine.amount)}
          {quoteLine.productDiscount > 0 &&
            ` · 상품 쿠폰 -${won(quoteLine.productDiscount)}`}
          {quoteLine.cartDiscount > 0 &&
            ` · 장바구니 쿠폰 -${won(quoteLine.cartDiscount)}`}
          {" · "}
          <strong>{won(quoteLine.total)}</strong>
        </p>
      )}
      {quoteLine?.cartCouponsBlocked && (
        <p className="muted">중복 불가 쿠폰을 써서 장바구니 쿠폰은 적용되지 않아요.</p>
      )}
    </li>
  );
}
