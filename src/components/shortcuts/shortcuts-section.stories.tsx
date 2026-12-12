import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ShortcutRow } from "@/components/shortcuts/shortcut-row";
import {
  type ShortcutGroup,
  ShortcutsSection,
} from "@/components/shortcuts/shortcuts-section";
import { findConflict, resolveShortcuts } from "@/lib/shortcuts/resolve";

const ACTIONS = [
  { id: "newRequest", name: "New request", defaultHotkey: "Mod+N" },
  { id: "save", name: "Save", defaultHotkey: "Mod+S" },
  { id: "palette", name: "Command palette", defaultHotkey: "Mod+K" },
  { id: "splitRight", name: "Split pane right", defaultHotkey: "Mod+\\" },
  { id: "closePane", name: "Close pane", defaultHotkey: "Mod+W" },
] as const;

type ActionId = (typeof ACTIONS)[number]["id"];

const GROUPS: ShortcutGroup<ActionId>[] = [
  { label: "General", actions: ACTIONS.slice(0, 3) },
  { label: "Panes", actions: ACTIONS.slice(3) },
];

function useShortcutState(initial: Partial<Record<ActionId, string[]>>) {
  const [overrides, setOverrides] =
    useState<Partial<Record<ActionId, string[]>>>(initial);
  const effective = resolveShortcuts(ACTIONS, overrides);
  const write = (id: ActionId, next: string[]) =>
    setOverrides((current) => ({ ...current, [id]: next }));
  const store = {
    add: (id: ActionId, hotkey: string) =>
      write(id, [...effective[id], hotkey]),
    remove: (id: ActionId, hotkey: string) =>
      write(
        id,
        effective[id].filter((binding) => binding !== hotkey),
      ),
    replace: (id: ActionId, oldHotkey: string, newHotkey: string) =>
      write(
        id,
        effective[id].map((binding) =>
          binding === oldHotkey ? newHotkey : binding,
        ),
      ),
    reset: (id: ActionId) =>
      setOverrides(({ [id]: _removed, ...rest }) => rest),
  };
  const conflict = (
    hotkey: string,
    forAction: ActionId,
    current: Record<ActionId, string[]>,
  ) => findConflict(ACTIONS, hotkey, forAction, current);
  return { overrides, effective, store, conflict };
}

function SectionDemo({ grouped }: { grouped: boolean }) {
  const { overrides, effective, store, conflict } = useShortcutState({
    save: ["Mod+S", "Mod+Shift+S"],
    closePane: [],
  });
  return (
    <ShortcutsSection
      className="w-[36rem]"
      actions={ACTIONS}
      effective={effective}
      overrides={overrides}
      store={store}
      findConflict={conflict}
      groups={grouped ? GROUPS : undefined}
      help="Click a binding to re-record it, × to remove it, Add for another one."
    />
  );
}

function RowDemo() {
  const { overrides, effective, store, conflict } = useShortcutState({});
  return (
    <div className="w-[36rem]">
      <ShortcutRow
        action={ACTIONS[0]}
        bindings={effective.newRequest}
        effective={effective}
        hasOverride={"newRequest" in overrides}
        store={store}
        findConflict={conflict}
        actionName={(id) =>
          ACTIONS.find((action) => action.id === id)?.name ?? id
        }
      />
    </div>
  );
}

const meta = {
  title: "Components/Shortcuts",
  component: SectionDemo,
  tags: ["autodocs"],
  args: {
    grouped: false,
  },
} satisfies Meta<typeof SectionDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Section: Story = {};

export const GroupedSection: Story = {
  args: { grouped: true },
};

export const Row: Story = {
  render: () => <RowDemo />,
};
