import type { ReactNode } from "react";

type StackProps = { direction?: "row" | "column"; children: ReactNode };

export function Stack({ direction = "column", children }: StackProps) {
  return (
    <div className="ds-stack" data-direction={direction}>
      {children}
    </div>
  );
}
