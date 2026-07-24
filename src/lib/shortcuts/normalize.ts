import { normalizeHotkey, validateHotkey } from "@tanstack/hotkeys";

const ALLOWED_UNKNOWN_KEYS = new Set(["ContextMenu"]);

// @tanstack/hotkeys emits an "Unknown key" warning for any key outside its
// hard-coded known-key set (built for type-safe autocomplete), yet it still
// matches, normalizes, and displays those keys at runtime. A single-character
// final key (e.g. "'", "?", "!") is always a real physical key, so we accept
// it despite the warning; multi-character unknowns (e.g. "ZZZ") are garbage.
function isAcceptableUnknownKey(hotkey: string): boolean {
  const finalKey = hotkey.split("+").pop() ?? "";
  return ALLOWED_UNKNOWN_KEYS.has(finalKey) || finalKey.length === 1;
}

export function safeNormalize(hotkey: string): string | null {
  if (typeof hotkey !== "string" || hotkey.length === 0) {
    return null;
  }
  const result = validateHotkey(hotkey);
  const hasUnknownKey = result.warnings.some(
    (warning) =>
      warning.includes("Unknown key") && !isAcceptableUnknownKey(hotkey),
  );
  if (!result.valid || hasUnknownKey) {
    return null;
  }
  return normalizeHotkey(hotkey);
}
