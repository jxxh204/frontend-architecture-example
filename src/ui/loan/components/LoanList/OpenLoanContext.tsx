import { createContext, useContext, useState, type ReactNode } from "react";

type OpenLoan = {
  openId: string | null;
  setOpenId: (id: string | null) => void;
};

const OpenLoanContext = createContext<OpenLoan | null>(null);

// 어떤 카드가 펼쳐져 있는지는 목록 안에서만 의미가 있어요.
// 그래서 페이지 상태(Jotai)로 올리지 않고 목록 폴더 안의 Context에 둬요.
export function OpenLoanProvider({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return <OpenLoanContext value={{ openId, setOpenId }}>{children}</OpenLoanContext>;
}

export function useOpenLoan() {
  const value = useContext(OpenLoanContext);
  if (!value) throw new Error("useOpenLoan은 OpenLoanProvider 안에서만 쓸 수 있어요.");
  return value;
}
