import { describe, test } from "vitest";
import { BENCH_OPTS } from "../src/@shared/benchmark.utils";

const MIX_ROUNDS = 50_000;

/** Fixed CPU mix used only to measure runner speed, not library work. */
export function calibrateCpu(): number {
  let value = 0;
  for (let i = 0; i < MIX_ROUNDS; i += 1) {
    value = (value + Math.imul(i, 2654435761)) >>> 0;
  }
  return value;
}

describe("calibration()", () => {
  test("cpu", async ({ bench }) => {
    await bench("cpu", () => {
      calibrateCpu();
    }).run(BENCH_OPTS);
  });
});
