import { describe, expect, it } from "vitest";

import {
  allFolderIds,
  flattenSelectable,
  rangeBetween,
  resolveFolderTarget,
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
  folder("f1", [folder("f2", [leaf("deep")]), leaf("in-f1")]),
  leaf("root-leaf"),
  folder("f3", []),
];

describe("flattenSelectable (R1 AC-004)", () => {
  // behavior: TC-008
  it("should list a folder's children only if the folder is expanded", () => {
    expect(flattenSelectable(tree, new Set<string>())).toEqual([
      "f1",
      "root-leaf",
      "f3",
    ]);
    expect(flattenSelectable(tree, new Set(["f1"]))).toEqual([
      "f1",
      "f2",
      "in-f1",
      "root-leaf",
      "f3",
    ]);
    expect(flattenSelectable(tree, new Set(["f1", "f2"]))).toEqual([
      "f1",
      "f2",
      "deep",
      "in-f1",
      "root-leaf",
      "f3",
    ]);
  });
});

describe("rangeBetween (R1 AC-004)", () => {
  const ordered = ["a", "b", "c", "d", "e"];

  // behavior: TC-008
  it("should return the inclusive slice in either direction", () => {
    expect(rangeBetween(ordered, "b", "d")).toEqual(["b", "c", "d"]);
    expect(rangeBetween(ordered, "d", "b")).toEqual(["b", "c", "d"]);
  });

  // behavior: TC-008
  it("should return only the target if an endpoint is missing", () => {
    expect(rangeBetween(ordered, "missing", "c")).toEqual(["c"]);
    expect(rangeBetween(ordered, "a", "missing")).toEqual(["missing"]);
  });
});

describe("allFolderIds (R1 AC-004)", () => {
  // behavior: TC-008
  it("should return every folder id at any depth", () => {
    expect([...allFolderIds(tree)].sort()).toEqual(["f1", "f2", "f3"]);
  });
});

describe("resolveFolderTarget (R1 AC-004)", () => {
  // behavior: TC-008
  it("should return the folder itself, the parent folder of a nested leaf, or null for a root leaf, unknown id or null", () => {
    expect(resolveFolderTarget(tree, "f2")).toBe("f2");
    expect(resolveFolderTarget(tree, "deep")).toBe("f2");
    expect(resolveFolderTarget(tree, "in-f1")).toBe("f1");
    expect(resolveFolderTarget(tree, "root-leaf")).toBeNull();
    expect(resolveFolderTarget(tree, "ghost")).toBeNull();
    expect(resolveFolderTarget(tree, null)).toBeNull();
  });
});
