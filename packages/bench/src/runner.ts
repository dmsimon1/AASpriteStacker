/**
 * Sequential deterministic benchmark runner and GFM Markdown report formatter
 * for AASprite-Bench (`@aastack/bench`).
 */

import { fnv1a32 } from "@aastack/core/save";
import { BUILTIN_BENCH_TASKS, type BenchTaskDef, type BenchTaskResult } from "./tasks.js";

export interface BenchRuntimeInfo {
  nodeVersion: string;
  platform: string;
  arch: string;
  timestamp: string;
}

export interface BenchReport {
  suite: string;
  version: string;
  stage: number;
  overallScore: number;
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  totalDurationMs: number;
  totalSimulatedSec: number;
  overallSpeedupX: number;
  suiteChecksum: string;
  runtime: BenchRuntimeInfo;
  tasks: BenchTaskResult[];
}

export interface BenchRunOptions {
  /** Optional list of task IDs to run (defaults to all built-in Stage-1 tasks). */
  taskIds?: string[];
  /** Optional custom task list (defaults to BUILTIN_BENCH_TASKS). */
  tasks?: readonly BenchTaskDef[];
}

function roundNum(value: number, decimals = 3): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function formatNumber(value: number, decimals = 2): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatSpeedup(speedupX: number): string {
  if (speedupX <= 0) return "-";
  return `${Math.round(speedupX).toLocaleString("en-US")}x`;
}

/**
 * Run selected or all Stage-1 AASprite-Bench tasks sequentially in pure Node.js
 * and produce a deterministic, checksummed BenchReport.
 */
export async function runBenchmarkSuite(opts: BenchRunOptions = {}): Promise<BenchReport> {
  const catalog = opts.tasks ?? BUILTIN_BENCH_TASKS;
  let selected: BenchTaskDef[];

  if (opts.taskIds && opts.taskIds.length > 0) {
    const byId = new Map<string, BenchTaskDef>();
    for (const def of catalog) byId.set(def.id, def);

    const seen = new Set<string>();
    selected = [];
    for (const id of opts.taskIds) {
      if (seen.has(id)) continue;
      const found = byId.get(id);
      if (!found) {
        const available = catalog.map((t) => t.id).join(", ");
        throw new Error(`Unknown benchmark task "${id}". Available tasks: ${available}`);
      }
      seen.add(id);
      selected.push(found);
    }
  } else {
    selected = [...catalog];
  }

  const results: BenchTaskResult[] = [];
  for (const task of selected) {
    const res = await task.run();
    results.push(res);
  }

  const totalCount = results.length;
  const passedCount = results.reduce((acc, r) => acc + (r.passed ? 1 : 0), 0);
  const overallScore =
    totalCount === 0
      ? 0
      : roundNum(results.reduce((acc, r) => acc + r.score, 0) / totalCount, 2);
  const totalDurationMs = roundNum(
    results.reduce((acc, r) => acc + r.durationMs, 0),
    3,
  );
  const totalSimulatedSec = roundNum(
    results.reduce((acc, r) => acc + r.simulatedSec, 0),
    3,
  );
  const overallSpeedupX =
    totalSimulatedSec > 0 && totalDurationMs > 0
      ? roundNum(totalSimulatedSec / (totalDurationMs / 1000), 1)
      : 0;

  const checksumPayload = results
    .map((r) => `${r.id}:${r.passed ? 1 : 0}:${r.score}:${r.checksum}`)
    .join("|");
  const suiteChecksum = fnv1a32(checksumPayload);

  return {
    suite: "AASprite-Bench",
    version: "0.2.0",
    stage: 1,
    overallScore,
    passedCount,
    totalCount,
    allPassed: totalCount > 0 && passedCount === totalCount,
    totalDurationMs,
    totalSimulatedSec,
    overallSpeedupX,
    suiteChecksum,
    runtime: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      timestamp: new Date().toISOString(),
    },
    tasks: results,
  };
}

/**
 * Format a BenchReport as a GitHub-flavored Markdown scorecard table.
 */
export function formatBenchMarkdown(report: BenchReport): string {
  const statusBadge = report.allPassed ? "PASS" : "FAIL";
  const lines: string[] = [
    `# ${report.suite} v${report.version} (Stage ${report.stage} Headless)`,
    "",
    `- **Status:** ${statusBadge} (${report.passedCount}/${report.totalCount} tasks passed)`,
    `- **Overall Score:** ${report.overallScore}/100`,
    `- **Total Wall Time:** ${formatNumber(report.totalDurationMs, 2)} ms`,
    `- **Simulated Time:** ${formatNumber(report.totalSimulatedSec, 2)} s`,
    `- **Realtime Speedup:** ${formatSpeedup(report.overallSpeedupX)}`,
    `- **Suite Checksum:** \`0x${report.suiteChecksum}\``,
    `- **Runtime:** Node ${report.runtime.nodeVersion} (${report.runtime.platform}/${report.runtime.arch})`,
    "",
    "| Task | Category | Status | Score | Wall (ms) | Sim (s) | Speedup | Checksum |",
    "| :--- | :--- | :---: | :---: | ---: | ---: | ---: | :--- |",
  ];

  for (const task of report.tasks) {
    const status = task.passed ? "PASS" : "FAIL";
    const simCell = task.simulatedSec > 0 ? formatNumber(task.simulatedSec, 2) : "-";
    const speedupCell = formatSpeedup(task.speedupX);
    lines.push(
      `| \`${task.id}\` | ${task.category} | ${status} | ${task.score}/${task.maxScore} | ${formatNumber(task.durationMs, 2)} | ${simCell} | ${speedupCell} | \`0x${task.checksum}\` |`,
    );
  }

  lines.push("", "## Task Metrics", "");
  for (const task of report.tasks) {
    const metricPairs = Object.entries(task.metrics)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(", ");
    const passedChecks = task.assertions.filter((a) => a.passed).length;
    lines.push(
      `- **${task.name}** (\`${task.id}\`, ${passedChecks}/${task.assertions.length} assertions): ${metricPairs}`,
    );
    const failed = task.assertions.filter((a) => !a.passed);
    for (const f of failed) {
      lines.push(`  - FAILED \`${f.name}\`${f.detail ? `: ${f.detail}` : ""}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
