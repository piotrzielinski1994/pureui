import { ChevronDown, ChevronUp, X } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { cn } from "@/lib/utils";

type FindBarProps = Omit<ComponentProps<"div">, "onSubmit"> & {
  query: string;
  onQueryChange: (query: string) => void;
  activeIndex: number;
  total: number;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
  onSubmit?: (backwards: boolean) => void;
};

type FindBarContextValue = Pick<
  FindBarProps,
  | "query"
  | "onQueryChange"
  | "activeIndex"
  | "total"
  | "onNext"
  | "onPrev"
  | "onClose"
  | "onSubmit"
>;

const FindBarContext = createContext<FindBarContextValue | null>(null);

function useFindBar(): FindBarContextValue {
  const value = useContext(FindBarContext);
  if (!value) {
    throw new Error("FindBar parts must be rendered inside <FindBar>");
  }
  return value;
}

const FIND_BAR_BUTTON_CLASS =
  "flex size-6 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40";

function FindBar({
  query,
  onQueryChange,
  activeIndex,
  total,
  onNext,
  onPrev,
  onClose,
  onSubmit,
  className,
  ...props
}: FindBarProps) {
  return (
    <FindBarContext.Provider
      value={{
        query,
        onQueryChange,
        activeIndex,
        total,
        onNext,
        onPrev,
        onClose,
        onSubmit,
      }}
    >
      <div
        {...props}
        className={cn(
          "flex items-center gap-1 border-b border-b-border bg-background px-2 py-1 text-xs",
          className,
        )}
      />
    </FindBarContext.Provider>
  );
}

function FindBarInput({
  autoFocus = true,
  className,
  onChange,
  onKeyDown,
  ref,
  ...props
}: ComponentProps<"input">) {
  const { query, onQueryChange, total, onClose, onSubmit } = useFindBar();
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  return (
    <input
      ref={inputRef}
      type="text"
      aria-label="Find"
      placeholder="Find"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      data-1p-ignore
      data-lpignore="true"
      {...props}
      value={query}
      onChange={(event) => {
        onChange?.(event);
        onQueryChange(event.target.value);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key === "Enter") {
          event.preventDefault();
          onSubmit?.(event.shiftKey);
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
      className={cn(
        "h-6 w-48 bg-muted px-2 font-mono text-xs text-foreground outline-none",
        query.length > 0 && total === 0 && "text-destructive",
        className,
      )}
    />
  );
}

function FindBarCount({ className, ...props }: ComponentProps<"span">) {
  const { activeIndex, total } = useFindBar();
  return (
    <span
      {...props}
      className={cn(
        "w-14 shrink-0 text-center font-mono text-muted-foreground tabular-nums",
        className,
      )}
    >
      {`${activeIndex}/${total}`}
    </span>
  );
}

function FindBarPrevious({
  className,
  onClick,
  children,
  ...props
}: ComponentProps<"button">) {
  const { total, onPrev } = useFindBar();
  return (
    <button
      type="button"
      aria-label="Previous match"
      disabled={total === 0}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        onPrev();
      }}
      className={cn(FIND_BAR_BUTTON_CLASS, className)}
    >
      {children ?? <ChevronUp className="size-4" />}
    </button>
  );
}

function FindBarNext({
  className,
  onClick,
  children,
  ...props
}: ComponentProps<"button">) {
  const { total, onNext } = useFindBar();
  return (
    <button
      type="button"
      aria-label="Next match"
      disabled={total === 0}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        onNext();
      }}
      className={cn(FIND_BAR_BUTTON_CLASS, className)}
    >
      {children ?? <ChevronDown className="size-4" />}
    </button>
  );
}

function FindBarClose({
  className,
  onClick,
  children,
  ...props
}: ComponentProps<"button">) {
  const { onClose } = useFindBar();
  return (
    <button
      type="button"
      aria-label="Close find"
      {...props}
      onClick={(event) => {
        onClick?.(event);
        onClose();
      }}
      className={cn(FIND_BAR_BUTTON_CLASS, className)}
    >
      {children ?? <X className="size-4" />}
    </button>
  );
}

export type { FindBarProps };
export {
  FindBar,
  FindBarClose,
  FindBarCount,
  FindBarInput,
  FindBarNext,
  FindBarPrevious,
};
