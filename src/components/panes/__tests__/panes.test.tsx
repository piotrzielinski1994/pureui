import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  Pane,
  PaneLayoutView,
  useIsPaneDimmed,
  useIsPaneFocused,
} from "@/components/panes/panes";
import type { PaneLayout } from "@/lib/workspace/panes";

function Probe() {
  return (
    <span>
      {useIsPaneFocused() ? "focused" : "unfocused"}
      {useIsPaneDimmed() ? " dimmed" : ""}
    </span>
  );
}

const layout: PaneLayout = {
  kind: "split",
  id: "s1",
  orientation: "horizontal",
  ratio: 0.5,
  first: { kind: "pane", paneId: "a" },
  second: { kind: "pane", paneId: "b" },
};

function renderPanes(focused: string, onActivate = vi.fn()) {
  render(
    <PaneLayoutView
      layout={layout}
      renderPane={(paneId) => (
        <Pane
          paneId={paneId}
          isFocused={paneId === focused}
          paneCount={2}
          onActivate={onActivate}
        >
          <button type="button">{paneId}</button>
          <Probe />
        </Pane>
      )}
    />,
  );
  return onActivate;
}

describe("panes", () => {
  it("should render every leaf with a divider between them", () => {
    renderPanes("a");
    expect(screen.getAllByRole("region", { name: "Pane" })).toHaveLength(2);
    expect(
      screen.getByRole("separator", { name: "Resize panes" }),
    ).toBeInTheDocument();
  });

  it("should report focus and dimming per pane", () => {
    renderPanes("a");
    const [a, b] = screen.getAllByRole("region", { name: "Pane" });
    expect(a).toHaveTextContent("focused");
    expect(a).not.toHaveTextContent("dimmed");
    expect(b).toHaveTextContent("unfocused dimmed");
  });

  it("should activate a pane on pointer down and on focus inside it", () => {
    const onActivate = renderPanes("a");
    fireEvent.pointerDown(screen.getByRole("button", { name: "b" }));
    screen.getByRole("button", { name: "a" }).focus();
    expect(onActivate.mock.calls.map(([id]) => id)).toEqual(["b", "a"]);
  });

  it("should read as focused outside any pane", () => {
    render(<Probe />);
    expect(screen.getByText("focused")).toBeInTheDocument();
  });
});
