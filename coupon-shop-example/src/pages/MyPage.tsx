import { Link } from "react-router";
import { getRefunded, getStatusText } from "../cancel";
import { toDateTime, won } from "../format";
import { useAction, useMe, useOrders } from "../queries";
import { setDefaultAddress } from "../server";
import type { MyCoupon } from "../types";

function getCouponStatusText(coupon: MyCoupon) {
  switch (coupon.status) {
    case "usable":
      return "쓸 수 있는 쿠폰";
    case "paying":
      return "결제 중인 쿠폰";
    case "expired":
      return "기간이 지난 쿠폰";
    case "used":
      return `사용한 쿠폰 (${coupon.usedOn} 주문)`;
  }
}

function getConditionText(coupon: MyCoupon) {
  return [
    coupon.category && `${coupon.category}만`,
    `${won(coupon.minAmount)}부터`,
    coupon.discount.type === "rate" &&
      coupon.discount.max &&
      `최대 ${won(coupon.discount.max)}`,
    coupon.alone && "단독",
    coupon.blocksCartCoupons && "장바구니 쿠폰과 중복 불가",
    coupon.event,
  ]
    .filter(Boolean)
    .join(", ");
}

export function MyPage() {
  const me = useMe();
  const orders = useOrders();
  const changeAddress = useAction(setDefaultAddress);

  return (
    <>
      <h1>내 정보</h1>

      <section>
        <h2>{me.grade.name} 등급</h2>
        <p>
          {me.nextGrade
            ? `${me.nextGrade.name} 등급까지 ${won(me.nextGrade.left)} 남았어요.`
            : "가장 높은 등급이에요."}
        </p>
        <p className="muted">
          등급은 {me.nextGradeDate}에 다시 정해요. 그때 보는 3개월 동안 지금까지{" "}
          {won(me.spending)}을 결제했고, 이대로면 {me.gradeIfNow} 등급이에요.
        </p>
      </section>

      <section>
        <h2>기본 배송지</h2>
        <fieldset disabled={changeAddress.isPending}>
          {me.addresses.map((a) => (
            <label key={a.id} className="radio">
              <input
                type="radio"
                name="default-address"
                checked={a.id === me.defaultAddress.id}
                onChange={() => changeAddress.mutate(a.id)}
              />
              {a.name} ({a.text}){a.island && " · 도서산간"}
            </label>
          ))}
        </fieldset>
      </section>

      <section>
        <h2>쿠폰</h2>
        <table>
          <thead>
            <tr>
              <th>쿠폰</th>
              <th>조건</th>
              <th>만료일</th>
              <th>상태</th>
            </tr>
          </thead>
          <tbody>
            {me.coupons.map((coupon) => (
              <tr key={coupon.id}>
                <td>{coupon.name}</td>
                <td>{getConditionText(coupon)}</td>
                <td>{coupon.expiresOn}</td>
                <td>{getCouponStatusText(coupon)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>최근 주문</h2>
        <ul>
          {orders.slice(0, 3).map((order) => (
            <li key={order.id}>
              {toDateTime(order.paidAt)} · {order.lines.map((l) => l.name).join(", ")} ·{" "}
              {won(order.paid - getRefunded(order))} · {getStatusText(order)}
            </li>
          ))}
        </ul>
        <Link to="/orders">주문 내역 모두 보기</Link>
      </section>
    </>
  );
}
