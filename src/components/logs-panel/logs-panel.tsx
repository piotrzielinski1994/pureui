import { cva, type VariantProps } from "class-variance-authority";
import { Trash2 } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ScrollArea } from "@/components/scroll-area/scroll-area";
import type { LogLevel, LogLine } from "@/lib/logging/log-line";
import {
  filterLogLines,
  type HighlightSegment,
  highlightLogSearch,
} from "@/lib/logging/log-search";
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
const STICK_TO_BOTTOM_PX = 8;

const SEARCH_SEGMENT_CLASS: Record<HighlightSegment["kind"], string> = {
  key: KV_KEY_CLASS,
  value: KV_VALUE_CLASS,
  plain: "text-muted-foreground",
};

const logsSearchBoxVariants = cva(
  "w-full px-2 text-xs whitespace-pre overflow-hidden",
  {
    variants: {
      size: {
        default: "h-5 leading-5",
        touch: "min-h-11",
      },
    },
    defaultVariants: { size: "default" },
  },
);

const logsClearVariants = cva(
  "shrink-0 text-muted-foreground hover:text-foreground",
  {
    variants: {
      size: {
        default: "p-1",
        touch: "min-h-11 min-w-11",
      },
    },
    defaultVariants: { size: "default" },
  },
);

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
  query: string;
  setQuery: (query: string) => void;
  onClear?: () => void;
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
  kvFields?: readonly string[];
  onClear?: () => void;
  children: ReactNode;
};

function LogsPanel({ lines, kvFields, onClear, children }: LogsPanelProps) {
  const [query, setQuery] = useState("");
  const value = useMemo(
    () => ({
      lines,
      filtered: filterLogLines(lines, query, { kvFields }),
      query,
      setQuery,
      onClear,
    }),
    [lines, query, kvFields, onClear],
  );
  return (
    <LogsPanelContext.Provider value={value}>
      {children}
    </LogsPanelContext.Provider>
  );
}

function LogsPanelSearch({
  className,
  size,
  placeholder = "level:error ...",
  onChange,
  ...props
}: Omit<ComponentProps<"input">, "size"> &
  VariantProps<typeof logsSearchBoxVariants>) {
  const { query, setQuery } = useLogsPanel();
  const boxClass = logsSearchBoxVariants({ size });
  return (
    <div className={cn("relative w-52 bg-background", className)}>
      <div
        aria-hidden="true"
        className={cn(
          boxClass,
          "pointer-events-none absolute inset-0 flex items-center border border-transparent",
        )}
      >
        {highlightLogSearch(query).map((segment, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed split-order segments of one query
          <span key={index} className={SEARCH_SEGMENT_CLASS[segment.kind]}>
            {segment.text}
          </span>
        ))}
      </div>
      <input
        type="search"
        aria-label="Search logs"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        {...props}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          onChange?.(event);
        }}
        placeholder={placeholder}
        className={cn(
          boxClass,
          "relative border bg-transparent text-transparent caret-foreground placeholder:text-muted-foreground focus:outline-none [&::-webkit-search-cancel-button]:appearance-none",
        )}
      />
    </div>
  );
}

function LogsPanelList({
  className,
  onScrollCapture,
  ...props
}: ComponentProps<typeof ScrollArea>) {
  const { lines, filtered } = useLogsPanel();
  const endRef = useRef<HTMLDivElement>(null);
  const isPinnedRef = useRef(true);

  useEffect(() => {
    if (filtered.length === 0 || !isPinnedRef.current) {
      return;
    }
    endRef.current?.scrollIntoView({ block: "end" });
  }, [filtered.length]);

  return (
    <ScrollArea
      {...props}
      className={cn("min-h-0 flex-1", className)}
      onScrollCapture={(event) => {
        onScrollCapture?.(event);
        const viewport = event.target;
        if (!(viewport instanceof HTMLElement)) {
          return;
        }
        isPinnedRef.current =
          viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <
          STICK_TO_BOTTOM_PX;
      }}
    >
      {lines.length === 0 ? (
        <p className="p-3 text-muted-foreground">
          No application logs yet this session.
        </p>
      ) : filtered.length === 0 ? (
        <p className="p-3 text-muted-foreground">No matching log lines.</p>
      ) : (
        <>
          <ul aria-label="Application logs" className="p-2">
            {filtered.map((line, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: append-only log lines (no reorder)
              <LogLineRow key={index} line={line} />
            ))}
          </ul>
          <div ref={endRef} aria-hidden="true" />
        </>
      )}
    </ScrollArea>
  );
}

function LogsPanelClear({
  className,
  size,
  onClick,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof logsClearVariants>) {
  const { lines, onClear } = useLogsPanel();
  if (lines.length === 0 || !onClear) {
    return null;
  }
  return (
    <button
      type="button"
      aria-label="Clear logs"
      title="Clear"
      {...props}
      onClick={(event) => {
        onClick?.(event);
        onClear();
      }}
      className={cn(logsClearVariants({ size }), className)}
    >
      <Trash2 className="size-3.5" />
    </button>
  );
}

export { LogsPanel, LogsPanelClear, LogsPanelList, LogsPanelSearch };
