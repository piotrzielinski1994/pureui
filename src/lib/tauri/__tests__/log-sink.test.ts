import { describe, expect, it } from "vitest";

import { createNoopLogSink } from "@/lib/tauri/log-sink";

describe("createNoopLogSink (AC-003)", () => {
  it("should resolve to undefined when log() is called", async () => {
    const sink = createNoopLogSink();

    await expect(sink.log("info", "any message")).resolves.toBeUndefined();
  });
});
