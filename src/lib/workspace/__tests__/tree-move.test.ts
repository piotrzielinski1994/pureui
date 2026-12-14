import { describe, expect, it } from "vitest";

import { findNode, moveNode, moveNodes } from "@/index";

type Leaf = { kind: "leaf"; id: string };
type Folder = { kind: "folder"; id: string; children: Node[] };
type Node = Leaf | Folder;

const leaf = (id: string): Leaf => ({ kind: "leaf", id });
const folder = (id: string, children: Node[]): Folder => ({
  kind: "folder",
  id,
  children,
});

const ids = (nodes: Node[]): string[] => nodes.map((node) => node.id);

const childIds = (nodes: Node[], id: string): string[] => {
  const found = findNode(nodes, id);
  if (found?.kind !== "folder") {
    throw new Error(`folder ${id} not found`);
  }
  return ids(found.children);
};

describe("moveNode (R1 AC-002)", () => {
  // behavior: TC-004
  it("should return the same tree reference if the target parent is a leaf, the dragged node's own subtree or the drag id is unknown", () => {
    const tree: Node[] = [
      folder("p", [folder("child", [folder("grandchild", [])])]),
      leaf("a"),
      leaf("b"),
    ];

    expect(moveNode(tree, "a", { parentId: "b", index: 0 })).toBe(tree);
    expect(moveNode(tree, "p", { parentId: "p", index: 0 })).toBe(tree);
    expect(moveNode(tree, "p", { parentId: "grandchild", index: 0 })).toBe(
      tree,
    );
    expect(moveNode(tree, "ghost", { parentId: null, index: 0 })).toBe(tree);
  });

  // behavior: TC-004
  it("should move a node with its whole subtree into another folder at the target index", () => {
    const tree: Node[] = [
      folder("src", [leaf("inner"), folder("nested", [leaf("deep")])]),
      folder("dst", [leaf("d1"), leaf("d2")]),
    ];

    const result = moveNode(tree, "src", { parentId: "dst", index: 1 });

    expect(ids(result)).toEqual(["dst"]);
    expect(childIds(result, "dst")).toEqual(["d1", "src", "d2"]);
    expect(childIds(result, "src")).toEqual(["inner", "nested"]);
    expect(childIds(result, "nested")).toEqual(["deep"]);
  });

  // behavior: TC-004
  it("should apply the index after removal and clamp it to the end if reordering siblings", () => {
    const tree: Node[] = [leaf("a"), leaf("b"), leaf("c")];

    expect(ids(moveNode(tree, "a", { parentId: null, index: 1 }))).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(ids(moveNode(tree, "c", { parentId: null, index: 0 }))).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(ids(moveNode(tree, "a", { parentId: null, index: 99 }))).toEqual([
      "b",
      "c",
      "a",
    ]);
  });

  // side-effect-contract: TC-004 - the input tree is never mutated.
  it("should leave the input tree unchanged if a legal move is performed", () => {
    const tree: Node[] = [folder("f1", [leaf("c1")]), leaf("r1")];
    const snapshot = structuredClone(tree);

    moveNode(tree, "r1", { parentId: "f1", index: 0 });

    expect(tree).toEqual(snapshot);
  });
});

describe("moveNodes (R1 AC-002)", () => {
  // behavior: TC-005
  it("should move only the top-most dragged node if a folder and its descendant are both dragged", () => {
    const tree: Node[] = [folder("f1", [leaf("b")]), folder("dst", [])];

    const result = moveNodes(tree, ["f1", "b"], { parentId: "dst", index: 0 });

    expect(ids(result)).toEqual(["dst"]);
    expect(childIds(result, "dst")).toEqual(["f1"]);
    expect(childIds(result, "f1")).toEqual(["b"]);
  });

  // behavior: TC-005
  it("should insert the moved nodes contiguously in tree document order regardless of the drag id order", () => {
    const tree: Node[] = [leaf("a"), leaf("b"), leaf("c"), folder("dst", [])];

    const result = moveNodes(tree, ["c", "a"], { parentId: "dst", index: 0 });

    expect(childIds(result, "dst")).toEqual(["a", "c"]);
    expect(ids(result)).toEqual(["b", "dst"]);
  });

  // behavior: TC-005
  it("should compensate the target index for dragged siblings removed before it", () => {
    const tree: Node[] = [leaf("a"), leaf("b"), leaf("c"), leaf("d")];

    expect(
      ids(moveNodes(tree, ["a", "b"], { parentId: null, index: 3 })),
    ).toEqual(["c", "a", "b", "d"]);
    expect(
      ids(moveNodes(tree, ["a", "c"], { parentId: null, index: 3 })),
    ).toEqual(["b", "a", "c", "d"]);
  });

  // behavior: TC-005
  it("should return the tree unchanged if dropped into a dragged folder, onto a leaf parent or no dragged id exists", () => {
    const tree: Node[] = [leaf("r1"), folder("f1", [folder("f2", [])])];

    expect(moveNodes(tree, ["r1", "f1"], { parentId: "f2", index: 0 })).toEqual(
      tree,
    );
    expect(moveNodes(tree, ["f1"], { parentId: "r1", index: 0 })).toEqual(tree);
    expect(moveNodes(tree, ["ghost"], { parentId: null, index: 0 })).toEqual(
      tree,
    );
  });

  // side-effect-contract: TC-005 - the input tree is never mutated.
  it("should leave the input tree unchanged if a legal multi-move is performed", () => {
    const tree: Node[] = [leaf("r1"), leaf("r2"), folder("dst", [])];
    const snapshot = structuredClone(tree);

    moveNodes(tree, ["r1", "r2"], { parentId: "dst", index: 0 });

    expect(tree).toEqual(snapshot);
  });
});
