/**
 * Zero-DOM top-down ASCII spatial radar for @aastack/ai.
 * Projects visible SceneWorld entities onto an XZ map with coordinate axes, legend,
 * and a compact spatial table so vision: false local OSS models can inspect 3D worlds.
 */

import { clamp, mat4TransformPoint, normalizeScale3 } from "@aastack/core";
import type { EntityState, SceneWorld, Vec3 } from "@aastack/core";

export type EntityGlyph = "P" | "B" | "V" | "T" | "R" | "*";

export interface AsciiRadarOptions {
  /** Character grid width (default 41, clamped to 11..121). */
  width?: number;
  /** Character grid height (default 21, clamped to 7..61). */
  height?: number;
  /** Optional world-space [X, Z] map center (auto-fitted from visible entities when omitted). */
  center?: [number, number];
  /** Optional world-space span covering both X and Z axes (auto-fitted when omitted). */
  span?: number;
}

interface ProjectedEntity {
  entity: EntityState;
  glyph: EntityGlyph;
  worldPos: Vec3;
  boundsSize: Vec3;
  visible: boolean;
}

const GLYPH_PRIORITY: Record<EntityGlyph, number> = {
  P: 6,
  V: 5,
  B: 4,
  R: 3,
  T: 2,
  "*": 1,
};

const PLAYER_RE = /\b(player|hero|pilot|avatar|protagonist)\b/i;
const BUILDING_RE = /(build|tower|house|shop|wall|gate|arch|spire|pillar|citadel|fort|bridge|temple|store|cafe|apart|roof|skyscrap|bunker|station|hangar|castle)/i;
const VEHICLE_RE = /(vehic|car|truck|bus|van|tank|ship|plane|jet|heli|drone|boat|craft|train|mech|bike|rover|shuttle|buggy|fighter|cruiser)/i;
const TREE_RE = /(tree|pine|oak|palm|bush|shrub|foliage|forest|wood|plant|cypress|birch|maple|canopy|hedge)/i;
const RUBBLE_RE = /(rubble|slab|debris|ruin|rock|boulder|crate|block|brick|stone|chunk|wreck)/i;

/**
 * Classify a SceneWorld entity into a single-character radar glyph:
 * P = player, B = building/tower, V = vehicle, T = tree, R = rubble slab, * = prop.
 */
export function classifyEntityGlyph(entity: Pick<EntityState, "id" | "assetId" | "tag">): EntityGlyph {
  const tag = entity.tag ?? "";
  const combined = `${tag} ${entity.id} ${entity.assetId}`;
  if (tag.toLowerCase() === "player" || PLAYER_RE.test(tag) || PLAYER_RE.test(entity.id)) {
    return "P";
  }
  if (BUILDING_RE.test(combined)) return "B";
  if (VEHICLE_RE.test(combined)) return "V";
  if (TREE_RE.test(combined)) return "T";
  if (RUBBLE_RE.test(combined)) return "R";
  return "*";
}

function computeEntityBoundsSize(world: SceneWorld, ent: EntityState): Vec3 {
  const asset = world.getAsset(ent.assetId);
  if (!asset) return [0, 0, 0];

  const v2w = world.getVoxelToWorldMatrix(ent);
  if (!v2w) {
    const sc = normalizeScale3(ent.scale);
    return [
      asset.w * asset.voxelScale * sc[0],
      asset.h * asset.voxelScale * sc[1],
      asset.l * asset.voxelScale * sc[2],
    ];
  }

  const clipMin = ent.sliceClip ? clamp(ent.sliceClip[0], 0, 1) : 0;
  const clipMax = ent.sliceClip ? clamp(ent.sliceClip[1], 0, 1) : 1;
  const z0 = clipMin * asset.h;
  const z1 = clipMax * asset.h;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const xs = [0, asset.w];
  const ys = [0, asset.l];
  const zs = [z0, z1];
  for (let xi = 0; xi < 2; xi++) {
    for (let yi = 0; yi < 2; yi++) {
      for (let zi = 0; zi < 2; zi++) {
        const p = mat4TransformPoint(v2w, [xs[xi], ys[yi], zs[zi]]);
        if (p[0] < minX) minX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[2] < minZ) minZ = p[2];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] > maxY) maxY = p[1];
        if (p[2] > maxZ) maxZ = p[2];
      }
    }
  }

  return [
    Math.max(0, maxX - minX),
    Math.max(0, maxY - minY),
    Math.max(0, maxZ - minZ),
  ];
}

function fmtNum(n: number): string {
  return Number.isFinite(n) ? n.toFixed(1) : "0.0";
}

function fmtVec3(v: Vec3): string {
  return `[${fmtNum(v[0])},${fmtNum(v[1])},${fmtNum(v[2])}]`;
}

function fmtSliceClip(clip?: [number, number]): string {
  if (!clip) return "none";
  return `[${clip[0].toFixed(2)},${clip[1].toFixed(2)}]`;
}

function padLeft(s: string, len: number): string {
  return s.length >= len ? s : " ".repeat(len - s.length) + s;
}

/**
 * Render a pure zero-DOM top-down ASCII spatial radar of a SceneWorld.
 * Maps visible entities onto an XZ grid (North=-Z, East=+X) with coordinate axes,
 * legend, and a compact spatial inspection table covering all scene entities.
 */
export function renderAsciiRadar(world: SceneWorld, opts?: AsciiRadarOptions): string {
  const width = clamp(Math.round(opts?.width ?? 41), 11, 121);
  const height = clamp(Math.round(opts?.height ?? 21), 7, 61);

  const projected: ProjectedEntity[] = [];
  const matScratch = new Float32Array(16);

  for (const ent of world.doc.entities) {
    const wm = world.getEntityWorldMatrix(ent.id, 0, matScratch);
    const worldPos: Vec3 = [wm[12], wm[13], wm[14]];
    const boundsSize = computeEntityBoundsSize(world, ent);
    projected.push({
      entity: ent,
      glyph: classifyEntityGlyph(ent),
      worldPos,
      boundsSize,
      visible: ent.visible !== false,
    });
  }

  const visibleItems = projected.filter((p) => p.visible);

  let cx = opts?.center ? opts.center[0] : 0;
  let cz = opts?.center ? opts.center[1] : 0;
  let span = typeof opts?.span === "number" && opts.span > 0 ? opts.span : 0;

  if (!opts?.center || span <= 0) {
    if (visibleItems.length > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const item of visibleItems) {
        const halfX = item.boundsSize[0] * 0.5;
        const halfZ = item.boundsSize[2] * 0.5;
        minX = Math.min(minX, item.worldPos[0] - halfX);
        maxX = Math.max(maxX, item.worldPos[0] + halfX);
        minZ = Math.min(minZ, item.worldPos[2] - halfZ);
        maxZ = Math.max(maxZ, item.worldPos[2] + halfZ);
      }
      if (!opts?.center) {
        cx = (minX + maxX) * 0.5;
        cz = (minZ + maxZ) * 0.5;
      }
      if (span <= 0) {
        const rawSpan = Math.max(maxX - minX, maxZ - minZ);
        span = Math.max(16, Math.ceil(rawSpan * 1.25));
      }
    } else if (span <= 0) {
      span = 64;
    }
  }

  const halfSpan = span * 0.5;
  const minX = cx - halfSpan;
  const maxX = cx + halfSpan;
  const minZ = cz - halfSpan;
  const maxZ = cz + halfSpan;

  const grid: string[][] = Array.from({ length: height }, () => Array.from({ length: width }, () => "."));
  const priority: number[][] = Array.from({ length: height }, () => Array.from({ length: width }, () => 0));

  // Mark world origin (0, 0) if inside viewport
  if (0 >= minX && 0 <= maxX && 0 >= minZ && 0 <= maxZ) {
    const ox = clamp(Math.round(((0 - minX) / span) * (width - 1)), 0, width - 1);
    const oz = clamp(Math.round(((0 - minZ) / span) * (height - 1)), 0, height - 1);
    grid[oz][ox] = "+";
  }

  let plottedCount = 0;
  let clippedCount = 0;
  for (const item of visibleItems) {
    const [wx, , wz] = item.worldPos;
    if (wx < minX || wx > maxX || wz < minZ || wz > maxZ) {
      clippedCount += 1;
      continue;
    }
    const col = clamp(Math.round(((wx - minX) / span) * (width - 1)), 0, width - 1);
    const row = clamp(Math.round(((wz - minZ) / span) * (height - 1)), 0, height - 1);
    const prio = GLYPH_PRIORITY[item.glyph];
    if (prio >= priority[row][col]) {
      grid[row][col] = item.glyph;
      priority[row][col] = prio;
    }
    plottedCount += 1;
  }

  const zTopLbl = fmtNum(minZ);
  const zMidLbl = fmtNum(cz);
  const zBotLbl = fmtNum(maxZ);
  const zLabelW = Math.max(zTopLbl.length, zMidLbl.length, zBotLbl.length, 5);
  const padPrefix = " ".repeat(zLabelW + 1);

  const lines: string[] = [];
  lines.push(
    `ASCII SPATIAL RADAR (top-down XZ | North=-Z, East=+X | style=${world.doc.style} | tick=${world.doc.tick} | visible=${visibleItems.length}/${projected.length})`,
  );
  lines.push(
    `Bounds: center=[${fmtNum(cx)},${fmtNum(cz)}] span=${fmtNum(span)} X=[${fmtNum(minX)}..${fmtNum(maxX)}] Z=[${fmtNum(minZ)}..${fmtNum(maxZ)}] plotted=${plottedCount}${clippedCount > 0 ? ` offmap=${clippedCount}` : ""}`,
  );

  // Top X axis label bar
  const xLeft = `X:${fmtNum(minX)}`;
  const xMid = "N(-Z)";
  const xRight = `X:${fmtNum(maxX)}`;
  const innerSpan = width + 2;
  const gap1 = Math.max(1, Math.floor((innerSpan - xLeft.length - xMid.length - xRight.length) / 2));
  const gap2 = Math.max(1, innerSpan - xLeft.length - xMid.length - xRight.length - gap1);
  lines.push(`${padPrefix}${xLeft}${" ".repeat(gap1)}${xMid}${" ".repeat(gap2)}${xRight}`);
  lines.push(`${padPrefix}+${"-".repeat(width)}+`);

  const midRow = Math.floor(height / 2);
  for (let r = 0; r < height; r++) {
    let zAxis = " ".repeat(zLabelW);
    if (r === 0) zAxis = padLeft(zTopLbl, zLabelW);
    else if (r === midRow) zAxis = padLeft(zMidLbl, zLabelW);
    else if (r === height - 1) zAxis = padLeft(zBotLbl, zLabelW);
    const eastTag = r === midRow ? " E(+X)" : r === 0 ? " Z=min" : r === height - 1 ? " Z=max" : "";
    lines.push(`${zAxis} |${grid[r].join("")}|${eastTag}`);
  }

  lines.push(`${padPrefix}+${"-".repeat(width)}+`);
  const sMid = "S(+Z)";
  const bGap1 = Math.max(1, Math.floor((innerSpan - 5 - sMid.length) / 2));
  lines.push(`${padPrefix}W(-X)${" ".repeat(bGap1)}${sMid}`);
  lines.push("Legend: P=player B=building/tower V=vehicle T=tree R=rubble *=prop +=origin .=empty");
  lines.push("");
  lines.push("Entities (sym | id | assetId | pos | bounds | visible | sliceClip):");

  if (projected.length === 0) {
    lines.push("  (no entities in scene)");
  } else {
    for (const item of projected) {
      const e = item.entity;
      lines.push(
        `  ${item.glyph} | ${e.id} | ${e.assetId} | ${fmtVec3(item.worldPos)} | ${fmtVec3(item.boundsSize)} | ${item.visible} | ${fmtSliceClip(e.sliceClip)}`,
      );
    }
  }

  return lines.join("\n");
}
