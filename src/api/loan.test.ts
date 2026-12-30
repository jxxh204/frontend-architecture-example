import { expect, it, vi } from "vitest";
import { getLoans } from "./loan";

it("서버 응답을 도메인 타입으로 바꾼다", async () => {
  const body = [
    { loan_no: 7, book_nm: "책", member_nm: "이하늘", due_ymd: "20270103", return_yn: "N" },
  ];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(body)));

  expect(await getLoans()).toEqual([
    { id: "7", bookTitle: "책", borrower: "이하늘", dueDate: "2027-01-03", isReturned: false },
  ]);
});

it("서버가 실패하면 에러를 던진다", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 500 })));

  await expect(getLoans()).rejects.toThrow("500");
});
