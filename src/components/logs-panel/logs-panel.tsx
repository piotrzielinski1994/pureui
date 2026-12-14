import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useMemo,
} from "react";
import { ScrollArea } from "@/components/scroll-area/scroll-area";
import type { LogLevel, LogLine } from "@/lib/logging/log-line";
import { cn } from "@/lib/utils";

const LEVEL_BADGE_CLASS: Record<LogLevel, string> = {
  error: "text-red-600 dark:text-red-400",
  warn: "text-amber-600 dark:text-amber-400",
  info: "text-blue-600 dark:text-blue-400",
  debug: "text-muted-foreground",
  trace: "text-muted-foreground",
};

const KV_KEY_CLASS = "text-orange-600 dark:text-orange-400";
const KV_VALUE_CLASS = "text-foreground";
const KV_TOKEN = /^([A-Za-z_]+)=(\S+)$/;

function LogLineRow({ line }: { line: LogLine }) {
  return (
    <li className="break-all py-0.5">
      {line.timestamp ? (
        <span className="text-muted-foreground">{line.timestamp} </span>
      ) : null}
      <span className={cn("uppercase", LEVEL_BADGE_CLASS[line.level])}>
        {line.level}
      </span>{" "}
      <span className="text-muted-foreground">
        {line.message.split(/(\s+)/).map((part, index) => {
          const kv = part.match(KV_TOKEN);
          if (!kv) {
            return part;
          }
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed split-order fragments of one message
            <span key={index}>
              <span className={KV_KEY_CLASS}>{kv[1]}=</span>
              <span className={KV_VALUE_CLASS}>{kv[2]}</span>
            </span>
          );
        })}
      </span>
    </li>
  );
}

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
          <LogLineRow key={index} line={line} />
        ))}
      </ul>
    </ScrollArea>
  );
}

export { LogsPanel, LogsPanelList };
