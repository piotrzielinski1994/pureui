import { describe, expect, it } from "vitest";
import { parseLogLine } from "@/lib/logging/log-line";
import { filterLogLines, highlightLogSearch } from "@/lib/logging/log-search";

const recvGet = parseLogLine(
  "[2026-08-16T10:00:02Z][INFO] recv GET https://example.com/api/users (200 in 12ms)",
  3,
);
const recvPostErr = parseLogLine(
  "[2026-08-16T10:00:03Z][ERROR] recv POST https://example.com/api/login (500 in 3200ms)",
  5,
);
const connectErr = parseLogLine(
  "[2026-07-10T12:34:56Z][ERROR] connect connection_id=db1 engine=mysql failed (40ms): connection refused",
  5,
);
const queryPg = parseLogLine(
  "[2026-07-10T12:34:56Z][INFO] query kind=sql connection_id=db2 engine=postgres rows=150 (42ms)",
  3,
);
const slowWarn = parseLogLine(
  "[2026-07-10T12:34:56Z][WARN] query kind=sql connection_id=db2 engine=mysql rows=0 (5200ms)",
  4,
);
const unknownField = parseLogLine(
  "[2026-08-15T09:00:00Z][INFO] prepare_media frob:bar path=/tmp/frob.mkv",
  3,
);

const lines = [
  recvGet,
  recvPostErr,
  connectErr,
  queryPg,
  slowWarn,
  unknownField,
];

const PUREQUERY_FIELDS = ["connection_id", "engine", "kind", "rows"] as const;

describe("filterLogLines - built-in fields", () => {
  // behavior: level and message are always fields, matched as case-insensitive substrings.
  it("should filter by level and message", () => {
    expect(filterLogLines(lines, "level:warn")).toEqual([slowWarn]);
    expect(filterLogLines(lines, "level:error")).toEqual([
      recvPostErr,
      connectErr,
    ]);
    expect(filterLogLines(lines, "message:LOGIN")).toEqual([recvPostErr]);
  });

  // behavior: a quoted value may hold spaces and matches the tail kept in message.
  it("should match a quoted message term against the error tail", () => {
    expect(filterLogLines(lines, 'message:"connection refused"')).toEqual([
      connectErr,
    ]);
    expect(filterLogLines(lines, 'message:"(500 in 3200ms)"')).toEqual([
      recvPostErr,
    ]);
  });

  // behavior: tokens are AND-combined; an empty or whitespace query returns every line.
  it("should AND-combine tokens and return all lines for an empty query", () => {
    expect(filterLogLines(lines, "level:error 3200")).toEqual([recvPostErr]);
    expect(filterLogLines(lines, "level:error message:users")).toEqual([]);
    expect(filterLogLines(lines, "")).toEqual(lines);
    expect(filterLogLines(lines, "   ")).toEqual(lines);
  });

  // behavior: a bare term is a case-insensitive substring of the raw line.
  it("should match a bare term against raw", () => {
    expect(filterLogLines(lines, "EXAMPLE.COM")).toEqual([
      recvGet,
      recvPostErr,
    ]);
    expect(filterLogLines(lines, "5200ms")).toEqual([slowWarn]);
  });
});

describe("filterLogLines - kvFields option", () => {
  // behavior: with no kvFields (purerequest) a kv key is not a field, so the whole token is a bare term on raw.
  it("should treat a kv key as a bare term if kvFields is not given", () => {
    expect(filterLogLines(lines, "engine:postgres")).toEqual([]);
    expect(filterLogLines(lines, "frob:bar")).toEqual([unknownField]);
  });

  // behavior: a listed kv key matches that kv value by case-insensitive substring.
  it("should match a listed kv field by case-insensitive substring", () => {
    const options = { kvFields: PUREQUERY_FIELDS };

    expect(filterLogLines(lines, "engine:POSTGRES", options)).toEqual([
      queryPg,
    ]);
    expect(filterLogLines(lines, "connection_id:db", options)).toEqual([
      connectErr,
      queryPg,
      slowWarn,
    ]);
    expect(filterLogLines(lines, "kind:sql engine:mysql", options)).toEqual([
      slowWarn,
    ]);
  });

  // behavior: a field token on a line without that kv matches nothing, and an unlisted key stays bare.
  it("should not match a listed field on lines without that kv", () => {
    const options = { kvFields: ["email"] };

    expect(filterLogLines(lines, "email:jane", options)).toEqual([]);
    expect(filterLogLines(lines, "engine:postgres", options)).toEqual([]);
  });
});

describe("highlightLogSearch", () => {
  // behavior: an empty query yields no segments.
  it("should return no segments for an empty query", () => {
    expect(highlightLogSearch("")).toEqual([]);
  });

  // behavior: any key: prefix is a key segment, the rest a value; bare terms and whitespace are plain.
  it("should split keys, values and plain runs", () => {
    expect(highlightLogSearch("Engine:postgres refused key:")).toEqual([
      { text: "Engine:", kind: "key" },
      { text: "postgres", kind: "value" },
      { text: " ", kind: "plain" },
      { text: "refused", kind: "plain" },
      { text: " ", kind: "plain" },
      { text: "key:", kind: "key" },
    ]);
  });

  // behavior: a leading colon is plain, not an empty key.
  it("should keep a token starting with a colon plain", () => {
    expect(highlightLogSearch(":x")).toEqual([{ text: ":x", kind: "plain" }]);
  });

  // behavior: concatenated segments reproduce the query verbatim.
  it("should reproduce the query verbatim when segments are joined", () => {
    const query = '  level:error   message:"a b"  ';

    expect(
      highlightLogSearch(query)
        .map((segment) => segment.text)
        .join(""),
    ).toBe(query);
  });
});
