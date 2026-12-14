import type { LogSinkLevel } from "@/lib/tauri/log-sink";
import type { UpdateController } from "@/lib/updater/update-controller";

export type UpdateProgress = {
  downloaded: number;
  total: number | null;
};

export type DeltaUpdateLog = (level: LogSinkLevel, message: string) => void;

export type DeltaUpdateDeps = {
  check: () => Promise<{ version: string } | null>;
  install: () => Promise<void>;
  relaunch: () => Promise<void>;
  listenProgress: (
    onProgress: (progress: UpdateProgress) => void,
  ) => Promise<() => void>;
  log?: DeltaUpdateLog;
};

const FULL_PERCENT = 100;

export function percentOf({ downloaded, total }: UpdateProgress): number {
  if (total === null || total <= 0) {
    return 0;
  }
  return Math.min(
    FULL_PERCENT,
    Math.max(0, Math.round((downloaded / total) * FULL_PERCENT)),
  );
}

function errorValue(error: unknown): string {
  return JSON.stringify(error instanceof Error ? error.message : String(error));
}

async function loggedCheck(
  check: DeltaUpdateDeps["check"],
  log: DeltaUpdateLog,
): Promise<{ version: string } | null> {
  try {
    const info = await check();
    log(
      "info",
      info
        ? `check available=true version=${info.version}`
        : "check available=false",
    );
    return info;
  } catch (error) {
    log("error", `check failed error=${errorValue(error)}`);
    throw error;
  }
}

export function createDeltaUpdateController(
  deps: DeltaUpdateDeps,
): UpdateController {
  const log: DeltaUpdateLog = deps.log ?? (() => {});
  let isInstalling = false;
  return {
    check: async () => {
      const info = await loggedCheck(deps.check, log);
      if (info === null) {
        return null;
      }
      const { version } = info;
      return {
        version,
        downloadAndInstall: async (onProgress) => {
          if (isInstalling) {
            log(
              "warn",
              `install rejected reason=in_progress version=${version}`,
            );
            throw new Error("update already in progress");
          }
          isInstalling = true;
          log("info", `install start version=${version}`);
          try {
            const unlisten = await deps.listenProgress((progress) =>
              onProgress(percentOf(progress)),
            );
            try {
              await deps.install();
            } finally {
              unlisten();
            }
            log("info", `install done version=${version}`);
          } catch (error) {
            log(
              "error",
              `install failed version=${version} error=${errorValue(error)}`,
            );
            throw error;
          } finally {
            isInstalling = false;
          }
        },
        relaunch: async () => {
          log("info", `relaunch version=${version}`);
          await deps.relaunch();
        },
      };
    },
  };
}
