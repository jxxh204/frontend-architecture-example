import type { ReactNode } from "react";

// "연체"가 아니라 "danger"예요. 디자인 시스템은 연체가 무엇인지 몰라요.
export type BadgeTone = "neutral" | "danger" | "success";

export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span className="ds-badge" data-tone={tone}>
      {children}
    </span>
  );
}
