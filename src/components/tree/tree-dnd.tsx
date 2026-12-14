import { createContext, useContext } from "react";
import type { DropPosition } from "@/lib/workspace/tree-locate";

type DropIndicator = { overId: string; position: DropPosition };

type TreeDndState = {
  activeId: string | null;
  indicator: DropIndicator | null;
};

const TreeDndContext = createContext<TreeDndState>({
  activeId: null,
  indicator: null,
});

const TreeDndProvider = TreeDndContext.Provider;

function useTreeDnd(): TreeDndState {
  return useContext(TreeDndContext);
}

export type { DropIndicator, TreeDndState };
export { TreeDndProvider, useTreeDnd };
