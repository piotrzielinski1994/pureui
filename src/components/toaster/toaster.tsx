import type { ComponentProps } from "react";
import { Toaster as Sonner } from "sonner";
import { useThemeOptional } from "@/components/theme/theme-context";

type ToasterProps = ComponentProps<typeof Sonner>;

const SONNER_OFFSET_PX = 24;
const SONNER_MOBILE_OFFSET_PX = 16;

const TOASTER_STYLE: Record<`--${string}`, string> = {
  "--normal-bg": "var(--popover)",
  "--normal-text": "var(--popover-foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "0",
};

function safeAreaOffset(px: number) {
  return {
    top: `calc(${px}px + env(safe-area-inset-top))`,
    right: `calc(${px}px + env(safe-area-inset-right))`,
    bottom: `calc(${px}px + env(safe-area-inset-bottom))`,
    left: `calc(${px}px + env(safe-area-inset-left))`,
  };
}

const TOASTER_OFFSET = safeAreaOffset(SONNER_OFFSET_PX);
const TOASTER_MOBILE_OFFSET = safeAreaOffset(SONNER_MOBILE_OFFSET_PX);

export function Toaster({ style, ...props }: ToasterProps) {
  const theme =
    useThemeOptional()?.effectiveMode ??
    (typeof window.matchMedia === "function" ? "system" : "light");
  return (
    <Sonner
      position="bottom-right"
      theme={theme}
      offset={TOASTER_OFFSET}
      mobileOffset={TOASTER_MOBILE_OFFSET}
      style={{ ...TOASTER_STYLE, ...style }}
      {...props}
    />
  );
}
