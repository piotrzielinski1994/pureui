import { EditorState } from "@codemirror/state";
import { EditorView, runScopeHandlers } from "@codemirror/view";
import { fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { editorFind } from "@/index";

// jsdom reports an empty navigator.platform, so CodeMirror maps "Mod" to Ctrl.
const OPEN_KEY = "Mod-f";

let view: EditorView | null = null;

afterEach(() => {
  view?.destroy();
  view = null;
});

function mountEditor(onOpen?: () => void) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  view = new EditorView({
    state: EditorState.create({
      doc: "ada lovelace, ada byron, augusta ada",
      extensions: [editorFind(OPEN_KEY, { onOpen })],
    }),
    parent: container,
  });
  return { view, container };
}

function pressOpenKey(target: EditorView) {
  target.focus();
  runScopeHandlers(
    target,
    new KeyboardEvent("keydown", { key: "f", code: "KeyF", ctrlKey: true }),
    "editor",
  );
}

async function openFind(container: HTMLElement, target: EditorView) {
  pressOpenKey(target);
  await waitFor(() => {
    expect(
      container.querySelector('.cm-pureui-find input[aria-label="Find"]'),
    ).not.toBeNull();
  });
  return {
    panel: () => container.querySelector<HTMLElement>(".cm-pureui-find"),
    input: () =>
      container.querySelector<HTMLInputElement>(
        '.cm-pureui-find input[aria-label="Find"]',
      ) as HTMLInputElement,
  };
}

describe("editorFind (R1 AC-010)", () => {
  // behavior: TC-019
  it("should open a top cm-pureui-find panel with the FindBar and no default search panel if the open key is pressed", async () => {
    const { view, container } = mountEditor();

    expect(container.querySelector(".cm-pureui-find")).toBeNull();

    const { panel } = await openFind(container, view);

    expect(container.querySelector(".cm-panels-top")?.contains(panel())).toBe(
      true,
    );
    expect(container.querySelector(".cm-search")).toBeNull();
  });

  // behavior: TC-019
  it("should count the match at the cursor and cycle on Enter if a query is typed", async () => {
    const user = userEvent.setup();
    const { view, container } = mountEditor();
    const { panel, input } = await openFind(container, view);

    await user.type(input(), "ada");

    await waitFor(() => {
      expect(panel()?.textContent).toMatch(/1\/3/);
    });

    fireEvent.keyDown(input(), { key: "Enter" });

    await waitFor(() => {
      expect(panel()?.textContent).toMatch(/2\/3/);
    });
  });

  // behavior: TC-019
  it("should close the panel and focus the editor if Escape is pressed", async () => {
    const { view, container } = mountEditor();
    const { input } = await openFind(container, view);

    fireEvent.keyDown(input(), { key: "Escape" });

    await waitFor(() => {
      expect(container.querySelector(".cm-pureui-find")).toBeNull();
    });
    expect(view.hasFocus).toBe(true);
  });

  // side-effect-contract: TC-019 - the caller's open hook runs once per open.
  it("should call onOpen once if the panel is opened", async () => {
    const onOpen = vi.fn();
    const { view, container } = mountEditor(onOpen);

    await openFind(container, view);

    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
