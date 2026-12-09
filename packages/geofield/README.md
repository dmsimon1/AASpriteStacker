# @aastack/geofield

Zero-dependency procedural Field, continuous 3D Signed Distance Field (SDF), periodic wrapped surface UV, context-aware scattering, and Simulation Zone library for **AASpriteStacker** (`@aastack/core`).

Inspired by Blender Geometry Nodes and analytic SDF modeling, `@aastack/geofield` compiles continuous mathematical shapes (fluted columns, arched bridges, pitched gable and conical roofs, revolved domes, spline-lofted branches and hulls) directly into lightweight `@aastack/core` `VolumeAsset` slice stacks with exact `R16F` half-float SDFs, `RG8` emissive/material masks, seam-free `RGBA8` periodic wrapped surface UVs, and standard 2D `slices.png` sprite-strip export parity.

## Key APIs

- **Functional Fields (`fields.ts`):** `fbm3`, `ridge3`, `voronoi3`, `vnoise3`, `hash31`, `smoothstep`, `mix`, `fract`, `fieldConst`, `fieldFbm`, `fieldRidge`, `fieldMapRange`, `fieldHeight`, `fieldRadial`.
- **Continuous SDF Primitives & CSG (`sdf.ts`):** `sdBox`, `sdRoundBox`, `sdCylinderX/Y/Z`, `sdCappedConeZ`, `sdEllipsoid`, `sdTorus`, `sdCapsule`, `sdPitchedRoofY`, `sdArchY`, `sdLatheZ`, `sampleCatmullRomSpline`, `sdSplineLoft`, `opSmoothMin`, `opSmoothMinD`, `opSmoothSubtract`, `opOnion`, `opPolarFold`.
- **Narrow-Band Volume Compiler, Scattering & Simulation (`graph.ts`):**
  - `compileGeoVolume(opts)`: `4x4x4` coarse-to-fine narrow-band SDF baking with exact surface precision, `skipEdgeDilation` narrow-band color preservation, and lazy periodic wrapped UV phase output (`uvPhaseU8`).
  - `GeoFieldState`: Allocation-free accumulator (`union`, `smoothUnion`, `subtract`, `paint`, `setUv`).
  - `scatterOnSdf(opts)`: Slope-filtered Poisson-spaced surface point distribution.
  - `SimulationZone`: Deterministic frame-to-frame procedural animation state container.

## Example

```ts
import { compileGeoVolume, sdCylinderZ, sdCappedConeZ } from "@aastack/geofield";

const tower = compileGeoVolume({
  id: "round_tower",
  w: 48,
  l: 48,
  h: 64,
  voxelScale: 0.25,
  evaluate: (x, y, z, out) => {
    const lx = x - 24;
    const ly = y - 24;
    const u = (Math.atan2(ly, lx) / (Math.PI * 2)) * 10.0;
    out.union(sdCylinderZ(lx, ly, z - 22, 12, 22), [218, 206, 184], "stone", 0, [u, z / 4.4]);
    out.union(sdCappedConeZ(lx, ly, z - 52, 15, 0.8, 11), [192, 92, 58], "terracotta", 0, [u, (z - 41) / 5.0]);
  },
});
```

## License

MIT
