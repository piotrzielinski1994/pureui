import { Slot } from "@radix-ui/react-slot";
import {
  type ComponentPropsWithoutRef,
  createContext,
  forwardRef,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import type { PaneLayout, SplitOrientation } from "@/lib/workspace/panes";

// A two-part split with a draggable 1px divider, side by side ("horizontal") or stacked
// ("vertical"). Hand-rolled (not react-resizable-panels): its global pointer handlers break radix
// Tabs switching under jsdom, and panes host tabbed content. ratio = the first part's share,
// clamped 0.15-0.85; onRatioCommit fires once on pointer up.
export function PaneSplit({
  first,
  second,
  orientation = "horizontal",
  ratio = 0.5,
  onRatioCommit,
  ariaLabel = "Resize panes",
  className,
}: {
  first: ReactNode;
  second: ReactNode;
  orientation?: SplitOrientation;
  ratio?: number;
  onRatioCommit?: (ratio: number) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [share, setShare] = useState(ratio);
  const isVertical = orientation === "vertical";

  const onPointerMove = useCallback(
    (event: PointerEvent) => {
      const container = containerRef.current;
      if (!container) {
        return;
      }
      const rect = container.getBoundingClientRect();
      const span = isVertical ? rect.height : rect.width;
      if (span === 0) {
        return;
      }
      const offset = isVertical
        ? event.clientY - rect.top
        : event.clientX - rect.left;
      setShare(Math.min(0.85, Math.max(0.15, offset / span)));
    },
    [isVertical],
  );

  const startDrag = (event: React.PointerEvent) => {
    event.preventDefault();
    const stop = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stop);
      setShare((final) => {
        onRatioCommit?.(final);
        return final;
      });
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stop);
  };

  const percent = `${share * 100}%`;
  return (
    <div
      ref={containerRef}
      data-slot="pane-split"
      className={cn(
        "flex h-full min-h-0 w-full min-w-0",
        isVertical && "flex-col",
        className,
      )}
    >
      <div
        className={cn("overflow-hidden", isVertical ? "min-h-0" : "min-w-0")}
        style={isVertical ? { height: percent } : { width: percent }}
      >
        {first}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a draggable window splitter (ARIA separator with a value), not a static <hr> */}
      <div
        role="separator"
        tabIndex={-1}
        aria-valuenow={Math.round(share * 100)}
        aria-valuemin={15}
        aria-valuemax={85}
        aria-orientation={isVertical ? "horizontal" : "vertical"}
        aria-label={ariaLabel}
        onPointerDown={startDrag}
        className={cn(
          "relative shrink-0 bg-border",
          isVertical
            ? "h-px w-full cursor-row-resize after:absolute after:inset-x-0 after:top-1/2 after:h-2 after:-translate-y-1/2"
            : "w-px cursor-col-resize after:absolute after:inset-y-0 after:left-1/2 after:w-2 after:-translate-x-1/2",
        )}
      />
      <div
        className={cn(
          "flex-1 overflow-hidden",
          isVertical ? "min-h-0" : "min-w-0",
        )}
      >
        {second}
      </div>
    </div>
  );
}

// Renders a pane layout tree: renderPane draws one leaf, nested PaneSplits draw the splits.
export function PaneLayoutView({
  layout,
  renderPane,
  onRatioCommit,
}: {
  layout: PaneLayout;
  renderPane: (paneId: string) => ReactNode;
  onRatioCommit?: (splitId: string, ratio: number) => void;
}): ReactNode {
  if (layout.kind === "pane") {
    return renderPane(layout.paneId);
  }
  return (
    <PaneSplit
      key={layout.id}
      orientation={layout.orientation}
      ratio={layout.ratio}
      onRatioCommit={(ratio) => onRatioCommit?.(layout.id, ratio)}
      first={
        <PaneLayoutView
          layout={layout.first}
          renderPane={renderPane}
          onRatioCommit={onRatioCommit}
        />
      }
      second={
        <PaneLayoutView
          layout={layout.second}
          renderPane={renderPane}
          onRatioCommit={onRatioCommit}
        />
      }
    />
  );
}

export type PaneContextValue = {
  paneId: string;
  isFocused: boolean;
  paneCount: number;
};

const PaneContext = createContext<PaneContextValue | null>(null);

type PaneProps = {
  paneId: string;
  isFocused: boolean;
  paneCount: number;
  // Called on pointer down / focus inside the pane, so a click or Tab into it focuses it.
  onActivate: (paneId: string) => void;
  asChild?: boolean;
} & ComponentPropsWithoutRef<"section">;

// One pane's root: carries data-pane-id (focusPaneElement's target), focuses the pane on pointer
// down / focus inside it, and provides usePane / useIsPaneFocused to its subtree.
export const Pane = forwardRef<HTMLElement, PaneProps>(function Pane(
  {
    paneId,
    isFocused,
    paneCount,
    onActivate,
    asChild,
    className,
    onPointerDownCapture,
    onFocusCapture,
    ...rest
  },
  ref,
) {
  const value = useMemo(
    () => ({ paneId, isFocused, paneCount }),
    [paneId, isFocused, paneCount],
  );
  const Comp = asChild ? Slot : "section";
  return (
    <PaneContext.Provider value={value}>
      <Comp
        ref={ref}
        data-slot="pane"
        data-pane-id={paneId}
        data-focused={isFocused ? "" : undefined}
        aria-label="Pane"
        tabIndex={-1}
        onPointerDownCapture={(event) => {
          onActivate(paneId);
          onPointerDownCapture?.(event);
        }}
        onFocusCapture={(event) => {
          onActivate(paneId);
          onFocusCapture?.(event);
        }}
        className={cn(
          "flex h-full min-h-0 min-w-0 flex-col outline-none",
          className,
        )}
        {...rest}
      />
    </PaneContext.Provider>
  );
});

export function usePane(): PaneContextValue | null {
  return useContext(PaneContext);
}

// True outside any Pane, so surfaces rendered without panes keep their window-level shortcuts.
// A window-level keydown listener inside pane content must early-return when this is false, else
// every pane showing that surface reacts to one keystroke.
export function useIsPaneFocused(): boolean {
  return useContext(PaneContext)?.isFocused ?? true;
}

// With 2+ panes, an unfocused pane's active tab drops its --primary underline, so the pane that
// receives the keyboard reads at a glance.
export function useIsPaneDimmed(): boolean {
  const pane = useContext(PaneContext);
  return pane !== null && pane.paneCount > 1 && !pane.isFocused;
}
