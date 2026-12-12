import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import {
  Pane,
  PaneLayoutView,
  PaneSplit,
  useIsPaneDimmed,
  usePane,
} from "@/components/panes/panes";
import type { PaneLayout } from "@/lib/workspace/panes";

const meta = {
  title: "Components/Panes",
  component: PaneSplit,
  tags: ["autodocs"],
  args: {
    first: <div className="p-3 text-sm">First</div>,
    second: <div className="p-3 text-sm">Second</div>,
    orientation: "horizontal",
    ratio: 0.5,
    onRatioCommit: fn(),
  },
  argTypes: {
    orientation: {
      control: "select",
      options: ["horizontal", "vertical"],
    },
    ratio: { control: { type: "range", min: 0.15, max: 0.85, step: 0.05 } },
    first: { control: false },
    second: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="h-96 w-[48rem] border">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PaneSplit>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Split: Story = {};

export const VerticalSplit: Story = {
  args: { orientation: "vertical", ratio: 0.3 },
};

const LAYOUT: PaneLayout = {
  kind: "split",
  id: "root",
  orientation: "horizontal",
  ratio: 0.4,
  first: { kind: "pane", paneId: "main" },
  second: {
    kind: "split",
    id: "right",
    orientation: "vertical",
    ratio: 0.5,
    first: { kind: "pane", paneId: "top" },
    second: { kind: "pane", paneId: "bottom" },
  },
};

function PaneBody() {
  const pane = usePane();
  const isDimmed = useIsPaneDimmed();
  return (
    <div className="flex h-full flex-col gap-2 p-3 text-sm">
      <span
        className={
          isDimmed
            ? "w-fit border-b-2 border-transparent"
            : "w-fit border-b-2 border-primary"
        }
      >
        {pane?.paneId}
      </span>
      <span className="text-muted-foreground">
        {pane?.isFocused ? "Focused" : "Click to focus"}
      </span>
    </div>
  );
}

function LayoutDemo({
  onRatioCommit,
}: {
  onRatioCommit?: (splitId: string, ratio: number) => void;
}) {
  const [focusedPaneId, setFocusedPaneId] = useState("main");
  return (
    <PaneLayoutView
      layout={LAYOUT}
      onRatioCommit={onRatioCommit}
      renderPane={(paneId) => (
        <Pane
          paneId={paneId}
          isFocused={paneId === focusedPaneId}
          paneCount={3}
          onActivate={setFocusedPaneId}
          className="data-[focused]:bg-accent/40"
        >
          <PaneBody />
        </Pane>
      )}
    />
  );
}

export const Layout: Story = {
  render: (args) => (
    <LayoutDemo
      onRatioCommit={(_splitId, ratio) => args.onRatioCommit?.(ratio)}
    />
  ),
};
