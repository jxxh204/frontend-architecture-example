import { Badge, Button, Card, Stack, type BadgeTone } from "@/design-system";

type LoanCardProps = {
  title: string;
  tone: BadgeTone;
  statusLabel: string;
  detail: string;
  isOpen: boolean;
  onToggle: () => void;
};

// 3뎁스: 디자인 시스템 부품을 놓기만 해요. 대출 규칙도, 서버도, 상태도 몰라요.
export function LoanCard(props: LoanCardProps) {
  const { title, tone, statusLabel, detail, isOpen, onToggle } = props;
  return (
    <Card>
      <Stack direction="row">
        <strong>{title}</strong>
        <Badge tone={tone}>{statusLabel}</Badge>
        <Button aria-expanded={isOpen} aria-label={`${title} 자세히`} onClick={onToggle}>
          {isOpen ? "접기" : "자세히"}
        </Button>
      </Stack>
      {isOpen && <p>{detail}</p>}
    </Card>
  );
}
