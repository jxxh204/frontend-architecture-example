import { describe, expect, it } from "vitest";
import { filterLoans, getDaysLeft, getLoanStatus, type Loan } from "./loan";

const TODAY = "2027-01-05";

const makeLoan = (override: Partial<Loan> = {}): Loan => ({
  id: "1",
  bookTitle: "책",
  borrower: "이하늘",
  dueDate: "2027-01-08",
  isReturned: false,
  ...override,
});

describe("대출 상태", () => {
  it("반납일 당일은 연체가 아니다", () => {
    expect(getLoanStatus(makeLoan({ dueDate: TODAY }), TODAY)).toBe("borrowed");
  });

  it("반납일이 하루라도 지나면 연체다", () => {
    expect(getLoanStatus(makeLoan({ dueDate: "2027-01-04" }), TODAY)).toBe("overdue");
  });

  it("이미 반납했으면 반납일이 지났어도 반납 완료다", () => {
    const loan = makeLoan({ dueDate: "2026-12-28", isReturned: true });
    expect(getLoanStatus(loan, TODAY)).toBe("returned");
  });
});

it("해가 바뀌어도 남은 날을 센다", () => {
  expect(getDaysLeft(makeLoan({ dueDate: "2027-01-02" }), "2026-12-30")).toBe(3);
});

it("고른 상태의 대출만 남긴다", () => {
  const loans = [makeLoan({ id: "1" }), makeLoan({ id: "2", dueDate: "2027-01-01" })];
  expect(filterLoans(loans, "overdue", TODAY).map((loan) => loan.id)).toEqual(["2"]);
  expect(filterLoans(loans, "all", TODAY)).toHaveLength(2);
});
