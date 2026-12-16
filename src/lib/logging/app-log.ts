import {
  type LogSink,
  type LogSinkLevel,
  settleQuietly,
} from "@/lib/tauri/log-sink";

export type AppLogLevel = LogSinkLevel;

export type AppLogOptions = {
  redact?: (text: string) => string;
};

export type AppLog = {
  log: Record<AppLogLevel, (message: string) => void>;
  logError: (message: string, error: unknown) => void;
  logOutcome: (
    work: Promise<unknown>,
    ok: string,
    fail: string,
  ) => Promise<void>;
};

const CONSOLE_METHOD = {
  trace: "debug",
  debug: "debug",
  info: "info",
  warn: "warn",
  error: "error",
} as const satisfies Record<AppLogLevel, keyof Console>;

function hasTauriHost(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function createAppLog(
  sink: LogSink,
  { redact = (text) => text }: AppLogOptions = {},
): AppLog {
  const write = (level: AppLogLevel, message: string): void => {
    const text = redact(message);
    if (!hasTauriHost()) {
      console[CONSOLE_METHOD[level]](text);
      return;
    }
    void settleQuietly(() => sink.log(level, text));
  };

  const log: AppLog["log"] = {
    trace: (message) => write("trace", message),
    debug: (message) => write("debug", message),
    info: (message) => write("info", message),
    warn: (message) => write("warn", message),
    error: (message) => write("error", message),
  };

  const logError: AppLog["logError"] = (message, error) =>
    write("error", `${message}: ${String(error)}`);

  return {
    log,
    logError,
    logOutcome: (work, ok, fail) =>
      work.then(
        () => log.info(ok),
        (error: unknown) => logError(fail, error),
      ),
  };
}
