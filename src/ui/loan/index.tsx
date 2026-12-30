import { Stack } from "@/design-system";
import { LoanFilter } from "./components/LoanFilter";
import { LoanList } from "./components/LoanList";

// 1뎁스: 화면에 무엇이 있는지만 보여요. 화면과 코드가 위에서 아래로 똑같이 읽혀요.
export function LoanPage({ today }: { today: string }) {
  return (
    <main className="loan-page">
      <h1>동네 도서관 대출 현황</h1>
      <Stack>
        <LoanFilter />
        <LoanList today={today} />
      </Stack>
    </main>
  );
}
