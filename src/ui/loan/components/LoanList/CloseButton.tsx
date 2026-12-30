import { Button } from "@/design-system";
import { useOpenLoan } from "./OpenLoanContext";

export function CloseButton() {
  const { openId, setOpenId } = useOpenLoan();
  return (
    <Button disabled={openId === null} onClick={() => setOpenId(null)}>
      펼친 카드 접기
    </Button>
  );
}
