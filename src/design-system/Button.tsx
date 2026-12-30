import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "default";
};

export function Button({ variant = "default", ...props }: ButtonProps) {
  return (
    <button type="button" className="ds-button" data-variant={variant} {...props} />
  );
}
