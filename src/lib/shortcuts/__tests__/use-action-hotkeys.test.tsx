import {
  HotkeysProvider,
  type UseHotkeyOptions,
} from "@tanstack/react-hotkeys";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { useActionHotkeys } from "@/lib/shortcuts/use-action-hotkeys";

// The pureui hook takes the RESOLVED effective map as an ARGUMENT: it does NOT
// read settings, has no SettingsProvider, no resolveShortcuts and no registry.
// So every test builds a SYNTHETIC effective map inline + mounts a real
// HotkeysProvider (the system under test is never mocked).
//
// jsdom reports a non-mac platform, so the library resolves Mod -> Control
// (pureui learnings + the app hook tests). We fire Control+J to trigger a
// "Mod+J" binding, Control+K for "Mod+K", Control+W for "Mod+W".

type ActionId = "save" | "close" | "toggle";
type Effective = Record<ActionId, string[]>;
type Handlers = Partial<Record<ActionId, () => void>>;

function Harness({
  handlers,
  effective,
  options,
}: {
  handlers: Handlers;
  effective: Effective;
  options?: UseHotkeyOptions;
}) {
  useActionHotkeys(handlers, effective, options);
  return (
    <div>
      <span data-testid="ready">ready</span>
      <input data-testid="text-input" aria-label="field" />
    </div>
  );
}

function renderHarness(
  handlers: Handlers,
  effective: Effective,
  options?: UseHotkeyOptions,
) {
  return render(
    <HotkeysProvider>
      <Harness handlers={handlers} effective={effective} options={options} />
    </HotkeysProvider>,
  );
}

describe("useActionHotkeys", () => {
  // AC-004 / TC-004 - behavior
  it("should call the handler once if the action's bound hotkey is pressed", async () => {
    const user = userEvent.setup();
    const save = vi.fn();

    renderHarness({ save }, { save: ["Mod+J"], close: [], toggle: [] });
    await screen.findByTestId("ready");

    await user.keyboard("{Control>}j{/Control}");

    expect(save).toHaveBeenCalledTimes(1);
  });

  // AC-004 / TC-006 - behavior: one definition per bound hotkey.
  it("should call the handler on each bound hotkey if the action has several", async () => {
    const user = userEvent.setup();
    const save = vi.fn();

    renderHarness(
      { save },
      { save: ["Mod+J", "Mod+K"], close: [], toggle: [] },
    );
    await screen.findByTestId("ready");

    await user.keyboard("{Control>}j{/Control}");
    await user.keyboard("{Control>}k{/Control}");

    expect(save).toHaveBeenCalledTimes(2);
  });

  // AC-005 - behavior: the options are genuinely FORWARDED to useHotkeys. This
  // uses a NON-default value ({ ignoreInputs: false }): the library default for a
  // bare single key is ignoreInputs=true (suppressed while typing), so a bare key
  // that DOES fire while focus is in an input can only happen if the passed option
  // reached useHotkeys. Dropping the options arg would leave the default and this
  // would fail - so it guards the forwarding, unlike the default-valued cases.
  it("should fire a bare-key binding while typing if ignoreInputs is explicitly false", async () => {
    const user = userEvent.setup();
    const toggle = vi.fn();

    renderHarness(
      { toggle },
      { save: [], close: [], toggle: ["p"] },
      { ignoreInputs: false },
    );
    await screen.findByTestId("ready");

    await user.click(screen.getByTestId("text-input"));
    await user.keyboard("p");

    expect(toggle).toHaveBeenCalledTimes(1);
  });
});
