import {
  containsId,
  findNode,
  insertNode,
  isTreeFolder,
  removeNode,
  type TreeNodeLike,
} from "@/lib/workspace/tree-edit";
import { locateNode, type MoveTarget } from "@/lib/workspace/tree-locate";

function isLegalParent<N extends TreeNodeLike>(
  tree: N[],
  moved: N[],
  parentId: string | null,
): boolean {
  if (parentId === null) {
    return true;
  }
  const parent = findNode(tree, parentId);
  return (
    parent !== null &&
    isTreeFolder(parent) &&
    !moved.some((node) => containsId(node, parentId))
  );
}

export function moveNode<N extends TreeNodeLike>(
  tree: N[],
  dragId: string,
  target: MoveTarget,
): N[] {
  const dragged = findNode(tree, dragId);
  if (!dragged || !isLegalParent(tree, [dragged], target.parentId)) {
    return tree;
  }
  return insertNode(
    removeNode(tree, dragId),
    target.parentId,
    target.index,
    dragged,
  );
}

function movableInOrder<N extends TreeNodeLike>(
  tree: N[],
  dragIds: string[],
): N[] {
  const dragged = [...new Set(dragIds)].flatMap((id) => {
    const node = findNode(tree, id);
    return node ? [node] : [];
  });
  const rootIds = new Set(
    dragged
      .filter(
        (node) =>
          !dragged.some(
            (other) => other.id !== node.id && containsId(other, node.id),
          ),
      )
      .map((node) => node.id),
  );
  const collect = (nodes: N[]): N[] =>
    nodes.flatMap((node) => {
      if (rootIds.has(node.id)) {
        return [node];
      }
      return isTreeFolder(node) ? collect(node.children) : [];
    });
  return collect(tree);
}

export function moveNodes<N extends TreeNodeLike>(
  tree: N[],
  dragIds: string[],
  target: MoveTarget,
): N[] {
  const moved = movableInOrder(tree, dragIds);
  if (moved.length === 0 || !isLegalParent(tree, moved, target.parentId)) {
    return tree;
  }
  const removedBeforeIndex = moved.filter((node) => {
    const location = locateNode(tree, node.id);
    return (
      location !== null &&
      location.parentId === target.parentId &&
      location.index < target.index
    );
  }).length;
  const baseIndex = target.index - removedBeforeIndex;
  const without = moved.reduce((acc, node) => removeNode(acc, node.id), tree);
  return moved.reduce(
    (acc, node, offset) =>
      insertNode(acc, target.parentId, baseIndex + offset, node),
    without,
  );
}
