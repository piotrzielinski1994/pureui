import { describe, expect, it } from "vitest";
import { parseLogLine } from "@/lib/logging/log-line";

const TS = "2026-07-10T12:34:56Z";

describe("parseLogLine - app line shapes", () => {
  // behavior: a free-form recv line splits into timestamp/level/message with no kv.
  it("should parse a free-form line into timestamp, level and message with no kv", () => {
    const raw = `[${TS}][INFO] recv GET https://example.com/api/users (200 in 12ms)`;

    const line = parseLogLine(raw, 3);

    expect(line).toEqual({
      raw,
      timestamp: TS,
      level: "info",
      message: "recv GET https://example.com/api/users (200 in 12ms)",
      kv: {},
    });
  });

  // behavior: key=value pairs are captured; the (34ms) timing and a space-bearing error tail are not.
  it("should capture kv pairs and keep the error tail in message, not kv", () => {
    const line = parseLogLine(
      `[${TS}][ERROR] connect connection_id=db1 engine=mysql failed (40ms): connection refused`,
      5,
    );

    expect(line.level).toBe("error");
    expect(line.message).toBe(
      "connect connection_id=db1 engine=mysql failed (40ms): connection refused",
    );
    expect(line.kv).toEqual({ connection_id: "db1", engine: "mysql" });
  });

  // behavior: a dotted, slashed or @ value is one kv token, even after an error tail.
  it("should keep dotted, path and email values as single kv tokens", () => {
    expect(
      parseLogLine(
        `[${TS}][INFO] mutations table=public.users affected=4 (7ms)`,
      ).kv,
    ).toEqual({ table: "public.users", affected: "4" });
    expect(
      parseLogLine(
        `[${TS}][ERROR] prepare_media failed: no audio stream path=/tmp/x.webm`,
      ).kv,
    ).toEqual({ path: "/tmp/x.webm" });
    expect(
      parseLogLine(`[${TS}][INFO] google_connect ok email=jane@example.com`).kv,
    ).toEqual({ email: "jane@example.com" });
  });
});

describe("parseLogLine - unparseable fallback", () => {
  // behavior: a line without the [ts][LEVEL] shape is an info line whose message is the raw text.
  it("should fall back to an info line with the raw message, empty timestamp and empty kv", () => {
    const raw = "raw noise key=value without prefix";

    expect(parseLogLine(raw)).toEqual({
      raw,
      timestamp: "",
      level: "info",
      message: raw,
      kv: {},
    });
  });

  // side-effect-contract: the parser never throws, on any input.
  it("should never throw on empty or malformed input", () => {
    expect(() => parseLogLine("")).not.toThrow();
    expect(() => parseLogLine("[unterminated bracket")).not.toThrow();
    expect(parseLogLine("][").level).toBe("info");
  });

  // behavior: a numeric level still applies to an unparseable line.
  it("should use the numeric level for an unparseable line", () => {
    expect(parseLogLine("raw noise", 4).level).toBe("warn");
  });
});

describe("parseLogLine - level source precedence", () => {
  const base = `[${TS}][INFO] disconnect connection_id=db1`;

  // behavior: the numeric plugin level wins over the [LEVEL] token.
  it("should prefer the numeric plugin level over the token", () => {
    expect(parseLogLine(base, 5).level).toBe("error");
  });

  // behavior: the full numeric mapping 1=trace .. 5=error.
  it("should map each numeric plugin level to its LogLevel", () => {
    expect([1, 2, 3, 4, 5].map((n) => parseLogLine(base, n).level)).toEqual([
      "trace",
      "debug",
      "info",
      "warn",
      "error",
    ]);
  });

  // behavior: without a numeric level the token decides; an unknown level token or number is info.
  it("should use the token if no numeric level is given and default unknown levels to info", () => {
    expect(parseLogLine(`[${TS}][WARN] slow`).level).toBe("warn");
    expect(parseLogLine(`[${TS}][ error ] slow`).level).toBe("error");
    expect(parseLogLine(`[${TS}][LOUD] slow`).level).toBe("info");
    expect(parseLogLine(`[${TS}][WARN] slow`, 9).level).toBe("warn");
  });
});
