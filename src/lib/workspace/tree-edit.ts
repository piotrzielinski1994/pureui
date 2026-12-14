export type TreeNodeLike = { id: string; kind: string };

export function isTreeFolder<N extends TreeNodeLike>(
  node: N,
): node is N & { kind: "folder"; children: N[] } {
  return node.kind === "folder";
}

export function findNode<N extends TreeNodeLike>(
  nodes: N[],
  id: string,
): N | null {
  return nodes.reduce<N | null>((found, node) => {
    if (found) {
      return found;
    }
    if (node.id === id) {
      return node;
    }
    return isTreeFolder(node) ? findNode(node.children, id) : null;
  }, null);
}

export function containsId<N extends TreeNodeLike>(
  node: N,
  id: string,
): boolean {
  if (node.id === id) {
    return true;
  }
  return (
    isTreeFolder(node) && node.children.some((child) => containsId(child, id))
  );
}

export function removeNode<N extends TreeNodeLike>(
  nodes: N[],
  id: string,
): N[] {
  return nodes.flatMap<N>((node) => {
    if (node.id === id) {
      return [];
    }
    if (isTreeFolder(node)) {
      return [{ ...node, children: removeNode(node.children, id) }];
    }
    return [node];
  });
}

function insertAt<N>(nodes: N[], index: number, toInsert: N): N[] {
  const at = Math.max(0, Math.min(index, nodes.length));
  return [...nodes.slice(0, at), toInsert, ...nodes.slice(at)];
}

export function insertNode<N extends TreeNodeLike>(
  nodes: N[],
  parentId: string | null,
  index: number,
  toInsert: N,
): N[] {
  if (parentId === null) {
    return insertAt(nodes, index, toInsert);
  }
  return nodes.map((node) => {
    if (!isTreeFolder(node)) {
      return node;
    }
    if (node.id === parentId) {
      return { ...node, children: insertAt(node.children, index, toInsert) };
    }
    return {
      ...node,
      children: insertNode(node.children, parentId, index, toInsert),
    };
  });
}
