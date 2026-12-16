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

const isSameRecord = (a: LogRecord, b: LogRecord | undefined) =>
  a.message === b?.message && a.level === b.level;

function overlapLength(history: LogRecord[], held: LogRecord[]): number {
  const longest = Math.min(history.length, held.length);
  return (
    Array.from({ length: longest }, (_, index) => longest - index).find(
      (size) =>
        held
          .slice(0, size)
          .every((record, offset) =>
            isSameRecord(record, history[history.length - size + offset]),
          ),
    ) ?? 0
  );
}

function lastRunStart(history: LogRecord[], held: LogRecord[]): number {
  return (
    Array.from(
      { length: Math.max(history.length - held.length + 1, 0) },
      (_, index) => history.length - held.length - index,
    ).find((start) =>
      held.every((record, offset) =>
        isSameRecord(record, history[start + offset]),
      ),
    ) ?? -1
  );
}

type Merge = { replay: LogRecord[]; echoes: LogRecord[] | null };

function mergeHistory(history: LogRecord[], held: LogRecord[]): Merge {
  if (held.length === 0) {
    return { replay: history, echoes: null };
  }
  const overlap = overlapLength(history, held);
  if (overlap > 0) {
    return { replay: [...history, ...held.slice(overlap)], echoes: [] };
  }
  const start = lastRunStart(history, held);
  return start < 0
    ? { replay: [...history, ...held], echoes: [] }
    : { replay: history, echoes: history.slice(start + held.length) };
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
      let history: LogRecord[] = [];
      let echoes: LogRecord[] | null = [];
      let isClosed = false;
      const isEcho = (record: LogRecord): boolean => {
        if (echoes === null) {
          const index = history.reduce(
            (last, entry, position) =>
              isSameRecord(record, entry) ? position : last,
            -1,
          );
          echoes = index < 0 ? [] : history.slice(index + 1);
          return index >= 0;
        }
        if (isSameRecord(record, echoes[0])) {
          echoes = echoes.slice(1);
          return true;
        }
        echoes = [];
        return false;
      };
      const unlisten = await attachLogger((record) => {
        if (isClosed) {
          return;
        }
        if (held) {
          held.push(record);
          return;
        }
        if (!isEcho(record)) {
          deliver(record);
        }
      });
      void Promise.resolve()
        .then(() => readHistory())
        .catch((): LogRecord[] => [])
        .then((records) => {
          if (isClosed || !held) {
            return;
          }
          const merge = mergeHistory(records, held);
          held = null;
          history = records;
          echoes = merge.echoes;
          merge.replay.forEach(deliver);
        });
      return () => {
        isClosed = true;
        held = null;
        unlisten();
      };
    },
  };
}
