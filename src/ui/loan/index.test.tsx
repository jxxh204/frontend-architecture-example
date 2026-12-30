import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "jotai";
import { beforeEach, expect, it, vi } from "vitest";
import loans from "../../../public/api/loans.json";
import { LoanPage } from ".";

const renderPage = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Provider>
        <LoanPage today="2027-01-05" />
      </Provider>
    </QueryClientProvider>,
  );

const detailButtons = () => screen.getAllByRole("button", { name: /자세히$/ });

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(loans)));
});

it("연체를 고르면 연체된 책만 남는다", async () => {
  renderPage();
  expect(await screen.findByText("작은 배의 항해 일지")).toBeInTheDocument();
  expect(detailButtons()).toHaveLength(4);

  await userEvent.click(screen.getByRole("button", { name: "연체" }));

  expect(detailButtons()).toHaveLength(1);
  expect(screen.getByText("아침에 읽는 식물 이야기")).toBeInTheDocument();
});

it("카드는 한 번에 하나만 펼쳐지고, 접기 버튼으로 닫힌다", async () => {
  renderPage();
  await screen.findByText("작은 배의 항해 일지");

  await userEvent.click(detailButtons()[0]!);
  expect(screen.getByText("이하늘 님, 2일 지났어요")).toBeInTheDocument();

  await userEvent.click(detailButtons()[3]!);
  expect(screen.queryByText("이하늘 님, 2일 지났어요")).not.toBeInTheDocument();
  expect(screen.getByText("정가람 님, 오늘까지예요")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "펼친 카드 접기" }));
  expect(screen.queryByText("정가람 님, 오늘까지예요")).not.toBeInTheDocument();
});

it("서버가 실패하면 실패했다고 알린다", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 500 })));
  renderPage();
  expect(await screen.findByRole("alert")).toHaveTextContent("불러오지 못했어요");
});
