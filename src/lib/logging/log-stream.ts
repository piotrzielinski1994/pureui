export type LogStream = {
  subscribe: (
    onLine: (raw: string, level: number) => void,
  ) => Promise<() => void>;
};

export type LogRecord = { message: string; level: number };

export type AttachLogger = (
  onRecord: (record: LogRecord) => void,
) => Promise<() => void>;

export type ReadLogHistory = () => Promise<LogRecord[]>;

export function createNoopLogStream(): LogStream {
  return {
    subscribe: () => Promise.resolve(() => {}),
  };
}

function overlapLength(history: LogRecord[], held: LogRecord[]): number {
  const longest = Math.min(history.length, held.length);
  return (
    Array.from({ length: longest }, (_, index) => longest - index).find(
      (size) =>
        held.slice(0, size).every((record, offset) => {
          const twin = history[history.length - size + offset];
          return (
            twin?.message === record.message && twin.level === record.level
          );
        }),
    ) ?? 0
  );
}

export function createPluginLogStream(
  attachLogger: AttachLogger,
  readHistory?: ReadLogHistory,
): LogStream {
  if (!readHistory) {
    return {
      subscribe: (onLine) =>
        attachLogger((record) => onLine(record.message, record.level)),
    };
  }
  return {
    subscribe: async (onLine) => {
      const deliver = (record: LogRecord) =>
        onLine(record.message, record.level);
      let held: LogRecord[] | null = [];
      let isClosed = false;
      const unlisten = await attachLogger((record) => {
        if (isClosed) {
          return;
        }
        if (held) {
          held.push(record);
          return;
        }
        deliver(record);
      });
      void Promise.resolve()
        .then(() => readHistory())
        .catch((): LogRecord[] => [])
        .then((history) => {
          if (isClosed || !held) {
            return;
          }
          const pending = held;
          held = null;
          [
            ...history,
            ...pending.slice(overlapLength(history, pending)),
          ].forEach(deliver);
        });
      return () => {
        isClosed = true;
        held = null;
        unlisten();
      };
    },
  };
}
