import { afterEach, describe, expect, it, vi } from "vitest";
import { tinyInput } from "../testing/problem.ts";
import type { BatchMessage, BatchRequest } from "./runBatch.ts";
import { workerSolver, type SolverMessage } from "./solverClient.ts";

/**
 * A stand-in for the browser's Worker (Node and jsdom have none): it
 * records how it was made, what it was sent and whether it was ended, and
 * lets a test deliver events as if the worker had sent them.
 */
class FakeWorker {
  static made: FakeWorker[] = [];
  posted: unknown[] = [];
  terminated = false;
  url: URL;
  options: WorkerOptions;
  private listeners = new Map<string, ((event: unknown) => void)[]>();

  constructor(url: URL, options: WorkerOptions) {
    this.url = url;
    this.options = options;
    FakeWorker.made.push(this);
  }

  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  postMessage(message: unknown) {
    this.posted.push(message);
  }

  terminate() {
    this.terminated = true;
  }

  /** Delivers an event, as the browser would (also after terminate: the client must ignore those). */
  emit(type: string, event: unknown) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.made = [];
});

/** Starts a batch on a fake worker; returns the worker and every message the page got. */
function startBatch() {
  vi.stubGlobal("Worker", FakeWorker);
  const request: BatchRequest = { input: tinyInput(), count: 3, seed: 1 };
  const received: SolverMessage[] = [];
  const stop = workerSolver.start(request, (message) => received.push(message));
  expect(FakeWorker.made).toHaveLength(1);
  return { worker: FakeWorker.made[0], request, received, stop };
}

const option = { type: "option", option: {}, kept: 1 } as unknown as BatchMessage;
const done = { type: "done", result: {} } as unknown as BatchMessage;

describe("workerSolver", () => {
  it("starts a module worker from solver.worker.ts and sends it the request", () => {
    const { worker, request } = startBatch();
    expect(worker.url.pathname).toMatch(/\/worker\/solver\.worker\.ts$/);
    expect(worker.options).toEqual({ type: "module" });
    expect(worker.posted).toEqual([request]);
  });

  it("passes on every message, in order, and ends the worker once the batch is done", () => {
    const { worker, received } = startBatch();
    worker.emit("message", { data: option });
    expect(worker.terminated).toBe(false);
    worker.emit("message", { data: done });
    expect(received).toEqual([option, done]);
    expect(worker.terminated).toBe(true);
  });

  it("stops by ending the worker, and ignores anything that was already on its way", () => {
    const { worker, received, stop } = startBatch();
    worker.emit("message", { data: option });
    stop();
    expect(worker.terminated).toBe(true);
    worker.emit("message", { data: option });
    worker.emit("message", { data: done });
    worker.emit("error", { message: "too late" });
    expect(received).toEqual([option]);
  });

  it("reports a worker that fails, in its own words, and ends it", () => {
    const { worker, received } = startBatch();
    worker.emit("error", { message: "Uncaught Error: unknown id" });
    expect(received).toEqual([{ type: "failed", message: "Uncaught Error: unknown id" }]);
    expect(worker.terminated).toBe(true);
  });

  it("still reports a failure that comes with no message (e.g. the worker's file could not load)", () => {
    const { worker, received } = startBatch();
    worker.emit("error", {});
    expect(received).toEqual([{ type: "failed", message: "the solver could not start or crashed" }]);
  });
});
