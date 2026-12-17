/**
 * Single-draw-call WebGL2 gl.LINES 3D wireframe WorldPass ("afterEntities") for @aastack/devtools.
 * Renders physics AABB/sphere/capsule colliders (color-coded by BodyKind), entity socket RGB XYZ axes,
 * ForceField radial rings, and optional NavGrid blocked cells + A* path polylines.
 * Exposes CPU-side `buildWireframeVertices()` for 100% pure headless Node unit testing.
 */

import {
  mat4AssetToLocal,
  mat4FromTRS,
  mat4Mul,
  mat4TransformDir,
  mat4TransformPoint,
  vec3Norm,
} from "@aastack/core";
import type { Quat, SceneWorld, Vec3, WorldPass, WorldPassContext } from "@aastack/core";
import { resolveObb2DYaw } from "@aastack/kernel/physics";
import type { BodyKind, ForceField, PhysicsWorld } from "@aastack/kernel/physics";

/** Interleaved float layout per vertex: [x, y, z, r, g, b, a]. */
export const WIREFRAME_FLOATS_PER_VERTEX = 7;

export type RgbaColor = readonly [number, number, number, number];

export const COLLIDER_COLORS: Record<BodyKind, RgbaColor> = {
  static: [0.2, 0.9, 0.35, 0.88],
  kinematic: [0.15, 0.9, 0.98, 0.95],
  dynamic: [1.0, 0.72, 0.15, 0.95],
  sensor: [0.95, 0.25, 0.9, 0.88],
};

const AXIS_X_COLOR: RgbaColor = [1.0, 0.22, 0.22, 1.0];
const AXIS_Y_COLOR: RgbaColor = [0.22, 1.0, 0.32, 1.0];
const AXIS_Z_COLOR: RgbaColor = [0.25, 0.58, 1.0, 1.0];

const FIELD_RADIAL_COLOR: RgbaColor = [0.35, 0.8, 1.0, 0.85];
const FIELD_VORTEX_COLOR: RgbaColor = [0.75, 0.45, 1.0, 0.85];
const FIELD_DIR_COLOR: RgbaColor = [0.28, 1.0, 0.72, 0.85];

const NAV_BLOCKED_COLOR: RgbaColor = [1.0, 0.28, 0.22, 0.78];
const NAV_PATH_COLOR: RgbaColor = [0.55, 1.0, 0.22, 0.98];

const IDENTITY_QUAT: Quat = [0, 0, 0, 1];
const ONE_SCALE: Vec3 = [1, 1, 1];

export interface NavGridDebugLike {
  readonly width?: number;
  readonly depth?: number;
  readonly height?: number;
  readonly cols?: number;
  readonly rows?: number;
  readonly cellSize: number;
  readonly originX?: number;
  readonly originZ?: number;
  readonly origin?: readonly [number, number] | readonly [number, number, number];
  readonly baseY?: number;
  isBlocked?(gx: number, gz: number): boolean;
  isWalkable?(gx: number, gz: number): boolean;
  getCost?(gx: number, gz: number): number;
  getCell?(
    gx: number,
    gz: number,
  ): number | boolean | { blocked?: boolean; walkable?: boolean; cost?: number; y?: number } | undefined;
  gridToWorld?(gx: number, gz: number): Vec3;
  cellToWorld?(gx: number, gz: number, y?: number): Vec3;
  /** Flat cost grid matching @aastack/kernel/nav NavGrid (0 = blocked, 1..254 = walkable). */
  readonly costs?: ArrayLike<number>;
  /** Optional flat occupancy grid (0 = walkable, >0 = blocked). */
  readonly cells?: ArrayLike<number>;
}

export type NavPathDebugLike = ReadonlyArray<Vec3 | readonly [number, number]>;

export interface WireframeBuildOptions {
  /** Render physics AABB/sphere/capsule colliders (default true). */
  showColliders?: boolean;
  /** Render entity socket RGB XYZ axes (default true). */
  showSockets?: boolean;
  /** Render ForceField radial/vortex/directional rings (default true). */
  showForceFields?: boolean;
  /** Render NavGrid blocked cells and A* path polylines when supplied (default true). */
  showNav?: boolean;
  /** Segment count for circular rings (default 16, clamped 6..64). */
  circleSegments?: number;
  /** Length of each socket RGB axis line in world units (default 1.25). */
  socketAxisLength?: number;
  /** Explicit additional ForceFields to visualize alongside PhysicsWorld's internal fields. */
  forceFields?: readonly ForceField[];
  /** Optional NavGrid to visualize blocked cells. */
  navGrid?: NavGridDebugLike | null;
  /** Optional A* path waypoints to visualize as a 3D polyline. */
  navPath?: NavPathDebugLike | null;
}

class LineVertexBuilder {
  private buf: Float32Array;
  private count = 0;

  constructor(initialFloats = 4096 * WIREFRAME_FLOATS_PER_VERTEX) {
    this.buf = new Float32Array(initialFloats);
  }

  private ensure(extraFloats: number): void {
    const needed = this.count + extraFloats;
    if (needed <= this.buf.length) return;
    let nextCap = this.buf.length;
    while (nextCap < needed) nextCap *= 2;
    const next = new Float32Array(nextCap);
    next.set(this.buf.subarray(0, this.count));
    this.buf = next;
  }

  line(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    color: RgbaColor,
  ): void {
    this.ensure(WIREFRAME_FLOATS_PER_VERTEX * 2);
    const b = this.buf;
    let i = this.count;
    const r = color[0];
    const g = color[1];
    const bl = color[2];
    const a = color[3];
    b[i++] = ax;
    b[i++] = ay;
    b[i++] = az;
    b[i++] = r;
    b[i++] = g;
    b[i++] = bl;
    b[i++] = a;
    b[i++] = bx;
    b[i++] = by;
    b[i++] = bz;
    b[i++] = r;
    b[i++] = g;
    b[i++] = bl;
    b[i++] = a;
    this.count = i;
  }

  aabb(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, color: RgbaColor): void {
    const x0 = cx - hx;
    const x1 = cx + hx;
    const y0 = cy - hy;
    const y1 = cy + hy;
    const z0 = cz - hz;
    const z1 = cz + hz;

    // Bottom rectangle
    this.line(x0, y0, z0, x1, y0, z0, color);
    this.line(x1, y0, z0, x1, y0, z1, color);
    this.line(x1, y0, z1, x0, y0, z1, color);
    this.line(x0, y0, z1, x0, y0, z0, color);

    // Top rectangle
    this.line(x0, y1, z0, x1, y1, z0, color);
    this.line(x1, y1, z0, x1, y1, z1, color);
    this.line(x1, y1, z1, x0, y1, z1, color);
    this.line(x0, y1, z1, x0, y1, z0, color);

    // Vertical pillars
    this.line(x0, y0, z0, x0, y1, z0, color);
    this.line(x1, y0, z0, x1, y1, z0, color);
    this.line(x1, y0, z1, x1, y1, z1, color);
    this.line(x0, y0, z1, x0, y1, z1, color);
  }

  obb2d(
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    cosY: number,
    sinY: number,
    color: RgbaColor,
  ): void {
    const y0 = cy - hy;
    const y1 = cy + hy;
    // Local +X -> (cosY, -sinY), Local +Z -> (sinY, cosY) in right-handed Y-up
    const ax = cosY * hx;
    const az = -sinY * hx;
    const bx = sinY * hz;
    const bz = cosY * hz;

    const c0x = cx - ax - bx, c0z = cz - az - bz;
    const c1x = cx + ax - bx, c1z = cz + az - bz;
    const c2x = cx + ax + bx, c2z = cz + az + bz;
    const c3x = cx - ax + bx, c3z = cz - az + bz;

    // Bottom rectangle
    this.line(c0x, y0, c0z, c1x, y0, c1z, color);
    this.line(c1x, y0, c1z, c2x, y0, c2z, color);
    this.line(c2x, y0, c2z, c3x, y0, c3z, color);
    this.line(c3x, y0, c3z, c0x, y0, c0z, color);

    // Top rectangle
    this.line(c0x, y1, c0z, c1x, y1, c1z, color);
    this.line(c1x, y1, c1z, c2x, y1, c2z, color);
    this.line(c2x, y1, c2z, c3x, y1, c3z, color);
    this.line(c3x, y1, c3z, c0x, y1, c0z, color);

    // Vertical pillars
    this.line(c0x, y0, c0z, c0x, y1, c0z, color);
    this.line(c1x, y0, c1z, c1x, y1, c1z, color);
    this.line(c2x, y0, c2z, c2x, y1, c2z, color);
    this.line(c3x, y0, c3z, c3x, y1, c3z, color);
  }

  ring(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    plane: "xz" | "xy" | "yz",
    segments: number,
    color: RgbaColor,
  ): void {
    const step = (Math.PI * 2) / segments;
    let prevC = radius;
    let prevS = 0;
    for (let i = 1; i <= segments; i++) {
      const ang = i * step;
      const c = Math.cos(ang) * radius;
      const s = Math.sin(ang) * radius;
      if (plane === "xz") {
        this.line(cx + prevC, cy, cz + prevS, cx + c, cy, cz + s, color);
      } else if (plane === "xy") {
        this.line(cx + prevC, cy + prevS, cz, cx + c, cy + s, cz, color);
      } else {
        this.line(cx, cy + prevS, cz + prevC, cx, cy + s, cz + c, color);
      }
      prevC = c;
      prevS = s;
    }
  }

  semiArc(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    plane: "xy" | "yz",
    topHalf: boolean,
    segments: number,
    color: RgbaColor,
  ): void {
    const halfSegs = Math.max(4, Math.floor(segments / 2));
    const startAng = topHalf ? 0 : Math.PI;
    const step = Math.PI / halfSegs;
    let prevC = Math.cos(startAng) * radius;
    let prevS = Math.sin(startAng) * radius;
    for (let i = 1; i <= halfSegs; i++) {
      const ang = startAng + i * step;
      const c = Math.cos(ang) * radius;
      const s = Math.sin(ang) * radius;
      if (plane === "xy") {
        this.line(cx + prevC, cy + prevS, cz, cx + c, cy + s, cz, color);
      } else {
        this.line(cx, cy + prevS, cz + prevC, cx, cy + s, cz + c, color);
      }
      prevC = c;
      prevS = s;
    }
  }

  sphere(cx: number, cy: number, cz: number, radius: number, segments: number, color: RgbaColor): void {
    this.ring(cx, cy, cz, radius, "xz", segments, color);
    this.ring(cx, cy, cz, radius, "xy", segments, color);
    this.ring(cx, cy, cz, radius, "yz", segments, color);
  }

  capsule(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    halfHeight: number,
    segments: number,
    color: RgbaColor,
  ): void {
    const topY = cy + halfHeight;
    const botY = cy - halfHeight;
    this.ring(cx, topY, cz, radius, "xz", segments, color);
    this.ring(cx, botY, cz, radius, "xz", segments, color);

    // 4 vertical side rails
    this.line(cx + radius, botY, cz, cx + radius, topY, cz, color);
    this.line(cx - radius, botY, cz, cx - radius, topY, cz, color);
    this.line(cx, botY, cz + radius, cx, topY, cz + radius, color);
    this.line(cx, botY, cz - radius, cx, topY, cz - radius, color);

    // Top and bottom hemispherical dome arcs
    this.semiArc(cx, topY, cz, radius, "xy", true, segments, color);
    this.semiArc(cx, topY, cz, radius, "yz", true, segments, color);
    this.semiArc(cx, botY, cz, radius, "xy", false, segments, color);
    this.semiArc(cx, botY, cz, radius, "yz", false, segments, color);
  }

  toFloat32Array(): Float32Array {
    return this.buf.slice(0, this.count);
  }
}

function extractPhysicsForceFields(physics: PhysicsWorld): ForceField[] {
  const internal = physics as unknown as {
    listForceFields?: () => ForceField[];
    forceFields?: Map<string, ForceField>;
  };
  if (typeof internal.listForceFields === "function") {
    return internal.listForceFields();
  }
  if (internal.forceFields instanceof Map) {
    return Array.from(internal.forceFields.values());
  }
  return [];
}

function isNavCellBlocked(grid: NavGridDebugLike, gx: number, gz: number, cols: number): boolean {
  if (typeof grid.isBlocked === "function") return Boolean(grid.isBlocked(gx, gz));
  if (typeof grid.isWalkable === "function") return !grid.isWalkable(gx, gz);
  if (typeof grid.getCost === "function") return grid.getCost(gx, gz) <= 0;
  if (grid.costs) {
    const c = grid.costs[gz * cols + gx];
    return c === 0;
  }
  if (typeof grid.getCell === "function") {
    const cell = grid.getCell(gx, gz);
    if (typeof cell === "boolean") return cell;
    if (typeof cell === "number") return cell > 0 || !Number.isFinite(cell);
    if (cell && typeof cell === "object") {
      if (typeof cell.blocked === "boolean") return cell.blocked;
      if (typeof cell.walkable === "boolean") return !cell.walkable;
      if (typeof cell.cost === "number") return !Number.isFinite(cell.cost) || cell.cost <= 0;
    }
    return false;
  }
  if (grid.cells) {
    const v = grid.cells[gz * cols + gx];
    return v !== 0 && v !== undefined;
  }
  return false;
}

/**
 * Pure CPU wireframe vertex builder (7 floats per vertex: x, y, z, r, g, b, a for gl.LINES).
 * Zero WebGL dependencies so it can be unit-tested directly in pure headless Node.
 */
export function buildWireframeVertices(
  world: SceneWorld | null,
  physics: PhysicsWorld | null,
  opts: WireframeBuildOptions = {},
): Float32Array {
  const showColliders = opts.showColliders !== false;
  const showSockets = opts.showSockets !== false;
  const showForceFields = opts.showForceFields !== false;
  const showNav = opts.showNav !== false;
  const segments = Math.max(6, Math.min(64, Math.floor(opts.circleSegments ?? 16)));
  const axisLen = Math.max(0.05, opts.socketAxisLength ?? 1.25);

  const builder = new LineVertexBuilder();

  // 1. Physics colliders color-coded by BodyKind
  if (showColliders && physics) {
    const bodies = physics.listBodies();
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      const color = COLLIDER_COLORS[body.kind] ?? COLLIDER_COLORS.dynamic;
      const [px, py, pz] = body.pos;
      const shape = body.shape;
      if (shape.type === "aabb") {
        builder.aabb(px, py, pz, shape.halfExtents[0], shape.halfExtents[1], shape.halfExtents[2], color);
      } else if (shape.type === "obb2d") {
        const [cosY, sinY] = resolveObb2DYaw(shape, body.rot);
        builder.obb2d(px, py, pz, shape.halfExtents[0], shape.halfExtents[1], shape.halfExtents[2], cosY, sinY, color);
      } else if (shape.type === "sphere") {
        builder.sphere(px, py, pz, Math.max(0.01, shape.radius), segments, color);
      } else {
        builder.capsule(px, py, pz, Math.max(0.01, shape.radius), Math.max(0, shape.halfHeight), segments, color);
      }
    }
  }

  // 2. Entity socket RGB XYZ axes
  if (showSockets && world) {
    const entMat = new Float32Array(16);
    const a2lMat = new Float32Array(16);
    const sockMat = new Float32Array(16);
    const worldSockMat = new Float32Array(16);
    const entities = world.doc.entities;
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (ent.visible === false) continue;
      const asset = world.getAsset(ent.assetId);
      if (!asset || !asset.sockets) continue;
      const socketEntries = Object.values(asset.sockets);
      if (socketEntries.length === 0) continue;

      world.getEntityWorldMatrix(ent.id, 0, entMat);
      mat4AssetToLocal(asset.pivot, asset.voxelScale, a2lMat);

      for (let s = 0; s < socketEntries.length; s++) {
        const sock = socketEntries[s];
        const sockLocal = mat4TransformPoint(a2lMat, sock.pos);
        mat4FromTRS(sockLocal, sock.rot ?? IDENTITY_QUAT, ONE_SCALE, sockMat);
        mat4Mul(entMat, sockMat, worldSockMat);

        const ox = worldSockMat[12];
        const oy = worldSockMat[13];
        const oz = worldSockMat[14];

        const dx = vec3Norm(mat4TransformDir(worldSockMat, [1, 0, 0]));
        const dy = vec3Norm(mat4TransformDir(worldSockMat, [0, 1, 0]));
        const dz = vec3Norm(mat4TransformDir(worldSockMat, [0, 0, 1]));

        builder.line(ox, oy, oz, ox + dx[0] * axisLen, oy + dx[1] * axisLen, oz + dx[2] * axisLen, AXIS_X_COLOR);
        builder.line(ox, oy, oz, ox + dy[0] * axisLen, oy + dy[1] * axisLen, oz + dy[2] * axisLen, AXIS_Y_COLOR);
        builder.line(ox, oy, oz, ox + dz[0] * axisLen, oy + dz[1] * axisLen, oz + dz[2] * axisLen, AXIS_Z_COLOR);
      }
    }
  }

  // 3. ForceField radial rings (from PhysicsWorld + optional explicit list)
  if (showForceFields) {
    const fieldMap = new Map<string, ForceField>();
    if (physics) {
      for (const f of extractPhysicsForceFields(physics)) {
        fieldMap.set(f.id, f);
      }
    }
    if (opts.forceFields) {
      for (const f of opts.forceFields) {
        fieldMap.set(f.id, f);
      }
    }
    for (const f of fieldMap.values()) {
      if (f.enabled === false) continue;
      const r = Math.max(0.1, f.radius);
      const [fx, fy, fz] = f.pos;
      const color =
        f.kind === "vortex" ? FIELD_VORTEX_COLOR : f.kind === "directional" ? FIELD_DIR_COLOR : FIELD_RADIAL_COLOR;

      // Outer and inner radial rings on XZ + vertical meridian rings
      builder.ring(fx, fy, fz, r, "xz", segments, color);
      builder.ring(fx, fy, fz, r * 0.5, "xz", Math.max(8, Math.floor(segments * 0.75)), color);
      builder.ring(fx, fy, fz, r, "xy", segments, color);
      builder.ring(fx, fy, fz, r, "yz", segments, color);

      if (f.kind === "directional") {
        const d = vec3Norm(f.dir ?? [1, 0, 0]);
        builder.line(fx, fy, fz, fx + d[0] * r, fy + d[1] * r, fz + d[2] * r, color);
      } else if (f.kind === "vortex") {
        // Vertical swirl axis indicator
        builder.line(fx, fy - r * 0.4, fz, fx, fy + r * 0.6, fz, color);
      }
    }
  }

  // 4. Optional NavGrid blocked cells and A* path polylines
  if (showNav) {
    const navGrid = opts.navGrid;
    const navBaseY: number =
      navGrid?.origin && navGrid.origin.length === 3 ? navGrid.origin[1] : (navGrid?.baseY ?? 0.08);
    if (navGrid && navGrid.cellSize > 0) {
      const cols = Math.max(0, Math.floor(navGrid.cols ?? navGrid.width ?? 0));
      const rows = Math.max(0, Math.floor(navGrid.rows ?? navGrid.depth ?? navGrid.height ?? 0));
      const cs = navGrid.cellSize;
      const half = cs * 0.46;
      const ox: number = navGrid.origin ? navGrid.origin[0] : (navGrid.originX ?? 0);
      const oz: number = navGrid.origin
        ? navGrid.origin.length === 3
          ? navGrid.origin[2]
          : navGrid.origin[1]
        : (navGrid.originZ ?? 0);

      for (let gz = 0; gz < rows; gz++) {
        for (let gx = 0; gx < cols; gx++) {
          if (!isNavCellBlocked(navGrid, gx, gz, cols)) continue;
          let cx: number;
          let cy: number;
          let cz: number;
          if (typeof navGrid.gridToWorld === "function") {
            const w = navGrid.gridToWorld(gx, gz);
            cx = w[0];
            cz = w[2];
            cy =
              (world && world.doc.terrain.enabled ? Math.max(w[1], world.sampleTerrainHeight(cx, cz)) : w[1]) + 0.08;
          } else if (typeof navGrid.cellToWorld === "function") {
            const w = navGrid.cellToWorld(gx, gz);
            cx = w[0];
            cz = w[2];
            cy =
              (world && world.doc.terrain.enabled ? Math.max(w[1], world.sampleTerrainHeight(cx, cz)) : w[1]) + 0.08;
          } else {
            cx = ox + (gx + 0.5) * cs;
            cz = oz + (gz + 0.5) * cs;
            cy = world && world.doc.terrain.enabled ? world.sampleTerrainHeight(cx, cz) + 0.08 : navBaseY;
          }
          const x0 = cx - half;
          const x1 = cx + half;
          const z0 = cz - half;
          const z1 = cz + half;
          // Border square + cross X
          builder.line(x0, cy, z0, x1, cy, z0, NAV_BLOCKED_COLOR);
          builder.line(x1, cy, z0, x1, cy, z1, NAV_BLOCKED_COLOR);
          builder.line(x1, cy, z1, x0, cy, z1, NAV_BLOCKED_COLOR);
          builder.line(x0, cy, z1, x0, cy, z0, NAV_BLOCKED_COLOR);
          builder.line(x0, cy, z0, x1, cy, z1, NAV_BLOCKED_COLOR);
          builder.line(x1, cy, z0, x0, cy, z1, NAV_BLOCKED_COLOR);
        }
      }
    }

    const navPath = opts.navPath;
    if (navPath && navPath.length >= 2) {
      const resolvePoint = (pt: Vec3 | readonly [number, number]): Vec3 => {
        if (pt.length === 3) {
          return [pt[0], pt[1] + 0.12, pt[2]];
        }
        const y = world && world.doc.terrain.enabled ? world.sampleTerrainHeight(pt[0], pt[1]) + 0.2 : navBaseY + 0.14;
        return [pt[0], y, pt[1]];
      };
      let prev = resolvePoint(navPath[0]);
      builder.line(prev[0], prev[1] - 0.1, prev[2], prev[0], prev[1] + 0.28, prev[2], NAV_PATH_COLOR);
      for (let i = 1; i < navPath.length; i++) {
        const next = resolvePoint(navPath[i]);
        builder.line(prev[0], prev[1], prev[2], next[0], next[1], next[2], NAV_PATH_COLOR);
        builder.line(next[0], next[1] - 0.1, next[2], next[0], next[1] + 0.28, next[2], NAV_PATH_COLOR);
        prev = next;
      }
    }
  }

  return builder.toFloat32Array();
}

const WIREFRAME_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
uniform mat4 uViewProj;
out vec4 vColor;
void main() {
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const WIREFRAME_FS = `#version 300 es
precision highp float;
in vec4 vColor;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;
void main() {
  outColor = vColor;
  outAux = vec4(0.0, 0.0, 0.0, 0.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error("Failed to allocate WebGL2 wireframe shader.");
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) ?? "unknown";
    gl.deleteShader(sh);
    throw new Error(`Wireframe shader compile error: ${info}`);
  }
  return sh;
}

export interface WireframeWorldPassOptions extends WireframeBuildOptions {
  /** WorldPass identifier (default "aastack-devtools-wireframe"). */
  id?: string;
  /** PhysicsWorld to visualize colliders and forceFields from. */
  physics?: PhysicsWorld | null;
  /** Initial enabled state (default true). */
  enabled?: boolean;
  /** Whether lines depth-test against voxel entities (default true; false draws X-ray). */
  depthTest?: boolean;
}

export interface WireframeWorldPass extends WorldPass {
  readonly stage: "afterEntities";
  enabled: boolean;
  setEnabled(enabled: boolean): void;
  setPhysics(physics: PhysicsWorld | null): void;
  setOptions(opts: Partial<WireframeBuildOptions>): void;
  setForceFields(fields: readonly ForceField[] | null): void;
  setNavDebug(grid: NavGridDebugLike | null, path?: NavPathDebugLike | null): void;
  getLastVertexCount(): number;
  getLastSegmentCount(): number;
}

/**
 * Create a single-draw-call WebGL2 gl.LINES WorldPass (`stage: "afterEntities"`)
 * compatible with `AASpriteRenderer.registerWorldPass()`.
 */
export function createWireframeWorldPass(opts: WireframeWorldPassOptions = {}): WireframeWorldPass {
  const id = opts.id ?? "aastack-devtools-wireframe";
  let physics: PhysicsWorld | null = opts.physics ?? null;
  let depthTest = opts.depthTest !== false;
  const buildOpts: WireframeBuildOptions = {
    showColliders: opts.showColliders ?? true,
    showSockets: opts.showSockets ?? true,
    showForceFields: opts.showForceFields ?? true,
    showNav: opts.showNav ?? true,
    circleSegments: opts.circleSegments ?? 16,
    socketAxisLength: opts.socketAxisLength ?? 1.25,
    forceFields: opts.forceFields,
    navGrid: opts.navGrid ?? null,
    navPath: opts.navPath ?? null,
  };

  let program: WebGLProgram | null = null;
  let uViewProj: WebGLUniformLocation | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let vbo: WebGLBuffer | null = null;
  let vboFloatCapacity = 0;
  let lastVertexCount = 0;

  const ensureGlResources = (gl: WebGL2RenderingContext): void => {
    if (program && vao && vbo) return;
    const vs = compileShader(gl, gl.VERTEX_SHADER, WIREFRAME_VS);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, WIREFRAME_FS);
    const prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      throw new Error("Failed to create WebGL2 wireframe program.");
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.detachShader(prog, vs);
    gl.detachShader(prog, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog) ?? "unknown";
      gl.deleteProgram(prog);
      throw new Error(`Wireframe program link error: ${info}`);
    }

    const nextVao = gl.createVertexArray();
    const nextVbo = gl.createBuffer();
    if (!nextVao || !nextVbo) {
      gl.deleteProgram(prog);
      throw new Error("Failed to allocate wireframe VAO/VBO.");
    }

    const stride = WIREFRAME_FLOATS_PER_VERTEX * 4;
    gl.bindVertexArray(nextVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, nextVbo);
    vboFloatCapacity = 4096 * WIREFRAME_FLOATS_PER_VERTEX;
    gl.bufferData(gl.ARRAY_BUFFER, vboFloatCapacity * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 12);
    gl.bindVertexArray(null);

    program = prog;
    uViewProj = gl.getUniformLocation(prog, "uViewProj");
    vao = nextVao;
    vbo = nextVbo;
  };

  const releaseGlResources = (gl: WebGL2RenderingContext | null): void => {
    if (gl) {
      if (program) gl.deleteProgram(program);
      if (vbo) gl.deleteBuffer(vbo);
      if (vao) gl.deleteVertexArray(vao);
    }
    program = null;
    uViewProj = null;
    vao = null;
    vbo = null;
    vboFloatCapacity = 0;
  };

  const pass: WireframeWorldPass = {
    id,
    stage: "afterEntities",
    enabled: opts.enabled !== false,

    setEnabled(enabled: boolean): void {
      pass.enabled = enabled;
    },

    setPhysics(nextPhysics: PhysicsWorld | null): void {
      physics = nextPhysics;
    },

    setOptions(nextOpts: Partial<WireframeBuildOptions>): void {
      Object.assign(buildOpts, nextOpts);
    },

    setForceFields(fields: readonly ForceField[] | null): void {
      buildOpts.forceFields = fields ?? undefined;
    },

    setNavDebug(grid: NavGridDebugLike | null, path?: NavPathDebugLike | null): void {
      buildOpts.navGrid = grid;
      if (path !== undefined) {
        buildOpts.navPath = path;
      }
    },

    getLastVertexCount(): number {
      return lastVertexCount;
    },

    getLastSegmentCount(): number {
      return Math.floor(lastVertexCount / 2);
    },

    render(ctx: WorldPassContext): void {
      const verts = buildWireframeVertices(ctx.world, physics, buildOpts);
      const vertexCount = Math.floor(verts.length / WIREFRAME_FLOATS_PER_VERTEX);
      lastVertexCount = vertexCount;
      if (vertexCount < 2) return;

      const gl = ctx.gl;
      ensureGlResources(gl);
      if (!program || !vao || !vbo) return;

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      if (verts.length > vboFloatCapacity) {
        let nextCap = Math.max(vboFloatCapacity, 4096 * WIREFRAME_FLOATS_PER_VERTEX);
        while (nextCap < verts.length) nextCap *= 2;
        vboFloatCapacity = nextCap;
        gl.bufferData(gl.ARRAY_BUFFER, vboFloatCapacity * 4, gl.DYNAMIC_DRAW);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);

      if (uViewProj) {
        gl.uniformMatrix4fv(uViewProj, false, ctx.viewProj);
      }

      if (depthTest) {
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
      } else {
        gl.disable(gl.DEPTH_TEST);
      }
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // Single draw call for every collider, socket axis, forceField ring, and nav debug line
      gl.drawArrays(gl.LINES, 0, vertexCount);

      gl.depthMask(true);
      gl.bindVertexArray(null);
    },

    onContextRestored(gl: WebGL2RenderingContext): void {
      releaseGlResources(null);
      ensureGlResources(gl);
    },

    dispose(gl: WebGL2RenderingContext): void {
      releaseGlResources(gl);
    },
  };

  return pass;
}
