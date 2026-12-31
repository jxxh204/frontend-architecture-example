import { won } from "../format";
import type { Quote } from "../types";

export function PriceSummary({
  quote,
  totalLabel,
}: {
  quote: Quote;
  totalLabel: string;
}) {
  return (
    <dl className="summary">
      <div>
        <dt>상품 금액</dt>
        <dd>{won(quote.amount)}</dd>
      </div>
      {quote.coupons
        .filter((c) => !c.reason && c.kind !== "shipping")
        .map((c) => (
          <div key={c.id}>
            <dt>{c.name}</dt>
            <dd>-{won(c.discount)}</dd>
          </div>
        ))}
      <div>
        <dt>배송비</dt>
        <dd>{won(quote.shippingFee)}</dd>
      </div>
      {quote.coupons
        .filter((c) => !c.reason && c.kind === "shipping")
        .map((c) => (
          <div key={c.id}>
            <dt>{c.name}</dt>
            <dd>-{won(c.discount)}</dd>
          </div>
        ))}
      <div className="total">
        <dt>{totalLabel}</dt>
        <dd data-testid="total">{won(quote.total)}</dd>
      </div>
    </dl>
  );
}
