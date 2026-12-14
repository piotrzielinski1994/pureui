export type LogStream = {
  subscribe: (
    onLine: (raw: string, level: number) => void,
  ) => Promise<() => void>;
};

export type AttachLogger = (
  onRecord: (record: { message: string; level: number }) => void,
) => Promise<() => void>;

export function createNoopLogStream(): LogStream {
  return {
    subscribe: () => Promise.resolve(() => {}),
  };
}

export function createPluginLogStream(attachLogger: AttachLogger): LogStream {
  return {
    subscribe: (onLine) =>
      attachLogger((record) => onLine(record.message, record.level)),
  };
}
