import type { Loan } from "@/domain/loan";
import { request } from "./client";

// export하지 않아요. 서버 필드 이름은 이 파일 밖으로 나가지 않아요.
type LoanResponse = {
  loan_no: number;
  book_nm: string;
  member_nm: string;
  /** YYYYMMDD */
  due_ymd: string;
  return_yn: "Y" | "N";
};

const toDate = (ymd: string) =>
  `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;

const toLoan = (res: LoanResponse): Loan => ({
  id: String(res.loan_no),
  bookTitle: res.book_nm,
  borrower: res.member_nm,
  dueDate: toDate(res.due_ymd),
  isReturned: res.return_yn === "Y",
});

export async function getLoans(): Promise<Loan[]> {
  const res = await request<LoanResponse[]>("/api/loans.json");
  return res.map(toLoan);
}
