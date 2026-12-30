import type { BadgeTone } from "@/design-system";
import { getDaysLeft, getLoanStatus, type Loan, type LoanStatus } from "@/domain/loan";
import { LoanCard } from "./components/LoanCard";
import { useOpenLoan } from "./OpenLoanContext";

// 도메인의 "연체"가 디자인 시스템의 "danger"로 바뀌는 자리예요.
const BADGE: Record<LoanStatus, { tone: BadgeTone; label: string }> = {
  borrowed: { tone: "neutral", label: "대출 중" },
  overdue: { tone: "danger", label: "연체" },
  returned: { tone: "success", label: "반납 완료" },
};

function getDueText(loan: Loan, today: string): string {
  const daysLeft = getDaysLeft(loan, today);
  if (loan.isReturned) return `반납일 ${loan.dueDate}`;
  if (daysLeft < 0) return `${-daysLeft}일 지났어요`;
  if (daysLeft === 0) return "오늘까지예요";
  return `${daysLeft}일 남았어요`;
}

// 2뎁스: 도메인 값을 화면에 보일 글자와 색으로 바꿔서 넘겨요.
export function LoanItem({ loan, today }: { loan: Loan; today: string }) {
  const { openId, setOpenId } = useOpenLoan();
  const isOpen = openId === loan.id;
  const { tone, label } = BADGE[getLoanStatus(loan, today)];

  return (
    <LoanCard
      title={loan.bookTitle}
      tone={tone}
      statusLabel={label}
      detail={`${loan.borrower} 님, ${getDueText(loan, today)}`}
      isOpen={isOpen}
      onToggle={() => setOpenId(isOpen ? null : loan.id)}
    />
  );
}
