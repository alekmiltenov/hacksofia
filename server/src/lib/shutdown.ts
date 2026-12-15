import type { Server } from 'node:http';

type ShutdownOptions = {
  server: Pick<Server, 'close' | 'keepAliveTimeout'>;
  disconnect: () => Promise<void>;
  exit?: (code: number) => void;
  timeoutMs?: number;
};

const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10_000;

export function createShutdownHandler({
  server,
  disconnect,
  exit = (code) => process.exit(code),
  timeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
}: ShutdownOptions): () => void {
  let isShuttingDown = false;

  return () => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    const forceExitTimer = setTimeout(() => {
      exit(1);
    }, timeoutMs);
    forceExitTimer.unref();

    // A connection that is busy now would stay open for minutes after its answer. 0 would mean no limit.
    server.keepAliveTimeout = 1;
    server.close((closeError) => {
      if (closeError) {
        clearTimeout(forceExitTimer);
        exit(1);
        return;
      }

      void disconnect()
        .then(() => {
          clearTimeout(forceExitTimer);
          exit(0);
        })
        .catch(() => {
          clearTimeout(forceExitTimer);
          exit(1);
        });
    });
  };
}
