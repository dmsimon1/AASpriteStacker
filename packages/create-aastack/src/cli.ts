#!/usr/bin/env node

import { realpathSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  normalizePackageName,
  SCAFFOLD_TEMPLATES,
  scaffoldProjectToDir,
  type ScaffoldTemplate,
} from "./index.js";

const CLI_VERSION = "0.3.0";

export interface ParsedCliArgs {
  help: boolean;
  version: boolean;
  force: boolean;
  projectName?: string;
  template: ScaffoldTemplate;
  dir?: string;
  engineVersion?: string;
  includeDevtools: boolean;
  includeMcpConfig: boolean;
}

export function formatHelpText(): string {
  return [
    "create-aastack - Zero-dependency Vite + TypeScript scaffolder for AASpriteStacker",
    "",
    "Usage:",
    "  create-aastack <project-name> [options]",
    "",
    "Options:",
    "  -t, --template <name>     Starter template (default: unstack-arcade)",
    `                            Choices: ${SCAFFOLD_TEMPLATES.join(" | ")}`,
    "  -d, --dir <path>          Output directory (default: ./<project-name>)",
    "      --engine-version <v>  Version range for @aastack/* packages (default: ^0.3.0)",
    "      --no-devtools         Omit @aastack/devtools dependency and F3 overlay hook",
    "      --no-mcp              Omit .mcp.json coding-agent configuration",
    "  -f, --force               Allow scaffolding into a non-empty target directory",
    "  -v, --version             Show CLI version",
    "  -h, --help                Show this help message",
    "",
    "Examples:",
    "  npm create aastack@latest my-voxel-game",
    "  npx create-aastack neon-rpg --template isometric-rpg",
    "  npx create-aastack sky-ace --template flight-6dof --dir ./games/sky-ace",
    "  npx create-aastack minimal-app --template blank --no-devtools --no-mcp",
    "",
  ].join("\n");
}

function isScaffoldTemplate(value: string): value is ScaffoldTemplate {
  return (SCAFFOLD_TEMPLATES as readonly string[]).includes(value);
}

export function parseCliArgs(argv: readonly string[]): ParsedCliArgs {
  const result: ParsedCliArgs = {
    help: false,
    version: false,
    force: false,
    template: "unstack-arcade",
    includeDevtools: true,
    includeMcpConfig: true,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "-h" || arg === "--help") {
      result.help = true;
      continue;
    }
    if (arg === "-v" || arg === "--version") {
      result.version = true;
      continue;
    }
    if (arg === "-f" || arg === "--force") {
      result.force = true;
      continue;
    }
    if (arg === "--no-devtools") {
      result.includeDevtools = false;
      continue;
    }
    if (arg === "--no-mcp") {
      result.includeMcpConfig = false;
      continue;
    }

    if (arg === "-t" || arg === "--template" || arg.startsWith("--template=")) {
      const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : argv[++i];
      if (!value || value.startsWith("-")) {
        throw new Error(`Missing value for ${arg}. Expected one of: ${SCAFFOLD_TEMPLATES.join(", ")}.`);
      }
      if (!isScaffoldTemplate(value)) {
        throw new Error(
          `Unknown template "${value}". Expected one of: ${SCAFFOLD_TEMPLATES.join(", ")}.`,
        );
      }
      result.template = value;
      continue;
    }

    if (arg === "-d" || arg === "--dir" || arg.startsWith("--dir=")) {
      const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : argv[++i];
      if (!value) {
        throw new Error(`Missing directory path for ${arg}.`);
      }
      result.dir = value;
      continue;
    }

    if (arg === "--engine-version" || arg.startsWith("--engine-version=")) {
      const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : argv[++i];
      if (!value) {
        throw new Error(`Missing version string for ${arg}.`);
      }
      result.engineVersion = value;
      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown option "${arg}". Run "create-aastack --help" for usage.`);
    }

    if (!result.projectName) {
      result.projectName = arg;
    } else {
      throw new Error(`Unexpected extra positional argument "${arg}".`);
    }
  }

  return result;
}

async function isDirectoryNonEmpty(dirPath: string): Promise<boolean> {
  try {
    const entries = await readdir(dirPath);
    return entries.length > 0;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return false;
    throw err;
  }
}

export async function runCli(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  let parsed: ParsedCliArgs;
  try {
    parsed = parseCliArgs(argv);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error: ${msg}\n`);
    return 1;
  }

  if (parsed.help) {
    process.stdout.write(formatHelpText());
    return 0;
  }

  if (parsed.version) {
    process.stdout.write(`${CLI_VERSION}\n`);
    return 0;
  }

  if (!parsed.projectName) {
    process.stderr.write("Error: Missing required <project-name> argument.\n\n");
    process.stderr.write(formatHelpText());
    return 1;
  }

  const rawName = parsed.projectName.trim();
  const isCurrentDir = rawName === "." || rawName === "./";
  const resolvedName = isCurrentDir
    ? normalizePackageName(path.basename(process.cwd()))
    : normalizePackageName(path.basename(rawName));

  const targetDir = parsed.dir
    ? path.resolve(process.cwd(), parsed.dir)
    : isCurrentDir
      ? process.cwd()
      : path.resolve(process.cwd(), rawName);

  if (!parsed.force && (await isDirectoryNonEmpty(targetDir))) {
    process.stderr.write(
      `Error: Target directory "${targetDir}" already exists and is not empty. Pass --force to overwrite.\n`,
    );
    return 1;
  }

  const out = await scaffoldProjectToDir(targetDir, {
    name: resolvedName,
    template: parsed.template,
    engineVersion: parsed.engineVersion,
    includeDevtools: parsed.includeDevtools,
    includeMcpConfig: parsed.includeMcpConfig,
  });

  const relDir = path.relative(process.cwd(), out.dir) || ".";
  process.stdout.write(
    [
      "",
      `Scaffolded AASpriteStacker project "${resolvedName}" (template: ${parsed.template})`,
      `Location: ${out.dir}`,
      `Files (${out.files.length}):`,
      ...out.files.map((f) => `  - ${f}`),
      "",
      "Next steps:",
      ...(relDir !== "." ? [`  cd ${relDir}`] : []),
      "  npm install",
      "  npm run dev",
      "  npm test",
      "",
    ].join("\n"),
  );

  return 0;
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
  runCli()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Fatal error: ${msg}\n`);
      process.exitCode = 1;
    });
}
