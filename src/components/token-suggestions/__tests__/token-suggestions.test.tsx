import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  TokenSuggestion,
  TokenSuggestionName,
  TokenSuggestionSource,
  TokenSuggestions,
} from "@/index";

const ITEMS = [
  { name: "BASE_URL", source: "Collection" },
  { name: "process.env.HOST", source: ".env" },
  { name: "process.env.TOKEN", source: "" },
];

function List({
  activeIndex,
  onActivate = () => {},
  onPick = () => {},
}: {
  activeIndex: number;
  onActivate?: (index: number) => void;
  onPick?: (name: string) => void;
}) {
  return (
    <TokenSuggestions activeIndex={activeIndex} onActivate={onActivate}>
      {ITEMS.map((item, index) => (
        <TokenSuggestion
          key={item.name}
          index={index}
          onPick={() => onPick(item.name)}
        >
          <TokenSuggestionName className="text-amber-500">
            {item.name}
          </TokenSuggestionName>
          <TokenSuggestionSource data-testid={`source-${index}`}>
            {item.source}
          </TokenSuggestionSource>
        </TokenSuggestion>
      ))}
    </TokenSuggestions>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TokenSuggestions (R1 AC-011)", () => {
  // behavior: TC-020
  it("should render a labelled listbox whose active option is selected", () => {
    render(<List activeIndex={1} />);

    expect(
      screen.getByRole("listbox", { name: "Token suggestions" }),
    ).toBeInTheDocument();
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(
      options.map((option) => option.getAttribute("aria-selected")),
    ).toEqual(["false", "true", "false"]);
    expect(screen.getByText("process.env.HOST")).toHaveClass("text-amber-500");
  });

  // behavior: TC-020
  it("should call onPick once with default prevented if an option gets mousedown", () => {
    const onPick = vi.fn();
    render(<List activeIndex={0} onPick={onPick} />);

    const notPrevented = fireEvent.mouseDown(screen.getAllByRole("option")[2]);

    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith("process.env.TOKEN");
    expect(notPrevented).toBe(false);
  });

  // side-effect-contract: TC-020 - hovering reports the option index to the caller.
  it("should call onActivate with the option index if the pointer enters an option", () => {
    const onActivate = vi.fn();
    render(<List activeIndex={2} onActivate={onActivate} />);

    fireEvent.mouseEnter(screen.getAllByRole("option")[0]);

    expect(onActivate).toHaveBeenCalledWith(0);
  });

  // side-effect-contract: TC-020 - the browser scroll API is the observable effect.
  it("should scroll the newly active option into view if activeIndex changes", () => {
    const scroll = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(() => {});
    const { rerender } = render(<List activeIndex={1} />);
    scroll.mockClear();

    rerender(<List activeIndex={2} />);

    expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
    const scrolled = scroll.mock.contexts.at(-1) as Element;
    expect(scrolled.contains(screen.getAllByRole("option")[2])).toBe(true);
  });

  // behavior: TC-020
  it("should render no source element if the source text is empty", () => {
    render(<List activeIndex={0} />);

    expect(screen.getByTestId("source-0")).toHaveTextContent("Collection");
    expect(screen.queryByTestId("source-2")).toBeNull();
  });
});
