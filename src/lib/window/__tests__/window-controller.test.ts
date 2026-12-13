import { describe, expect, it } from "vitest";

import { createNoopWindowController } from "@/lib/window/window-controller";

// The noop controller is the non-Tauri fallback used when the app runs outside
// a Tauri window (browser/dev): windowed, and every call a safe no-op.
describe("createNoopWindowController", () => {
  it("should resolve isFullscreen to false", async () => {
    const controller = createNoopWindowController();

    await expect(controller.isFullscreen()).resolves.toBe(false);
    await expect(controller.setFullscreen(true)).resolves.toBeUndefined();
    const unsubscribe = await controller.onFullscreenChange(() => {});
    expect(unsubscribe()).toBeUndefined();
  });
});
