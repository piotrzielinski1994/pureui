import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  FindBar,
  FindBarClose,
  FindBarCount,
  FindBarInput,
  FindBarNext,
  FindBarPrevious,
  type FindBarProps,
} from "@/index";

type Handlers = Pick<
  FindBarProps,
  "onQueryChange" | "onNext" | "onPrev" | "onClose" | "onSubmit"
>;

function handlers(): Handlers {
  return {
    onQueryChange: vi.fn(),
    onNext: vi.fn(),
    onPrev: vi.fn(),
    onClose: vi.fn(),
    onSubmit: vi.fn(),
  };
}

function renderBar(
  props: { query: string; activeIndex: number; total: number },
  fns: Handlers = handlers(),
  input: { autoFocus?: boolean } = {},
) {
  render(
    <FindBar
      data-testid="bar"
      query={props.query}
      activeIndex={props.activeIndex}
      total={props.total}
      onQueryChange={fns.onQueryChange}
      onNext={fns.onNext}
      onPrev={fns.onPrev}
      onClose={fns.onClose}
      onSubmit={fns.onSubmit}
    >
      <FindBarInput {...input} />
      <FindBarCount data-testid="count" />
      <FindBarPrevious />
      <FindBarNext />
      <FindBarClose />
    </FindBar>,
  );
  return fns;
}

const findInput = () => screen.getByRole("textbox", { name: "Find" });

describe("FindBar (R1 AC-009)", () => {
  // behavior: TC-018
  it("should show the query, the active/total count and an autofocused input without autofill if rendered with matches", () => {
    renderBar({ query: "ada", activeIndex: 2, total: 3 });

    const input = findInput();
    expect(input).toHaveValue("ada");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(input).toHaveAttribute("autocorrect", "off");
    expect(input).toHaveAttribute("autocapitalize", "off");
    expect(input).toHaveAttribute("spellcheck", "false");
    expect(input).toHaveAttribute("data-1p-ignore");
    expect(input).toHaveAttribute("data-lpignore");
    expect(input).not.toHaveClass("text-destructive");
    expect(screen.getByTestId("count")).toHaveTextContent(/^2\/3$/);
    expect(
      screen.getByRole("button", { name: "Previous match" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next match" })).toBeEnabled();
  });

  // behavior: TC-018
  it("should not focus the input if autoFocus is false", () => {
    renderBar({ query: "", activeIndex: 0, total: 0 }, handlers(), {
      autoFocus: false,
    });

    expect(findInput()).not.toHaveFocus();
  });

  // side-effect-contract: TC-018 - keys and buttons report to the caller's handlers.
  it("should call onSubmit, onClose, onNext, onPrev and onQueryChange if the user acts on the bar", async () => {
    const user = userEvent.setup();
    const fns = renderBar({ query: "ada", activeIndex: 2, total: 3 });

    fireEvent.keyDown(findInput(), { key: "Enter" });
    fireEvent.keyDown(findInput(), { key: "Enter", shiftKey: true });
    fireEvent.keyDown(findInput(), { key: "Escape" });
    await user.click(screen.getByRole("button", { name: "Next match" }));
    await user.click(screen.getByRole("button", { name: "Previous match" }));
    await user.click(screen.getByRole("button", { name: "Close find" }));
    await user.type(findInput(), "x");

    expect(fns.onSubmit).toHaveBeenNthCalledWith(1, false);
    expect(fns.onSubmit).toHaveBeenNthCalledWith(2, true);
    expect(fns.onClose).toHaveBeenCalledTimes(2);
    expect(fns.onNext).toHaveBeenCalledTimes(1);
    expect(fns.onPrev).toHaveBeenCalledTimes(1);
    expect(fns.onQueryChange).toHaveBeenLastCalledWith("adax");
  });

  // behavior: TC-018
  it("should disable previous/next and mark the query destructive if a non-empty query has no matches", () => {
    renderBar({ query: "zzz", activeIndex: 0, total: 0 });

    expect(findInput()).toHaveClass("text-destructive");
    expect(screen.getByTestId("count")).toHaveTextContent(/^0\/0$/);
    expect(
      screen.getByRole("button", { name: "Previous match" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next match" })).toBeDisabled();
  });

  // behavior: TC-018
  it("should not mark an empty query destructive if there are no matches", () => {
    renderBar({ query: "", activeIndex: 0, total: 0 });

    expect(findInput()).not.toHaveClass("text-destructive");
  });

  // behavior: TC-018
  it("should throw if a part is rendered outside FindBar", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<FindBarInput />)).toThrow(
      "FindBar parts must be rendered inside <FindBar>",
    );
  });

  // behavior: TC-018
  it("should merge the caller's className last and spread native props on every part", () => {
    const fns = handlers();
    render(
      <FindBar
        data-testid="bar"
        className="bg-muted"
        query="ada"
        activeIndex={1}
        total={3}
        onQueryChange={fns.onQueryChange}
        onNext={fns.onNext}
        onPrev={fns.onPrev}
        onClose={fns.onClose}
      >
        <FindBarInput className="custom-input" data-testid="input" />
        <FindBarCount className="custom-count" data-testid="count" />
        <FindBarPrevious className="custom-prev" data-testid="prev" />
        <FindBarNext className="custom-next" data-testid="next" />
        <FindBarClose className="custom-close" data-testid="close" />
      </FindBar>,
    );

    const bar = screen.getByTestId("bar");
    expect(bar).toHaveClass("bg-muted");
    expect(bar).not.toHaveClass("bg-background");
    expect(screen.getByTestId("input")).toHaveClass("custom-input");
    expect(screen.getByTestId("count")).toHaveClass("custom-count");
    expect(screen.getByTestId("prev")).toHaveClass("custom-prev");
    expect(screen.getByTestId("next")).toHaveClass("custom-next");
    expect(screen.getByTestId("close")).toHaveClass("custom-close");
  });
});
