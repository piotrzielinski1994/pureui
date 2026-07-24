export type LogSinkLevel = "info" | "warn" | "error" | "debug";

export type LogSink = {
  log: (level: LogSinkLevel, message: string) => Promise<void>;
};

export function createNoopLogSink(): LogSink {
  return {
    log: () => Promise.resolve(),
  };
}
