// Moves DOM focus into a pane (the element carrying data-pane-id) after a keyboard pane switch or
// split, so the pane's own shortcuts work at once. Deferred: the target pane may mount in the same
// update. The latest request wins, so a stale timer never pulls focus back to a pane already left.
let requestedPaneFocus: string | null = null;

export function focusPaneElement(paneId: string): void {
  requestedPaneFocus = paneId;
  setTimeout(() => {
    if (requestedPaneFocus !== paneId) {
      return;
    }
    requestedPaneFocus = null;
    const element = document.querySelector<HTMLElement>(
      `[data-pane-id="${CSS.escape(paneId)}"]`,
    );
    if (element && !element.contains(document.activeElement)) {
      element.focus();
    }
  }, 0);
}
