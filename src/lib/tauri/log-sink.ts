export type LogSinkLevel = "trace" | "debug" | "info" | "warn" | "error";

export type LogSink = {
  log: (level: LogSinkLevel, message: string) => Promise<void>;
};

export type PluginLogWriters = Record<
  LogSinkLevel,
  (message: string) => Promise<void>
>;

export type LogInvoke = (
  command: string,
  args: { level: LogSinkLevel; message: string },
) => Promise<unknown>;

export function settleQuietly(write: () => Promise<unknown>): Promise<void> {
  return new Promise<unknown>((resolve) => {
    resolve(write());
  }).then(
    () => undefined,
    () => undefined,
  );
}

export function createNoopLogSink(): LogSink {
  return {
    log: () => Promise.resolve(),
  };
}

export function createInvokeLogSink(invoke: LogInvoke): LogSink {
  return {
    log: (level, message) =>
      settleQuietly(() => invoke("log_message", { level, message })),
  };
}

export function createPluginLogSink(writers: PluginLogWriters): LogSink {
  return {
    log: (level, message) => settleQuietly(() => writers[level](message)),
  };
}
