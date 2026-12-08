/**
 * The solver's Web Worker (PLAN.md, Platform): runs a batch off the page's
 * thread, so the page stays responsive while it works. Only the hookup
 * lives here; the work is runBatch (tested in Node).
 *
 * A worker cannot read new messages while a batch runs (the solver never
 * pauses), but it can send them: so the page stops a batch by ending the
 * worker, keeping the options it has already been sent.
 */
import { runBatch, type BatchRequest } from "./runBatch.ts";

self.addEventListener("message", (event: MessageEvent<BatchRequest>) => {
  runBatch(event.data, (message) => self.postMessage(message));
});
