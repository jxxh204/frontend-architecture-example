import { useAtom } from "jotai";
import { loanFilterAtom } from "../state";

// 컴포넌트는 atom을 직접 쓰지 않고 이 훅만 써요.
// 상태 라이브러리를 바꿔도 고칠 곳이 이 파일과 state.ts로 끝나요.
export function useLoanFilter() {
  const [filter, setFilter] = useAtom(loanFilterAtom);
  return { filter, setFilter };
}
