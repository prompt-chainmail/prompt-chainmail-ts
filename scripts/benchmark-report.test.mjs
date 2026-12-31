import { describe, expect, it } from "vitest";
import {
  calibrationHz,
  compareReports,
  indexReport,
  stampReport,
} from "./benchmark-report.mjs";

const root = "/repo";
const filepath = "src/rivets/sanitize/sanitize.bench.ts";

function report(mean) {
  return {
    testResults: [
      {
        name: `/repo/${filepath}`,
        assertionResults: [
          {
            ancestorTitles: ["sanitize()"],
            title: "simple",
            benchmarks: [
              {
                name: "sanitize() > simple",
                tasks: [{ name: "simple", throughput: { mean } }],
              },
            ],
          },
        ],
      },
    ],
  };
}

describe("benchmark report", () => {
  it("indexes throughput by file, group, and task", () => {
    const indexed = indexReport(report(1200), root);
    const key = "sanitize.bench.ts | sanitize() > simple | simple";
    expect([...indexed.keys()]).toEqual([key]);
    expect(indexed.get(key)?.hz).toBe(1200);
  });

  it("stamps a Vitest JSON report down to throughput and a runner", () => {
    const stamped = stampReport(report(1800), "ubuntu-latest", root);
    expect(stamped.meta.runner).toBe("ubuntu-latest");
    expect(stamped.testResults).toEqual([
      {
        name: filepath,
        assertionResults: [
          {
            ancestorTitles: ["sanitize()"],
            title: "simple",
            benchmarks: [
              {
                name: "sanitize() > simple",
                tasks: [{ name: "simple", throughput: { mean: 1800 } }],
              },
            ],
          },
        ],
      },
    ]);
    expect(indexReport(stamped, root).size).toBe(1);
  });

  it("records calibration throughput on the stamped baseline", () => {
    const stamped = stampReport(
      calibrationReport(2000, 1000),
      "ubuntu-latest",
      root
    );
    expect(stamped.meta.calibrationHz).toBe(1000);
    expect(calibrationHz(stamped, root)).toBe(1000);
  });

  it("passes a uniform runner slowdown after calibration", () => {
    const baseline = stampReport(
      calibrationReport(2000, 1000),
      "ubuntu-latest",
      root
    );
    const current = calibrationReport(1200, 600);
    const result = compareReports(baseline, current, { tolerance: 0.25, root });
    expect(result.machineRatio).toBeCloseTo(0.6);
    expect(result.regressions).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.ok).toBe(true);
  });

  it("fails a rivet regression that calibration does not explain", () => {
    const baseline = stampReport(
      calibrationReport(2000, 1000),
      "ubuntu-latest",
      root
    );
    const current = calibrationReport(1200, 1000);
    const result = compareReports(baseline, current, { tolerance: 0.25, root });
    expect(result.regressions).toHaveLength(1);
    expect(result.regressions[0]?.ratio).toBeCloseTo(0.6);
  });
});

function calibrationReport(rivetHz, calibrationHzValue) {
  return {
    testResults: [
      report(rivetHz).testResults[0],
      {
        name: "/repo/bench/calibration.bench.ts",
        assertionResults: [
          {
            ancestorTitles: ["calibration()"],
            title: "cpu",
            benchmarks: [
              {
                name: "calibration() > cpu",
                tasks: [
                  { name: "cpu", throughput: { mean: calibrationHzValue } },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}
