import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it, vi } from "vitest";

import {
  openContextMenuOnKey,
  TreeDndProvider,
  type TreeDndState,
  TreeNavProvider,
  type TreeNavState,
  useTreeDnd,
  useTreeNav,
} from "@/index";

function renderRow(bindings: string[]) {
  const onContextMenu = vi.fn();
  const onOpen = vi.fn();
  const results: boolean[] = [];
  render(
    <button
      type="button"
      data-testid="row"
      onContextMenu={(event) =>
        onContextMenu({ x: event.clientX, y: event.clientY })
      }
      onKeyDown={(event) =>
        results.push(openContextMenuOnKey(event, bindings, onOpen))
      }
    >
      row
    </button>,
  );
  const row = screen.getByTestId("row");
  vi.spyOn(row, "getBoundingClientRect").mockReturnValue({
    left: 10,
    top: 20,
    width: 100,
    height: 40,
    right: 110,
    bottom: 60,
    x: 10,
    y: 20,
    toJSON: () => ({}),
  });
  return { row, onContextMenu, onOpen, results };
}

describe("openContextMenuOnKey (R1 AC-008)", () => {
  // behavior: TC-016
  it("should dispatch one contextmenu event at the row centre and call onOpen once if a binding matches", () => {
    const { row, onContextMenu, onOpen, results } = renderRow(["Shift+F10"]);

    const notPrevented = fireEvent.keyDown(row, {
      key: "F10",
      code: "F10",
      shiftKey: true,
    });

    expect(results).toEqual([true]);
    expect(notPrevented).toBe(false);
    expect(onContextMenu).toHaveBeenCalledTimes(1);
    expect(onContextMenu).toHaveBeenCalledWith({ x: 60, y: 40 });
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  // behavior: TC-016
  it("should open the menu on the ContextMenu key even if the binding list is empty", () => {
    const { row, onContextMenu, onOpen, results } = renderRow([]);

    const notPrevented = fireEvent.keyDown(row, {
      key: "ContextMenu",
      code: "ContextMenu",
    });

    expect(results).toEqual([true]);
    expect(notPrevented).toBe(false);
    expect(onContextMenu).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  // behavior: TC-016
  it("should return false with no event and no onOpen if the key matches no binding", () => {
    const { row, onContextMenu, onOpen, results } = renderRow(["Shift+F10"]);

    const notPrevented = fireEvent.keyDown(row, { key: "a", code: "KeyA" });

    expect(results).toEqual([false]);
    expect(notPrevented).toBe(true);
    expect(onContextMenu).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });
});

describe("tree contexts (R1 AC-008)", () => {
  // behavior: TC-017
  it("should return the default state if no provider is mounted", () => {
    const dnd = renderHook(() => useTreeDnd()).result.current;
    const nav = renderHook(() => useTreeNav()).result.current;

    expect(dnd).toEqual({ activeId: null, indicator: null });
    expect(nav.rovingId).toBeNull();
    expect(nav.contextMenuBindings).toEqual(["Shift+F10"]);
    expect(() => nav.registerRow("x", null)).not.toThrow();
    expect(() =>
      nav.handleKeyDown("x", {} as React.KeyboardEvent),
    ).not.toThrow();
  });

  // behavior: TC-017
  it("should return the provided value if a provider is mounted", () => {
    const dndValue: TreeDndState = {
      activeId: "a",
      indicator: { overId: "b", position: "inside" },
    };
    const navValue: TreeNavState = {
      rovingId: "r",
      contextMenuBindings: ["Control+M"],
      registerRow: () => {},
      handleKeyDown: () => {},
    };

    const dnd = renderHook(() => useTreeDnd(), {
      wrapper: ({ children }) => (
        <TreeDndProvider value={dndValue}>{children}</TreeDndProvider>
      ),
    }).result.current;
    const nav = renderHook(() => useTreeNav(), {
      wrapper: ({ children }) => (
        <TreeNavProvider value={navValue}>{children}</TreeNavProvider>
      ),
    }).result.current;

    expect(dnd).toEqual(dndValue);
    expect(nav).toBe(navValue);
  });
});
