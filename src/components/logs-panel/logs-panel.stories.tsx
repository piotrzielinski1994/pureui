import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  LogsPanel,
  LogsPanelClear,
  LogsPanelList,
  LogsPanelSearch,
} from "@/components/logs-panel/logs-panel";
import { parseLogLine } from "@/lib/logging/log-line";

const SAMPLE = [
  "[2026-12-14 10:00:01][INFO] app: started version=0.22.0",
  "[2026-12-14 10:00:02][DEBUG] settings: loaded path=/tmp/settings.json",
  "[2026-12-14 10:00:03][WARN] update: slow response ms=1200",
  "[2026-12-14 10:00:04][ERROR] playback: failed path=/tmp/x.mkv code=2",
  "plain unparseable line",
].map((raw) => parseLogLine(raw));

function Workshop({ size }: { size: "default" | "touch" }) {
  const [lines, setLines] = useState(SAMPLE);
  return (
    <section className="flex h-80 w-[36rem] flex-col border bg-muted/30 font-mono text-xs">
      <LogsPanel
        lines={lines}
        kvFields={["path"]}
        onClear={() => setLines([])}
      >
        <div className="flex shrink-0 items-center gap-2 border-b px-2 py-1">
          <LogsPanelSearch size={size} placeholder="level:error path:/x ..." />
          <div className="ml-auto" />
          <LogsPanelClear size={size} />
        </div>
        <LogsPanelList />
      </LogsPanel>
    </section>
  );
}

const meta = {
  title: "Components/LogsPanel",
  component: Workshop,
  tags: ["autodocs"],
  argTypes: {
    size: { control: "select", options: ["default", "touch"] },
  },
  args: { size: "default" },
} satisfies Meta<typeof Workshop>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Touch: Story = { args: { size: "touch" } };
