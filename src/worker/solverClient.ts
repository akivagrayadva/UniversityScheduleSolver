import type { BatchMessage, BatchRequest } from "./runBatch.ts";

/**
 * What the page hears about a batch: runBatch's own messages, or that the
 * worker failed (a bug, or its file could not load), so the page never
 * waits forever on "Building option...".
 */
export type SolverMessage = BatchMessage | { type: "failed"; message: string };

/**
 * How the page runs a batch. Starts it, passes every message on, and
 * returns a function that stops it. After stopping, no more messages
 * arrive. The page gets this as a prop, so tests hand it a fake (jsdom
 * has no Worker).
 */
export interface SolverClient {
  start(request: BatchRequest, onMessage: (message: SolverMessage) => void): () => void;
}

/**
 * The real one: a fresh Web Worker per batch (solver.worker.ts), ended
 * when the batch is done, fails, or is stopped. A worker cannot be
 * paused mid-solve, so stopping ends it; the options it already sent are
 * the page's to keep.
 *
 * `new Worker(new URL(..., import.meta.url), { type: "module" })` is the
 * form Vite recognizes: it bundles the worker file and fixes up its path
 * for the site's base URL.
 */
export const workerSolver: SolverClient = {
  start(request, onMessage) {
    const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), { type: "module" });
    // Messages already on their way when the page stops are dropped here.
    let stopped = false;
    const stop = () => {
      stopped = true;
      worker.terminate();
    };
    worker.addEventListener("message", (event: MessageEvent<BatchMessage>) => {
      if (stopped) return;
      if (event.data.type === "done") stop();
      onMessage(event.data);
    });
    worker.addEventListener("error", (event: ErrorEvent) => {
      if (stopped) return;
      stop();
      // A file that fails to load gives an error event with no message.
      onMessage({ type: "failed", message: event.message || "the solver could not start or crashed" });
    });
    worker.postMessage(request);
    return stop;
  },
};
