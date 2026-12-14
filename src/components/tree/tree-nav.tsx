import { createContext, type KeyboardEvent, useContext } from "react";
import { matchesAny } from "@/lib/shortcuts/match-hotkey";

type TreeNavState = {
  rovingId: string | null;
  contextMenuBindings: string[];
  registerRow: (id: string, element: HTMLElement | null) => void;
  handleKeyDown: (focusedId: string, event: KeyboardEvent) => void;
};

const TreeNavContext = createContext<TreeNavState>({
  rovingId: null,
  contextMenuBindings: ["Shift+F10"],
  registerRow: () => {},
  handleKeyDown: () => {},
});

const TreeNavProvider = TreeNavContext.Provider;

function useTreeNav(): TreeNavState {
  return useContext(TreeNavContext);
}

function openContextMenuOnKey(
  event: KeyboardEvent,
  bindings: string[],
  onOpen?: () => void,
): boolean {
  const isMenuKey =
    event.key === "ContextMenu" || matchesAny(event.nativeEvent, bindings);
  if (!isMenuKey) {
    return false;
  }
  const element = event.currentTarget;
  const rect = element.getBoundingClientRect();
  event.preventDefault();
  element.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: Math.round(rect.left + rect.width / 2),
      clientY: Math.round(rect.top + rect.height / 2),
    }),
  );
  onOpen?.();
  return true;
}

export type { TreeNavState };
export { openContextMenuOnKey, TreeNavProvider, useTreeNav };
