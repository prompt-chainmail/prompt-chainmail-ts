import { test } from "vitest";

/** Default Tinybench budget for regex/string rivets. Passed to `bench().run()`. */
export const BENCH_OPTS = {
  warmupIterations: 10,
  iterations: 50,
  time: 500,
} as const;

/** Longer budget for ONNX classifier rivets. */
export const CLASSIFIER_BENCH_OPTS = {
  warmupIterations: 20,
  iterations: 20,
  time: 2_000,
} as const;

export type Protectable = {
  protect: (input: string) => Promise<unknown>;
};

type BenchBudget = {
  warmupIterations?: number;
  iterations?: number;
  time?: number;
};

/**
 * Registers a Vitest 5 bench that measures one `protect()` call.
 * `bench` is a test-context fixture, so the call lives inside `test()`.
 */
export function protectBench(
  name: string,
  chainmail: Protectable,
  input: string,
  opts: BenchBudget = BENCH_OPTS
): void {
  test(name, async ({ bench }) => {
    await bench(name, async () => {
      await chainmail.protect(input);
    }).run(opts);
  });
}
