import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import * as pureui from "@/index";
import { ThemeModePicker, ThemeModePickerItem } from "@/index";

const group = () => screen.getByRole("group", { name: "Theme mode" });
const button = (name: string) => screen.getByRole("button", { name });

describe("ThemeModePicker (R11 AC-003..AC-005)", () => {
  // behavior: TC-004
  it("should render Light, Dark and System with only Dark pressed if value is dark", () => {
    render(<ThemeModePicker value="dark" onValueChange={vi.fn()} />);

    const buttons = within(group()).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual([
      "Light",
      "Dark",
      "System",
    ]);
    expect(button("Light")).toHaveAttribute("aria-pressed", "false");
    expect(button("Dark")).toHaveAttribute("aria-pressed", "true");
    expect(button("System")).toHaveAttribute("aria-pressed", "false");
  });

  // side-effect-contract: TC-005 - the click reports the mode to the caller's setter.
  it("should call onValueChange once with the clicked mode if any button is clicked, also the active one", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<ThemeModePicker value="system" onValueChange={onValueChange} />);

    await user.click(button("Light"));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenLastCalledWith("light");

    await user.click(button("System"));
    expect(onValueChange).toHaveBeenCalledTimes(2);
    expect(onValueChange).toHaveBeenLastCalledWith("system");
  });

  // behavior: TC-006
  it("should render pureui Buttons with left dividers, filled active and outline inactive, no rounding, if rendered with a className", () => {
    render(
      <ThemeModePicker value="dark" onValueChange={vi.fn()} className="mt-3" />,
    );

    const buttons = within(group()).getAllByRole("button");
    expect(buttons).toHaveLength(3);
    for (const b of buttons) {
      expect(b).toHaveAttribute("data-slot", "button");
      expect(b).toHaveClass(
        "border-0",
        "border-l",
        "border-l-border",
        "first:border-l-0",
      );
      expect(b.className).not.toMatch(/rounded/);
    }
    expect(button("Dark")).toHaveClass("bg-primary");
    expect(button("Light")).toHaveClass("bg-background");
    expect(button("System")).toHaveClass("bg-background");
    expect(group()).toHaveClass("flex", "mt-3");
    expect(group().className).not.toMatch(/rounded/);
  });

  // behavior: TC-007
  it("should render only the given item if ThemeModePickerItem children are passed", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <ThemeModePicker value="dark" onValueChange={onValueChange}>
        <ThemeModePickerItem value="dark">Night</ThemeModePickerItem>
      </ThemeModePicker>,
    );

    const buttons = within(group()).getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(button("Night")).toHaveAttribute("aria-pressed", "true");

    await user.click(button("Night"));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenLastCalledWith("dark");
  });

  // behavior: TC-007
  it("should throw if ThemeModePickerItem is rendered outside ThemeModePicker", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() =>
      render(<ThemeModePickerItem value="dark">Night</ThemeModePickerItem>),
    ).toThrow(
      "ThemeModePicker parts must be rendered inside <ThemeModePicker>",
    );
  });
});

describe("pureui exports (R11 AC-007)", () => {
  // behavior: TC-008
  it.each([
    "ThemeModePicker",
    "ThemeModePickerItem",
    "parseThemeColors",
    "parseFlatThemeColors",
  ])(
    "should export %s as a function if imported from the package index",
    (name) => {
      expect(typeof (pureui as Record<string, unknown>)[name]).toBe("function");
    },
  );
});
