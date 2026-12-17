#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  compileBlueprint,
  createCottageBlueprint,
  createFighterJetBlueprint,
  PALETTES,
  renderVolumeTurntablePng,
  VoxelCanvas,
} from "@aastack/blueprint";
import { compareImages, formatCompareTable, type NamedImageCompareResult } from "./compare.js";
import { formatBenchMarkdown, runBenchmarkSuite } from "./runner.js";
import { BUILTIN_BENCH_TASKS } from "./tasks.js";

export type BenchOutputFormat = "markdown" | "json";

export interface ParsedBenchCliArgs {
  help: boolean;
  compare: boolean;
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
    "  --compare            Run deterministic golden turntable PNG parity & contrast checks",
    "  --task <id>          Run a specific benchmark task (repeatable)",
    "  --out <path>         Write formatted report to a file in addition to stdout",
    "  -h, --help           Show this help message",
    "",
    "Built-in Stage-1 Tasks:",
    ...taskLines,
    "",
    "Examples:",
    "  aastack-bench --markdown",
    "  aastack-bench --compare",
    "  aastack-bench --json --out ./bench-report.json",
    "  aastack-bench --task physics-ccd-stepup --task sprite-unstack-com --markdown",
    "",
  ].join("\n");
}

export function parseBenchCliArgs(argv: readonly string[]): ParsedBenchCliArgs {
  const result: ParsedBenchCliArgs = {
    help: false,
    compare: false,
    format: "markdown",
    taskIds: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "-h" || arg === "--help") {
      result.help = true;
      continue;
    }

    if (arg === "--compare") {
      result.compare = true;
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

function buildCanonicalCompareAssets() {
  const pal = PALETTES.miniatureDaylight;
  const lanternCanvas = new VoxelCanvas(16, 16, 24, 0.25);
  lanternCanvas.box(4, 4, 0, 11, 11, 2, pal.concDark);
  lanternCanvas.box(6, 6, 3, 9, 9, 10, pal.concMid);
  for (let z = 11; z <= 17; z++) {
    lanternCanvas.blockSlice(z, 4, 4, 11, 11, pal.cedarDark, pal.ironBlack);
    lanternCanvas.box(5, 5, z, 10, 10, z, pal.winWarmInt, 220);
  }
  lanternCanvas.pitchedRoof(2, 2, 13, 13, 18, 5, pal.roofBlue, {
    style: "hip",
    ridgeCol: pal.roofBlueDark,
  });
  const lantern = lanternCanvas.build("golden_lantern", { computeSdf: false, pivot: [8, 8, 0] });
  const cottage = compileBlueprint(createCottageBlueprint("golden_cottage"), { computeSdf: false });
  const rotorcraft = compileBlueprint(createFighterJetBlueprint("golden_rotorcraft"), { computeSdf: false });

  return [
    { name: "lantern", asset: lantern },
    { name: "cottage", asset: cottage },
    { name: "rotorcraft", asset: rotorcraft },
  ] as const;
}

export function runGoldenCompareCheck(): {
  allPassed: boolean;
  results: NamedImageCompareResult[];
  contrastDetected: boolean;
  contrastDiffPixels: number;
} {
  const subjects = buildCanonicalCompareAssets();
  const results: NamedImageCompareResult[] = [];
  let allParityPass = true;
  let contrastDetected = false;
  let contrastDiffPixels = 0;

  for (let i = 0; i < subjects.length; i++) {
    const { name, asset } = subjects[i];
    const renderA = renderVolumeTurntablePng(asset, { cellSize: 96 });
    const renderB = renderVolumeTurntablePng(asset, { cellSize: 96 });

    const pngByteParity =
      renderA.png.byteLength === renderB.png.byteLength &&
      renderA.png.every((b, idx) => b === renderB.png[idx]);

    const cmp = compareImages(renderA.rgba, renderB.rgba, renderA.width, renderA.height, {
      maxChannelDelta: 0,
      maxDiffRatio: 0,
      generateDiff: true,
    });
    const pass = cmp.pass && pngByteParity && cmp.diffPixels === 0;
    if (!pass) allParityPass = false;

    results.push({
      name,
      ...cmp,
      pass,
    });

    if (i === 0) {
      // Mutated contrast verification: alter a 32x32 patch and prove compareImages() flags it
      const mutated = new Uint8Array(renderA.rgba);
      const patchSize = Math.min(32, renderA.width, renderA.height);
      for (let py = 0; py < patchSize; py++) {
        for (let px = 0; px < patchSize; px++) {
          const p = (py * renderA.width + px) * 4;
          mutated[p] = (mutated[p] + 128) & 255;
          mutated[p + 1] = (mutated[p + 1] + 96) & 255;
          mutated[p + 2] = (mutated[p + 2] + 64) & 255;
        }
      }
      const mutCmp = compareImages(mutated, renderA.rgba, renderA.width, renderA.height, {
        maxChannelDelta: 2,
        maxDiffRatio: 0.005,
        generateDiff: true,
      });
      contrastDiffPixels = mutCmp.diffPixels;
      contrastDetected =
        mutCmp.pass === false &&
        mutCmp.diffPixels === patchSize * patchSize &&
        mutCmp.diffRgba !== undefined &&
        mutCmp.diffRgba.length === renderA.rgba.length;
    }
  }

  return {
    allPassed: allParityPass && contrastDetected,
    results,
    contrastDetected,
    contrastDiffPixels,
  };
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

  if (parsed.compare) {
    const cmpReport = runGoldenCompareCheck();
    const output =
      parsed.format === "json"
        ? `${JSON.stringify(
            {
              allPassed: cmpReport.allPassed,
              contrastDetected: cmpReport.contrastDetected,
              contrastDiffPixels: cmpReport.contrastDiffPixels,
              results: cmpReport.results.map((r) => ({
                name: r.name,
                pass: r.pass,
                width: r.width,
                height: r.height,
                totalPixels: r.totalPixels,
                diffPixels: r.diffPixels,
                diffRatio: r.diffRatio,
                maxChannelDelta: r.maxChannelDelta,
                meanAbsError: r.meanAbsError,
                psnrDb: r.psnrDb,
              })),
            },
            null,
            2,
          )}\n`
        : [
            "# AASprite-Bench Golden Turntable Compare",
            "",
            formatCompareTable(cmpReport.results),
            "",
            `Contrast mutation check: ${cmpReport.contrastDetected ? "PASS" : "FAIL"} (${cmpReport.contrastDiffPixels} diff pixels detected)`,
            "",
          ].join("\n");

    if (parsed.outPath) {
      const resolved = path.resolve(process.cwd(), parsed.outPath);
      await mkdir(path.dirname(resolved), { recursive: true });
      await writeFile(resolved, output, "utf8");
    }

    process.stdout.write(output);
    return cmpReport.allPassed ? 0 : 1;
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
