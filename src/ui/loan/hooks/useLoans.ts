import { useQuery } from "@tanstack/react-query";
import { getLoans } from "@/api/loan";
import { filterLoans } from "@/domain/loan";
import { useLoanFilter } from "./useLoanFilter";

// API, 도메인 규칙, 화면 상태가 만나는 유일한 자리예요.
export function useLoans(today: string) {
  const { filter } = useLoanFilter();
  const { data = [], isPending, isError } = useQuery({
    queryKey: ["loans"],
    queryFn: getLoans,
  });

  return { loans: filterLoans(data, filter, today), isPending, isError };
}
