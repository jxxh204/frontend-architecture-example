// "페이지끼리 함께 맞아야 하는 것"을 화면에서 확인해요.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it } from "vitest";
import { App } from "@/App";
import * as server from "@/server";
import { fillCart } from "./helpers";

function renderApp(path: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  return {
    user,
    goTo: (name: string) => user.click(screen.getByRole("link", { name })),
    clickButton: async (name: string | RegExp) =>
      user.click(await screen.findByRole("button", { name })),
  };
}

const findCouponRow = async (name: string) =>
  (await screen.findByRole("cell", { name })).closest("tr")!;

beforeEach(async () => {
  await server.resetServer();
});

it("담고, 쿠폰을 고르고, 결제하고, 취소하는 동안 다섯 페이지가 함께 맞는다", async () => {
  const { user, goTo, clickButton } = renderApp("/products/hoodie");

  // 상품 상세
  expect(await screen.findByTestId("expected-price")).toHaveTextContent("31,200원");
  await clickButton("장바구니에 담기");
  await screen.findByText(/담았어요/);
  await goTo("텀블러");
  await clickButton("장바구니에 담기");
  await screen.findByText(/담았어요/);
  await goTo("장바구니");

  // 장바구니에서 고른 쿠폰이 결제에도 나와요.
  await user.selectOptions(
    await screen.findByRole("combobox", { name: "후드티 검정 M 상품 쿠폰" }),
    "의류 20%",
  );
  await waitFor(() => expect(screen.getByTestId("total")).toHaveTextContent("49,200원"));
  await user.click(screen.getByRole("checkbox", { name: "장바구니 5,000원" }));
  await waitFor(() => expect(screen.getByTestId("total")).toHaveTextContent("44,200원"));
  await clickButton("결제하러 가기");
  await screen.findByRole("heading", { name: "결제" });
  expect(screen.getByRole("checkbox", { name: "장바구니 5,000원" })).toBeChecked();
  expect(screen.getByTestId("total")).toHaveTextContent("44,200원");

  // 결제에서 바꾼 쿠폰이 장바구니에도 나와요.
  await user.click(screen.getByRole("checkbox", { name: "장바구니 2,000원" }));
  expect(
    await screen.findByText("장바구니 2,000원 쿠폰: 새로 적용됐어요."),
  ).toBeInTheDocument();
  await goTo("장바구니");
  expect(await screen.findByRole("checkbox", { name: "장바구니 2,000원" })).toBeChecked();
  expect(screen.getByTestId("total")).toHaveTextContent("42,200원");

  // 결제에 쓴 쿠폰은 곧바로 못 쓰는 쿠폰이 돼요.
  await clickButton("결제하러 가기");
  await clickButton("42,200원 결제하기");
  await clickButton("결제 성공");
  await screen.findByText("주문이 끝났어요");
  await goTo("내 정보");
  expect(await findCouponRow("의류 20%")).toHaveTextContent(
    "사용한 쿠폰 (2027-01-05 주문)",
  );
  await goTo("상품");
  expect(await screen.findByTestId("expected-price")).toHaveTextContent("39,000원");

  // 취소해서 돌아온 쿠폰은 곧바로 다시 나와요.
  await goTo("주문 내역");
  const [order] = await screen.findAllByRole("listitem", { name: /주문$/ });
  await user.click(within(order!).getByRole("button", { name: "전체 고르기" }));
  expect(within(order!).getByTestId("refund")).toHaveTextContent("42,200원");
  await user.click(within(order!).getByRole("button", { name: "취소하기" }));
  await within(order!).findByText(/취소됨$/, { selector: "h2" });
  await goTo("내 정보");
  expect(await findCouponRow("의류 20%")).toHaveTextContent("쓸 수 있는 쿠폰");
  await goTo("상품");
  expect(await screen.findByTestId("expected-price")).toHaveTextContent("31,200원");
});

it("내 정보에서 기본 배송지를 바꾸면 장바구니의 배송비가 바뀐다", async () => {
  await fillCart({ 후드티: 1, 텀블러: 1 });
  const { user, goTo } = renderApp("/cart");
  expect(await screen.findByTestId("total")).toHaveTextContent("57,000원");

  await goTo("내 정보");
  await user.click(await screen.findByRole("radio", { name: /섬 집/ }));
  await waitFor(() => expect(screen.getByRole("radio", { name: /섬 집/ })).toBeChecked());
  await goTo("장바구니");
  await waitFor(() => expect(screen.getByTestId("total")).toHaveTextContent("60,000원"));
});

it("화면을 본 뒤에 쿠폰이 만료되면 결제를 멈추고 새 금액으로 다시 확인받는다", async () => {
  await server.setServerTime("2027-01-10T23:50");
  await fillCart({ 후드티: 1, 텀블러: 1 }, ["장바구니10", "장바구니5000"]);
  const { clickButton } = renderApp("/checkout");
  await screen.findByRole("button", { name: "46,300원 결제하기" });

  await server.setServerTime("2027-01-11T00:05");
  await clickButton("46,300원 결제하기");
  expect(
    await screen.findByText("장바구니 10% 쿠폰: 기간이 지나서 빠졌어요."),
  ).toBeInTheDocument();
  await clickButton("52,000원 결제하기");
  expect(await screen.findByTestId("payment-total")).toHaveTextContent("52,000원");
});

it("연습 도구로 시간을 바꾸고, 일부 취소와 판매자 취소를 해 본다", async () => {
  await fillCart({ 후드티: 1, 텀블러: 2 }, ["장바구니10", "장바구니5000"], {
    후드티: "의류20",
  });
  const { user, goTo, clickButton } = renderApp("/checkout");
  await clickButton("55,480원 결제하기");
  await clickButton("결제 성공");
  await screen.findByText("주문이 끝났어요");

  await clickButton("연습 도구 열기");
  const time = await screen.findByLabelText("바꿀 시각");
  await user.clear(time);
  await user.type(time, "2027-01-12T10:00");
  await clickButton("이 시각으로");
  await screen.findByRole("heading", { name: "서버 시각 2027-01-12 10:00" });

  // 고객이 텀블러 하나를 취소해요. (예시 9)
  await goTo("주문 내역");
  const [order] = await screen.findAllByRole("listitem", { name: /주문$/ });
  await user.selectOptions(
    within(order!).getByRole("combobox", { name: "텀블러 350ml" }),
    "1",
  );
  expect(within(order!).getByTestId("refund")).toHaveTextContent("11,280원");
  await waitFor(() =>
    expect(
      within(order!).getByText(/장바구니 10% 쿠폰은 기간이 지나서/),
    ).toBeInTheDocument(),
  );
  await user.click(within(order!).getByRole("button", { name: "취소하기" }));
  await within(order!).findByText("환불한 금액 11,280원, 남은 결제 금액 44,200원");

  // 판매자가 남은 텀블러를 취소하면 후드티의 할인은 그대로예요.
  await clickButton("텀블러 350ml 품절 취소");
  await within(order!).findByText(/판매자 취소/);
  expect(within(order!).getByText(/\(판매자 품절\)/)).toBeInTheDocument();

  await clickButton("배송 시작");
  expect(
    await within(order!).findByText("배송이 시작돼서 취소할 수 없어요."),
  ).toBeInTheDocument();
});

it("고른 만큼 담기고, 재고보다 많이는 고를 수 없다", async () => {
  const { user, goTo, clickButton } = renderApp("/products/bag");
  const more = await screen.findByRole("button", { name: "하나 더하기" });
  await user.click(more);
  expect(more).toBeDisabled();
  await clickButton("장바구니에 담기");
  await screen.findByText(/담았어요/);
  await goTo("장바구니");
  expect(await screen.findByText("쿠폰 제외 상품이에요.")).toBeInTheDocument();
  expect(screen.getByTestId("total")).toHaveTextContent("258,000원");
});
