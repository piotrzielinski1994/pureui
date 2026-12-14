import { describe, expect, it, vi } from "vitest";

import {
  createDialogFolderPicker,
  createNoopFolderPicker,
} from "@/lib/tauri/folder-picker";

describe("createNoopFolderPicker", () => {
  // TC-013 -> AC-007 - behavior: the noop picker resolves null (no selection).
  it("should resolve to null when pick() is called", async () => {
    const picker = createNoopFolderPicker();

    await expect(picker.pick()).resolves.toBeNull();
  });
});

describe("createDialogFolderPicker (R1 AC-007)", () => {
  // side-effect-contract: TC-014 - the dialog is asked for one recursive directory.
  it("should resolve the picked path and request a recursive single directory if the dialog returns a string", async () => {
    const open = vi.fn().mockResolvedValue("C:/ws");

    await expect(createDialogFolderPicker(open).pick()).resolves.toBe("C:/ws");
    expect(open).toHaveBeenCalledWith({
      directory: true,
      multiple: false,
      recursive: true,
    });
  });

  // behavior: TC-014
  it("should resolve null if the dialog returns an array, null or rejects", async () => {
    const results = [
      vi.fn().mockResolvedValue(["a", "b"]),
      vi.fn().mockResolvedValue(null),
      vi.fn().mockRejectedValue(new Error("denied")),
    ];

    for (const open of results) {
      await expect(createDialogFolderPicker(open).pick()).resolves.toBeNull();
    }
  });
});
