import {
  type ComponentProps,
  createContext,
  useContext,
  useEffect,
  useRef,
} from "react";
import { cn } from "@/lib/utils";

type TokenSuggestionsContextValue = {
  activeIndex: number;
  onActivate: (index: number) => void;
};

const TokenSuggestionsContext =
  createContext<TokenSuggestionsContextValue | null>(null);

function useTokenSuggestions(): TokenSuggestionsContextValue {
  const value = useContext(TokenSuggestionsContext);
  if (!value) {
    throw new Error(
      "TokenSuggestions parts must be rendered inside <TokenSuggestions>",
    );
  }
  return value;
}

function TokenSuggestions({
  activeIndex,
  onActivate,
  className,
  ...props
}: ComponentProps<"ul"> & TokenSuggestionsContextValue) {
  return (
    <TokenSuggestionsContext.Provider value={{ activeIndex, onActivate }}>
      <ul
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the apps' listbox contract is a ul of option buttons
        role="listbox"
        aria-label="Token suggestions"
        {...props}
        className={cn(
          "absolute top-full left-0 z-50 mt-px max-h-56 w-72 overflow-y-auto border border-border bg-popover py-1 shadow-md",
          className,
        )}
      />
    </TokenSuggestionsContext.Provider>
  );
}

function TokenSuggestion({
  index,
  onPick,
  children,
  ...props
}: ComponentProps<"li"> & { index: number; onPick: () => void }) {
  const { activeIndex, onActivate } = useTokenSuggestions();
  const optionRef = useRef<HTMLLIElement>(null);
  const isActive = index === activeIndex;

  useEffect(() => {
    if (isActive) {
      optionRef.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [isActive]);

  return (
    <li ref={optionRef} {...props}>
      <button
        type="button"
        role="option"
        aria-selected={isActive}
        onMouseDown={(event) => {
          event.preventDefault();
          onPick();
        }}
        onMouseEnter={() => onActivate(index)}
        className={cn(
          "flex w-full items-center justify-between gap-2 px-2 py-1 text-left font-mono text-xs",
          isActive ? "bg-accent text-accent-foreground" : "text-foreground",
        )}
      >
        {children}
      </button>
    </li>
  );
}

function TokenSuggestionName({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={cn("truncate", className)} />;
}

function TokenSuggestionSource({
  className,
  children,
  ...props
}: ComponentProps<"span">) {
  if (children === "" || children == null) {
    return null;
  }
  return (
    <span
      {...props}
      className={cn("shrink-0 text-[10px] text-muted-foreground", className)}
    >
      {children}
    </span>
  );
}

export {
  TokenSuggestion,
  TokenSuggestionName,
  TokenSuggestionSource,
  TokenSuggestions,
};
