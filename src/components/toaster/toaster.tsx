import type { ComponentProps } from "react";
import { Toaster as Sonner } from "sonner";

type ToasterProps = ComponentProps<typeof Sonner>;

const TOASTER_STYLE: Record<`--${string}`, string> = {
  "--normal-bg": "var(--popover)",
  "--normal-text": "var(--popover-foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "0",
};

export function Toaster({ style, ...props }: ToasterProps) {
  return (
    <Sonner
      position="bottom-right"
      style={{ ...TOASTER_STYLE, ...style }}
      {...props}
    />
  );
}
