import {
  findNode,
  isTreeFolder,
  type TreeNodeLike,
} from "@/lib/workspace/tree-edit";
import { locateNode } from "@/lib/workspace/tree-locate";

export function flattenSelectable<N extends TreeNodeLike>(
  nodes: N[],
  expandedIds: ReadonlySet<string>,
): string[] {
  return nodes.flatMap((node) => {
    if (isTreeFolder(node) && expandedIds.has(node.id)) {
      return [node.id, ...flattenSelectable(node.children, expandedIds)];
    }
    return [node.id];
  });
}

export function rangeBetween(
  ordered: string[],
  anchor: string,
  target: string,
): string[] {
  const anchorIndex = ordered.indexOf(anchor);
  const targetIndex = ordered.indexOf(target);
  if (anchorIndex === -1 || targetIndex === -1) {
    return [target];
  }
  return ordered.slice(
    Math.min(anchorIndex, targetIndex),
    Math.max(anchorIndex, targetIndex) + 1,
  );
}

export function allFolderIds<N extends TreeNodeLike>(nodes: N[]): string[] {
  return nodes.flatMap((node) =>
    isTreeFolder(node) ? [node.id, ...allFolderIds(node.children)] : [],
  );
}

export function resolveFolderTarget<N extends TreeNodeLike>(
  nodes: N[],
  id: string | null,
): string | null {
  if (id === null) {
    return null;
  }
  const node = findNode(nodes, id);
  if (node === null) {
    return null;
  }
  if (isTreeFolder(node)) {
    return id;
  }
  return locateNode(nodes, id)?.parentId ?? null;
}
