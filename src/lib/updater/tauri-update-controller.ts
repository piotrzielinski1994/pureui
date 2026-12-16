import type { LogSinkLevel } from "@/lib/tauri/log-sink";
import {
  createDeltaUpdateController,
  type UpdateProgress,
} from "@/lib/updater/delta-controller";
import {
  createNoopUpdateController,
  type UpdateController,
} from "@/lib/updater/update-controller";

export type TauriUpdateDeps = {
  isTauri: () => boolean;
  invoke: (command: string) => Promise<unknown>;
  listen: (
    event: string,
    handler: (event: { payload: UpdateProgress }) => void,
  ) => Promise<() => void>;
  relaunch: () => Promise<void>;
  log: Record<LogSinkLevel, (message: string) => void>;
  logPrefix: string;
  platform?: string | undefined;
};

const MOBILE_PLATFORM = /android|ios/;

export function isMobilePlatform(platform: string | undefined): boolean {
  return platform !== undefined && MOBILE_PLATFORM.test(platform);
}

export function createTauriUpdateController(
  deps: TauriUpdateDeps,
): UpdateController {
  const pick = (message: string) => deps.log.info(deps.logPrefix + message);
  if (!deps.isTauri()) {
    pick("controller=noop reason=no_tauri_host");
    return createNoopUpdateController();
  }
  if (isMobilePlatform(deps.platform)) {
    pick(`controller=noop reason=mobile platform=${deps.platform}`);
    return createNoopUpdateController();
  }
  pick("controller=delta");
  return createDeltaUpdateController({
    check: () =>
      deps.invoke("update_check") as Promise<{ version: string } | null>,
    install: () => deps.invoke("update_install").then(() => undefined),
    relaunch: deps.relaunch,
    listenProgress: (onProgress) =>
      deps.listen("update-progress", (event) => onProgress(event.payload)),
    log: (level, message) => deps.log[level](deps.logPrefix + message),
  });
}
