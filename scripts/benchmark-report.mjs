/**
 * Read and trim Vitest JSON reporter output (`vitest bench --reporter=json`).
 * A benchmark result lives at:
 *   testResults[].assertionResults[].benchmarks[].tasks[].throughput.mean
 */
import path from "node:path";

function toPosixRelative(filepath, root) {
  if (typeof filepath !== "string" || filepath.length === 0) return "";
  const rel = path.isAbsolute(filepath)
    ? path.relative(root, filepath)
    : filepath;
  return rel.split(path.sep).join("/");
}

export function opsPerSec(task) {
  const throughput = task?.throughput?.mean;
  return typeof throughput === "number" && Number.isFinite(throughput)
    ? throughput
    : 0;
}

export function indexReport(report, root = process.cwd()) {
  const map = new Map();
  for (const file of report?.testResults ?? []) {
    const fileBase = path.posix.basename(
      toPosixRelative(file.name ?? "", root)
    );
    for (const assertion of file.assertionResults ?? []) {
      for (const group of assertion.benchmarks ?? []) {
        for (const task of group.tasks ?? []) {
          const key = `${fileBase} | ${group.name} | ${task.name}`;
          map.set(key, { name: task.name, hz: opsPerSec(task) });
        }
      }
    }
  }
  return map;
}

/** Keep the fields the gate reads, and record which runner produced them. */
export function stampReport(report, runner, root = process.cwd()) {
  if (!Array.isArray(report?.testResults)) {
    throw new Error(
      "Expected a Vitest JSON report with testResults. Run vitest bench --reporter=json."
    );
  }

  const testResults = [];
  for (const file of report.testResults) {
    const assertionResults = [];
    for (const assertion of file.assertionResults ?? []) {
      const benchmarks = [];
      for (const group of assertion.benchmarks ?? []) {
        const tasks = [];
        for (const task of group.tasks ?? []) {
          tasks.push({
            name: task.name,
            throughput: { mean: opsPerSec(task) },
          });
        }
        if (tasks.length) benchmarks.push({ name: group.name, tasks });
      }
      if (!benchmarks.length) continue;
      assertionResults.push({
        ancestorTitles: assertion.ancestorTitles ?? [],
        title: assertion.title,
        benchmarks,
      });
    }
    if (!assertionResults.length) continue;
    testResults.push({
      name: toPosixRelative(file.name ?? "", root),
      assertionResults,
    });
  }

  return {
    testResults,
    meta: {
      runner,
      generatedAt: new Date().toISOString(),
      toleranceNote: "compare-benchmarks.mjs allows 25% hz regression",
    },
  };
}
