// 이 파일에는 import가 없어요. 리액트도, 서버도, 화면도 몰라요.

export type Loan = {
  id: string;
  bookTitle: string;
  borrower: string;
  /** YYYY-MM-DD */
  dueDate: string;
  isReturned: boolean;
};

export type LoanStatus = "borrowed" | "overdue" | "returned";

const DAY = 24 * 60 * 60 * 1000;

/** 반납일까지 남은 날. 지났으면 음수예요. */
export function getDaysLeft(loan: Loan, today: string): number {
  return (Date.parse(loan.dueDate) - Date.parse(today)) / DAY;
}

/** 반납일 당일까지는 연체가 아니에요. */
export function getLoanStatus(loan: Loan, today: string): LoanStatus {
  if (loan.isReturned) return "returned";
  return getDaysLeft(loan, today) < 0 ? "overdue" : "borrowed";
}

export function filterLoans(
  loans: Loan[],
  status: LoanStatus | "all",
  today: string,
): Loan[] {
  if (status === "all") return loans;
  return loans.filter((loan) => getLoanStatus(loan, today) === status);
}
