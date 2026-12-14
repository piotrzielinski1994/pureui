import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  LogsPanel,
  LogsPanelClear,
  LogsPanelList,
  LogsPanelSearch,
  parseLogLine,
} from "@/index";

const repoRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

function lines(...raws: string[]) {
  return raws.map((raw) => parseLogLine(raw));
}

function rows() {
  return within(
    screen.getByRole("list", { name: "Application logs" }),
  ).queryAllByRole("listitem");
}

// The list's scroll viewport is the ul or one of its ancestors; stub them all.
function scrollChain(container: HTMLElement): HTMLElement[] {
  const chain: HTMLElement[] = [];
  let element: HTMLElement | null = screen.getByRole("list", {
    name: "Application logs",
  });
  while (element && element !== container) {
    chain.push(element);
    element = element.parentElement;
  }
  return chain;
}

function scrollTo(container: HTMLElement, scrollTop: number) {
  for (const element of scrollChain(container)) {
    Object.defineProperty(element, "scrollHeight", {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(element, "clientHeight", {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(element, "scrollTop", {
      configurable: true,
      writable: true,
      value: scrollTop,
    });
    fireEvent.scroll(element);
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LogsPanel root (F2 AC-001)", () => {
  // behavior: TC-001
  it("should list every line in input order if LogsPanelList renders inside LogsPanel", () => {
    render(
      <LogsPanel
        lines={lines(
          "[2026-12-14 10:00:01][INFO] first",
          "[2026-12-14 10:00:02][INFO] second",
          "[2026-12-14 10:00:03][INFO] third",
        )}
      >
        <LogsPanelList />
      </LogsPanel>,
    );

    const items = rows();
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("first");
    expect(items[1]).toHaveTextContent("second");
    expect(items[2]).toHaveTextContent("third");
  });

  // behavior: AC-001 (the root renders no element of its own)
  it("should render only its children if LogsPanel wraps them", () => {
    const { container } = render(
      <LogsPanel lines={[]}>
        <span data-testid="child" />
      </LogsPanel>,
    );

    expect(container.childElementCount).toBe(1);
    expect(container.firstElementChild).toBe(screen.getByTestId("child"));
  });

  // behavior: TC-002
  it("should throw the root guard message if a part renders outside LogsPanel", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<LogsPanelList />)).toThrow(
      "LogsPanel parts must be rendered inside <LogsPanel>",
    );
  });
});

