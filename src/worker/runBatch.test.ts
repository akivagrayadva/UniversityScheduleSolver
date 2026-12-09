import { describe, expect, it } from "vitest";
import { buildProblem } from "../io/buildProblem.ts";
import { tinyInput } from "../testing/problem.ts";
import { solveMany } from "../solver/solveMany.ts";
import { runBatch, type BatchMessage, type BatchRequest } from "./runBatch.ts";

function messagesFor(request: BatchRequest): BatchMessage[] {
  const messages: BatchMessage[] = [];
  runBatch(request, (message) => messages.push(message));
  return messages;
}

describe("runBatch", () => {
  it("sends each option as it is kept, then the whole ranked batch, exactly as solveMany builds it", () => {
    const input = tinyInput();
    const messages = messagesFor({ input, count: 3, seed: 1 });
    expect(messages.map((m) => (m.type === "option" ? `option ${m.kept}` : m.type))).toEqual(["option 1", "option 2", "option 3", "done"]);
    const done = messages[3];
    if (done.type !== "done") throw new Error("the last message should be done");
    expect(done.result).toEqual(solveMany(buildProblem(input), { count: 3, seed: 1 }));
  });

  it("solves with the priorities the admin chose, not the file's", () => {
    // Tiny's file has primeTime Off. Turned on, it changes the result: the
    // checker now reports options in MWF 15:00, tiny's one slot outside
    // prime time (which zero take-together overlap needs).
    const input = tinyInput();
    const chosen = { ...input, settings: { ...input.settings, primeTime: "High" as const } };
    const done = messagesFor({ input: chosen, count: 1, seed: 1 }).at(-1);
    if (done?.type !== "done") throw new Error("the last message should be done");
    expect(done.result).toEqual(solveMany(buildProblem(chosen), { count: 1, seed: 1 }));
    expect(done.result).not.toEqual(solveMany(buildProblem(input), { count: 1, seed: 1 }));
  });
});
