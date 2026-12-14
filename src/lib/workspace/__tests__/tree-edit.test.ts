import { describe, expect, expectTypeOf, it } from "vitest";

import { containsId, findNode, insertNode, removeNode } from "@/index";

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

const fixture = (): Node[] => [
  folder("f1", [leaf("a"), folder("f2", [leaf("b")])]),
];

describe("generic tree ops (R1 AC-001)", () => {
  // behavior: TC-001
  it("should find, contain, remove and insert nodes at any depth if the tree is nested", () => {
    const tree = fixture();
    const f1 = tree[0];

    expect(findNode(tree, "b")).toEqual(leaf("b"));
    expect(containsId(f1, "b")).toBe(true);
    expect(containsId(f1, "f1")).toBe(true);
    expect(containsId(f1, "absent")).toBe(false);
    expect(childIds(removeNode(tree, "b"), "f2")).toEqual([]);
    expect(childIds(insertNode(tree, "f2", 99, leaf("x")), "f2")).toEqual([
      "b",
      "x",
    ]);
  });

  // behavior: TC-002
  it("should return null for an unknown id and clamp a negative index to 0 if inserting at root", () => {
    const tree = [leaf("r1"), leaf("r2")] as Node[];

    expect(findNode(fixture(), "ghost")).toBeNull();
    expect(ids(insertNode(tree, null, -5, leaf("x")))).toEqual([
      "x",
      "r1",
      "r2",
    ]);
  });

  // side-effect-contract: TC-001 - the input tree is never mutated.
  it("should leave the input tree unchanged if a node is removed or inserted", () => {
    const tree = fixture();
    const snapshot = structuredClone(tree);

    removeNode(tree, "b");
    insertNode(tree, "f2", 0, leaf("x"));

    expect(tree).toEqual(snapshot);
  });

  // behavior: TC-003 - the caller's node union flows through without a cast (checked by tsc).
  it("should keep the caller's node type if an app-shaped union is passed", () => {
    type AppFolder = {
      kind: "folder";
      id: string;
      name: string;
      children: AppNode[];
    };
    type AppDb = { kind: "database"; id: string; url: string };
    type AppTable = { kind: "table"; id: string; columns: number };
    type AppNode = AppFolder | AppDb | AppTable;
    const tree: AppNode[] = [
      {
        kind: "folder",
        id: "f",
        name: "F",
        children: [{ kind: "database", id: "d", url: "x" }],
      },
      { kind: "table", id: "t", columns: 2 },
    ];

    const found = findNode(tree, "d");
    const removed = removeNode(tree, "t");
    const inserted = insertNode(tree, "f", 0, {
      kind: "table",
      id: "t2",
      columns: 1,
    });

    expectTypeOf(found).toEqualTypeOf<AppNode | null>();
    expectTypeOf(removed).toEqualTypeOf<AppNode[]>();
    expectTypeOf(inserted).toEqualTypeOf<AppNode[]>();
    expect(found).toEqual({ kind: "database", id: "d", url: "x" });
    expect(removed.map((node) => node.id)).toEqual(["f"]);
  });
});
