import { describe, expect, it } from "vitest";

import { createNoopFolderPicker } from "@/lib/tauri/folder-picker";

describe("createNoopFolderPicker", () => {
  // TC-013 -> AC-007 - behavior: the noop picker resolves null (no selection).
  it("should resolve to null when pick() is called", async () => {
    const picker = createNoopFolderPicker();

    await expect(picker.pick()).resolves.toBeNull();
  });
});
