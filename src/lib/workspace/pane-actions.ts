import { focusPaneElement } from "@/lib/workspace/pane-focus";
import type { PaneDirection, SplitOrientation } from "@/lib/workspace/panes";

export type PaneActionId =
  | "split-pane-right"
  | "split-pane-down"
  | "focus-pane-left"
  | "focus-pane-right"
  | "focus-pane-up"
  | "focus-pane-down"
  | "close-pane";

export type PaneShortcutAction = {
  id: PaneActionId;
  name: string;
  description: string;
  defaultHotkey: string;
  scope: "global";
};

// The pane shortcuts every app registers (spread into its SHORTCUT_ACTIONS), so ids, names and
// default bindings stay identical across the pure* apps.
export const PANE_SHORTCUT_ACTIONS: readonly PaneShortcutAction[] = [
  {
    id: "split-pane-right",
    name: "Split pane right",
    description: "Move the active tab into a new pane to the right.",
    defaultHotkey: "Mod+Alt+\\",
    scope: "global",
  },
  {
    id: "split-pane-down",
    name: "Split pane down",
    description: "Move the active tab into a new pane below.",
    defaultHotkey: "Mod+Alt+Shift+\\",
    scope: "global",
  },
  {
    id: "focus-pane-left",
    name: "Focus pane left",
    description: "Move focus to the pane on the left.",
    defaultHotkey: "Mod+Alt+ArrowLeft",
    scope: "global",
  },
  {
    id: "focus-pane-right",
    name: "Focus pane right",
    description: "Move focus to the pane on the right.",
    defaultHotkey: "Mod+Alt+ArrowRight",
    scope: "global",
  },
  {
    id: "focus-pane-up",
    name: "Focus pane up",
    description: "Move focus to the pane above.",
    defaultHotkey: "Mod+Alt+ArrowUp",
    scope: "global",
  },
  {
    id: "focus-pane-down",
    name: "Focus pane down",
    description: "Move focus to the pane below.",
    defaultHotkey: "Mod+Alt+ArrowDown",
    scope: "global",
  },
  {
    id: "close-pane",
    name: "Close pane",
    description: "Close the focused pane with its tabs.",
    defaultHotkey: "Mod+Alt+Shift+W",
    scope: "global",
  },
];

export const PANE_ACTION_IDS: readonly PaneActionId[] =
  PANE_SHORTCUT_ACTIONS.map((action) => action.id);

export function isPaneActionId(id: string): id is PaneActionId {
  return (PANE_ACTION_IDS as readonly string[]).includes(id);
}

// What an app exposes for the pane actions; each returns the pane that holds the focus afterwards
// (null = nothing changed).
export type PaneActionApi = {
  split: (orientation: SplitOrientation) => string;
  close: () => string | null;
  focus: (direction: PaneDirection) => string | null;
};

const DIRECTIONS: Partial<Record<PaneActionId, PaneDirection>> = {
  "focus-pane-left": "left",
  "focus-pane-right": "right",
  "focus-pane-up": "up",
  "focus-pane-down": "down",
};

// One entry point for the pane shortcuts and palette commands: runs the action, then moves DOM focus
// into the pane that holds the focus afterwards.
export function runPaneAction(action: PaneActionId, api: PaneActionApi): void {
  const target =
    action === "split-pane-right"
      ? api.split("horizontal")
      : action === "split-pane-down"
        ? api.split("vertical")
        : action === "close-pane"
          ? api.close()
          : api.focus(DIRECTIONS[action] ?? "left");
  if (target !== null) {
    focusPaneElement(target);
  }
}
