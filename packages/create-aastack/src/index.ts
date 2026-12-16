/**
 * create-aastack - Zero-dependency Vite + TypeScript project scaffolder
 * and 1-click Eject generator for AASpriteStacker games.
 *
 * Pure browser-safe generators live in `./templates.js` (`create-aastack/templates`).
 * This entrypoint re-exports them along with safe Node >= 20 filesystem writers.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  ejectSceneToProjectFiles,
  generateProjectFiles,
  normalizePackageName,
  SCAFFOLD_TEMPLATES,
  type EjectOptions,
  type ScaffoldOptions,
  type ScaffoldTemplate,
} from "./templates.js";

export {
  ejectSceneToProjectFiles,
  generateProjectFiles,
  normalizePackageName,
  SCAFFOLD_TEMPLATES,
  type EjectOptions,
  type ScaffoldOptions,
  type ScaffoldTemplate,
};

export interface ScaffoldDirResult {
  /** Absolute path to the scaffolded project root directory. */
  dir: string;
  /** Sorted POSIX-style relative paths of all written files. */
  files: string[];
}

function resolveSafeTargetPath(rootDir: string, relKey: string): { absPath: string; posixRel: string } {
  if (!relKey || typeof relKey !== "string") {
    throw new Error("Refusing to write file with an empty path key.");
  }
  if (relKey.includes("\0")) {
    throw new Error(`Refusing to write unsafe file path containing null byte: ${JSON.stringify(relKey)}`);
  }
  if (relKey.startsWith("/") || relKey.startsWith("\\") || /^[a-zA-Z]:/.test(relKey) || path.isAbsolute(relKey)) {
    throw new Error(`Refusing to write absolute file path outside target directory: "${relKey}"`);
  }

  const segments = relKey.split(/[\\/]+/);
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") {
      throw new Error(`Refusing to write file path with traversal segment: "${relKey}"`);
    }
  }

  const absPath = path.resolve(rootDir, ...segments);
  const rel = path.relative(rootDir, absPath);
  if (!rel || rel === "." || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Refusing to write file outside target directory: "${relKey}"`);
  }

  return {
    absPath,
    posixRel: rel.split(path.sep).join("/"),
  };
}

/**
 * Safely write a pure `Record<string, string>` project file map into `targetDir`,
 * rejecting absolute paths or `..` traversal keys before touching disk.
 */
export async function writeProjectFilesToDir(
  targetDir: string,
  files: Record<string, string>,
): Promise<ScaffoldDirResult> {
  if (!targetDir || typeof targetDir !== "string") {
    throw new Error("Target directory must be a non-empty path.");
  }

  const rootDir = path.resolve(targetDir);
  const entries = Object.entries(files).map(([relKey, content]) => ({
    ...resolveSafeTargetPath(rootDir, relKey),
    content,
  }));

  await mkdir(rootDir, { recursive: true });

  const written: string[] = [];
  for (const entry of entries) {
    await mkdir(path.dirname(entry.absPath), { recursive: true });
    await writeFile(entry.absPath, entry.content, "utf8");
    written.push(entry.posixRel);
  }

  written.sort();
  return { dir: rootDir, files: written };
}

/**
 * Generate a complete Vite + TypeScript AASpriteStacker project from a starter template
 * and write all files safely into `targetDir`.
 */
export async function scaffoldProjectToDir(
  targetDir: string,
  opts: ScaffoldOptions,
): Promise<ScaffoldDirResult> {
  const files = generateProjectFiles(opts);
  return writeProjectFilesToDir(targetDir, files);
}

/**
 * Eject an existing SceneDocument JSON (and optional game/assets sources) into a
 * standalone Vite + TypeScript project written safely into `targetDir`.
 */
export async function ejectSceneToDir(
  targetDir: string,
  opts: EjectOptions,
): Promise<ScaffoldDirResult> {
  const files = ejectSceneToProjectFiles(opts);
  return writeProjectFilesToDir(targetDir, files);
}
