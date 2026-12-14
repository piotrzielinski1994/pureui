import { describe, expect, it } from "vitest";

import { createInMemoryWorkspaceFs, type ReconcileRules } from "@/index";

const RULES: ReconcileRules = {
  managedFile: /(?:^|\/)folder\.json$|\.db\.json$/,
  dotenv: "tree-owned",
};

describe("createInMemoryWorkspaceFs (R1 AC-006)", () => {
  // behavior: TC-013
  it("should return an error naming the path if the workspace is unknown", async () => {
    const fs = createInMemoryWorkspaceFs({}, RULES);

    expect(await fs.readWorkspace("/ws")).toEqual({
      ok: false,
      error: "No workspace at /ws",
    });
  });

  // behavior: TC-013
  it("should keep unmanaged files and drop managed orphans if a workspace is written", async () => {
    const fs = createInMemoryWorkspaceFs(
      { "/ws": { "notes.txt": "n", "a.db.json": "a" } },
      RULES,
    );

    const write = await fs.writeWorkspace("/ws", { "b.db.json": "b" });

    expect(write).toEqual({ ok: true });
    expect(await fs.readWorkspace("/ws")).toEqual({
      ok: true,
      files: { "notes.txt": "n", "b.db.json": "b" },
    });
  });

  // behavior: TC-013
  it("should set the root .env and keep the other files if writeEnv is called", async () => {
    const fs = createInMemoryWorkspaceFs(
      { "/ws": { "b.db.json": "b" } },
      RULES,
    );

    const write = await fs.writeEnv("/ws", "K=v");

    expect(write).toEqual({ ok: true });
    expect(await fs.readWorkspace("/ws")).toEqual({
      ok: true,
      files: { "b.db.json": "b", ".env": "K=v" },
    });
  });
});
