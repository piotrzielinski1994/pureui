import { describe, expect, it } from "vitest";

import {
  ancestorIds,
  dropTarget,
  emptyZoneId,
  locateNode,
  projectDropPosition,
  ROOT_ZONE_ID,
  rawDropTarget,
} from "@/index";

type Leaf = { kind: "leaf"; id: string };
type Folder = { kind: "folder"; id: string; children: Node[] };
type Node = Leaf | Folder;

const leaf = (id: string): Leaf => ({ kind: "leaf", id });
const folder = (id: string, children: Node[]): Folder => ({
  kind: "folder",
  id,
  children,
});

const tree: Node[] = [
  folder("f1", [leaf("a"), folder("f2", [leaf("b"), leaf("c")])]),
  leaf("r1"),
];

const at = (
  fraction: number,
  isOverFolder: boolean,
  isExpandedFolder?: boolean,
) =>
  projectDropPosition({
    pointerY: fraction * 100,
    rectTop: 0,
    rectHeight: 100,
    isOverFolder,
    isExpandedFolder,
  });

describe("locateNode / ancestorIds (R1 AC-001)", () => {
  // behavior: TC-001
  it("should return the parent and index and the root-first folder chain if the node is nested", () => {
    expect(locateNode(tree, "b")).toEqual({ parentId: "f2", index: 0 });
    expect(locateNode(tree, "r1")).toEqual({ parentId: null, index: 1 });
    expect(ancestorIds(tree, "b")).toEqual(["f1", "f2"]);
    expect(ancestorIds(tree, "r1")).toEqual([]);
  });

  // behavior: TC-002
  it("should return null and an empty chain if the id is unknown", () => {
    expect(locateNode(tree, "ghost")).toBeNull();
    expect(ancestorIds(tree, "ghost")).toEqual([]);
  });
});

describe("projectDropPosition (R1 AC-003)", () => {
  // behavior: TC-006
  it("should split an expanded folder row at 0.3 into before and inside", () => {
    expect(at(0.29, true, true)).toBe("before");
    expect(at(0.3, true, true)).toBe("inside");
    expect(at(0.99, true, true)).toBe("inside");
  });

  // behavior: TC-006
  it("should split a collapsed folder row at 0.25 and 0.75 into before, inside and after", () => {
    expect(at(0.24, true)).toBe("before");
    expect(at(0.25, true)).toBe("inside");
    expect(at(0.75, true)).toBe("inside");
    expect(at(0.76, true)).toBe("after");
  });

  // behavior: TC-006
  it("should split a leaf row at 0.5 into before and after", () => {
    expect(at(0.49, false)).toBe("before");
    expect(at(0.5, false)).toBe("after");
  });

  // behavior: TC-006
  it("should return before if the row has no height", () => {
    expect(
      projectDropPosition({
        pointerY: 50,
        rectTop: 50,
        rectHeight: 0,
        isOverFolder: true,
      }),
    ).toBe("before");
  });
});

describe("rawDropTarget / dropTarget (R1 AC-003)", () => {
  // behavior: TC-007
  it("should target the end of the root if the over id is the root zone", () => {
    expect(rawDropTarget(tree, ROOT_ZONE_ID, "inside")).toEqual({
      parentId: null,
      index: tree.length,
    });
  });

  // behavior: TC-007
  it("should target the end of a folder if the over id is its empty zone", () => {
    expect(rawDropTarget(tree, emptyZoneId("f2"), "inside")).toEqual({
      parentId: "f2",
      index: 2,
    });
    expect(dropTarget(tree, "b", emptyZoneId("f2"), "inside")).toEqual({
      parentId: "f2",
      index: 2,
    });
  });

  // behavior: TC-007
  it("should return null if the position is inside a leaf", () => {
    expect(rawDropTarget(tree, "r1", "inside")).toBeNull();
    expect(dropTarget(tree, "a", "r1", "inside")).toBeNull();
  });

  // behavior: TC-007
  it("should subtract 1 from the index if an earlier sibling is dropped after a later one", () => {
    expect(dropTarget(tree, "b", "c", "after")).toEqual({
      parentId: "f2",
      index: 1,
    });
    expect(dropTarget(tree, "c", "b", "before")).toEqual({
      parentId: "f2",
      index: 0,
    });
    expect(dropTarget(tree, "r1", "b", "after")).toEqual({
      parentId: "f2",
      index: 1,
    });
  });
});
