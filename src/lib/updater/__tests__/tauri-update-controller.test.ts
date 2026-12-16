import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import type { UpdateProgress } from "@/lib/updater/delta-controller";
import {
  createTauriUpdateController,
  isMobilePlatform,
  type TauriUpdateDeps,
} from "@/lib/updater/tauri-update-controller";

const repoRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

type ProgressHandler = (event: { payload: UpdateProgress }) => void;

function tauriHost(overrides: Partial<TauriUpdateDeps> = {}) {
  const order: string[] = [];
  let handler: ProgressHandler | undefined;
  const unlisten = vi.fn(() => {
    order.push("unlisten");
  });
  const invoke = vi.fn(async (command: string): Promise<unknown> => {
    order.push(command);
    return command === "update_check" ? { version: "0.1.4" } : undefined;
  });
  const listen = vi.fn(async (event: string, onEvent: ProgressHandler) => {
    order.push(`listen:${event}`);
    handler = onEvent;
    return unlisten;
  });
  const relaunch = vi.fn(async () => {});
  const log = {
    trace: vi.fn(),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
  const deps: TauriUpdateDeps = {
    isTauri: vi.fn(() => true),
    invoke,
    listen,
    relaunch,
    log,
    logPrefix: "update: ",
    ...overrides,
  };
  return {
    deps,
    invoke,
    listen,
    relaunch,
    log,
    unlisten,
    order,
    emit: (payload: UpdateProgress) => handler?.({ payload }),
  };
}

describe("createTauriUpdateController without a Tauri host", () => {
  // TC-001, AC-001 - behavior + side-effect-contract: no host -> noop controller, no Tauri call, one pick line.
  it("should resolve null, call no Tauri function and write one noop pick line if there is no Tauri host", async () => {
    const host = tauriHost({ isTauri: () => false });

    const controller = createTauriUpdateController(host.deps);
    const update = await controller.check();

    expect(update).toBeNull();
    expect(host.invoke).not.toHaveBeenCalled();
    expect(host.listen).not.toHaveBeenCalled();
    expect(host.relaunch).not.toHaveBeenCalled();
    expect(host.log.info.mock.calls).toEqual([
      ["update: controller=noop reason=no_tauri_host"],
    ]);
    expect(host.log.trace).not.toHaveBeenCalled();
    expect(host.log.debug).not.toHaveBeenCalled();
    expect(host.log.warn).not.toHaveBeenCalled();
    expect(host.log.error).not.toHaveBeenCalled();
  });

  // Edge case (Solution Plan 5): mobile + no host -> the no_tauri_host reason wins.
  it("should write the no_tauri_host pick line if there is no Tauri host and the platform is mobile", async () => {
    const host = tauriHost({ isTauri: () => false, platform: "android" });

    const controller = createTauriUpdateController(host.deps);

    await expect(controller.check()).resolves.toBeNull();
    expect(host.log.info.mock.calls).toEqual([
      ["update: controller=noop reason=no_tauri_host"],
    ]);
  });
});

describe("createTauriUpdateController on a mobile Tauri host", () => {
  // TC-002, AC-002 - behavior + side-effect-contract: mobile host -> noop controller, one mobile pick line.
  it.each(["android", "ios"])(
    "should resolve null, call no update dependency and write one mobile pick line if the platform is %s",
    async (platform) => {
      const host = tauriHost({ platform });

      const controller = createTauriUpdateController(host.deps);
      const update = await controller.check();

      expect(update).toBeNull();
      expect(host.invoke).not.toHaveBeenCalled();
      expect(host.listen).not.toHaveBeenCalled();
      expect(host.relaunch).not.toHaveBeenCalled();
      expect(host.log.info.mock.calls).toEqual([
        [`update: controller=noop reason=mobile platform=${platform}`],
      ]);
      expect(host.log.error).not.toHaveBeenCalled();
    },
  );
});

describe("createTauriUpdateController on a desktop Tauri host", () => {
  // TC-003, AC-003 - behavior + side-effect-contract: desktop host -> delta pick line at creation, check goes to update_check.
  it.each([undefined, "windows"])(
    "should write the delta pick line at creation and resolve the update_check version if the platform is %s",
    async (platform) => {
      const host = tauriHost({ platform });

      const controller = createTauriUpdateController(host.deps);

      expect(host.log.info.mock.calls).toEqual([["update: controller=delta"]]);
      const update = await controller.check();
      expect(update?.version).toBe("0.1.4");
      expect(host.invoke).toHaveBeenCalledTimes(1);
      expect(host.invoke.mock.calls[0]?.[0]).toBe("update_check");
    },
  );

  // TC-003, AC-003 - behavior: update_check null -> no update.
  it("should resolve null if update_check resolves null", async () => {
    const host = tauriHost();
    host.invoke.mockImplementation(async () => null);

    const controller = createTauriUpdateController(host.deps);

    await expect(controller.check()).resolves.toBeNull();
  });

  // TC-004, AC-004 - side-effect-contract: progress listener before update_install, percent from the event payload, unlisten once.
  it("should listen to update-progress before update_install, report the percent and unlisten once if the install resolves", async () => {
    const host = tauriHost();
    host.invoke.mockImplementation(async (command: string) => {
      host.order.push(command);
      if (command === "update_install") {
        host.emit({ downloaded: 50, total: 200 });
        return undefined;
      }
      return { version: "0.1.4" };
    });
    const controller = createTauriUpdateController(host.deps);
    const update = await controller.check();
    const seen: number[] = [];

    await update?.downloadAndInstall((pct) => seen.push(pct));

    expect(seen).toEqual([25]);
    expect(host.order).toEqual([
      "update_check",
      "listen:update-progress",
      "update_install",
      "unlisten",
    ]);
    expect(host.unlisten).toHaveBeenCalledTimes(1);
  });

  // TC-004, AC-004 - behavior + side-effect-contract: a failed install rejects and still unlistens once.
  it("should reject and still unlisten once if update_install rejects", async () => {
    const host = tauriHost();
    host.invoke.mockImplementation(async (command: string) => {
      if (command === "update_install") {
        throw new Error("disk full");
      }
      return { version: "0.1.4" };
    });
    const controller = createTauriUpdateController(host.deps);
    const update = await controller.check();

    await expect(update?.downloadAndInstall(() => {})).rejects.toThrow(
      "disk full",
    );
    expect(host.unlisten).toHaveBeenCalledTimes(1);
  });

  // TC-004, AC-004 - side-effect-contract: relaunch goes through the injected relaunch once.
  it("should call the injected relaunch once if relaunch is called", async () => {
    const host = tauriHost();
    const controller = createTauriUpdateController(host.deps);
    const update = await controller.check();

    await update?.relaunch();

    expect(host.relaunch).toHaveBeenCalledTimes(1);
  });
});

describe("createTauriUpdateController lines", () => {
  // TC-005, AC-005 - side-effect-contract: every delta-controller line reaches deps.log once, same level, prefixed.
  it.each(["update: ", "[update] "])(
    "should write the check, install and relaunch info lines once with the %s prefix if an update installs and relaunches",
    async (prefix) => {
      const host = tauriHost({ logPrefix: prefix });
      const controller = createTauriUpdateController(host.deps);

      const update = await controller.check();
      await update?.downloadAndInstall(() => {});
      await update?.relaunch();

      expect(host.log.info.mock.calls.map((call) => call[0])).toEqual([
        `${prefix}controller=delta`,
        `${prefix}check available=true version=0.1.4`,
        `${prefix}install start version=0.1.4`,
        `${prefix}install done version=0.1.4`,
        `${prefix}relaunch version=0.1.4`,
      ]);
      expect(host.log.warn).not.toHaveBeenCalled();
      expect(host.log.error).not.toHaveBeenCalled();
    },
  );

  // TC-005, AC-005 - side-effect-contract: a failed install writes one prefixed error line.
  it.each(["update: ", "[update] "])(
    "should write one install failed error line with the %s prefix if update_install rejects",
    async (prefix) => {
      const host = tauriHost({ logPrefix: prefix });
      host.invoke.mockImplementation(async (command: string) => {
        if (command === "update_install") {
          throw new Error("disk full");
        }
        return { version: "0.1.4" };
      });
      const controller = createTauriUpdateController(host.deps);
      const update = await controller.check();

      await expect(update?.downloadAndInstall(() => {})).rejects.toThrow(
        "disk full",
      );

      expect(host.log.error.mock.calls).toEqual([
        [`${prefix}install failed version=0.1.4 error="disk full"`],
      ]);
    },
  );

  // TC-005, AC-005 - behavior + side-effect-contract: a failed check rethrows and writes one prefixed error line.
  it.each(["update: ", "[update] "])(
    "should reject and write one check failed error line with the %s prefix if update_check rejects",
    async (prefix) => {
      const host = tauriHost({ logPrefix: prefix });
      host.invoke.mockImplementation(async () => {
        throw new Error("offline now");
      });
      const controller = createTauriUpdateController(host.deps);

      await expect(controller.check()).rejects.toThrow("offline now");

      expect(host.log.error.mock.calls).toEqual([
        [`${prefix}check failed error="offline now"`],
      ]);
    },
  );
});

describe("isMobilePlatform", () => {
  // TC-006, AC-006 - behavior: only android and ios are mobile.
  it.each([
    ["android", true],
    ["ios", true],
    [undefined, false],
    ["", false],
    ["windows", false],
    ["darwin", false],
    ["linux", false],
  ] as const)(
    "should return %s -> %s if asked whether the platform is mobile",
    (platform, expected) => {
      expect(isMobilePlatform(platform)).toBe(expected);
    },
  );
});

describe("createTauriUpdateController host read", () => {
  // TC-007, AC-007 - behavior: the host is read once at creation; a host that appears later does not switch the controller.
  it("should read isTauri once and stay the noop if the Tauri host appears after creation", async () => {
    const isTauri = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
    const host = tauriHost({ isTauri });

    const controller = createTauriUpdateController(host.deps);
    const first = await controller.check();
    const second = await controller.check();

    expect(first).toBeNull();
    expect(second).toBeNull();
    expect(isTauri).toHaveBeenCalledTimes(1);
    expect(host.invoke).not.toHaveBeenCalled();
  });
});

describe("createTauriUpdateController docs and exports", () => {
  // TC-008, AC-008 - behavior: the Shared app logic section names the factory and the app glue rule.
  it("should name createTauriUpdateController and the app update-controller-for-env glue in the Shared app logic section if CLAUDE.md is read", () => {
    const claude = readFileSync(resolve(repoRoot, "CLAUDE.md"), "utf8");
    const start = claude.indexOf("## Shared app logic (TS)");
    const rest = claude.slice(start + 3);
    const end = rest.indexOf("\n## ");
    const section = end === -1 ? rest : rest.slice(0, end);

    expect(start).toBeGreaterThanOrEqual(0);
    expect(section).toContain("createTauriUpdateController");
    expect(section).toContain("src/lib/updater/update-controller-for-env.ts");
  });

  // TC-009, AC-009 - behavior: the package entry exports both functions.
  it("should export createTauriUpdateController and isMobilePlatform as functions from the package entry", async () => {
    const pureui = (await import("@/index")) as Record<string, unknown>;

    expect(typeof pureui.createTauriUpdateController).toBe("function");
    expect(typeof pureui.isMobilePlatform).toBe("function");
  });
});
