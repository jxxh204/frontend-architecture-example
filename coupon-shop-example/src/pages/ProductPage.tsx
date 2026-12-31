import { useState } from "react";
import { Link, NavLink, useParams } from "react-router";
import { getBestProductPrice } from "../calc";
import { QuantityStepper } from "../components/QuantityStepper";
import { won } from "../format";
import { useAction, useMe, useProducts } from "../queries";
import { addToCart, type ProductView } from "../server";

export function ProductPage() {
  const { productId } = useParams();
  const products = useProducts();
  const product = products.find((p) => p.id === productId);

  return (
    <>
      <nav className="product-tabs" aria-label="상품">
        {products.map((p) => (
          <NavLink key={p.id} to={`/products/${p.id}`}>
            {p.name}
          </NavLink>
        ))}
      </nav>
      {product ? (
        <ProductDetail key={product.id} product={product} />
      ) : (
        <p>없는 상품이에요.</p>
      )}
    </>
  );
}

function ProductDetail({ product }: { product: ProductView }) {
  const me = useMe();
  const add = useAction(addToCart);
  const [optionId, setOptionId] = useState(product.options[0]!.id);
  const [quantity, setQuantity] = useState(1);

  const option = product.options.find((o) => o.id === optionId)!;
  const amount = option.price * quantity;
  const best = getBestProductPrice(
    { ...product, unitPrice: option.price, quantity },
    me.coupons,
  );

  return (
    <section>
      <h1>{product.name}</h1>
      <p className="muted">
        {product.category}
        {product.couponExcluded && " · 쿠폰 제외 상품"}
      </p>
      <p className="price">{won(option.price)}</p>

      <div className="form-row">
        <label>
          옵션
          <select
            value={optionId}
            onChange={(e) => {
              setOptionId(e.target.value);
              setQuantity(1);
              add.reset();
            }}
          >
            {product.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.price > product.price && ` (+${won(o.price - product.price)})`}
                {o.available === 0 && " (품절)"}
              </option>
            ))}
          </select>
        </label>
        <QuantityStepper
          label="수량"
          value={quantity}
          max={option.available}
          onChange={setQuantity}
        />
        <span className="muted">
          {option.available > 0 ? `재고 ${option.available}개` : "품절됐어요."}
        </span>
      </div>

      <dl className="summary">
        <div>
          <dt>상품 금액</dt>
          <dd>{won(amount)}</dd>
        </div>
        <div className="total">
          <dt>쿠폰 적용 예상가</dt>
          <dd data-testid="expected-price">{won(best.price)}</dd>
        </div>
      </dl>
      <p className="muted">
        {best.coupon
          ? `${best.coupon.name} 쿠폰을 쓴 값이에요. 장바구니 쿠폰과 배송비는 넣지 않았어요.`
          : "지금 이 상품에 쓸 수 있는 상품 쿠폰이 없어요."}
      </p>

      <button
        type="button"
        className="primary"
        disabled={quantity > option.available || add.isPending}
        onClick={() => add.mutate({ productId: product.id, optionId, quantity })}
      >
        장바구니에 담기
      </button>
      {add.isSuccess && (
        <p role="status">
          담았어요. <Link to="/cart">장바구니 보기</Link>
        </p>
      )}
      {add.error && (
        <p role="alert" className="error">
          {add.error.message}
        </p>
      )}
    </section>
  );
}
