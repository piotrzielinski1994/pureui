import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { type ThemeMode, ThemeProvider, Toaster } from "@/index";

type Colors = { light: Record<string, string>; dark: Record<string, string> };

const COLORS: Colors = { light: {}, dark: {} };

function stubMatchMedia(prefersDark: boolean) {
  let dark = prefersDark;
  const listeners = new Set<(event: { matches: boolean }) => void>();
  window.matchMedia = ((query: string) => {
    const isDarkQuery = query.includes("prefers-color-scheme: dark");
    return {
      get matches() {
        return isDarkQuery ? dark : false;
      },
      media: query,
      onchange: null,
      addEventListener: (
        _type: string,
        listener: (event: { matches: boolean }) => void,
      ) => {
        if (isDarkQuery) {
          listeners.add(listener);
        }
      },
      removeEventListener: (
        _type: string,
        listener: (event: { matches: boolean }) => void,
      ) => {
        listeners.delete(listener);
      },
      addListener: (listener: (event: { matches: boolean }) => void) => {
        if (isDarkQuery) {
          listeners.add(listener);
        }
      },
      removeListener: (listener: (event: { matches: boolean }) => void) => {
        listeners.delete(listener);
      },
      dispatchEvent: () => true,
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
  return {
    setPrefersDark(value: boolean) {
      dark = value;
      for (const listener of listeners) {
        listener({ matches: value });
      }
    },
  };
}

function withTheme(mode: ThemeMode, children: ReactNode) {
  return (
    <ThemeProvider
      mode={mode}
      colors={COLORS}
      setMode={() => {}}
      setColors={() => {}}
      computeEffectiveColors={(colors: Colors) => colors}
      applyVars={() => {}}
    >
      {children}
    </ThemeProvider>
  );
}

function toasterElement(): HTMLElement {
  const element = document.querySelector<HTMLElement>("[data-sonner-toaster]");
  if (!element) {
    throw new Error("no sonner toaster list rendered");
  }
  return element;
}

async function showToast(text: string) {
  act(() => {
    toast(text);
  });
  await screen.findByText(text);
}

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
  vi.useRealTimers();
  document.documentElement.classList.remove("dark");
  // @ts-expect-error - drop the stub so the next test starts clean.
  window.matchMedia = undefined;
});

describe("Toaster defaults (F1 AC-001)", () => {
  // behavior: TC-001
  it("should show a toast bottom-right and dismiss it after 4000 ms if rendered with no props", () => {
    vi.useFakeTimers();
    render(<Toaster />);

    act(() => {
      toast("Hello");
    });
    act(() => {
      vi.advanceTimersByTime(3999);
    });

    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(toasterElement()).toHaveAttribute("data-y-position", "bottom");
    expect(toasterElement()).toHaveAttribute("data-x-position", "right");

    act(() => {
      vi.advanceTimersByTime(201);
    });

    expect(screen.queryByText("Hello")).not.toBeInTheDocument();
  });
});

describe("Toaster look (F1 AC-002)", () => {
  // behavior: TC-002
  it("should render square toasts coloured by the theme tokens if a toast is shown", async () => {
    render(<Toaster />);

    await showToast("Square");

    const toastElement = screen
      .getByText("Square")
      .closest<HTMLElement>("[data-sonner-toast]");
    expect(toastElement?.className ?? "").not.toMatch(/rounded/);
    const style = toasterElement().style;
    expect(style.getPropertyValue("--border-radius").trim()).toMatch(
      /^0(px|rem)?$/,
    );
    expect(normalize(style.getPropertyValue("--normal-bg"))).toBe(
      "var(--popover)",
    );
    expect(normalize(style.getPropertyValue("--normal-text"))).toBe(
      "var(--popover-foreground)",
    );
    expect(normalize(style.getPropertyValue("--normal-border"))).toBe(
      "var(--border)",
    );
  });
});

describe("Toaster theme (F1 AC-003)", () => {
  // behavior: TC-003
  it("should render the dark theme if the app mode is dark while the OS prefers light", async () => {
    stubMatchMedia(false);
    render(withTheme("dark", <Toaster />));

    await showToast("Dark");

    expect(toasterElement()).toHaveAttribute("data-sonner-theme", "dark");
  });

  // behavior: TC-004
  it("should follow the OS preference live if the app mode is system", async () => {
    const media = stubMatchMedia(true);
    render(withTheme("system", <Toaster />));

    await showToast("System");
    expect(toasterElement()).toHaveAttribute("data-sonner-theme", "dark");

    act(() => {
      media.setPrefersDark(false);
    });

    await waitFor(() => {
      expect(toasterElement()).toHaveAttribute("data-sonner-theme", "light");
    });
  });

  // behavior: TC-005
  it("should render and fall back to the system theme if no ThemeProvider is mounted", async () => {
    stubMatchMedia(true);
    render(<Toaster />);

    await showToast("No provider");

    expect(toasterElement()).toHaveAttribute("data-sonner-theme", "dark");
  });
});

describe("Toaster offsets (F1 AC-004)", () => {
  // behavior: TC-006
  it("should add the safe-area inset to the sonner default offsets if rendered with no props", async () => {
    render(<Toaster />);

    await showToast("Offset");

    const style = toasterElement().style;
    expect(normalize(style.getPropertyValue("--offset-bottom"))).toBe(
      "calc(24px + env(safe-area-inset-bottom))",
    );
    expect(normalize(style.getPropertyValue("--offset-right"))).toBe(
      "calc(24px + env(safe-area-inset-right))",
    );
    expect(normalize(style.getPropertyValue("--mobile-offset-bottom"))).toBe(
      "calc(16px + env(safe-area-inset-bottom))",
    );
    expect(normalize(style.getPropertyValue("--mobile-offset-right"))).toBe(
      "calc(16px + env(safe-area-inset-right))",
    );
  });
});
