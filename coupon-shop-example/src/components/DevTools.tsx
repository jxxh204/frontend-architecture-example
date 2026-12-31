import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toDateTime, won } from "../format";
import { useAction } from "../queries";
import {
  cancelBySeller,
  getToolData,
  moveServerTime,
  resetServer,
  setProduct,
  setServerTime,
  startShipping,
} from "../server";
import type { Product } from "../types";

/** 시간, 가격, 재고, 판매자 취소처럼 손님이 바꿀 수 없는 것을 바꿔 보는 도구예요. */
export function DevTools() {
  const [open, setOpen] = useState(false);
  return (
    <aside className="dev-tools">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        연습 도구 {open ? "닫기" : "열기"}
      </button>
      {open && <Tools />}
    </aside>
  );
}

function Tools() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["tools"],
    queryFn: getToolData,
    refetchInterval: 1000,
  });
  const sellerCancel = useAction(cancelBySeller);
  const ship = useAction(startShipping);
  const reset = useAction(resetServer);

  // 시간과 상품은 서버에서만 바뀌어요. 보고 있는 화면을 일부러 새로 부르지 않아서,
  // 오래된 화면으로 결제하기를 누르는 상황을 만들 수 있어요.
  const changeServerOnly = async (action: Promise<unknown>) => {
    await action;
    // 다른 페이지로 옮기면 새로 부르게 표시만 해 둬요.
    await queryClient.invalidateQueries({ refetchType: "none" });
    await queryClient.refetchQueries({ queryKey: ["tools"] });
  };

  if (!data) return <p>불러오는 중이에요.</p>;

  return (
    <div className="tools">
      <section>
        <h2>서버 시각 {toDateTime(data.now)}</h2>
        <form
          className="form-row"
          action={(form) => changeServerOnly(setServerTime(String(form.get("time"))))}
        >
          <input
            type="datetime-local"
            name="time"
            aria-label="바꿀 시각"
            required
            defaultValue="2027-01-10T23:50"
          />
          <button type="submit">이 시각으로</button>
          <button type="button" onClick={() => changeServerOnly(moveServerTime(5))}>
            5분 보내기
          </button>
          <button type="button" onClick={() => changeServerOnly(moveServerTime(10))}>
            10분 보내기
          </button>
          <button type="button" onClick={() => changeServerOnly(moveServerTime(24 * 60))}>
            하루 보내기
          </button>
        </form>
        <p className="muted">
          시각, 가격, 재고를 바꿔도 보고 있는 화면은 그대로예요. 다른 페이지로 갔다 오거나
          아래 단추를 누르면 새 값이 나와요.
        </p>
        <button type="button" onClick={() => queryClient.invalidateQueries()}>
          화면 새로 부르기
        </button>
      </section>

      <section>
        <h2>가격과 재고</h2>
        <ProductForm
          products={data.products}
          onSave={(product) => changeServerOnly(setProduct(product))}
        />
      </section>

      <section>
        <h2>판매자가 하는 일</h2>
        {data.orders.length === 0 && <p className="muted">배송 전인 주문이 없어요.</p>}
        {data.orders.map((order) => (
          <div key={order.id} className="form-row">
            <span>
              {toDateTime(order.paidAt)} 주문 {won(order.paid)}
            </span>
            {order.lines
              .filter((l) => !l.canceledBySeller && l.remaining > 0)
              .map((line) => (
                <button
                  key={line.id}
                  type="button"
                  disabled={sellerCancel.isPending}
                  onClick={() =>
                    sellerCancel.mutate({ orderId: order.id, lineId: line.id })
                  }
                >
                  {line.name} 품절 취소
                </button>
              ))}
            <button
              type="button"
              disabled={ship.isPending}
              onClick={() => ship.mutate(order.id)}
            >
              배송 시작
            </button>
          </div>
        ))}
      </section>

      <button
        type="button"
        disabled={reset.isPending}
        onClick={() => reset.mutate(undefined)}
      >
        모두 처음으로 되돌리기
      </button>
    </div>
  );
}

function ProductForm({
  products,
  onSave,
}: {
  products: Product[];
  onSave: (request: Parameters<typeof setProduct>[0]) => void;
}) {
  const [selected, setSelected] = useState("hoodie/black-m");
  const [productId, optionId] = selected.split("/") as [string, string];
  const product = products.find((p) => p.id === productId)!;
  const option = product.options.find((o) => o.id === optionId)!;

  return (
    <div className="form-row">
      <select
        aria-label="바꿀 상품"
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
      >
        {products.map((p) =>
          p.options.map((o) => (
            <option key={`${p.id}/${o.id}`} value={`${p.id}/${o.id}`}>
              {p.name} {o.name}
            </option>
          )),
        )}
      </select>
      {/* 다른 상품을 고르거나 저장하면 입력 칸을 새 값으로 다시 채워요. */}
      <form
        key={`${selected}-${product.price}-${option.stock}`}
        className="form-row"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          onSave({
            productId,
            optionId,
            price: Number(form.get("price")),
            stock: Number(form.get("stock")),
          });
        }}
      >
        <label>
          판매가
          <input
            type="number"
            name="price"
            min={0}
            required
            defaultValue={product.price}
          />
        </label>
        <label>
          재고
          <input
            type="number"
            name="stock"
            min={0}
            required
            defaultValue={option.stock}
          />
        </label>
        <button type="submit">저장</button>
      </form>
    </div>
  );
}
