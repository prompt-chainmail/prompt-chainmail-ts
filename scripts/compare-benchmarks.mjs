#!/usr/bin/env node
/**
 * Compare a Vitest JSON bench report against the committed baseline.
 * Fails if any matching bench's calibrated throughput drops by more than TOLERANCE.
 *
 * Keys: basename(filepath) | benchmark group | task name
 */
import fs from "node:fs";
import { calibrationHz, compareReports } from "./benchmark-report.mjs";

const TOLERANCE = 0.25;

const [baselinePath, currentPath] = process.argv.slice(2);
if (!baselinePath || !currentPath) {
  console.error(
    "Usage: node scripts/compare-benchmarks.mjs <baseline.json> <current.json>"
  );
  process.exit(2);
}

function load(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

const baselineReport = load(baselinePath);
const currentReport = load(currentPath);
const baselineRunner = baselineReport.meta?.runner ?? "unknown";
const onCI = process.env.CI === "true" || process.env.GITHUB_ACTIONS === "true";

if (
  !Array.isArray(baselineReport.testResults) ||
  baselineReport.testResults.length === 0
) {
  console.error(
    `Baseline has no benchmark results (${baselinePath}).\n` +
      `Add the PR label "update-benchmark-baseline" (CI) or run: make benchmark-baseline`
  );
  process.exit(1);
}

if (onCI && baselineRunner !== "ubuntu-latest") {
  console.error(
    `Baseline runner is "${baselineRunner}", but CI requires "ubuntu-latest".\n` +
      `Add the PR label "update-benchmark-baseline" to rewrite the baseline on GitHub Actions.`
  );
  process.exit(1);
}

const baselineCalibrationHz = calibrationHz(baselineReport);
const currentCalibrationHz = calibrationHz(currentReport);
if (baselineCalibrationHz <= 0) {
  console.error(
    `Baseline is missing calibrationHz (${baselinePath}).\n` +
      `Refresh the baseline on ubuntu-latest so runner speed can be normalized.`
  );
  process.exit(1);
}
if (currentCalibrationHz <= 0) {
  console.error(
    `Current report is missing the calibration bench (${currentPath}).`
  );
  process.exit(1);
}

const result = compareReports(baselineReport, currentReport, {
  tolerance: TOLERANCE,
});

console.log(
  `Benchmark compare (tolerance ${(TOLERANCE * 100).toFixed(0)}% slower after calibration)`
);
console.log(`baseline: ${baselinePath}`);
console.log(`current:  ${currentPath}`);
console.log(
  `calibration: ${result.currentCalibrationHz.toFixed(1)} hz vs ${result.baselineCalibrationHz.toFixed(1)} hz (${result.machineRatio.toFixed(2)}x runner)\n`
);

for (const r of result.rows.sort((a, b) => a.key.localeCompare(b.key))) {
  const mark = r.ok ? "OK" : "FAIL";
  console.log(
    `${mark.padEnd(4)} ${r.ratio.toFixed(2)}x  ${r.curHz.toFixed(1)} hz vs ${r.baseHz.toFixed(1)} hz  ${r.key}`
  );
}

if (result.extras.length) {
  console.log(`\nNew benches (not in baseline yet):`);
  for (const k of result.extras) console.log(`  + ${k}`);
}

if (result.missing.length || result.regressions.length) {
  if (result.missing.length) {
    console.error(`\nMissing from current run (${result.missing.length}):`);
    for (const k of result.missing) console.error(`  - ${k}`);
  }
  if (result.regressions.length) {
    console.error(`\nRegressions (${result.regressions.length}):`);
    for (const r of result.regressions) {
      console.error(
        `  - ${r.key}: calibrated ${r.curNorm.toFixed(4)} < min ${r.minNorm.toFixed(4)} (${r.ratio.toFixed(2)}x of baseline; raw ${r.curHz.toFixed(1)} hz vs ${r.baseHz.toFixed(1)} hz)`
      );
    }
  }
  process.exit(1);
}

console.log(`\nAll ${result.rows.length} benches within tolerance.`);
process.exit(0);
