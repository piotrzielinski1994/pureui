import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import * as pureui from "@/index";
import {
  useWindowController,
  type WindowController,
  WindowControllerProvider,
  WindowFullscreenSync,
} from "@/index";

const windowDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function createFakeController(fullscreen = false) {
  const unsubscribe = vi.fn();
  let listener: ((value: boolean) => void) | undefined;
  const controller = {
    isFullscreen: vi.fn(async () => fullscreen),
    setFullscreen: vi.fn(async (_value: boolean) => {}),
    onFullscreenChange: vi.fn(async (next: (value: boolean) => void) => {
      listener = next;
      return unsubscribe;
    }),
  } satisfies WindowController;
  return {
    controller,
    unsubscribe,
    emit(value: boolean) {
      if (!listener) {
        throw new Error("emit called before WindowFullscreenSync subscribed");
      }
      listener(value);
    },
  };
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("WindowControllerProvider (R4 AC-001)", () => {
  // behavior: TC-001
  it("should hand the provided controller to useWindowController if rendered inside the provider", async () => {
    const fake = createFakeController(true);
    let seen: WindowController | undefined;

    function Probe() {
      const controller = useWindowController();
      const [value, setValue] = useState("pending");
      seen = controller;
      useEffect(() => {
        controller.isFullscreen().then((result) => setValue(String(result)));
      }, [controller]);
      return <span data-testid="fullscreen">{value}</span>;
    }

    render(
      <WindowControllerProvider controller={fake.controller}>
        <Probe />
      </WindowControllerProvider>,
    );

    expect(await screen.findByText("true")).toBeInTheDocument();
    expect(seen).toBe(fake.controller);
    expect(fake.controller.isFullscreen).toHaveBeenCalledTimes(1);
  });
});

describe("useWindowController outside a provider (R4 AC-002)", () => {
  // behavior: TC-002
  it("should return a noop controller if no provider is mounted", async () => {
    let seen: WindowController | undefined;

    function Probe() {
      seen = useWindowController();
      return null;
    }

    render(<Probe />);
    if (!seen) {
      throw new Error("probe did not render");
    }

    await expect(seen.isFullscreen()).resolves.toBe(false);
    await expect(seen.setFullscreen(true)).resolves.toBeUndefined();
    const unsubscribe = await seen.onFullscreenChange(() => {});
    expect(unsubscribe()).toBeUndefined();
  });
});

