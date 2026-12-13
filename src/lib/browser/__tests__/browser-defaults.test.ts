import { describe, expect, it } from "vitest";

import {
  installBrowserDefaultGuards,
  isReservedBrowserShortcut,
} from "@/lib/browser/browser-defaults";

describe("isReservedBrowserShortcut", () => {
  it("should return true if the combo is reload (Ctrl+R)", () => {
    expect(
      isReservedBrowserShortcut({ key: "r", metaKey: false, ctrlKey: true }),
    ).toBe(true);
  });
});

describe("installBrowserDefaultGuards", () => {
  // side-effect-contract: a right-click context menu is suppressed app-wide
  it("should prevent the default context menu if one is requested", () => {
    const cleanup = installBrowserDefaultGuards(window);

    const event = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    cleanup();
  });

  // side-effect-contract: Cmd+F never reaches the native WKWebView find-in-page (AC-001, TC-001)
  it("should prevent the default if Cmd+F fires", () => {
    const cleanup = installBrowserDefaultGuards(window);

    const event = new KeyboardEvent("keydown", {
      key: "f",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    cleanup();
  });

  // side-effect-contract: the other reserved combos (reload/zoom) are blocked too (AC-002, TC-001)
  it("should prevent the default if a reserved browser shortcut fires", () => {
    const cleanup = installBrowserDefaultGuards(window);

    const reload = new KeyboardEvent("keydown", {
      key: "r",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(reload);
    expect(reload.defaultPrevented).toBe(true);

    const zoom = new KeyboardEvent("keydown", {
      key: "=",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(zoom);
    expect(zoom.defaultPrevented).toBe(true);

    cleanup();
  });

  // side-effect-contract: a text-editing shortcut passes through untouched (TC-002)
  it("should not prevent the default if a text-editing shortcut fires", () => {
    const cleanup = installBrowserDefaultGuards(window);

    const event = new KeyboardEvent("keydown", {
      key: "c",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    cleanup();
  });

  // side-effect-contract: a bare key with no modifier passes through untouched (TC-002)
  it("should not prevent the default if a bare f (no modifier) fires", () => {
    const cleanup = installBrowserDefaultGuards(window);

    const event = new KeyboardEvent("keydown", {
      key: "f",
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    cleanup();
  });

  // side-effect-contract: cleanup detaches the listeners so events flow normally again
  it("should stop suppressing once cleanup runs", () => {
    const cleanup = installBrowserDefaultGuards(window);
    cleanup();

    const event = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);
    const reload = new KeyboardEvent("keydown", {
      key: "r",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(reload);

    expect(event.defaultPrevented).toBe(false);
    expect(reload.defaultPrevented).toBe(false);
  });
});
