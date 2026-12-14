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

function fallbackTheme(): ToasterProps["theme"] {
  return typeof window.matchMedia === "function" ? "system" : "light";
}

export function Toaster({ style, ...props }: ToasterProps) {
  const theme = useThemeOptional()?.effectiveMode ?? fallbackTheme();
  return (
    <Sonner
      position="bottom-right"
      theme={theme}
      style={{ ...TOASTER_STYLE, ...style }}
      {...props}
    />
  );
}
