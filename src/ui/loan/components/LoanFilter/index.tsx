import { useLoanFilter } from "../../hooks/useLoanFilter";
import { FilterTabs } from "./components/FilterTabs";

const OPTIONS = [
  { value: "all", label: "전체" },
  { value: "borrowed", label: "대출 중" },
  { value: "overdue", label: "연체" },
  { value: "returned", label: "반납 완료" },
] as const;

// 2뎁스: 상태와 이벤트를 이어요.
export function LoanFilter() {
  const { filter, setFilter } = useLoanFilter();
  return <FilterTabs options={OPTIONS} selected={filter} onSelect={setFilter} />;
}
