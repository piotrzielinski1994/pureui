import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useMemo,
} from "react";
import { ScrollArea } from "@/components/scroll-area/scroll-area";
import type { LogLine } from "@/lib/logging/log-line";
import { cn } from "@/lib/utils";

type LogsPanelContextValue = {
  lines: LogLine[];
  filtered: LogLine[];
};

const LogsPanelContext = createContext<LogsPanelContextValue | null>(null);

function useLogsPanel(): LogsPanelContextValue {
  const value = useContext(LogsPanelContext);
  if (!value) {
    throw new Error("LogsPanel parts must be rendered inside <LogsPanel>");
  }
  return value;
}

type LogsPanelProps = {
  lines: LogLine[];
  children: ReactNode;
};

function LogsPanel({ lines, children }: LogsPanelProps) {
  const value = useMemo(() => ({ lines, filtered: lines }), [lines]);
  return (
    <LogsPanelContext.Provider value={value}>
      {children}
    </LogsPanelContext.Provider>
  );
}

function LogsPanelList({
  className,
  ...props
}: ComponentProps<typeof ScrollArea>) {
  const { filtered } = useLogsPanel();
  return (
    <ScrollArea className={cn("min-h-0 flex-1", className)} {...props}>
      <ul aria-label="Application logs" className="p-2">
        {filtered.map((line, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: append-only log lines (no reorder)
          <li key={index} className="break-all py-0.5">
            {line.raw}
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}

export { LogsPanel, LogsPanelList };
