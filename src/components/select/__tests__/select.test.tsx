import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Select, SelectTrigger, SelectValue } from "@/components/select/select";

describe("Select", () => {
  it("should render a trigger with the combobox role carrying the border-input token", () => {
    render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Pick one" />
        </SelectTrigger>
      </Select>,
    );

    const trigger = screen.getByRole("combobox");

    expect(trigger).toBeInTheDocument();
    expect(trigger.className).toContain("border-input");
  });
});
