import { Stack } from "@/design-system";
import { useLoans } from "../../hooks/useLoans";
import { CloseButton } from "./CloseButton";
import { LoanItem } from "./LoanItem";
import { OpenLoanProvider } from "./OpenLoanContext";

// 2뎁스: 불러오는 중, 실패, 없음, 있음을 나눠요.
export function LoanList({ today }: { today: string }) {
  const { loans, isPending, isError } = useLoans(today);

  if (isPending) return <p>불러오는 중이에요.</p>;
  if (isError) return <p role="alert">대출 목록을 불러오지 못했어요.</p>;
  if (loans.length === 0) return <p>해당하는 대출이 없어요.</p>;

  return (
    <OpenLoanProvider>
      <Stack>
        <CloseButton />
        {loans.map((loan) => (
          <LoanItem key={loan.id} loan={loan} today={today} />
        ))}
      </Stack>
    </OpenLoanProvider>
  );
}
