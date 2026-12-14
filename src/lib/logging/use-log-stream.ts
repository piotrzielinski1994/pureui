import { useEffect } from "react";
import { createNoopLogStream, type LogStream } from "@/lib/logging/log-stream";

export function useLogStream(
  stream: LogStream | undefined,
  onLine: (raw: string, level?: number) => void,
): void {
  useEffect(() => {
    let isDisposed = false;
    let unsubscribe: (() => void) | null = null;
    (stream ?? createNoopLogStream()).subscribe(onLine).then((fn) => {
      if (isDisposed) {
        fn();
        return;
      }
      unsubscribe = fn;
    });
    return () => {
      isDisposed = true;
      unsubscribe?.();
    };
  }, [stream, onLine]);
}
