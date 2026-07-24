import { describe, expect, it } from "vitest";

import { safeNormalize } from "@/lib/shortcuts/normalize";

describe("safeNormalize", () => {
  it("should return a normalized string if the input is a valid hotkey", () => {
    expect(safeNormalize("Mod+J")).toBe("Mod+J");
  });

  it("should canonicalize a lower-case modifier+key into the registry form", () => {
    expect(safeNormalize("mod+j")).toBe("Mod+J");
  });

  it("should return null if the input is garbage", () => {
    expect(safeNormalize("NotAKey++")).toBeNull();
  });

  it("should return null if the input is an empty string", () => {
    expect(safeNormalize("")).toBeNull();
  });

  it("should allow the ContextMenu key despite the Unknown key warning", () => {
    expect(safeNormalize("ContextMenu")).toBe("ContextMenu");
  });

  it("should allow a modified ContextMenu binding", () => {
    expect(safeNormalize("Shift+ContextMenu")).toBe("Shift+ContextMenu");
  });

  it("should allow a single-character punctuation key not in the known set", () => {
    // The apostrophe/quote key is a real physical key that @tanstack/hotkeys
    // matches and displays, but it's absent from its known-key set, so it only
    // triggers a soft "Unknown key" autocomplete warning - it must still bind.
    expect(safeNormalize("Mod+'")).toBe("Mod+'");
  });

  it("should allow other single-character keys despite the Unknown key warning", () => {
    expect(safeNormalize("Mod+?")).toBe("Mod+?");
    expect(safeNormalize("Mod+Alt+!")).toBe("Mod+Alt+!");
  });

  it("should still reject a multi-character unknown key as garbage", () => {
    expect(safeNormalize("Mod+ZZZ")).toBeNull();
    expect(safeNormalize("GARBAGE")).toBeNull();
  });
});
