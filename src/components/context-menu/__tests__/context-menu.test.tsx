import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/context-menu/context-menu";

// Radix ContextMenu opens on a `contextmenu` (right-click) event, not
// `defaultOpen` under jsdom - so each render fires that event on the trigger.

function openMenu(ui: React.ReactElement) {
  const utils = render(ui);
  fireEvent.contextMenu(screen.getByTestId("cm-trigger"), {
    clientX: 10,
    clientY: 10,
  });
  return utils;
}

describe("ContextMenu destructive token (AC-005 / TC-007)", () => {
  // behavior: a destructive item uses the theme destructive TOKEN, not raw red.
  it("should style a variant='destructive' item with the destructive token, not text-red-600", () => {
    openMenu(
      <ContextMenu>
        <ContextMenuTrigger data-testid="cm-trigger">
          right-click
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem variant="destructive">Delete</ContextMenuItem>
          <ContextMenuSeparator />
        </ContextMenuContent>
      </ContextMenu>,
    );

    const item = document.querySelector('[data-slot="context-menu-item"]');
    expect(item).not.toBeNull();
    expect(item?.getAttribute("data-variant")).toBe("destructive");

    const cls = item?.getAttribute("class") ?? "";
    expect(cls).toContain("data-[variant=destructive]:text-destructive");
    expect(cls).toContain("data-[variant=destructive]:focus:bg-destructive/10");
    expect(cls).not.toContain("text-red-600");
    expect(cls).not.toContain("text-red-400");
  });
});
