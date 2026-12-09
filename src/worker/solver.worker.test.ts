import { afterEach, describe, expect, it, vi } from "vitest";
import { tinyInput } from "../testing/problem.ts";
import { runBatch, type BatchMessage, type BatchRequest } from "./runBatch.ts";

/**
 * Just enough of a worker's `self` to load solver.worker.ts in Node: it
 * keeps the message listener the file registers, and records what it posts.
 */
function fakeWorkerScope() {
  let listener: ((event: { data: BatchRequest }) => void) | undefined;
  const posted: BatchMessage[] = [];
  return {
    posted,
    scope: {
      addEventListener: (type: string, handler: (event: { data: BatchRequest }) => void) => {
        if (type === "message") listener = handler;
      },
      postMessage: (message: BatchMessage) => posted.push(message),
    },
    receive: (request: BatchRequest) => {
      if (!listener) throw new Error("the worker registered no message listener");
      listener({ data: request });
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("solver.worker", () => {
  it("answers a request by posting runBatch's messages, in order", async () => {
    const fake = fakeWorkerScope();
    vi.stubGlobal("self", fake.scope);
    await import("./solver.worker.ts");

    const request: BatchRequest = { input: tinyInput(), count: 2, seed: 1 };
    fake.receive(request);
    const direct: BatchMessage[] = [];
    runBatch(request, (message) => direct.push(message));
    expect(fake.posted).toEqual(direct);
  });
});
