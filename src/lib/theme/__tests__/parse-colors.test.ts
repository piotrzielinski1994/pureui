import { describe, expect, it } from "vitest";

import {
  DEFAULT_THEME_COLORS,
  parseFlatThemeColors,
  parseThemeColors,
} from "@/index";

const section = (tokens: unknown = {}, editor: unknown = {}) => ({
  tokens,
  editor,
});

describe("parseThemeColors (R11 AC-001)", () => {
  // behavior: TC-001
  it("should return the parsed value if the text is the default two-section colors", () => {
    expect(parseThemeColors(JSON.stringify(DEFAULT_THEME_COLORS))).toEqual(
      DEFAULT_THEME_COLORS,
    );
  });

  // behavior: TC-001
  it("should keep an unknown token key if the value is otherwise valid", () => {
    const value = {
      light: section({ primary: "red", "legacy-token": "x" }),
      dark: section(),
    };

    expect(parseThemeColors(JSON.stringify(value))).toEqual(value);
  });

  // behavior: TC-002
  it.each([
    ["malformed JSON", "{ not json"],
    ["a top-level array", "[]"],
    ["a top-level null", "null"],
    ["a top-level number", "42"],
    ["a missing dark mode", JSON.stringify({ light: section() })],
    [
      "a missing editor section",
      JSON.stringify({ light: { tokens: {} }, dark: section() }),
    ],
    [
      "an array tokens section",
      JSON.stringify({ light: section([]), dark: section() }),
    ],
    ["an array mode", JSON.stringify({ light: [], dark: section() })],
    [
      "a non-string token value",
      JSON.stringify({ light: section({ primary: 42 }), dark: section() }),
    ],
    [
      "a null editor value",
      JSON.stringify({ light: section({}, { caret: null }), dark: section() }),
    ],
  ])("should return null if the text has %s", (_label, text) => {
    expect(parseThemeColors(text)).toBeNull();
  });
});

describe("parseFlatThemeColors (R11 AC-002)", () => {
  // behavior: TC-003
  it("should return the parsed value if each mode is a flat string map", () => {
    const value = { light: { primary: "x" }, dark: {} };

    expect(parseFlatThemeColors(JSON.stringify(value))).toEqual(value);
  });

  // behavior: TC-003
  it.each([
    ["malformed JSON", "{ not json"],
    ["a missing dark mode", JSON.stringify({ light: {} })],
    ["an array mode", JSON.stringify({ light: [], dark: {} })],
    [
      "a non-string token value",
      JSON.stringify({ light: { primary: 42 }, dark: {} }),
    ],
    [
      "a two-section value",
      JSON.stringify({ light: section({ primary: "x" }), dark: section() }),
    ],
  ])("should return null if the flat text has %s", (_label, text) => {
    expect(parseFlatThemeColors(text)).toBeNull();
  });
});
