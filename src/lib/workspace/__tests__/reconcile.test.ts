import { describe, expect, it } from "vitest";

import {
  emptyDirsAfterRemoval,
  type FileMap,
  parentDir,
  planReconcile,
  type ReconcileRules,
} from "@/index";

const managedFile = /(?:^|\/)folder\.json$|\.db\.json$|^ws\.workspace\.json$/;
const TREE_OWNED: ReconcileRules = { managedFile, dotenv: "tree-owned" };
const USER_OWNED: ReconcileRules = { managedFile, dotenv: "user-owned" };

describe("planReconcile common rules (R1 AC-005)", () => {
  // behavior: TC-009
  it("should write new and changed paths and leave unchanged paths in neither set", () => {
    const current: FileMap = {
      "same.db.json": "1",
      "changed.db.json": "old",
    };
    const next: FileMap = {
      "same.db.json": "1",
      "changed.db.json": "new",
      "added.db.json": "a",
    };

    const plan = planReconcile(current, next, TREE_OWNED);

    expect(plan.write).toEqual({
      "changed.db.json": "new",
      "added.db.json": "a",
    });
    expect(plan.remove).toEqual([]);
  });

  // behavior: TC-009
  it("should remove a managed orphan and keep unmanaged paths if they are absent from next", () => {
    const current: FileMap = {
      "ws.workspace.json": "{}",
      "gone.db.json": "{}",
      "notes.txt": "keep",
      ".git/config": "keep",
    };
    const next: FileMap = { "ws.workspace.json": "{}" };

    for (const rules of [TREE_OWNED, USER_OWNED]) {
      expect(planReconcile(current, next, rules).remove).toEqual([
        "gone.db.json",
      ]);
    }
  });

  // behavior: TC-009
  it("should remove the old managed paths and write the new ones if a folder moved", () => {
    const current: FileMap = {
      "src/folder.json": "s",
      "src/a.db.json": "a",
      "dst/folder.json": "d",
    };
    const next: FileMap = {
      "dst/folder.json": "d",
      "dst/src/folder.json": "s",
      "dst/src/a.db.json": "a",
    };

    for (const rules of [TREE_OWNED, USER_OWNED]) {
      const plan = planReconcile(current, next, rules);
      expect([...plan.remove].sort()).toEqual([
        "src/a.db.json",
        "src/folder.json",
      ]);
      expect(plan.write).toEqual({
        "dst/src/folder.json": "s",
        "dst/src/a.db.json": "a",
      });
    }
  });

  // behavior: TC-009
  it("should never remove the root .env under either dotenv policy", () => {
    const current: FileMap = { ".env": "K=v", "gone.db.json": "{}" };
    const next: FileMap = {};

    for (const rules of [TREE_OWNED, USER_OWNED]) {
      const plan = planReconcile(current, next, rules);
      expect(plan.remove).not.toContain(".env");
      expect(plan.remove).toContain("gone.db.json");
    }
  });
});

describe("planReconcile tree-owned dotenv (R1 AC-005)", () => {
  const current: FileMap = {
    "f/folder.json": "f",
    "f/.env": "K=v",
    "f/a.db.json": "a",
    "other/folder.json": "o",
  };

  // behavior: TC-010
  it("should remove a folder .env if its folder was renamed, moved or deleted", () => {
    const renamed: FileMap = {
      "g/folder.json": "f",
      "g/.env": "K=v",
      "g/a.db.json": "a",
      "other/folder.json": "o",
    };
    const moved: FileMap = {
      "other/folder.json": "o",
      "other/f/folder.json": "f",
      "other/f/.env": "K=v",
      "other/f/a.db.json": "a",
    };
    const deleted: FileMap = { "other/folder.json": "o" };

    for (const next of [renamed, moved, deleted]) {
      expect(planReconcile(current, next, TREE_OWNED).remove).toContain(
        "f/.env",
      );
    }
  });

  // behavior: TC-010
  it("should remove a folder .env if the folder survives but its dotenv was cleared", () => {
    const next: FileMap = {
      "f/folder.json": "f",
      "f/a.db.json": "a",
      "other/folder.json": "o",
    };

    expect(planReconcile(current, next, TREE_OWNED).remove).toEqual(["f/.env"]);
  });

  // behavior: TC-010
  it("should keep a stray .env in a dir without folder.json", () => {
    const strayCurrent: FileMap = {
      "stray/.env": "K=v",
      "stray/a.db.json": "a",
    };
    const next: FileMap = { "stray/a.db.json": "a" };

    expect(planReconcile(strayCurrent, next, TREE_OWNED).remove).not.toContain(
      "stray/.env",
    );
  });
});

describe("planReconcile user-owned dotenv (R1 AC-005)", () => {
  // behavior: TC-011
  it("should keep a folder .env if its folder.json survives in next", () => {
    const current: FileMap = {
      "api/folder.json": "api",
      "api/.env": "K=v",
      "old/folder.json": "o",
    };
    const next: FileMap = { "api/folder.json": "api", "new/folder.json": "o" };

    expect(planReconcile(current, next, USER_OWNED).remove).toEqual([
      "old/folder.json",
    ]);
  });

  // behavior: TC-011
  it("should keep a folder .env if a deeper folder in its subtree survives", () => {
    const current: FileMap = {
      "api/folder.json": "api",
      "api/.env": "K=v",
      "api/sub/folder.json": "sub",
    };
    const next: FileMap = { "api/sub/folder.json": "sub" };

    expect(planReconcile(current, next, USER_OWNED).remove).not.toContain(
      "api/.env",
    );
  });

  // behavior: TC-011
  it("should remove a folder .env if its whole folder subtree is gone from next", () => {
    const current: FileMap = {
      "bruno/folder.json": "b",
      "bruno/collections/as24/folder.json": "c",
      "bruno/collections/as24/.env": "K=v",
      "keep/folder.json": "k",
    };
    const next: FileMap = { "keep/folder.json": "k" };

    const remove = planReconcile(current, next, USER_OWNED).remove;

    expect(remove).toContain("bruno/collections/as24/.env");
    expect(remove).toContain("bruno/collections/as24/folder.json");
    expect(remove).toContain("bruno/folder.json");
  });
});

describe("parentDir / emptyDirsAfterRemoval (R1 AC-005)", () => {
  // behavior: TC-012
  it("should return the directory of a nested path and null for a root path", () => {
    expect(parentDir("a/b/c.db.json")).toBe("a/b");
    expect(parentDir("ws.workspace.json")).toBeNull();
  });

  // behavior: TC-012
  it("should list emptied dirs deepest first", () => {
    const next: FileMap = { "ws.workspace.json": "{}" };
    const removed = ["src/nested/get.db.json", "src/nested/folder.json"];

    expect(emptyDirsAfterRemoval(next, removed)).toEqual(["src/nested", "src"]);
  });

  // behavior: TC-012
  it("should not list a dir that keeps a surviving file at any depth", () => {
    expect(
      emptyDirsAfterRemoval({ "src/stay.db.json": "{}" }, ["src/gone.db.json"]),
    ).toEqual([]);
    expect(
      emptyDirsAfterRemoval({ "src/sub/stay.db.json": "{}" }, [
        "src/sub/gone.db.json",
        "src/top.db.json",
      ]),
    ).toEqual([]);
  });
});
