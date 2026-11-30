#!/usr/bin/env node
/**
 * Trim a Vitest JSON bench report for committing as a baseline:
 * relative paths, throughput only, and meta.runner.
 */
import fs from "node:fs";
import { stampReport } from "./benchmark-report.mjs";

const [inputPath, runner = "local"] = process.argv.slice(2);
if (!inputPath) {
  console.error(
    "Usage: node scripts/stamp-benchmark-baseline.mjs <report.json> [runner]"
  );
  process.exit(2);
}

const report = JSON.parse(fs.readFileSync(inputPath, "utf8"));
let stamped;
try {
  stamped = stampReport(report, runner);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

fs.writeFileSync(inputPath, JSON.stringify(stamped, null, 2) + "\n");
console.log(
  `Stamped baseline runner=${runner} benches=${stamped.testResults.length} files → ${inputPath}`
);
