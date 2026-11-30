import { describe, expect, it } from "vitest";
import { indexReport, stampReport } from "./benchmark-report.mjs";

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
});
