import { buildProblem } from "../io/buildProblem.ts";
import type { ValidInput } from "../model/types.ts";
import { solveMany, type KeptOption, type SolveManyResult } from "../solver/solveMany.ts";

/** What the page asks the worker for (PLAN.md, User interface: Review -> Solve). */
export interface BatchRequest {
  /** The validated input, with the priorities the admin chose on the Review step in its settings. */
  input: ValidInput;
  /** How many options to build. */
  count: number;
  /** The base seed. */
  seed: number;
}

/** What the worker sends back: each option as soon as it is kept, then the ranked batch. */
export type BatchMessage =
  | { type: "option"; option: KeptOption; kept: number }
  | { type: "done"; result: SolveManyResult };

/**
 * One batch, start to finish: build the problem and run solveMany, sending
 * each kept option and then the finished batch through `post`. Plain
 * TypeScript with no browser APIs, so it is tested in Node;
 * solver.worker.ts only connects it to the worker's messages.
 *
 * Everything sent is plain data (objects, arrays, Maps), which the browser
 * copies between the worker and the page as is.
 */
export function runBatch(request: BatchRequest, post: (message: BatchMessage) => void): void {
  const problem = buildProblem(request.input);
  const result = solveMany(problem, {
    count: request.count,
    seed: request.seed,
    onOption: (option, kept) => post({ type: "option", option, kept }),
  });
  post({ type: "done", result });
}
