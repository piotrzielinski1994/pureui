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

describe("LogsPanelList rows (F2 AC-002)", () => {
  // behavior: TC-003
  it("should colour the level badge, timestamp, message and key=value tokens if lines are parsed", () => {
    render(
      <LogsPanel
        lines={lines(
          "[2026-12-14][ERROR] playback: failed path=/a",
          "[2026-12-14][WARN] slow",
          "[2026-12-14][INFO] ready",
          "[2026-12-14][DEBUG] tick",
        )}
      >
        <LogsPanelList />
      </LogsPanel>,
    );

    const [errorRow, warnRow, infoRow, debugRow] = rows();
    const errorBadge = within(errorRow).getByText(/^error$/i);
    expect(errorBadge).toHaveClass(
      "uppercase",
      "text-red-600",
      "dark:text-red-400",
    );
    expect(within(warnRow).getByText(/^warn$/i)).toHaveClass(
      "uppercase",
      "text-amber-600",
      "dark:text-amber-400",
    );
    expect(within(infoRow).getByText(/^info$/i)).toHaveClass(
      "uppercase",
      "text-blue-600",
      "dark:text-blue-400",
    );
    expect(within(debugRow).getByText(/^debug$/i)).toHaveClass(
      "uppercase",
      "text-muted-foreground",
    );
    expect(within(errorRow).getByText("2026-12-14")).toHaveClass(
      "text-muted-foreground",
    );
    const message = within(errorRow).getByText(/playback: failed/);
    expect(message.closest(".text-muted-foreground")).not.toBeNull();
    expect(errorRow.contains(message.closest(".text-muted-foreground"))).toBe(
      true,
    );
    expect(within(errorRow).getByText("path=")).toHaveClass(
      "text-orange-600",
      "dark:text-orange-400",
    );
    expect(within(errorRow).getByText("/a")).toHaveClass("text-foreground");
  });

  // behavior: TC-004
  it("should show the raw text after an info badge and no timestamp if a line is unparseable", () => {
    render(
      <LogsPanel lines={lines("plain text")}>
        <LogsPanelList />
      </LogsPanel>,
    );

    const [row] = rows();
    expect(within(row).getByText(/^info$/i)).toHaveClass("uppercase");
    expect((row.textContent ?? "").replace(/\s+/g, " ").trim()).toMatch(
      /^info ?plain text$/i,
    );
  });
});

describe("LogsPanelSearch filter (F2 AC-003)", () => {
  const pathLines = lines(
    "[2026-12-14][INFO] open path=/a",
    "[2026-12-14][INFO] open path=/b",
  );

  // behavior: TC-005
  it("should filter by a kv field if the root lists it in kvFields", async () => {
    const user = userEvent.setup();
    render(
      <LogsPanel lines={pathLines} kvFields={["path"]}>
        <LogsPanelSearch />
        <LogsPanelList />
      </LogsPanel>,
    );

    await user.type(
      screen.getByRole("searchbox", { name: "Search logs" }),
      "path:/a",
    );

    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent("path=/a");
  });

  // behavior: TC-006
  it("should treat a field query as a bare term and match nothing if the root has no kvFields", async () => {
    const user = userEvent.setup();
    render(
      <LogsPanel lines={pathLines}>
        <LogsPanelSearch />
        <LogsPanelList />
      </LogsPanel>,
    );

    await user.type(
      screen.getByRole("searchbox", { name: "Search logs" }),
      "path:/a",
    );

    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText("No matching log lines.")).toBeInTheDocument();
  });
});

describe("LogsPanelSearch highlight (F2 AC-004)", () => {
  // behavior: TC-007
  it("should tint key, value and bare terms behind a transparent input if a query is typed", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <LogsPanel lines={[]}>
        <LogsPanelSearch />
      </LogsPanel>,
    );
    const input = screen.getByRole("searchbox", { name: "Search logs" });

    await user.type(input, "level:error foo");

    expect(screen.getByText("level:")).toHaveClass(
      "text-orange-600",
      "dark:text-orange-400",
    );
    expect(screen.getByText("error")).toHaveClass("text-foreground");
    expect(screen.getByText("foo")).toHaveClass("text-muted-foreground");
    expect(input).toHaveClass("text-transparent");
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(input).toHaveAttribute("autocorrect", "off");
    expect(input).toHaveAttribute("autocapitalize", "off");
    expect(input).toHaveAttribute("spellcheck", "false");
    expect(input).toHaveAttribute("placeholder", "level:error ...");

    rerender(
      <LogsPanel lines={[]}>
        <LogsPanelSearch placeholder="level:error path:/x ..." />
      </LogsPanel>,
    );

    expect(
      screen.getByRole("searchbox", { name: "Search logs" }),
    ).toHaveAttribute("placeholder", "level:error path:/x ...");
  });
});

describe("LogsPanelList empty states (F2 AC-005)", () => {
  // behavior: TC-008
  it("should show the no-logs message and no Clear button if there are no lines", () => {
    render(
      <LogsPanel lines={[]} onClear={() => {}}>
        <LogsPanelList />
        <LogsPanelClear />
      </LogsPanel>,
    );

    expect(
      screen.getByText("No application logs yet this session."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Clear logs" }),
    ).not.toBeInTheDocument();
  });
});

describe("LogsPanel query state (F2 AC-006)", () => {
  // behavior: TC-009
  it("should keep the query and the filter if search and list remount under the same root", async () => {
    const user = userEvent.setup();
    const logLines = lines(
      "[2026-12-14][WARN] slow",
      "[2026-12-14][INFO] ready",
    );
    const { rerender } = render(
      <LogsPanel lines={logLines}>
        <LogsPanelSearch />
        <LogsPanelList />
      </LogsPanel>,
    );

    await user.type(
      screen.getByRole("searchbox", { name: "Search logs" }),
      "level:warn",
    );
    rerender(<LogsPanel lines={logLines}>{null}</LogsPanel>);
    rerender(
      <LogsPanel lines={logLines}>
        <LogsPanelSearch />
        <LogsPanelList />
      </LogsPanel>,
    );

    expect(screen.getByRole("searchbox", { name: "Search logs" })).toHaveValue(
      "level:warn",
    );
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent("slow");
  });
});

describe("LogsPanelList auto-scroll (F2 AC-007)", () => {
  const base = lines("[2026-12-14][INFO] one", "[2026-12-14][INFO] two");
  const three = [...base, ...lines("[2026-12-14][INFO] three")];
  const four = [...three, ...lines("[2026-12-14][INFO] four")];

  // behavior: TC-010
  it("should scroll the last line into view on mount and on a new line if the viewport is at the bottom", () => {
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    const { rerender } = render(
      <LogsPanel lines={base}>
        <LogsPanelList />
      </LogsPanel>,
    );

    expect(scrollIntoView).toHaveBeenCalled();
    scrollIntoView.mockClear();

    rerender(
      <LogsPanel lines={three}>
        <LogsPanelList />
      </LogsPanel>,
    );

    expect(scrollIntoView).toHaveBeenCalled();
  });

  // behavior: TC-011
  it("should stop following new lines if the user scrolled up and resume if scrolled back to the bottom", () => {
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    const { container, rerender } = render(
      <LogsPanel lines={base}>
        <LogsPanelList />
      </LogsPanel>,
    );

    scrollTo(container, 100);
    scrollIntoView.mockClear();
    rerender(
      <LogsPanel lines={three}>
        <LogsPanelList />
      </LogsPanel>,
    );

    expect(scrollIntoView).not.toHaveBeenCalled();

    scrollTo(container, 795);
    rerender(
      <LogsPanel lines={four}>
        <LogsPanelList />
      </LogsPanel>,
    );

    expect(scrollIntoView).toHaveBeenCalled();
  });
});

describe("LogsPanelClear (F2 AC-008)", () => {
  // side-effect-contract: TC-012 - the injected onClear runs once per click.
  it("should call onClear once per click if there are lines", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    const { rerender } = render(
      <LogsPanel lines={lines("a", "b")} onClear={onClear}>
        <LogsPanelClear />
      </LogsPanel>,
    );

    await user.click(screen.getByRole("button", { name: "Clear logs" }));

    expect(onClear).toHaveBeenCalledTimes(1);

    rerender(
      <LogsPanel lines={lines("a", "b")}>
        <LogsPanelClear />
      </LogsPanel>,
    );

    expect(
      screen.queryByRole("button", { name: "Clear logs" }),
    ).not.toBeInTheDocument();
  });
});

describe("LogsPanel sizes (F2 AC-009)", () => {
  // behavior: TC-013
  it("should give a 44 px touch target and let the caller className win if size is touch", () => {
    const { container } = render(
      <LogsPanel lines={lines("a")} onClear={() => {}}>
        <LogsPanelSearch size="touch" className="w-full" />
        <LogsPanelClear size="touch" />
      </LogsPanel>,
    );

    expect(screen.getByRole("button", { name: "Clear logs" })).toHaveClass(
      "min-h-11",
      "min-w-11",
    );
    const searchChain: HTMLElement[] = [];
    let element: HTMLElement | null = screen.getByRole("searchbox", {
      name: "Search logs",
    });
    while (element && element !== container) {
      searchChain.push(element);
      element = element.parentElement;
    }
    const classes = searchChain.map((node) => [...node.classList]);
    expect(classes.some((list) => list.includes("min-h-11"))).toBe(true);
    expect(classes.some((list) => list.includes("w-full"))).toBe(true);
    expect(classes.some((list) => list.includes("w-52"))).toBe(false);
  });
});

describe("logs docs (F2 AC-012)", () => {
  // behavior: TC-017
  it("should name LogsPanel in CLAUDE.md and docs/design.md if the docs are read", () => {
    const claude = readFileSync(resolve(repoRoot, "CLAUDE.md"), "utf8");
    const design = readFileSync(resolve(repoRoot, "docs/design.md"), "utf8");

    expect(claude).toContain("LogsPanel");
    expect(design).toContain("LogsPanel");
  });
});

describe("LogsPanel parts keep their behaviour when the caller passes handlers", () => {
  // behavior: verifier edge case (caller props must not replace part behaviour)
  it("should still filter the list if the caller passes onChange to LogsPanelSearch", async () => {
    const onChange = vi.fn();
    render(
      <LogsPanel
        lines={lines(
          "[2026-12-14 10:00:01][INFO] alpha",
          "[2026-12-14 10:00:02][INFO] beta",
        )}
      >
        <LogsPanelSearch onChange={onChange} />
        <LogsPanelList />
      </LogsPanel>,
    );

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search logs" }),
      "beta",
    );

    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent("beta");
    expect(onChange).toHaveBeenCalled();
  });

  // behavior: verifier edge case
  it("should still call onClear if the caller passes onClick to LogsPanelClear", async () => {
    const onClear = vi.fn();
    const onClick = vi.fn();
    render(
      <LogsPanel
        lines={lines("[2026-12-14 10:00:01][INFO] alpha")}
        onClear={onClear}
      >
        <LogsPanelClear onClick={onClick} />
      </LogsPanel>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Clear logs" }));

    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  // behavior: verifier edge case (AC-002 one li per line)
  it("should render exactly one list item per visible line if lines are shown", () => {
    render(
      <LogsPanel
        lines={lines(
          "[2026-12-14 10:00:01][INFO] alpha",
          "[2026-12-14 10:00:02][INFO] beta",
        )}
      >
        <LogsPanelList />
      </LogsPanel>,
    );

    expect(
      within(
        screen.getByRole("list", { name: "Application logs" }),
      ).getAllByRole("listitem", { hidden: true }),
    ).toHaveLength(2);
  });
});
