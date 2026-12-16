#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { formatBenchMarkdown, runBenchmarkSuite } from "./runner.js";
import { BUILTIN_BENCH_TASKS } from "./tasks.js";

export type BenchOutputFormat = "markdown" | "json";

export interface ParsedBenchCliArgs {
  help: boolean;
  format: BenchOutputFormat;
  taskIds: string[];
  outPath?: string;
}

export function formatBenchHelpText(): string {
  const taskLines = BUILTIN_BENCH_TASKS.map((t) => `  - ${t.id} (${t.category}): ${t.description}`);
  return [
    "aastack-bench - AASprite-Bench Stage-1 pure-Node deterministic benchmark suite",
    "",
    "Usage:",
    "  aastack-bench [options]",
    "",
    "Options:",
    "  --markdown           Format output as a GitHub-flavored Markdown scorecard (default)",
    "  --json               Format output as pretty-printed JSON",
    "  --task <id>          Run a specific benchmark task (repeatable)",
    "  --out <path>         Write formatted report to a file in addition to stdout",
    "  -h, --help           Show this help message",
    "",
    "Built-in Stage-1 Tasks:",
    ...taskLines,
    "",
    "Examples:",
    "  aastack-bench --markdown",
    "  aastack-bench --json --out ./bench-report.json",
    "  aastack-bench --task physics-ccd-stepup --task sprite-unstack-com --markdown",
    "",
  ].join("\n");
}

export function parseBenchCliArgs(argv: readonly string[]): ParsedBenchCliArgs {
  const result: ParsedBenchCliArgs = {
    help: false,
    format: "markdown",
    taskIds: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "-h" || arg === "--help") {
      result.help = true;
      continue;
    }

    if (arg === "--json") {
      result.format = "json";
      continue;
    }

    if (arg === "--markdown" || arg === "--md") {
      result.format = "markdown";
      continue;
    }

    if (arg === "--task" || arg.startsWith("--task=")) {
      const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : argv[++i];
      if (!value || value.startsWith("-")) {
        throw new Error(`Missing task id for ${arg}. Run "aastack-bench --help" to list valid tasks.`);
      }
      for (const part of value.split(",")) {
        const trimmed = part.trim();
        if (trimmed) result.taskIds.push(trimmed);
      }
      continue;
    }

    if (arg === "--out" || arg.startsWith("--out=")) {
      const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : argv[++i];
      if (!value || value.startsWith("-")) {
        throw new Error(`Missing file path for ${arg}.`);
      }
      result.outPath = value;
      continue;
    }

    throw new Error(`Unknown option "${arg}". Run "aastack-bench --help" for usage.`);
  }

  return result;
}

export async function runBenchCli(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  let parsed: ParsedBenchCliArgs;
  try {
    parsed = parseBenchCliArgs(argv);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error: ${msg}\n`);
    return 1;
  }

  if (parsed.help) {
    process.stdout.write(formatBenchHelpText());
    return 0;
  }

  let report;
  try {
    report = await runBenchmarkSuite(parsed.taskIds.length > 0 ? { taskIds: parsed.taskIds } : {});
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error: ${msg}\n`);
    return 1;
  }

  const output =
    parsed.format === "json"
      ? `${JSON.stringify(report, null, 2)}\n`
      : formatBenchMarkdown(report);

  if (parsed.outPath) {
    const resolved = path.resolve(process.cwd(), parsed.outPath);
    await mkdir(path.dirname(resolved), { recursive: true });
    await writeFile(resolved, output, "utf8");
  }

  process.stdout.write(output);
  return report.allPassed ? 0 : 1;
}

function isMainExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainExecution()) {
  runBenchCli()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Fatal error: ${msg}\n`);
      process.exitCode = 1;
    });
}
