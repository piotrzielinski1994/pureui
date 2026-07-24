import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/context-menu/context-menu";

// R16 AC-005 / TC-007 + TC-008 + TC-009. Radix ContextMenu opens on a
// `contextmenu` (right-click) event, not `defaultOpen` under jsdom - so each
// render fires that event on the trigger, then asserts the mounted content /
// item class list (observable render output). TC-009 asserts the module's
// import specifiers straight off disk.

const moduleSource = (): string =>
  readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), "../context-menu.tsx"),
    "utf8",
  );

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

describe("ContextMenu superset - width, touch, no-rounded (AC-005 / TC-008)", () => {
  // behavior: content is min-w-[10rem] (not [8rem]) and carries no rounded-* class.
  it("should give the content min-w-[10rem] and no rounded-* class", () => {
    openMenu(
      <ContextMenu>
        <ContextMenuTrigger data-testid="cm-trigger">
          right-click
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Item</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    );

    const content = document.querySelector(
      '[data-slot="context-menu-content"]',
    );
    expect(content).not.toBeNull();

    const cls = content?.getAttribute("class") ?? "";
    expect(cls).toContain("min-w-[10rem]");
    expect(cls).not.toContain("min-w-[8rem]");
    expect(cls).not.toMatch(/\brounded-/);
  });

  // behavior: an item keeps the touch affordance (min-h-9 + md:min-h-0) and no rounded-*.
  it("should give an item min-h-9 + md:min-h-0 and no rounded-* class", () => {
    openMenu(
      <ContextMenu>
        <ContextMenuTrigger data-testid="cm-trigger">
          right-click
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Item</ContextMenuItem>
          <ContextMenuSeparator />
        </ContextMenuContent>
      </ContextMenu>,
    );

    const item = document.querySelector('[data-slot="context-menu-item"]');
    expect(item).not.toBeNull();

    const cls = item?.getAttribute("class") ?? "";
    expect(cls).toContain("min-h-9");
    expect(cls).toContain("md:min-h-0");
    expect(cls).not.toMatch(/\brounded-/);
  });
});

describe("ContextMenu unified radix-ui import (AC-002 + AC-005 / TC-009)", () => {
  // side-effect-contract: the module imports the primitive from the unified
  // `radix-ui` namespace and never from the split `@radix-ui/react-context-menu`.
  it("should import ContextMenu as ContextMenuPrimitive from radix-ui and not @radix-ui/react-context-menu", () => {
    const source = moduleSource();

    expect(source).toMatch(
      /import\s*\{[^}]*ContextMenu\s+as\s+ContextMenuPrimitive[^}]*\}\s*from\s*["']radix-ui["']/,
    );
    expect(source).not.toContain("@radix-ui/react-context-menu");
  });
});
