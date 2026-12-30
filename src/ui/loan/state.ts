import { atom } from "jotai";
import type { LoanStatus } from "@/domain/loan";

export type LoanFilterValue = LoanStatus | "all";

// 필터 영역이 쓰고 목록 영역이 읽어요. 페이지 안 여러 영역이 나눠 쓰는 값이라 Jotai예요.
export const loanFilterAtom = atom<LoanFilterValue>("all");
