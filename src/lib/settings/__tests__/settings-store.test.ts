import { describe, expect, it } from "vitest";
import * as barrel from "@/index";

describe("pureui createInMemorySettingsStore (AC-002, AC-004)", () => {
  // TC-003 -> AC-004 - behavior: load() resolves the seed when save() never ran.
  it("should resolve the seed if load() is called before any save()", async () => {
    const store = barrel.createInMemorySettingsStore({ a: 1 });

    await expect(store.load()).resolves.toEqual({ a: 1 });
  });

  // TC-004 -> AC-004 - behavior: save(next) replaces the held value and resolves
  // undefined; a subsequent load() resolves next, not the seed.
  it("should resolve the last-saved value not the seed if save() ran, and save() should resolve undefined", async () => {
    const store = barrel.createInMemorySettingsStore({ a: 1 });

    await expect(store.save({ a: 2 })).resolves.toBeUndefined();
    await expect(store.load()).resolves.toEqual({ a: 2 });
  });
});
