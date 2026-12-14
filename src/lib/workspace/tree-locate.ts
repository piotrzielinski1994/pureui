import {
  findNode,
  isTreeFolder,
  type TreeNodeLike,
} from "@/lib/workspace/tree-edit";

export type NodeLocation = { parentId: string | null; index: number };

export type MoveTarget = { parentId: string | null; index: number };

export type DropPosition = "before" | "after" | "inside";

export const ROOT_ZONE_ID = "root-zone";

const EMPTY_ZONE_PREFIX = "empty-zone:";
const LEAF_SPLIT = 0.5;
const COLLAPSED_FOLDER_BEFORE = 0.25;
const COLLAPSED_FOLDER_AFTER = 0.75;
const EXPANDED_FOLDER_BEFORE = 0.3;

export function locateNode<N extends TreeNodeLike>(
  nodes: N[],
  id: string,
  parentId: string | null = null,
): NodeLocation | null {
  const index = nodes.findIndex((node) => node.id === id);
  if (index !== -1) {
    return { parentId, index };
  }
  return nodes.reduce<NodeLocation | null>(
    (found, node) =>
      found ??
      (isTreeFolder(node) ? locateNode(node.children, id, node.id) : null),
    null,
  );
}

export function ancestorIds<N extends TreeNodeLike>(
  nodes: N[],
  id: string,
): string[] {
  const walk = (current: N[], path: string[]): string[] | null =>
    current.reduce<string[] | null>((found, node) => {
      if (found) {
        return found;
      }
      if (node.id === id) {
        return path;
      }
      return isTreeFolder(node)
        ? walk(node.children, [...path, node.id])
        : null;
    }, null);
  return walk(nodes, []) ?? [];
}

export function emptyZoneId(folderId: string): string {
  return `${EMPTY_ZONE_PREFIX}${folderId}`;
}

export function parseEmptyZoneId(id: string): string | null {
  return id.startsWith(EMPTY_ZONE_PREFIX)
    ? id.slice(EMPTY_ZONE_PREFIX.length)
    : null;
}

export function projectDropPosition({
  pointerY,
  rectTop,
  rectHeight,
  isOverFolder,
  isExpandedFolder = false,
}: {
  pointerY: number;
  rectTop: number;
  rectHeight: number;
  isOverFolder: boolean;
  isExpandedFolder?: boolean;
}): DropPosition {
  if (rectHeight <= 0) {
    return "before";
  }
  const fraction = (pointerY - rectTop) / rectHeight;
  if (!isOverFolder) {
    return fraction < LEAF_SPLIT ? "before" : "after";
  }
  if (isExpandedFolder) {
    return fraction < EXPANDED_FOLDER_BEFORE ? "before" : "inside";
  }
  if (fraction < COLLAPSED_FOLDER_BEFORE) {
    return "before";
  }
  return fraction > COLLAPSED_FOLDER_AFTER ? "after" : "inside";
}

function folderEnd<N extends TreeNodeLike>(
  tree: N[],
  folderId: string,
): MoveTarget | null {
  const folder = findNode(tree, folderId);
  return folder && isTreeFolder(folder)
    ? { parentId: folderId, index: folder.children.length }
    : null;
}

export function rawDropTarget<N extends TreeNodeLike>(
  tree: N[],
  overId: string,
  position: DropPosition,
): MoveTarget | null {
  if (overId === ROOT_ZONE_ID) {
    return { parentId: null, index: tree.length };
  }
  const emptyZoneFolderId = parseEmptyZoneId(overId);
  if (emptyZoneFolderId !== null) {
    return folderEnd(tree, emptyZoneFolderId);
  }
  if (position === "inside") {
    return folderEnd(tree, overId);
  }
  const location = locateNode(tree, overId);
  if (!location) {
    return null;
  }
  return {
    parentId: location.parentId,
    index: position === "before" ? location.index : location.index + 1,
  };
}

export function dropTarget<N extends TreeNodeLike>(
  tree: N[],
  dragId: string,
  overId: string,
  position: DropPosition,
): MoveTarget | null {
  const raw = rawDropTarget(tree, overId, position);
  if (!raw || position === "inside" || parseEmptyZoneId(overId) !== null) {
    return raw;
  }
  const dragLocation = locateNode(tree, dragId);
  const isShiftedByRemoval =
    dragLocation !== null &&
    dragLocation.parentId === raw.parentId &&
    dragLocation.index < raw.index;
  return {
    parentId: raw.parentId,
    index: isShiftedByRemoval ? raw.index - 1 : raw.index,
  };
}
