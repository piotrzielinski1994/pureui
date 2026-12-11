import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PANE_ACTION_IDS,
  PANE_SHORTCUT_ACTIONS,
  type PaneActionApi,
  runPaneAction,
} from "@/lib/workspace/pane-actions";

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

function mountPane(id: string): HTMLElement {
  const pane = document.createElement("section");
  pane.dataset.paneId = id;
  pane.tabIndex = -1;
  document.body.appendChild(pane);
  return pane;
}

function api(target: string | null): PaneActionApi & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    split: (orientation) => {
      calls.push(`split:${orientation}`);
      return target ?? "";
    },
    close: () => {
      calls.push("close");
      return target;
    },
    focus: (direction) => {
      calls.push(`focus:${direction}`);
      return target;
    },
  };
}

describe("pane actions", () => {
  it("should register one global shortcut per pane action", () => {
    expect(PANE_SHORTCUT_ACTIONS.map((action) => action.id)).toEqual(
      PANE_ACTION_IDS,
    );
    expect(
      new Set(PANE_SHORTCUT_ACTIONS.map((a) => a.defaultHotkey)).size,
    ).toBe(PANE_ACTION_IDS.length);
    expect(PANE_SHORTCUT_ACTIONS.every((a) => a.scope === "global")).toBe(true);
  });

  it("should map each action onto the app api", () => {
    const fake = api("p");
    for (const id of PANE_ACTION_IDS) {
      runPaneAction(id, fake);
    }
    expect(fake.calls).toEqual([
      "split:horizontal",
      "split:vertical",
      "focus:left",
      "focus:right",
      "focus:up",
      "focus:down",
      "close",
    ]);
  });

  it("should move DOM focus into the pane holding the focus, latest request winning", () => {
    vi.useFakeTimers();
    const left = mountPane("left");
    const right = mountPane("right");
    runPaneAction("focus-pane-left", api("left"));
    runPaneAction("focus-pane-right", api("right"));
    vi.runAllTimers();
    expect(document.activeElement).toBe(right);
    expect(document.activeElement).not.toBe(left);
  });

  it("should not move focus when the action changed nothing", () => {
    vi.useFakeTimers();
    mountPane("left");
    runPaneAction("focus-pane-left", api(null));
    vi.runAllTimers();
    expect(document.activeElement).toBe(document.body);
  });
});
