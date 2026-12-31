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

export const CALIBRATION_BENCH_KEY =
  "calibration.bench.ts | calibration() > cpu | cpu";

export function calibrationHz(report, root = process.cwd()) {
  const stamped = Number(report?.meta?.calibrationHz);
  if (Number.isFinite(stamped) && stamped > 0) {
    return stamped;
  }
  return indexReport(report, root).get(CALIBRATION_BENCH_KEY)?.hz ?? 0;
}

export function isCalibrationKey(key) {
  return key === CALIBRATION_BENCH_KEY;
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

  const stamped = {
    testResults,
    meta: {
      runner,
      generatedAt: new Date().toISOString(),
      toleranceNote:
        "compare-benchmarks.mjs allows 25% regression after runner calibration",
    },
  };
  const hz = calibrationHz({ testResults }, root);
  if (hz > 0) {
    stamped.meta.calibrationHz = hz;
  }
  return stamped;
}

/**
 * Compare rivet throughput after dividing by the machine calibration bench.
 * A slower GitHub runner drops every rivet and the calibration bench together.
 */
export function compareReports(
  baselineReport,
  currentReport,
  { tolerance = 0.25, root = process.cwd() } = {}
) {
  const baseline = indexReport(baselineReport, root);
  const current = indexReport(currentReport, root);
  const baselineCalibrationHz = calibrationHz(baselineReport, root);
  const currentCalibrationHz = calibrationHz(currentReport, root);
  const rows = [];
  const regressions = [];
  const missing = [];

  for (const [key, base] of baseline) {
    if (isCalibrationKey(key)) continue;
    const cur = current.get(key);
    if (!cur) {
      missing.push(key);
      continue;
    }
    const baseHz = Number(base.hz) || 0;
    const curHz = Number(cur.hz) || 0;
    const baseNorm =
      baselineCalibrationHz > 0 ? baseHz / baselineCalibrationHz : baseHz;
    const curNorm =
      currentCalibrationHz > 0 ? curHz / currentCalibrationHz : curHz;
    const minNorm = baseNorm * (1 - tolerance);
    const ratio = baseNorm > 0 ? curNorm / baseNorm : 0;
    const ok = curNorm >= minNorm;
    const row = { key, baseHz, curHz, baseNorm, curNorm, ratio, minNorm, ok };
    rows.push(row);
    if (!ok) regressions.push(row);
  }

  const extras = [...current.keys()].filter(
    (key) => !baseline.has(key) && !isCalibrationKey(key)
  );

  return {
    baselineCalibrationHz,
    currentCalibrationHz,
    machineRatio:
      baselineCalibrationHz > 0
        ? currentCalibrationHz / baselineCalibrationHz
        : 0,
    rows,
    regressions,
    missing,
    extras,
  };
}
