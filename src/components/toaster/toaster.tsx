import type { ComponentProps } from "react";
import { Toaster as Sonner } from "sonner";
import { useThemeOptional } from "@/components/theme/theme-context";

type ToasterProps = ComponentProps<typeof Sonner>;

const TOASTER_STYLE: Record<`--${string}`, string> = {
  "--normal-bg": "var(--popover)",
  "--normal-text": "var(--popover-foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "0",
};

export const TOASTER_OFFSET = {
  top: "calc(24px + env(safe-area-inset-top))",
  right: "calc(24px + env(safe-area-inset-right))",
  bottom: "calc(24px + env(safe-area-inset-bottom))",
  left: "calc(24px + env(safe-area-inset-left))",
};

export const TOASTER_MOBILE_OFFSET = {
  top: "calc(16px + env(safe-area-inset-top))",
  right: "calc(16px + env(safe-area-inset-right))",
  bottom: "calc(16px + env(safe-area-inset-bottom))",
  left: "calc(16px + env(safe-area-inset-left))",
};

function fallbackTheme(): ToasterProps["theme"] {
  return typeof window.matchMedia === "function" ? "system" : "light";
}

export function Toaster({ style, ...props }: ToasterProps) {
  const theme = useThemeOptional()?.effectiveMode ?? fallbackTheme();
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
