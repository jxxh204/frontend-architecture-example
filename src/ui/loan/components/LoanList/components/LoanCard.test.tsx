import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { LoanCard } from "./LoanCard";

const props = {
  title: "작은 배의 항해 일지",
  tone: "neutral",
  statusLabel: "대출 중",
  detail: "박바다 님, 3일 남았어요",
} as const;

// Provider도 서버 흉내도 없이 props만으로 테스트해요.
it("펼쳤을 때만 자세한 내용을 보여 준다", () => {
  const { rerender } = render(<LoanCard {...props} isOpen={false} onToggle={vi.fn()} />);
  expect(screen.queryByText(props.detail)).not.toBeInTheDocument();

  rerender(<LoanCard {...props} isOpen onToggle={vi.fn()} />);
  expect(screen.getByText(props.detail)).toBeInTheDocument();
});

it("버튼을 누르면 부모에게 알린다", async () => {
  const onToggle = vi.fn();
  render(<LoanCard {...props} isOpen={false} onToggle={onToggle} />);

  await userEvent.click(screen.getByRole("button", { name: "작은 배의 항해 일지 자세히" }));
  expect(onToggle).toHaveBeenCalledOnce();
});
