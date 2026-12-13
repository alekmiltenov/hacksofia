import type { Server } from 'node:http';

type ShutdownOptions = {
  server: Pick<Server, 'close'>;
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
