import { Link } from "react-router";
import { toDateTime } from "../format";
import { usePendingPayments } from "../queries";

/** 결제하다가 나온 주문이 있으면 이어서 할 수 있게 알려 줘요. */
export function PendingPayments() {
  const payments = usePendingPayments();
  if (payments.length === 0) return null;
  return (
    <ul className="notice">
      {payments.map((p) => (
        <li key={p.id}>
          결제 중인 주문이 있어요. {toDateTime(p.endsAt).slice(11)}까지 재고와 쿠폰을 잡아
          둬요. <Link to={`/checkout?payment=${p.id}`}>이어서 결제하기</Link>
        </li>
      ))}
    </ul>
  );
}
