import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { Button } from "@/components/button/button";
import {
  CommandPalette,
  type CommandPaletteProps,
  type PaletteCommand,
} from "@/components/command-palette/command-palette";

const run = fn();

const COMMANDS: PaletteCommand[] = [
  {
    key: "new-request",
    name: "New request",
    run,
    binding: "Mod+N",
    group: "Requests",
  },
  {
    key: "duplicate",
    name: "Duplicate request",
    run,
    binding: "Mod+D",
    group: "Requests",
  },
  {
    key: "split-right",
    name: "Split pane right",
    run,
    binding: "Mod+\\",
    group: "Panes",
  },
  { key: "close-pane", name: "Close pane", run, group: "Panes" },
  {
    key: "toggle-theme",
    name: "Toggle theme",
    run,
    keywords: ["dark", "light"],
    group: "View",
  },
];

function PaletteDemo(
  props: Omit<CommandPaletteProps, "open" | "onOpenChange">,
) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open command palette
      </Button>
      <CommandPalette {...props} open={open} onOpenChange={setOpen} />
    </>
  );
}

const meta = {
  title: "Components/CommandPalette",
  component: PaletteDemo,
  tags: ["autodocs"],
  args: {
    commands: COMMANDS,
    loop: true,
  },
} satisfies Meta<typeof PaletteDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Grouped: Story = {
  args: { groups: ["Requests", "Panes", "View"] },
};

export const CustomLabels: Story = {
  args: {
    placeholder: "Jump to…",
    emptyMessage: "Nothing here",
  },
};
