// Content panes (tmux splits / VS Code editor groups), app-agnostic. Every pane owns its tab list,
// its active tab and an app-defined per-pane state S (e.g. which sub-tab is open). The layout is a
// binary split tree: "horizontal" puts the two children side by side, "vertical" stacks them;
// ratio is the first child's share of the split axis.
export type SplitOrientation = "horizontal" | "vertical";

export type Pane<S> = {
  id: string;
  tabIds: string[];
  activeTabId: string | null;
  state: S;
};

export type PaneLayout =
  | { kind: "pane"; paneId: string }
  | {
      kind: "split";
      id: string;
      orientation: SplitOrientation;
      ratio: number;
      first: PaneLayout;
      second: PaneLayout;
    };

export type PanesState<S> = {
  panes: Record<string, Pane<S>>;
  layout: PaneLayout;
  focusedPaneId: string;
};

export type PaneDirection = "left" | "right" | "up" | "down";

export type PaneRect = { x: number; y: number; width: number; height: number };

export const MAIN_PANE_ID = "main";

const MIN_RATIO = 0.15;
const MAX_RATIO = 0.85;
const EPSILON = 1e-9;

export function singlePane<S>(
  tabIds: string[],
  activeTabId: string | null,
  state: S,
): PanesState<S> {
  return {
    panes: {
      [MAIN_PANE_ID]: { id: MAIN_PANE_ID, tabIds, activeTabId, state },
    },
    layout: { kind: "pane", paneId: MAIN_PANE_ID },
    focusedPaneId: MAIN_PANE_ID,
  };
}

export function paneIds(layout: PaneLayout): string[] {
  return layout.kind === "pane"
    ? [layout.paneId]
    : [...paneIds(layout.first), ...paneIds(layout.second)];
}

export function paneCount<S>(state: PanesState<S>): number {
  return paneIds(state.layout).length;
}

export function focusedPane<S>(state: PanesState<S>): Pane<S> {
  return state.panes[state.focusedPaneId];
}

// The panes (in layout order) that have the tab open.
export function panesWithTab<S>(state: PanesState<S>, tabId: string): string[] {
  return paneIds(state.layout).filter((id) =>
    state.panes[id]?.tabIds.includes(tabId),
  );
}

export function updatePane<S>(
  state: PanesState<S>,
  paneId: string,
  update: (pane: Pane<S>) => Pane<S>,
): PanesState<S> {
  const pane = state.panes[paneId];
  if (!pane) {
    return state;
  }
  const next = update(pane);
  return next === pane
    ? state
    : { ...state, panes: { ...state.panes, [paneId]: next } };
}

export function setPaneState<S>(
  state: PanesState<S>,
  paneId: string,
  update: (current: S) => S,
): PanesState<S> {
  return updatePane(state, paneId, (pane) => {
    const next = update(pane.state);
    return next === pane.state ? pane : { ...pane, state: next };
  });
}

export function setPaneTabs<S>(
  state: PanesState<S>,
  paneId: string,
  tabIds: string[],
  activeTabId: string | null,
): PanesState<S> {
  return updatePane(state, paneId, (pane) =>
    pane.tabIds === tabIds && pane.activeTabId === activeTabId
      ? pane
      : { ...pane, tabIds, activeTabId },
  );
}

export function openTab<S>(
  state: PanesState<S>,
  paneId: string,
  tabId: string,
): PanesState<S> {
  return updatePane(state, paneId, (pane) => {
    if (pane.tabIds.includes(tabId)) {
      return pane.activeTabId === tabId
        ? pane
        : { ...pane, activeTabId: tabId };
    }
    return { ...pane, tabIds: [...pane.tabIds, tabId], activeTabId: tabId };
  });
}

// Closing the last tab of a pane removes the pane (unless it is the only one), like an empty
// VS Code editor group.
export function closeTab<S>(
  state: PanesState<S>,
  paneId: string,
  tabId: string,
): PanesState<S> {
  const pane = state.panes[paneId];
  const index = pane ? pane.tabIds.indexOf(tabId) : -1;
  if (!pane || index === -1) {
    return state;
  }
  const tabIds = pane.tabIds.filter((id) => id !== tabId);
  if (tabIds.length === 0 && paneCount(state) > 1) {
    return removePane(state, paneId);
  }
  const activeTabId =
    pane.activeTabId !== tabId
      ? pane.activeTabId
      : (tabIds[Math.min(index, tabIds.length - 1)] ?? null);
  return setPaneTabs(state, paneId, tabIds, activeTabId);
}

export function closeOtherTabs<S>(
  state: PanesState<S>,
  paneId: string,
  keepId: string,
): PanesState<S> {
  return updatePane(state, paneId, (pane) =>
    pane.tabIds.includes(keepId)
      ? { ...pane, tabIds: [keepId], activeTabId: keepId }
      : pane,
  );
}

export function closeAllTabs<S>(
  state: PanesState<S>,
  paneId: string,
): PanesState<S> {
  if (!state.panes[paneId]) {
    return state;
  }
  if (paneCount(state) > 1) {
    return removePane(state, paneId);
  }
  return updatePane(state, paneId, (pane) =>
    pane.tabIds.length === 0 && pane.activeTabId === null
      ? pane
      : { ...pane, tabIds: [], activeTabId: null },
  );
}

export function removeTabEverywhere<S>(
  state: PanesState<S>,
  tabId: string,
): PanesState<S> {
  return paneIds(state.layout).reduce(
    (current, paneId) => closeTab(current, paneId, tabId),
    state,
  );
}

export function focusPane<S>(
  state: PanesState<S>,
  paneId: string,
): PanesState<S> {
  return state.focusedPaneId === paneId || !state.panes[paneId]
    ? state
    : { ...state, focusedPaneId: paneId };
}

function replaceLeaf(
  layout: PaneLayout,
  paneId: string,
  replace: (leaf: PaneLayout) => PaneLayout,
): PaneLayout {
  if (layout.kind === "pane") {
    return layout.paneId === paneId ? replace(layout) : layout;
  }
  const first = replaceLeaf(layout.first, paneId, replace);
  const second = replaceLeaf(layout.second, paneId, replace);
  return first === layout.first && second === layout.second
    ? layout
    : { ...layout, first, second };
}

// Splits a pane in two: the active tab MOVES to the new pane, which opens after it (right or below),
// copies the pane state and takes the focus. A pane with a single tab keeps it too (a move would
// leave it empty).
export function splitPane<S>(
  state: PanesState<S>,
  paneId: string,
  orientation: SplitOrientation,
  ids: { paneId: string; splitId: string },
): PanesState<S> {
  const pane = state.panes[paneId];
  if (!pane || state.panes[ids.paneId]) {
    return state;
  }
  const fresh: Pane<S> = {
    id: ids.paneId,
    tabIds: pane.activeTabId !== null ? [pane.activeTabId] : [],
    activeTabId: pane.activeTabId,
    state: pane.state,
  };
  const source =
    pane.activeTabId !== null && pane.tabIds.length > 1
      ? (closeTab(state, paneId, pane.activeTabId).panes[paneId] ?? pane)
      : pane;
  return {
    panes: { ...state.panes, [paneId]: source, [ids.paneId]: fresh },
    layout: replaceLeaf(state.layout, paneId, (leaf) => ({
      kind: "split",
      id: ids.splitId,
      orientation,
      ratio: 0.5,
      first: leaf,
      second: { kind: "pane", paneId: ids.paneId },
    })),
    focusedPaneId: ids.paneId,
  };
}

function withoutLeaf(layout: PaneLayout, paneId: string): PaneLayout | null {
  if (layout.kind === "pane") {
    return layout.paneId === paneId ? null : layout;
  }
  const first = withoutLeaf(layout.first, paneId);
  const second = withoutLeaf(layout.second, paneId);
  if (first === null) {
    return second;
  }
  if (second === null) {
    return first;
  }
  return first === layout.first && second === layout.second
    ? layout
    : { ...layout, first, second };
}

// The pane that takes the focus when paneId goes away: the nearest pane of its sibling subtree.
function heirOf(layout: PaneLayout, paneId: string): string | null {
  if (layout.kind === "pane") {
    return null;
  }
  if (layout.first.kind === "pane" && layout.first.paneId === paneId) {
    return paneIds(layout.second)[0] ?? null;
  }
  if (layout.second.kind === "pane" && layout.second.paneId === paneId) {
    return paneIds(layout.first).at(-1) ?? null;
  }
  return heirOf(layout.first, paneId) ?? heirOf(layout.second, paneId);
}

// Removes a pane with its tabs. The only pane is never removed - its tabs are cleared instead.
export function removePane<S>(
  state: PanesState<S>,
  paneId: string,
): PanesState<S> {
  if (!state.panes[paneId]) {
    return state;
  }
  if (paneCount(state) === 1) {
    return closeAllTabs(state, paneId);
  }
  const layout = withoutLeaf(state.layout, paneId);
  if (layout === null) {
    return state;
  }
  const { [paneId]: _removed, ...panes } = state.panes;
  const focusedPaneId =
    state.focusedPaneId === paneId
      ? (heirOf(state.layout, paneId) ?? paneIds(layout)[0])
      : state.focusedPaneId;
  return { panes, layout, focusedPaneId };
}

export function clampRatio(ratio: number): number {
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio));
}

export function setSplitRatio<S>(
  state: PanesState<S>,
  splitId: string,
  ratio: number,
): PanesState<S> {
  const update = (layout: PaneLayout): PaneLayout => {
    if (layout.kind === "pane") {
      return layout;
    }
    if (layout.id === splitId) {
      const next = clampRatio(ratio);
      return next === layout.ratio ? layout : { ...layout, ratio: next };
    }
    const first = update(layout.first);
    const second = update(layout.second);
    return first === layout.first && second === layout.second
      ? layout
      : { ...layout, first, second };
  };
  const layout = update(state.layout);
  return layout === state.layout ? state : { ...state, layout };
}

// Each pane's box in a unit square, derived from the split ratios.
export function paneRects(
  layout: PaneLayout,
  rect: PaneRect = { x: 0, y: 0, width: 1, height: 1 },
): Map<string, PaneRect> {
  if (layout.kind === "pane") {
    return new Map([[layout.paneId, rect]]);
  }
  const isRow = layout.orientation === "horizontal";
  const firstRect = isRow
    ? { ...rect, width: rect.width * layout.ratio }
    : { ...rect, height: rect.height * layout.ratio };
  const secondRect = isRow
    ? {
        ...rect,
        x: rect.x + firstRect.width,
        width: rect.width - firstRect.width,
      }
    : {
        ...rect,
        y: rect.y + firstRect.height,
        height: rect.height - firstRect.height,
      };
  return new Map([
    ...paneRects(layout.first, firstRect),
    ...paneRects(layout.second, secondRect),
  ]);
}

function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return Math.min(aEnd, bEnd) - Math.max(aStart, bStart);
}

// The pane next to paneId in a direction (tmux select-pane): the closest pane beyond that edge
// which shares some of its span, preferring the largest shared span.
export function paneInDirection<S>(
  state: PanesState<S>,
  paneId: string,
  direction: PaneDirection,
): string | null {
  const rects = paneRects(state.layout);
  const from = rects.get(paneId);
  if (!from) {
    return null;
  }
  const horizontal = direction === "left" || direction === "right";
  const candidates = [...rects].flatMap(([id, rect]) => {
    if (id === paneId) {
      return [];
    }
    const gap = {
      left: from.x - (rect.x + rect.width),
      right: rect.x - (from.x + from.width),
      up: from.y - (rect.y + rect.height),
      down: rect.y - (from.y + from.height),
    }[direction];
    const shared = horizontal
      ? overlap(from.y, from.y + from.height, rect.y, rect.y + rect.height)
      : overlap(from.x, from.x + from.width, rect.x, rect.x + rect.width);
    return gap > -EPSILON && shared > EPSILON ? [{ id, gap, shared }] : [];
  });
  candidates.sort((a, b) => a.gap - b.gap || b.shared - a.shared);
  return candidates[0]?.id ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mergeLayout(value: unknown): PaneLayout | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value.kind === "pane") {
    return typeof value.paneId === "string"
      ? { kind: "pane", paneId: value.paneId }
      : null;
  }
  if (
    value.kind !== "split" ||
    typeof value.id !== "string" ||
    (value.orientation !== "horizontal" && value.orientation !== "vertical")
  ) {
    return null;
  }
  const first = mergeLayout(value.first);
  const second = mergeLayout(value.second);
  if (first === null || second === null) {
    return null;
  }
  return {
    kind: "split",
    id: value.id,
    orientation: value.orientation,
    ratio: clampRatio(typeof value.ratio === "number" ? value.ratio : 0.5),
    first,
    second,
  };
}

function mergePane<S>(
  id: string,
  value: unknown,
  mergeState: (raw: unknown) => S,
): Pane<S> {
  const raw = isRecord(value) ? value : {};
  const tabIds = Array.isArray(raw.tabIds)
    ? raw.tabIds.filter((tab): tab is string => typeof tab === "string")
    : [];
  return {
    id,
    tabIds,
    activeTabId:
      typeof raw.activeTabId === "string" && tabIds.includes(raw.activeTabId)
        ? raw.activeTabId
        : null,
    state: mergeState(raw.state),
  };
}

// Validates a persisted PanesState (a settings file). mergeState validates one pane's app state and
// returns a default for anything malformed. A malformed layout -> null, so the caller falls back to
// a single pane.
export function mergePanes<S>(
  value: unknown,
  mergeState: (raw: unknown) => S,
): PanesState<S> | null {
  if (!isRecord(value) || !isRecord(value.panes)) {
    return null;
  }
  const layout = mergeLayout(value.layout);
  if (layout === null) {
    return null;
  }
  const ids = paneIds(layout);
  if (new Set(ids).size !== ids.length) {
    return null;
  }
  const rawPanes = value.panes;
  const panes = Object.fromEntries(
    ids.map((id) => [id, mergePane(id, rawPanes[id], mergeState)]),
  );
  const focusedPaneId =
    typeof value.focusedPaneId === "string" && ids.includes(value.focusedPaneId)
      ? value.focusedPaneId
      : ids[0];
  return { panes, layout, focusedPaneId };
}
