import type { TwoSectionColors } from "@/lib/theme/overrides";
import type { AppTokenName, EditorTokenName } from "@/lib/theme/theme-defaults";

export type FlatThemeColors<A extends string = AppTokenName> = {
  light: Partial<Record<A, string>>;
  dark: Partial<Record<A, string>>;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringMap(value: unknown): boolean {
  return (
    isObject(value) &&
    Object.values(value).every((entry) => typeof entry === "string")
  );
}

function parseModes<T>(
  text: string,
  isMode: (mode: unknown) => boolean,
): T | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isObject(parsed) || !isMode(parsed.light) || !isMode(parsed.dark)) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

export function parseThemeColors<
  A extends string = AppTokenName,
  E extends string = EditorTokenName,
>(text: string): TwoSectionColors<A, E> | null {
  return parseModes(
    text,
    (mode) =>
      isObject(mode) && isStringMap(mode.tokens) && isStringMap(mode.editor),
  );
}

export function parseFlatThemeColors<A extends string = AppTokenName>(
  text: string,
): FlatThemeColors<A> | null {
  return parseModes(text, isStringMap);
}
