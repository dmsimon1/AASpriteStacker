/**
 * High-Density Micro-Voxel Japanese City Asset Catalog for Tokyo Un-Stacking.
 * 20 handcrafted procedural VolumeAssets (computeSdf: false for sub-250ms startup):
 *  - 7 detailed architectural landmarks (30x28x38 up to 52x44x92) with recessed windows,
 *    corrugated roofs, concrete parapets, rooftop HVAC chillers, stairs, and interiors
 *  - 5 authentic Japanese vehicles (City Bus, Box Delivery Truck, Teal & Silver Sedans, Kei Truck)
 *  - 6 rich urban street-clutter & stippled foliage assets (Utility Pole w/ transformer,
 *    Traffic Signal, Vending Machine, Postbox, Guardrail, Park Bench, Stippled Tree & Bush)
 *  - Articulated Yellow Industrial Saw-Blade Slicer Mech + Spinning Toothed Saw Disc
 *  - Articulated Japanese Rescue Helicopter + Main & Tail Rotors (for GPU rotor downwash)
 */

import { type RGB, type VolumeAsset } from "@aastack/core";
import { JP_PAL, VoxelCanvas, hash3, shadeRgb } from "./voxel-kit.js";

/**
 * 1. FIVE-STORY TAN-TILED JAPANESE OFFICE TOWER (52x44x92 @ 0.115 -> 6.0 x 5.1 x 10.6 world units)
 */
export function createOfficeTowerAsset(): VolumeAsset {
  const W = 52, L = 44, H = 92;
  const v = new VoxelCanvas(W, L, H);
  const x0 = 3, x1 = W - 4, y0 = 3, y1 = L - 4;
  const roofZ = 76;

  // Granite stone plinth base
  v.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 4, JP_PAL.concBase, 0, 7, 13);
  v.box(x0 - 1, y0 - 1, 5, x1 + 1, y1 + 1, 5, JP_PAL.concMid, 0, 5, 14);

  // Main ceramic tan-tiled masonry shell with vertical structural pilasters & subtle mortar courses
  v.texturedShell(x0, y0, 6, x1, y1, roofZ, JP_PAL.tanTile, {
    thick: 3,
    courseZ: 3,
    panelStep: 11,
    noise: 9,
    seed: 19,
    cornerCol: JP_PAL.tanTileDark,
  });

  // Concrete horizontal floor spandrel ledges between stories
  for (const fz of [18, 32, 46, 60, 74]) {
    v.box(x0 - 1, y0 - 1, fz, x1 + 1, y1 + 1, fz + 1, JP_PAL.concMid, 0, 5, fz);
  }

  // Vertical exterior pilasters accentuating the modernist Japanese office facade
  for (const px of [x0 + 10, x0 + 22, x0 + 34]) {
    v.box(px, y1, 6, px + 1, y1 + 1, roofZ, JP_PAL.tanTileHi, 0, 6, px);
    v.box(px, y0 - 1, 6, px + 1, y0, roofZ, JP_PAL.tanTileDark, 0, 6, px + 3);
  }

  // Ground-floor recessed glass lobby entrance (+Y front) & corrugated roll-up shutter bay
  v.recessedWindow({
    face: "+y", wallCoord: y1, uCenter: x0 + 15, zBot: 6, halfW: 6, height: 10,
    frame: JP_PAL.steelDark, sill: JP_PAL.concHi, depth: 3, lit: true, warm: true, mullionV: true,
  });
  // Lobby entry concrete awning canopy
  v.box(x0 + 7, y1 + 1, 16, x0 + 23, y1 + 3, 17, JP_PAL.concHi, 0, 4, 21);
  // Metal shutter garage bay on right half of ground floor
  v.box(x0 + 28, y1 - 1, 6, x0 + 40, y1, 15, JP_PAL.steelMid, 0, 4, 22);
  for (let z = 7; z <= 14; z += 2) {
    v.box(x0 + 29, y1, z, x0 + 39, y1, z, JP_PAL.steelDark);
  }

  // 4 stories of deep recessed multi-pane office ribbon windows on ALL 4 facades!
  const floors = [21, 35, 49, 63];
  for (let fi = 0; fi < floors.length; fi++) {
    const fz = floors[fi];
    for (let wi = 0; wi < 4; wi++) {
      const uc = x0 + 6 + wi * 11;
      const litF = ((fi * 7 + wi * 5) % 9) === 0;
      v.recessedWindow({
        face: "+y", wallCoord: y1, uCenter: uc, zBot: fz, halfW: 3, height: 8,
        lit: litF, warm: false, mullionV: true,
      });
      v.recessedWindow({
        face: "-y", wallCoord: y0, uCenter: uc, zBot: fz, halfW: 3, height: 8,
        lit: false, mullionV: true,
      });
    }
    for (let si = 0; si < 3; si++) {
      const uc = y0 + 7 + si * 11;
      v.recessedWindow({
        face: "+x", wallCoord: x1, uCenter: uc, zBot: fz, halfW: 3, height: 8,
        lit: (fi === 2 && si === 1), warm: true, mullionV: true,
      });
      v.recessedWindow({
        face: "-x", wallCoord: x0, uCenter: uc, zBot: fz, halfW: 3, height: 8,
        lit: false, mullionV: true,
      });
    }
  }

  // Tar roof deck + concrete parapet coping wall around perimeter
  v.box(x0 + 1, y0 + 1, roofZ - 1, x1 - 1, y1 - 1, roofZ, JP_PAL.roofTar, 0, 7, 31);
  v.texturedShell(x0, y0, roofZ + 1, x1, y1, roofZ + 4, JP_PAL.concMid, { thick: 2, courseZ: 0, noise: 6, seed: 33 });
  v.clearBox(x0 + 2, y0 + 2, roofZ + 1, x1 - 2, y1 - 2, roofZ + 4);
  // Roof concrete coping trim
  v.box(x0, y0, roofZ + 4, x1, y0 + 1, roofZ + 4, JP_PAL.concHi);
  v.box(x0, y1 - 1, roofZ + 4, x1, y1, roofZ + 4, JP_PAL.concHi);
  v.box(x0, y0, roofZ + 4, x0 + 1, y1, roofZ + 4, JP_PAL.concHi);
  v.box(x1 - 1, y0, roofZ + 4, x1, y1, roofZ + 4, JP_PAL.concHi);

  // Rooftop mechanical stairwell penthouse + steel door
  v.box(x0 + 4, y0 + 4, roofZ + 1, x0 + 17, y0 + 15, roofZ + 12, JP_PAL.concMid, 0, 7, 35);
  v.box(x0 + 3, y0 + 3, roofZ + 12, x0 + 18, y0 + 16, roofZ + 13, JP_PAL.concHi);
  v.box(x0 + 9, y0 + 15, roofZ + 1, x0 + 13, y0 + 15, roofZ + 8, JP_PAL.steelDark);

  // Dual rooftop HVAC chiller units + galvanized ductwork
  v.rooftopHvac(x0 + 23, y0 + 6, roofZ + 1, 9, 7, 6);
  v.rooftopHvac(x0 + 34, y0 + 6, roofZ + 1, 8, 7, 6);
  v.box(x0 + 18, y0 + 8, roofZ + 2, x0 + 23, y0 + 10, roofZ + 3, JP_PAL.steelMid);

  // Rooftop elevated water tank on steel legs + antenna mast
  for (const lx of [x0 + 25, x0 + 34]) {
    for (const ly of [y1 - 13, y1 - 6]) {
      v.box(lx, ly, roofZ + 1, lx, ly, roofZ + 4, JP_PAL.steelDark);
    }
  }
  v.box(x0 + 24, y1 - 14, roofZ + 5, x0 + 35, y1 - 5, roofZ + 12, JP_PAL.concHi, 0, 5, 39);
  v.box(x0 + 25, y1 - 13, roofZ + 13, x0 + 34, y1 - 6, roofZ + 13, JP_PAL.concMid);
  // Thin radio aerial mast on stairwell roof
  v.box(x0 + 6, y0 + 6, roofZ + 13, x0 + 6, y0 + 6, roofZ + 15, JP_PAL.steelDark);

  return v.toAsset("jp_office_tower", "Tan-Tiled Japanese Office Tower", 0.115);
}

/**
 * 2. ICONIC BLUE-ROOFED JAPANESE RESIDENTIAL HOUSE (40x36x46 @ 0.11)
 *    Directly inspired by the foreground blue-roofed house in @genkifine_hero's showcase!
 */
export function createBlueRoofHouseAsset(): VolumeAsset {
  const W = 40, L = 36, H = 46;
  const v = new VoxelCanvas(W, L, H);
  const x0 = 5, x1 = W - 6, y0 = 5, y1 = L - 6;
  const wallH = 29;

  // Poured concrete foundation plinth
  v.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 3, JP_PAL.concBase, 0, 6, 17);

  // Weathered blue-grey clapboard siding shell
  v.texturedShell(x0, y0, 4, x1, y1, wallH, JP_PAL.slateWall, {
    thick: 3,
    courseZ: 2,
    panelStep: 0,
    noise: 8,
    seed: 29,
    cornerCol: JP_PAL.slateWallDark,
  });

  // Subtle horizontal belt trim separating 1st & 2nd floor
  v.box(x0 - 1, y0 - 1, 16, x1 + 1, y1 + 1, 16, JP_PAL.concMid);

  // Ground-floor wooden sliding entry door (+Y front) with frosted glass & small rain canopy
  v.box(x0 + 4, y1 - 1, 4, x0 + 11, y1, 14, JP_PAL.cedarDark);
  v.box(x0 + 6, y1 - 1, 8, x0 + 9, y1, 12, JP_PAL.winCoolInt, 45);
  v.box(x0 + 3, y1 + 1, 15, x0 + 12, y1 + 3, 15, JP_PAL.steelDark);
  // Concrete doorstep
  v.box(x0 + 4, y1 + 1, 0, x0 + 11, y1 + 3, 1, JP_PAL.concHi);

  // Ground-floor & 2nd-floor recessed Japanese aluminum-framed windows
  v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: x0 + 21, zBot: 6, halfW: 4, height: 7, mullionV: true });
  v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: x0 + 8, zBot: 19, halfW: 3, height: 7, mullionV: true });
  v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: x0 + 21, zBot: 19, halfW: 4, height: 7, mullionV: true, lit: true, warm: true });
  v.recessedWindow({ face: "-y", wallCoord: y0, uCenter: x0 + 10, zBot: 19, halfW: 3, height: 7 });
  v.recessedWindow({ face: "-y", wallCoord: y0, uCenter: x0 + 21, zBot: 19, halfW: 3, height: 7 });
  v.recessedWindow({ face: "+x", wallCoord: x1, uCenter: y0 + 12, zBot: 19, halfW: 3, height: 7 });
  v.recessedWindow({ face: "-x", wallCoord: x0, uCenter: y0 + 12, zBot: 19, halfW: 3, height: 7 });

  // 2nd-floor narrow cantilevered balcony with steel railing on front (+Y right side)
  v.box(x0 + 15, y1 + 1, 17, x1 - 2, y1 + 4, 18, JP_PAL.concMid);
  v.box(x0 + 15, y1 + 4, 19, x1 - 2, y1 + 4, 22, JP_PAL.steelHi);
  for (let x = x0 + 16; x <= x1 - 3; x += 2) {
    v.clear(x, y1 + 4, 20);
    v.clear(x, y1 + 4, 21);
  }
  v.box(x0 + 15, y1 + 1, 19, x0 + 15, y1 + 4, 22, JP_PAL.steelHi);
  v.box(x1 - 2, y1 + 1, 19, x1 - 2, y1 + 4, 22, JP_PAL.steelHi);

  // Exterior wall-mounted AC condenser + PVC drainpipe on +X side wall!
  v.rooftopHvac(x1 + 1, y0 + 4, 1, 4, 6, 5);
  v.box(x1 + 1, y1 - 3, 2, x1 + 1, y1 - 3, wallH, JP_PAL.concHi);
  // Electric meter box near front corner
  v.box(x0 - 1, y1 - 4, 8, x0 - 1, y1 - 2, 11, JP_PAL.steelHi);

  // Iconic Slate-Blue Corrugated Gable Roof (ridge along X axis, overhanging eaves!)
  const roofOverX = 2;
  const roofOverY = 3;
  const cy = (y0 + y1) * 0.5;
  const halfSpanY = (y1 - y0) * 0.5 + roofOverY;
  const gableH = 14;
  for (let dz = 0; dz <= gableH; dz++) {
    const t = dz / gableH;
    const curHalfY = Math.round(halfSpanY * (1 - t));
    const z = wallH + dz;
    // Fill gable end triangles in siding wall
    if (curHalfY > 1) {
      const gy0 = Math.max(y0, Math.round(cy - curHalfY + 2));
      const gy1 = Math.min(y1, Math.round(cy + curHalfY - 2));
      for (let y = gy0; y <= gy1; y++) {
        v.put(x0, y, z, shadeRgb(JP_PAL.slateWall, ((hash3(x0, y, z, 61) / 255) - 0.5) * 12));
        v.put(x1, y, z, shadeRgb(JP_PAL.slateWall, ((hash3(x1, y, z, 61) / 255) - 0.5) * 12));
      }
    }
    // Corrugated blue steel roof slopes (2 voxels thick for solid slices during un-stacking!)
    for (let x = x0 - roofOverX; x <= x1 + roofOverX; x++) {
      const rib = x % 3 === 0 ? 11 : -5;
      const noise = ((hash3(x, dz, z, 77) / 255) - 0.5) * 12;
      const slopeCol = shadeRgb(dz >= gableH - 1 ? JP_PAL.concHi : JP_PAL.roofBlue, rib + noise);
      const yA = Math.round(cy - curHalfY);
      const yB = Math.round(cy + curHalfY);
      for (let thick = 0; thick <= 1; thick++) {
        v.put(x, yA + thick, z, slopeCol);
        v.put(x, yB - thick, z, slopeCol);
      }
      if (dz === gableH) {
        // Crisp light-grey galvanized ridge cap beam
        v.put(x, Math.round(cy), z + 1, JP_PAL.concHi);
      }
    }
  }
  // Rain gutter trim along both eaves
  v.box(x0 - roofOverX, y0 - roofOverY, wallH, x1 + roofOverX, y0 - roofOverY, wallH, JP_PAL.concMid);
  v.box(x0 - roofOverX, y1 + roofOverY, wallH, x1 + roofOverX, y1 + roofOverY, wallH, JP_PAL.concMid);

  return v.toAsset("jp_blue_house", "Blue-Roofed Japanese House", 0.11);
}

/**
 * 3. TERRACOTTA-ROOFED JAPANESE RESIDENCE / MACHIYA (38x34x44 @ 0.11)
 */
export function createTerraHouseAsset(): VolumeAsset {
  const W = 38, L = 34, H = 44;
  const v = new VoxelCanvas(W, L, H);
  const x0 = 5, x1 = W - 6, y0 = 5, y1 = L - 6;
  const wallH = 28;

  v.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 2, JP_PAL.concBase, 0, 6, 41);
  // Lower cedar-slat wood facade + upper warm Japanese plaster stucco
  v.texturedShell(x0, y0, 3, x1, y1, 14, JP_PAL.cedarDark, { thick: 3, courseZ: 0, panelStep: 2, noise: 8, seed: 42 });
  v.texturedShell(x0, y0, 15, x1, y1, wallH, JP_PAL.creamWall, { thick: 3, courseZ: 4, noise: 7, seed: 43 });
  // Eave belt beam separating 1st & 2nd floor
  v.box(x0 - 1, y0 - 1, 14, x1 + 1, y1 + 1, 15, JP_PAL.cedarMid);

  // Sliding shoji/lattice wood front door + tiled overhang
  v.box(x0 + 5, y1 - 1, 3, x0 + 12, y1, 12, JP_PAL.cedarMid);
  v.box(x0 + 6, y1 - 1, 6, x0 + 11, y1, 11, JP_PAL.winWarmInt, 55);
  for (let x = x0 + 7; x <= x0 + 10; x += 2) v.box(x, y1, 6, x, y1, 11, JP_PAL.cedarDark);
  v.box(x0 + 3, y1 + 1, 13, x0 + 14, y1 + 3, 14, JP_PAL.roofTerraDark);

  // Recessed windows
  v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: x0 + 20, zBot: 5, halfW: 3, height: 6, frame: JP_PAL.cedarDark });
  v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: x0 + 9, zBot: 18, halfW: 3, height: 6, frame: JP_PAL.cedarDark });
  v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: x0 + 20, zBot: 18, halfW: 3, height: 6, frame: JP_PAL.cedarDark, lit: true, warm: true });
  v.recessedWindow({ face: "+x", wallCoord: x1, uCenter: y0 + 12, zBot: 18, halfW: 3, height: 6, frame: JP_PAL.cedarDark });
  v.recessedWindow({ face: "-x", wallCoord: x0, uCenter: y0 + 12, zBot: 18, halfW: 3, height: 6, frame: JP_PAL.cedarDark });

  // Hip-gable Japanese Kawara terracotta tile roof
  const gableH = 13;
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5;
  const rx0 = (x1 - x0) * 0.5 + 3, ry0 = (y1 - y0) * 0.5 + 3;
  for (let dz = 0; dz <= gableH; dz++) {
    const t = dz / gableH;
    const hx = Math.max(4, Math.round(rx0 * (1 - t * 0.65)));
    const hy = Math.max(0, Math.round(ry0 * (1 - t)));
    const z = wallH + dz;
    for (let y = Math.round(cy - hy); y <= Math.round(cy + hy); y++) {
      for (let x = Math.round(cx - hx); x <= Math.round(cx + hx); x++) {
        const onEdge =
          x <= Math.round(cx - hx) + 1 ||
          x >= Math.round(cx + hx) - 1 ||
          y <= Math.round(cy - hy) + 1 ||
          y >= Math.round(cy + hy) - 1 ||
          dz === gableH;
        if (!onEdge) continue;
        const tileScallop = (x % 2 === 0 ? 7 : -6) + (dz % 2 === 0 ? 5 : -4);
        const col = dz === gableH ? JP_PAL.concMid : shadeRgb(JP_PAL.roofTerra, tileScallop + ((hash3(x, y, z, 83) / 255) - 0.5) * 10);
        v.put(x, y, z, col);
      }
    }
  }
  return v.toAsset("jp_terra_house", "Terracotta-Roofed Japanese House", 0.11);
}

/**
 * 4. CORNER JAPANESE KONBINI CONVENIENCE STORE (46x38x42 @ 0.11)
 *    Tri-color fascia sign band, wide glowing glass storefront with interior aisles, rooftop HVACs!
 */
export function createKonbiniAsset(): VolumeAsset {
  const W = 46, L = 38, H = 42;
  const v = new VoxelCanvas(W, L, H);
  const x0 = 3, x1 = W - 4, y0 = 3, y1 = L - 5;
  const roofZ = 28;

  v.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 2, JP_PAL.concBase, 0, 5, 51);
  v.texturedShell(x0, y0, 3, x1, y1, roofZ, JP_PAL.concHi, { thick: 3, courseZ: 4, panelStep: 9, noise: 6, seed: 52 });

  // Iconic tri-stripe Japanese Konbini fascia canopy wrapping front (+Y) and side (+X)
  v.box(x0 - 1, y0 - 1, 19, x1 + 2, y1 + 2, 26, JP_PAL.vendWhite, 0, 4, 53);
  // Crisp green / orange / blue brand stripes!
  v.box(x0 - 1, y1 + 2, 24, x1 + 2, y1 + 2, 24, JP_PAL.konbiniOrange, 35);
  v.box(x0 - 1, y1 + 2, 22, x1 + 2, y1 + 2, 23, JP_PAL.konbiniGreen, 35);
  v.box(x0 - 1, y1 + 2, 20, x1 + 2, y1 + 2, 20, JP_PAL.konbiniBlue, 35);
  v.box(x1 + 2, y0 - 1, 24, x1 + 2, y1 + 2, 24, JP_PAL.konbiniOrange, 35);
  v.box(x1 + 2, y0 - 1, 22, x1 + 2, y1 + 2, 23, JP_PAL.konbiniGreen, 35);
  v.box(x1 + 2, y0 - 1, 20, x1 + 2, y1 + 2, 20, JP_PAL.konbiniBlue, 35);

  // Wide recessed bright glass storefront (+Y) with visible stocked interior shelf aisles!
  v.clearBox(x0 + 3, y1 - 3, 3, x1 - 3, y1, 17);
  // Interior glowing store floor, bright ceiling fluorescent bars & colorful stocked shelves
  v.box(x0 + 3, y1 - 8, 3, x1 - 3, y1 - 1, 3, JP_PAL.creamWall);
  v.box(x0 + 4, y1 - 7, 17, x1 - 4, y1 - 2, 17, JP_PAL.winCoolInt, 145);
  // Two interior merchandise gondola shelves visible right through the glass!
  for (const sy of [y1 - 5, y1 - 8]) {
    v.box(x0 + 6, sy, 4, x0 + 18, sy + 1, 10, JP_PAL.vendWhite);
    v.box(x0 + 24, sy, 4, x1 - 6, sy + 1, 10, JP_PAL.vendWhite);
    for (let x = x0 + 7; x <= x1 - 7; x += 3) {
      const pCol: RGB = x % 2 === 0 ? JP_PAL.konbiniOrange : JP_PAL.konbiniGreen;
      v.box(x, sy + 1, 6, x + 1, sy + 1, 9, pCol, 50);
    }
  }
  // Thin dark aluminum storefront window mullions & automatic sliding entrance doors
  for (const mx of [x0 + 3, x0 + 14, x0 + 23, x0 + 32, x1 - 3]) {
    v.box(mx, y1, 3, mx, y1, 18, JP_PAL.steelDark);
  }
  v.box(x0 + 3, y1, 18, x1 - 3, y1, 18, JP_PAL.steelDark);
  v.box(x0 + 3, y1, 3, x1 - 3, y1, 3, JP_PAL.steelDark);

  // Exterior parking bollards & recycle bins out front
  for (const bx of [x0 + 4, x0 + 12, x1 - 10, x1 - 4]) {
    v.box(bx, y1 + 3, 0, bx, y1 + 3, 5, JP_PAL.steelHi);
    v.put(bx, y1 + 3, 4, JP_PAL.signYellow);
  }

  // Flat tar roof, parapet, 3 noisy HVAC chillers & rooftop logo sign box
  v.box(x0 + 1, y0 + 1, roofZ - 1, x1 - 1, y1 - 1, roofZ, JP_PAL.roofTar, 0, 7, 57);
  v.texturedShell(x0, y0, roofZ + 1, x1, y1, roofZ + 3, JP_PAL.concMid, { thick: 2, noise: 5, seed: 58 });
  v.clearBox(x0 + 2, y0 + 2, roofZ + 1, x1 - 2, y1 - 2, roofZ + 3);
  v.rooftopHvac(x0 + 5, y0 + 5, roofZ + 1, 8, 6, 5);
  v.rooftopHvac(x0 + 16, y0 + 5, roofZ + 1, 8, 6, 5);
  v.rooftopHvac(x0 + 27, y0 + 5, roofZ + 1, 7, 6, 5);
  // Corner illuminated sign box above roof
  v.box(x1 - 9, y1 - 6, roofZ + 1, x1 - 2, y1 - 2, roofZ + 11, JP_PAL.vendWhite);
  v.box(x1 - 8, y1 - 2, roofZ + 6, x1 - 3, y1 - 2, roofZ + 9, JP_PAL.konbiniGreen, 110);
  v.box(x1 - 8, y1 - 2, roofZ + 4, x1 - 3, y1 - 2, roofZ + 5, JP_PAL.konbiniOrange, 110);

  return v.toAsset("jp_konbini", "Corner Japanese Konbini", 0.11);
}

/**
 * 5. 3-STORY JAPANESE CONCRETE APARTMENT & RAMEN SHOP (46x38x68 @ 0.11)
 */
export function createConcreteShopAptAsset(): VolumeAsset {
  const W = 46, L = 38, H = 68;
  const v = new VoxelCanvas(W, L, H);
  const x0 = 3, x1 = W - 4, y0 = 3, y1 = L - 5;
  const roofZ = 54;

  v.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 2, JP_PAL.concBase, 0, 6, 61);
  v.texturedShell(x0, y0, 3, x1, y1, roofZ, JP_PAL.concMid, { thick: 3, courseZ: 4, panelStep: 10, noise: 8, seed: 62 });

  // Ground-floor Ramen/Cafe storefront with striped teal/white angled awning & warm interior
  v.recessedWindow({
    face: "+y", wallCoord: y1, uCenter: x0 + 13, zBot: 4, halfW: 7, height: 10,
    frame: JP_PAL.cedarDark, sill: JP_PAL.concHi, depth: 3, lit: true, warm: true, mullionV: true,
  });
  v.recessedWindow({
    face: "+y", wallCoord: y1, uCenter: x0 + 30, zBot: 4, halfW: 4, height: 10,
    frame: JP_PAL.cedarDark, sill: JP_PAL.concHi, depth: 2, lit: true, warm: true, mullionV: false,
  });
  // Angled striped fabric awning over shopfront!
  for (let d = 0; d < 4; d++) {
    const az = 16 - Math.floor(d * 0.65);
    for (let x = x0 + 3; x <= x1 - 3; x++) {
      const stripe = Math.floor((x - x0) / 3) % 2 === 0;
      v.put(x, y1 + 1 + d, az, stripe ? JP_PAL.awningTeal : JP_PAL.creamWall);
    }
  }
  // Glowing red-orange izakaya/ramen paper lantern hanging beside entrance
  v.box(x0 + 23, y1 + 2, 10, x0 + 24, y1 + 3, 13, JP_PAL.postRed, 150);

  // Two upper residential floors with recessed concrete balconies & steel balustrades
  for (const fz of [21, 38]) {
    v.box(x0 - 1, y0 - 1, fz - 2, x1 + 1, y1 + 3, fz - 1, JP_PAL.concHi, 0, 5, fz);
    // Balcony railing along front (+Y)
    v.box(x0 + 2, y1 + 3, fz, x1 - 2, y1 + 3, fz + 4, JP_PAL.concMid, 0, 5, fz + 1);
    v.box(x0 + 2, y1 + 3, fz + 4, x1 - 2, y1 + 3, fz + 4, JP_PAL.steelHi);
    // Sliding glass balcony doors
    v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: x0 + 11, zBot: fz, halfW: 5, height: 10, mullionV: true });
    v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: x0 + 27, zBot: fz, halfW: 5, height: 10, mullionV: true, lit: fz === 38, warm: true });
    // Side & back windows
    v.recessedWindow({ face: "+x", wallCoord: x1, uCenter: y0 + 14, zBot: fz + 2, halfW: 4, height: 7 });
    v.recessedWindow({ face: "-x", wallCoord: x0, uCenter: y0 + 14, zBot: fz + 2, halfW: 4, height: 7 });
    v.recessedWindow({ face: "-y", wallCoord: y0, uCenter: x0 + 13, zBot: fz + 2, halfW: 4, height: 7 });
    v.recessedWindow({ face: "-y", wallCoord: y0, uCenter: x0 + 27, zBot: fz + 2, halfW: 4, height: 7 });
  }

  // Rooftop tar deck, parapet, stairwell box, HVAC units & water tank
  v.box(x0 + 1, y0 + 1, roofZ - 1, x1 - 1, y1 - 1, roofZ, JP_PAL.roofTar, 0, 7, 66);
  v.texturedShell(x0, y0, roofZ + 1, x1, y1, roofZ + 3, JP_PAL.concMid, { thick: 2, noise: 6, seed: 67 });
  v.clearBox(x0 + 2, y0 + 2, roofZ + 1, x1 - 2, y1 - 2, roofZ + 3);
  v.box(x0 + 4, y0 + 4, roofZ + 1, x0 + 14, y0 + 14, roofZ + 10, JP_PAL.concMid, 0, 6, 68);
  v.box(x0 + 3, y0 + 3, roofZ + 10, x0 + 15, y0 + 15, roofZ + 11, JP_PAL.concHi);
  v.rooftopHvac(x0 + 20, y0 + 6, roofZ + 1, 8, 6, 5);
  v.rooftopHvac(x0 + 30, y0 + 6, roofZ + 1, 7, 6, 5);

  return v.toAsset("jp_shop_apt", "3-Story Concrete Shop & Apartments", 0.11);
}

/**
 * 6. CORNER JAPANESE KOBAN (NEIGHBORHOOD POLICE BOX, 30x28x38 @ 0.105)
 */
export function createKobanAsset(): VolumeAsset {
  const W = 30, L = 28, H = 38;
  const v = new VoxelCanvas(W, L, H);
  const x0 = 4, x1 = W - 5, y0 = 4, y1 = L - 5;
  const roofZ = 27;

  v.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 2, JP_PAL.concBase);
  v.texturedShell(x0, y0, 3, x1, y1, roofZ, JP_PAL.creamWall, { thick: 3, courseZ: 3, noise: 6, seed: 71 });
  // Dark charcoal modern accent band across upper facade
  v.box(x0 - 1, y0 - 1, 19, x1 + 1, y1 + 1, 23, JP_PAL.steelDark, 0, 4, 72);
  // Gold crest emblem centered on front sign band
  v.box(13, y1 + 1, 20, 16, y1 + 1, 22, JP_PAL.signYellow, 80);

  // Recessed glass front door & side observation window
  v.recessedWindow({ face: "+y", wallCoord: y1, uCenter: 15, zBot: 3, halfW: 6, height: 13, lit: true, warm: false, depth: 3 });
  v.recessedWindow({ face: "+x", wallCoord: x1, uCenter: 14, zBot: 6, halfW: 4, height: 9, lit: true, warm: false });
  v.recessedWindow({ face: "-x", wallCoord: x0, uCenter: 14, zBot: 6, halfW: 4, height: 9 });

  // Iconic glowing crimson police globe lamp mounted out front!
  v.box(x0 + 2, y1 + 1, 16, x0 + 3, y1 + 2, 16, JP_PAL.steelDark);
  v.box(x0 + 2, y1 + 2, 17, x0 + 4, y1 + 4, 19, JP_PAL.postRed, 195);

  // Rooftop parapet, HVAC box & thin police radio mast
  v.box(x0 + 1, y0 + 1, roofZ - 1, x1 - 1, y1 - 1, roofZ, JP_PAL.roofTar);
  v.texturedShell(x0, y0, roofZ + 1, x1, y1, roofZ + 3, JP_PAL.concHi, { thick: 2, noise: 4, seed: 73 });
  v.clearBox(x0 + 2, y0 + 2, roofZ + 1, x1 - 2, y1 - 2, roofZ + 3);
  v.rooftopHvac(x0 + 4, y0 + 4, roofZ + 1, 6, 5, 4);
  v.box(x1 - 4, y0 + 4, roofZ + 1, x1 - 4, y0 + 4, roofZ + 9, JP_PAL.steelHi);

  return v.toAsset("jp_koban", "Japanese Koban Police Box", 0.105);
}

/**
 * 7. TOKYO SUBWAY ENTRANCE KIOSK (28x38x28 @ 0.105)
 *    Sloped steel-and-glass shelter canopy over an actual descending concrete staircase!
 */
export function createSubwayEntranceAsset(): VolumeAsset {
  const W = 28, L = 38, H = 28;
  const v = new VoxelCanvas(W, L, H);
  const x0 = 3, x1 = W - 4;

  // Low concrete side parapet walls & dark stairwell descending toward -Y
  v.box(x0, 3, 0, x0 + 2, L - 4, 9, JP_PAL.concMid, 0, 6, 81);
  v.box(x1 - 2, 3, 0, x1, L - 4, 9, JP_PAL.concMid, 0, 6, 82);
  v.box(x0, 3, 0, x1, 5, 11, JP_PAL.concMid, 0, 6, 83);
  // Concrete steps descending into dark metro tunnel interior
  for (let step = 0; step < 8; step++) {
    const sy = L - 6 - step * 3;
    const sz = Math.max(0, 7 - step);
    v.box(x0 + 3, sy - 2, 0, x1 - 3, sy, sz, shadeRgb(JP_PAL.concBase, -step * 5));
  }
  // Dark interior tunnel mouth
  v.box(x0 + 3, 5, 0, x1 - 3, 12, 12, JP_PAL.ironBlack);

  // Steel pillars & slanted glass-and-steel metro canopy roof rising toward +Y entrance!
  for (const sy of [6, 16, 26, L - 5]) {
    const topZ = Math.round(14 + ((sy - 6) / (L - 11)) * 9);
    v.box(x0 + 1, sy, 9, x0 + 1, sy + 1, topZ, JP_PAL.steelDark);
    v.box(x1 - 1, sy, 9, x1 - 1, sy + 1, topZ, JP_PAL.steelDark);
  }
  for (let y = 4; y <= L - 3; y++) {
    const u = (y - 4) / (L - 7);
    const rz = Math.round(14 + u * 10);
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      const isFrame = x <= x0 + 1 || x >= x1 - 1 || y <= 5 || y >= L - 4 || (y % 8 === 0);
      v.put(x, y, rz, isFrame ? JP_PAL.steelDark : JP_PAL.glassMid);
      if (isFrame) v.put(x, y, rz + 1, JP_PAL.steelHi);
    }
  }
  // Bright blue & yellow Japanese subway station header fascia sign at front (+Y)!
  v.box(x0 - 1, L - 3, 21, x1 + 1, L - 2, 26, JP_PAL.konbiniBlue, 65);
  v.box(x0 + 1, L - 2, 22, x0 + 5, L - 2, 25, JP_PAL.signYellow, 130);
  v.box(x0 + 8, L - 2, 23, x1 - 3, L - 2, 24, JP_PAL.vendWhite, 90);

  return v.toAsset("jp_subway_kiosk", "Tokyo Subway Entrance", 0.105);
}

/**
 * 8. JAPANESE CITY TRANSIT BUS (22x54x24 @ 0.105)
 *    Cream-white livery with sage-green stripe, tinted panoramic windows, roof AC pod!
 */
export function createCityBusAsset(): VolumeAsset {
  const W = 22, L = 54, H = 24;
  const v = new VoxelCanvas(W, L, H);

  // Dark undercarriage chassis & wheel wells
  v.box(3, 4, 2, W - 4, L - 5, 4, JP_PAL.ironBlack);
  // Main cream bus body
  v.box(2, 2, 4, W - 3, L - 3, 19, JP_PAL.busCream, 0, 5, 91);
  // Slight rounded roof taper
  v.box(3, 3, 20, W - 4, L - 4, 20, JP_PAL.busCream, 0, 4, 92);
  // Iconic Japanese municipal sage-green lower belt stripe
  v.box(2, 2, 6, W - 3, L - 3, 10, JP_PAL.busGreen, 0, 4, 93);
  v.box(2, 2, 11, W - 3, L - 3, 11, JP_PAL.signYellow);

  // Large wraparound dark tinted front windshield (+Y) & amber LED route sign
  v.box(4, L - 3, 11, W - 5, L - 2, 18, JP_PAL.glassDark);
  v.box(5, L - 2, 16, W - 11, L - 2, 17, JP_PAL.glassSpec);
  v.box(6, L - 2, 19, W - 7, L - 2, 19, JP_PAL.konbiniOrange, 160);
  // Rear window (-Y)
  v.box(4, 2, 12, W - 5, 2, 17, JP_PAL.glassDark);

  // Long side passenger windows with dark pillars + folding doors
  for (let y = 6; y <= L - 10; y += 7) {
    v.box(2, y, 12, 2, y + 5, 17, JP_PAL.glassDark);
    v.box(2, y + 1, 16, 2, y + 2, 16, JP_PAL.glassSpec);
    v.box(W - 3, y, 12, W - 3, y + 5, 17, JP_PAL.glassDark);
    v.box(W - 3, y + 1, 16, W - 3, y + 2, 16, JP_PAL.glassSpec);
  }
  // Twin side doors on +X curb side
  v.box(W - 3, 24, 5, W - 3, 29, 17, JP_PAL.glassMid);
  v.box(W - 3, 26, 5, W - 3, 27, 17, JP_PAL.steelDark);

  // Rooftop air-conditioning pod
  v.box(5, 16, 21, W - 6, 36, 23, JP_PAL.concHi, 0, 4, 94);
  v.box(6, 18, 23, W - 7, 34, 23, JP_PAL.concMid);

  // 4 tires tucked into dark wheel arches + steel wheel hubs
  for (const wy of [12, L - 13]) {
    for (const wx of [2, W - 3]) {
      v.clearBox(wx, wy - 3, 0, wx, wy + 3, 6);
      v.box(wx, wy - 2, 0, wx, wy + 2, 5, JP_PAL.rubberTire);
      v.box(wx, wy - 1, 2, wx, wy + 1, 3, JP_PAL.steelHi);
    }
  }
  // Bumpers, headlights & taillights
  v.box(2, L - 2, 3, W - 3, L - 2, 5, JP_PAL.steelDark);
  v.box(4, L - 2, 6, 6, L - 2, 7, JP_PAL.headlight, 145);
  v.box(W - 7, L - 2, 6, W - 5, L - 2, 7, JP_PAL.headlight, 145);
  v.box(4, 2, 6, 6, 2, 7, JP_PAL.taillight, 130);
  v.box(W - 7, 2, 6, W - 5, 2, 7, JP_PAL.taillight, 130);

  return v.toAsset("jp_city_bus", "Japanese City Transit Bus", 0.105);
}

/**
 * 9. WHITE CORRUGATED BOX DELIVERY TRUCK (20x44x24 @ 0.105)
 */
export function createBoxTruckAsset(): VolumeAsset {
  const W = 20, L = 44, H = 24;
  const v = new VoxelCanvas(W, L, H);

  // Dark steel frame chassis
  v.box(4, 3, 2, W - 5, L - 4, 5, JP_PAL.ironBlack);
  // Crisp bright corrugated rear cargo container (y = 2..30)
  v.box(2, 2, 6, W - 3, 30, 22, JP_PAL.truckWhite, 0, 4, 101);
  // Subtle vertical corrugation ribs & aluminum edge rails
  for (let y = 4; y <= 28; y += 3) {
    v.box(2, y, 7, 2, y, 21, JP_PAL.concHi);
    v.box(W - 3, y, 7, W - 3, y, 21, JP_PAL.concHi);
  }
  v.box(2, 2, 22, W - 3, 30, 22, JP_PAL.concHi);
  v.box(2, 2, 6, W - 3, 30, 6, JP_PAL.steelHi);

  // Flat-front Japanese cab-over truck cabin (y = 32..42)
  v.box(3, 32, 5, W - 4, 42, 17, JP_PAL.vendWhite, 0, 4, 102);
  v.box(4, 33, 18, W - 5, 41, 18, JP_PAL.concHi);
  // Wide cab windshield + side cab windows + side mirrors
  v.box(4, 42, 11, W - 5, 42, 16, JP_PAL.glassDark);
  v.box(5, 42, 15, 9, 42, 15, JP_PAL.glassSpec);
  v.box(3, 35, 11, 3, 40, 15, JP_PAL.glassDark);
  v.box(W - 4, 35, 11, W - 4, 40, 15, JP_PAL.glassDark);
  // Side mirrors sticking cleanly out
  v.box(1, 41, 12, 2, 41, 14, JP_PAL.steelDark);
  v.box(W - 3, 41, 12, W - 2, 41, 14, JP_PAL.steelDark);

  // Wheels, bumper & lights
  for (const wy of [10, 36]) {
    for (const wx of [2, W - 3]) {
      v.box(wx, wy - 2, 0, wx, wy + 2, 5, JP_PAL.rubberTire);
      v.box(wx, wy - 1, 2, wx, wy + 1, 3, JP_PAL.steelHi);
    }
  }
  v.box(3, 42, 4, W - 4, 42, 6, JP_PAL.steelDark);
  v.box(4, 42, 7, 6, 42, 8, JP_PAL.headlight, 140);
  v.box(W - 7, 42, 7, W - 5, 42, 8, JP_PAL.headlight, 140);
  v.box(4, 2, 5, 6, 2, 6, JP_PAL.taillight, 125);
  v.box(W - 7, 2, 5, W - 5, 2, 6, JP_PAL.taillight, 125);

  return v.toAsset("jp_box_truck", "Japanese Box Delivery Truck", 0.105);
}

/**
 * 10. COMPACT JAPANESE SEDAN (18x34x15 @ 0.10, reusable for teal & silver variants)
 */
export function createSedanAsset(id: string, name: string, bodyCol: RGB, bodyHi: RGB): VolumeAsset {
  const W = 18, L = 34, H = 15;
  const v = new VoxelCanvas(W, L, H);

  // Lower rocker chassis
  v.box(3, 3, 2, W - 4, L - 4, 3, JP_PAL.ironBlack);
  // Sculpted main body lower hull (hood + fenders + trunk)
  v.box(2, 2, 3, W - 3, L - 3, 8, bodyCol, 0, 5, 111);
  // Subtle hood & trunk bevel highlight
  v.box(3, 24, 8, W - 4, L - 4, 8, bodyHi);
  v.box(3, 3, 8, W - 4, 8, 8, bodyHi);

  // Tapered greenhouse cabin (y = 8..24, z = 9..13)
  v.box(3, 9, 9, W - 4, 23, 12, JP_PAL.glassDark);
  v.box(4, 11, 13, W - 5, 21, 13, bodyHi, 0, 4, 112);
  // Crisp body-colored A/B/C pillars framing side windows
  for (const py of [10, 16, 22]) {
    v.box(3, py, 9, 3, py, 12, bodyCol);
    v.box(W - 4, py, 9, W - 4, py, 12, bodyCol);
  }
  // Windshield & rear glass reflection glint
  v.box(5, 23, 11, 9, 23, 12, JP_PAL.glassSpec);
  v.box(5, 9, 11, 9, 9, 11, JP_PAL.glassMid);

  // Recessed wheel arches + rubber tires + silver alloy rims
  for (const wy of [8, L - 9]) {
    for (const wx of [2, W - 3]) {
      v.clearBox(wx, wy - 3, 0, wx, wy + 3, 5);
      v.box(wx, wy - 2, 0, wx, wy + 2, 4, JP_PAL.rubberTire);
      v.box(wx, wy - 1, 1, wx, wy + 1, 2, JP_PAL.steelHi);
    }
  }
  // Front grille, bumpers, headlights & brake lights
  v.box(2, L - 2, 3, W - 3, L - 2, 4, JP_PAL.steelDark);
  v.box(6, L - 2, 5, W - 7, L - 2, 6, JP_PAL.ironBlack);
  v.box(3, L - 2, 5, 5, L - 2, 6, JP_PAL.headlight, 135);
  v.box(W - 6, L - 2, 5, W - 4, L - 2, 6, JP_PAL.headlight, 135);
  v.box(3, 2, 5, 5, 2, 6, JP_PAL.taillight, 120);
  v.box(W - 6, 2, 5, W - 4, 2, 6, JP_PAL.taillight, 120);

  return v.toAsset(id, name, 0.10);
}

/**
 * 11. JAPANESE MINI KEI FLATBED TRUCK WITH CARGO BOXES (16x30x16 @ 0.10)
 */
export function createKeiTruckAsset(): VolumeAsset {
  const W = 16, L = 30, H = 16;
  const v = new VoxelCanvas(W, L, H);

  v.box(3, 3, 2, W - 4, L - 4, 4, JP_PAL.ironBlack);
  // Tan flatbed deck & low cargo side rails (y = 2..19)
  v.box(2, 2, 4, W - 3, 19, 6, JP_PAL.keiBed, 0, 6, 121);
  v.box(2, 2, 7, 2, 19, 8, JP_PAL.vendWhite);
  v.box(W - 3, 2, 7, W - 3, 19, 8, JP_PAL.vendWhite);
  v.box(2, 2, 7, W - 3, 2, 8, JP_PAL.vendWhite);
  // Stacked cardboard delivery boxes in the bed!
  v.box(4, 4, 7, 10, 11, 12, JP_PAL.boxCardboard, 0, 7, 122);
  v.box(6, 12, 7, 12, 17, 11, shadeRgb(JP_PAL.boxCardboard, -16), 0, 6, 123);

  // Tiny crisp white cab-over front (y = 20..28)
  v.box(2, 20, 4, W - 3, 28, 14, JP_PAL.vendWhite, 0, 4, 124);
  v.box(3, 21, 15, W - 4, 27, 15, JP_PAL.concHi);
  v.box(3, 28, 9, W - 4, 28, 13, JP_PAL.glassDark);
  v.box(4, 28, 12, 7, 28, 12, JP_PAL.glassSpec);
  v.box(2, 22, 9, 2, 26, 13, JP_PAL.glassDark);
  v.box(W - 3, 22, 9, W - 3, 26, 13, JP_PAL.glassDark);

  for (const wy of [7, 24]) {
    for (const wx of [2, W - 3]) {
      v.box(wx, wy - 2, 0, wx, wy + 2, 4, JP_PAL.rubberTire);
      v.box(wx, wy - 1, 1, wx, wy + 1, 2, JP_PAL.steelHi);
    }
  }
  v.box(3, 28, 5, 4, 28, 6, JP_PAL.headlight, 130);
  v.box(W - 5, 28, 5, W - 4, 28, 6, JP_PAL.headlight, 130);

  return v.toAsset("jp_kei_truck", "Japanese Kei Flatbed Truck", 0.10);
}

/**
 * 12. ORGANIC STIPPLED MULTI-TONE JAPANESE STREET / PARK TREE (28x28x42 @ 0.105)
 *     Zero smooth spheres: 5 overlapping bumpy stippled foliage puffs + crooked textured bark!
 */
export function createStreetTreeAsset(): VolumeAsset {
  const W = 28, L = 28, H = 42;
  const v = new VoxelCanvas(W, L, H);
  const cx = 14, cy = 14;

  // Low concrete curb planter ring around tree base
  v.box(cx - 4, cy - 4, 0, cx + 4, cy + 4, 1, JP_PAL.concMid, 0, 5, 130);
  v.box(cx - 3, cy - 3, 1, cx + 3, cy + 3, 1, JP_PAL.barkDark, 0, 8, 131);

  // Gently curving textured dark bark trunk + forks
  for (let z = 1; z <= 18; z++) {
    const leanX = Math.sin(z * 0.14) * 0.8;
    const r = z < 4 ? 2.2 : 1.5;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dy) <= r) {
          v.put(cx + leanX + dx, cy + dy, z, (hash3(dx, dy, z, 132) & 1) ? JP_PAL.barkDark : JP_PAL.barkMid);
        }
      }
    }
  }
  // Branches reaching into foliage clusters
  v.box(cx - 4, cy - 2, 16, cx + 4, cy + 2, 18, JP_PAL.barkDark);

  // 5 overlapping organic bumpy stippled leaf puffs!
  v.stippledFoliageBlob(cx - 4, cy - 3, 23, 8.2, 7.6, 7.2, 134);
  v.stippledFoliageBlob(cx + 4, cy + 2, 24, 8.4, 7.8, 7.4, 137);
  v.stippledFoliageBlob(cx - 2, cy + 4, 26, 7.6, 7.4, 7.0, 141);
  v.stippledFoliageBlob(cx + 3, cy - 4, 27, 7.4, 7.2, 6.8, 145);
  v.stippledFoliageBlob(cx, cy, 32, 8.8, 8.4, 7.8, 149);

  return v.toAsset("jp_street_tree", "Stippled Japanese Street Tree", 0.105);
}

/**
 * 13. LOW PARK HEDGE / STIPPLED SHRUB CLUSTER (20x16x13 @ 0.10)
 */
export function createParkBushAsset(): VolumeAsset {
  const W = 20, L = 16, H = 13;
  const v = new VoxelCanvas(W, L, H);
  v.stippledFoliageBlob(6, 8, 5, 5.4, 5.2, 4.6, 151);
  v.stippledFoliageBlob(13, 8, 5.5, 5.8, 5.2, 4.9, 154);
  v.stippledFoliageBlob(10, 8, 7, 5.2, 4.6, 4.4, 157);
  return v.toAsset("jp_park_bush", "Stippled Park Shrub", 0.10);
}

/**
 * 14. JAPANESE CONCRETE UTILITY POLE WITH TRANSFORMER & CROSSARMS (14x14x62 @ 0.10)
 */
export function createUtilityPoleAsset(): VolumeAsset {
  const W = 14, L = 14, H = 62;
  const v = new VoxelCanvas(W, L, H);
  const cx = 7, cy = 7;

  // Tapered concrete pole shaft + black/yellow pedestrian safety band near base
  for (let z = 0; z < 60; z++) {
    const thick = z < 16 ? 1 : 0;
    for (let dy = -thick; dy <= thick; dy++) {
      for (let dx = -thick; dx <= thick; dx++) {
        if (thick > 0 && Math.abs(dx) + Math.abs(dy) > 1) continue;
        let col = shadeRgb(JP_PAL.concMid, ((hash3(dx, dy, z, 161) / 255) - 0.5) * 10);
        if (z >= 5 && z <= 11) {
          col = (z % 2 === 0) ? JP_PAL.signYellow : JP_PAL.ironBlack;
        }
        v.put(cx + dx, cy + dy, z, col);
      }
    }
  }
  // Vertical Japanese street address plaque
  v.box(cx + 1, cy, 20, cx + 2, cy, 28, JP_PAL.vendWhite);
  v.box(cx + 2, cy, 22, cx + 2, cy, 26, JP_PAL.konbiniBlue);

  // Cylindrical pole-mounted electrical transformer drum
  v.box(cx - 3, cy - 2, 38, cx - 1, cy + 2, 46, JP_PAL.steelMid, 0, 5, 162);
  v.box(cx - 3, cy - 1, 46, cx - 1, cy + 1, 47, JP_PAL.steelDark);

  // Twin steel horizontal crossarms + white ceramic insulators
  for (const cz of [49, 56]) {
    v.box(1, cy, cz, W - 2, cy, cz, JP_PAL.steelDark);
    for (const ix of [2, 5, 9, 12]) {
      v.put(ix, cy, cz + 1, JP_PAL.vendWhite);
    }
  }
  // Cantilevered overhead streetlamp arm + glowing warm LED head
  v.box(cx, cy + 1, 43, cx, cy + 5, 44, JP_PAL.steelHi);
  v.box(cx - 1, cy + 4, 42, cx + 1, cy + 6, 43, JP_PAL.headlight, 150);

  return v.toAsset("jp_utility_pole", "Japanese Utility Pole & Transformer", 0.10);
}

/**
 * 15. JAPANESE TRAFFIC SIGNAL POLE (18x10x46 @ 0.10)
 */
export function createTrafficLightAsset(): VolumeAsset {
  const W = 18, L = 10, H = 46;
  const v = new VoxelCanvas(W, L, H);

  // Vertical galvanized pole + control box
  v.box(3, 4, 0, 4, 5, 44, JP_PAL.steelHi, 0, 4, 171);
  v.box(2, 3, 12, 5, 6, 19, JP_PAL.concHi);
  // Horizontal cantilever arm
  v.box(4, 4, 38, 16, 5, 39, JP_PAL.steelHi);
  // Horizontal 3-lens Japanese signal housing
  v.box(9, 3, 37, 16, 6, 41, JP_PAL.steelDark);
  v.put(10, 6, 39, [74, 212, 138], 190); // Glowing green!
  v.put(12, 6, 39, [96, 86, 42], 0);
  v.put(15, 6, 39, [102, 42, 42], 0);
  // Pedestrian signal box lower on pole
  v.box(5, 4, 26, 7, 6, 31, JP_PAL.steelDark);
  v.put(6, 6, 27, [74, 212, 138], 170);

  return v.toAsset("jp_traffic_signal", "Japanese Traffic Signal", 0.10);
}

/**
 * 16. JAPANESE STREET VENDING MACHINE (14x10x20 @ 0.095)
 */
export function createVendingMachineAsset(): VolumeAsset {
  const W = 14, L = 10, H = 20;
  const v = new VoxelCanvas(W, L, H);

  v.box(1, 1, 0, W - 2, L - 2, 19, JP_PAL.vendWhite, 0, 4, 181);
  v.box(1, 1, 16, W - 2, L - 2, 19, JP_PAL.vendCyan);
  // Bright backlit drink display window with colorful tiny beverage cans!
  v.box(2, L - 2, 9, W - 3, L - 2, 15, JP_PAL.winCoolInt, 95);
  const canCols: RGB[] = [JP_PAL.postRed, JP_PAL.konbiniBlue, JP_PAL.konbiniGreen, JP_PAL.konbiniOrange, JP_PAL.signYellow];
  for (let x = 3; x <= W - 4; x += 2) {
    v.put(x, L - 2, 13, canCols[x % canCols.length], 60);
    v.put(x, L - 2, 10, canCols[(x + 2) % canCols.length], 60);
  }
  // Dark pickup chute at bottom + coin slot
  v.box(3, L - 2, 2, W - 5, L - 2, 5, JP_PAL.ironBlack);
  v.box(W - 4, L - 2, 7, W - 3, L - 2, 8, JP_PAL.steelDark);

  return v.toAsset("jp_vending", "Japanese Vending Machine", 0.095);
}

/**
 * 17. STREET CLUTTER MICRO-PROPS: Crimson Postbox, White Guardrail, Cedar Park Bench, Gold Spark
 */
export function createPostboxAsset(): VolumeAsset {
  const W = 9, L = 9, H = 16;
  const v = new VoxelCanvas(W, L, H);
  v.box(3, 3, 0, 5, 5, 5, JP_PAL.steelDark);
  v.box(2, 2, 6, 6, 6, 14, JP_PAL.postRed, 0, 5, 191);
  v.box(1, 1, 14, 7, 7, 15, JP_PAL.postRedDark);
  v.box(3, 6, 11, 5, 6, 12, JP_PAL.ironBlack);
  return v.toAsset("jp_postbox", "Japanese Crimson Postbox", 0.095);
}

export function createGuardrailAsset(): VolumeAsset {
  const W = 26, L = 4, H = 10;
  const v = new VoxelCanvas(W, L, H);
  for (const px of [2, 13, 23]) {
    v.box(px, 1, 0, px + 1, 2, 9, JP_PAL.vendWhite);
  }
  v.box(1, 1, 8, W - 2, 2, 9, JP_PAL.vendWhite);
  v.box(1, 1, 4, W - 2, 2, 5, JP_PAL.concHi);
  return v.toAsset("jp_guardrail", "Japanese Pedestrian Guardrail", 0.10);
}

export function createParkBenchAsset(): VolumeAsset {
  const W = 20, L = 10, H = 11;
  const v = new VoxelCanvas(W, L, H);
  // Cast-iron legs & armrests
  for (const lx of [2, 17]) {
    v.box(lx, 2, 0, lx, 8, 5, JP_PAL.ironBlack);
    v.box(lx, 2, 5, lx, 3, 10, JP_PAL.ironBlack);
  }
  // Slatted cedar seat & backrest
  v.box(1, 3, 5, W - 2, 8, 5, JP_PAL.cedarMid, 0, 7, 195);
  v.box(1, 2, 7, W - 2, 3, 10, JP_PAL.cedarMid, 0, 7, 196);
  return v.toAsset("jp_park_bench", "Cedar Park Bench", 0.095);
}

export function createSparkChipAsset(): VolumeAsset {
  const v = new VoxelCanvas(3, 3, 3);
  v.box(0, 0, 0, 2, 2, 2, JP_PAL.sparkGold, 245);
  v.put(1, 1, 1, [255, 255, 240], 255);
  return v.toAsset("jp_spark", "Saw Spark Chip", 0.08, {}, [1.5, 1.5, 1.5]);
}

/**
 * 18. PLAYER HERO: YELLOW INDUSTRIAL SAW-BLADE SLICER MECH + SPINNING TOOTHED SAW DISC
 *     Directly echoing the badass yellow circular-saw slicer in @genkifine_hero's gameplay!
 */
export function createSawMechBodyAsset(): VolumeAsset {
  const W = 24, L = 26, H = 20;
  const v = new VoxelCanvas(W, L, H);

  // Heavy dark armored caterpillar treads on left & right
  v.box(2, 3, 0, 6, 20, 6, JP_PAL.ironBlack, 0, 6, 201);
  v.box(W - 7, 3, 0, W - 3, 20, 6, JP_PAL.ironBlack, 0, 6, 202);
  for (let y = 4; y <= 19; y += 3) {
    v.box(2, y, 2, 2, y + 1, 4, JP_PAL.steelMid);
    v.box(W - 3, y, 2, W - 3, y + 1, 4, JP_PAL.steelMid);
  }

  // Yellow/amber heavy construction chassis & hazard stripes
  v.box(5, 4, 4, W - 6, 19, 13, JP_PAL.mechYellow, 0, 6, 203);
  v.box(6, 5, 13, W - 7, 18, 14, JP_PAL.mechYellowHi);
  for (let x = 6; x <= W - 7; x += 3) {
    v.box(x, 4, 6, x + 1, 4, 8, JP_PAL.ironBlack);
  }
  // Tinted operator cockpit canopy on top + warning beacon + exhaust stacks
  v.box(7, 8, 14, W - 8, 17, 18, JP_PAL.glassDark);
  v.box(8, 10, 18, W - 9, 16, 19, JP_PAL.mechYellowHi);
  v.box(8, 17, 16, 12, 17, 17, JP_PAL.glassSpec);
  // Amber roof strobe beacon
  v.box(11, 12, 19, 12, 13, 19, JP_PAL.sparkGold, 220);
  // Rear twin exhaust stacks
  v.box(7, 3, 10, 8, 4, 18, JP_PAL.steelDark);
  v.box(W - 9, 3, 10, W - 8, 4, 18, JP_PAL.steelDark);

  // Heavy forward hydraulic boom arm holding the spinning saw arbor!
  v.box(9, 19, 6, 14, 24, 10, JP_PAL.steelDark);
  v.box(10, 20, 10, 13, 24, 11, JP_PAL.mechYellowDark);

  return v.toAsset(
    "jp_saw_mech",
    "Industrial Saw-Blade Slicer Mech",
    0.10,
    { blade: { pos: [12, 24, 7] } },
    [12, 12, 0],
  );
}

export function createSawBladeAsset(): VolumeAsset {
  const W = 40, L = 40, H = 5;
  const v = new VoxelCanvas(W, L, H);
  const cx = 19.5, cy = 19.5;

  for (let y = 0; y < L; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = y - cy;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 16 sharp asymmetric circular-saw teeth around perimeter!
      const toothPhase = (((ang / (Math.PI * 2)) * 16) % 1 + 1) % 1;
      const toothExt = toothPhase < 0.45 ? (toothPhase / 0.45) * 3.4 : (1 - (toothPhase - 0.45) / 0.55) * 0.6;
      const maxR = 16.0 + toothExt;
      if (r > maxR) continue;

      // Cooling expansion cutouts inside steel disc
      if (r > 7.5 && r < 11.5 && Math.abs(Math.sin(ang * 4)) < 0.18) continue;

      if (r < 4.8) {
        // Heavy brass/yellow central arbor nut & flange
        for (let z = 0; z <= 4; z++) {
          v.put(x, y, z, r < 2.2 ? JP_PAL.ironBlack : JP_PAL.sawHub);
        }
      } else if (r > 15.6) {
        // Gleaming razor-bright saw teeth tips with steel bevel!
        v.put(x, y, 2, JP_PAL.sawTip, 55);
        v.put(x, y, 1, JP_PAL.steelMid);
      } else {
        const brushed = Math.sin(r * 1.4 + ang * 2) > 0 ? 12 : -14;
        v.put(x, y, 2, shadeRgb(JP_PAL.steelHi, brushed - 16));
        v.put(x, y, 1, shadeRgb(JP_PAL.steelDark, brushed));
      }
    }
  }
  return v.toAsset("jp_saw_blade", "Spinning Circular Saw Blade", 0.10, {}, [20, 20, 2]);
}

/**
 * 19. JAPANESE FIRE & RESCUE HELICOPTER + ARTICULATED ROTORS (for GPU ForceField Rotor Downwash!)
 */
export function createRescueHeliBodyAsset(): VolumeAsset {
  const W = 32, L = 62, H = 24;
  const v = new VoxelCanvas(W, L, H);
  const cx = 15.5;

  // Twin tubular landing skids & struts
  for (const sgn of [-1, 1]) {
    const sx = Math.round(cx + sgn * 6.5);
    v.box(sx, 22, 1, sx, 46, 2, JP_PAL.steelDark);
    v.box(sx, 28, 2, sx, 29, 6, JP_PAL.steelHi);
    v.box(sx, 41, 2, sx, 42, 6, JP_PAL.steelHi);
  }

  // Streamlined red-and-white Japanese Fire/Rescue fuselage (y = 22..56)
  for (let y = 22; y <= 56; y++) {
    let hw = 6.2, z0 = 5, z1 = 17;
    if (y > 46) {
      const u = (y - 46) / 10;
      hw = Math.max(1.2, 6.2 * Math.pow(1 - u, 0.7));
      z0 = 5 + u * 3.5;
      z1 = 16 - u * 6.5;
    } else if (y < 29) {
      const u = (29 - y) / 7;
      hw = 6.2 - u * 3.8;
      z0 = 5 + u * 5.0;
      z1 = 17 - u * 2.5;
    }
    const zMid = (z0 + z1) * 0.5;
    const rz = Math.max(1.2, (z1 - z0) * 0.5);
    for (let z = Math.floor(z0); z <= Math.ceil(z1); z++) {
      const dz = (z - zMid) / rz;
      if (dz * dz > 1.05) continue;
      const rowW = hw * Math.sqrt(Math.max(0.05, 1 - dz * dz * 0.85));
      for (let x = Math.round(cx - rowW); x <= Math.round(cx + rowW); x++) {
        const isGlass = y >= 41 && y <= 53 && z >= 10 && z <= 15 && Math.abs(x - cx) <= rowW * 0.85;
        let col: RGB;
        if (isGlass) {
          col = (z >= 14 && y >= 46) ? JP_PAL.glassSpec : JP_PAL.glassDark;
        } else if (z >= 9 && z <= 11) {
          col = JP_PAL.heliWhite;
        } else {
          col = JP_PAL.heliRed;
        }
        v.put(x, y, z, col);
      }
    }
  }
  // Dorsal twin turbine housing & rotor mast
  v.box(12, 30, 17, 19, 41, 20, JP_PAL.steelDark);
  v.box(15, 34, 20, 16, 36, 23, JP_PAL.steelHi);

  // Slender tail boom, horizontal stabilizer, and tall vertical fin
  v.box(14, 5, 11, 17, 23, 14, JP_PAL.heliRed);
  v.box(14, 5, 12, 17, 23, 12, JP_PAL.heliWhite);
  v.box(9, 10, 12, 22, 13, 13, JP_PAL.heliWhite);
  for (let z = 12; z <= 22; z++) {
    const ty = 5 + Math.round((z - 12) * 0.25);
    v.box(15, ty, z, 16, ty + 4, z, z > 18 ? JP_PAL.heliWhite : JP_PAL.heliRed);
  }
  // Strobe beacon on tail top
  v.put(15, 8, 23, JP_PAL.postRed, 240);

  return v.toAsset(
    "jp_rescue_heli",
    "Japanese Fire & Rescue Helicopter",
    0.105,
    {
      mainRotor: { pos: [15.5, 35, 23] },
      tailRotor: { pos: [18, 7, 18] },
    },
    [15.5, 35, 12],
  );
}

export function createHeliMainRotorAsset(): VolumeAsset {
  const W = 62, L = 62, H = 3;
  const v = new VoxelCanvas(W, L, H);
  const c = 31;
  v.box(c - 2, c - 2, 0, c + 2, c + 2, 2, JP_PAL.steelDark);
  // 4 sleek dark composite blades with yellow safety tips
  v.box(2, c - 1, 1, W - 3, c, 1, JP_PAL.ironBlack);
  v.box(c - 1, 2, 1, c, L - 3, 1, JP_PAL.ironBlack);
  v.box(2, c - 1, 1, 4, c, 1, JP_PAL.signYellow);
  v.box(W - 5, c - 1, 1, W - 3, c, 1, JP_PAL.signYellow);
  v.box(c - 1, 2, 1, c, 4, 1, JP_PAL.signYellow);
  v.box(c - 1, L - 5, 1, c, L - 3, 1, JP_PAL.signYellow);
  return v.toAsset("jp_heli_main_rotor", "Helicopter Main Rotor", 0.105, {}, [c, c, 1]);
}

export function createHeliTailRotorAsset(): VolumeAsset {
  const W = 3, L = 16, H = 16;
  const v = new VoxelCanvas(W, L, H);
  const c = 8;
  v.box(0, c - 1, c - 1, 2, c + 1, c + 1, JP_PAL.steelHi);
  v.box(1, 1, c, 1, L - 2, c, JP_PAL.ironBlack);
  v.box(1, c, 1, 1, c, H - 2, JP_PAL.ironBlack);
  return v.toAsset("jp_heli_tail_rotor", "Helicopter Tail Rotor", 0.105, {}, [1, c, c]);
}

/**
 * 20. MOORED JAPANESE CANAL WORK BOAT / HARBOR SKIFF (18x42x15 @ 0.105)
 */
export function createCanalBoatAsset(): VolumeAsset {
  const W = 18, L = 42, H = 15;
  const v = new VoxelCanvas(W, L, H);
  const cx = 8.5;

  // Tapered white-and-navy Japanese harbor utility hull
  for (let y = 2; y <= L - 3; y++) {
    const bowT = y > 30 ? (y - 30) / (L - 33) : 0;
    const hw = Math.max(1.2, 6.8 * (1 - bowT * 0.78));
    for (let z = 0; z <= 5; z++) {
      const zW = hw * (0.76 + (z / 5) * 0.24);
      for (let x = Math.round(cx - zW); x <= Math.round(cx + zW); x++) {
        const onShell = z <= 1 || Math.abs(x - cx) >= zW - 1.3 || y <= 3 || y >= L - 4;
        if (!onShell) continue;
        const col = z <= 1 ? JP_PAL.roofBlueDark : z === 2 ? JP_PAL.postRed : JP_PAL.vendWhite;
        v.put(x, y, z, col);
      }
    }
    // Weathered timber inner deck floor
    if (y > 4 && y < L - 6) {
      const dw = Math.max(1, hw - 1.5);
      v.box(Math.round(cx - dw), y, 2, Math.round(cx + dw), y, 2, JP_PAL.cedarMid, 0, 5, 221);
    }
  }
  // Compact white wheelhouse cabin near stern (y = 9..20)
  v.box(5, 9, 3, 12, 19, 11, JP_PAL.vendWhite, 0, 4, 222);
  v.box(4, 8, 11, 13, 20, 12, JP_PAL.roofBlue);
  v.box(6, 19, 6, 11, 19, 9, JP_PAL.glassDark);
  v.box(5, 11, 6, 5, 17, 9, JP_PAL.glassDark);
  v.box(12, 11, 6, 12, 17, 9, JP_PAL.glassDark);
  // Mast light & rubber fenders along hull sides
  v.box(8, 12, 12, 9, 12, 14, JP_PAL.steelHi);
  v.put(8, 12, 14, JP_PAL.headlight, 150);
  for (const fy of [10, 20, 29]) {
    v.box(1, fy, 3, 2, fy + 1, 4, JP_PAL.rubberTire);
    v.box(W - 3, fy, 3, W - 2, fy + 1, 4, JP_PAL.rubberTire);
  }
  return v.toAsset("jp_canal_boat", "Japanese Canal Work Boat", 0.105);
}

export function createAllCityAssets(): VolumeAsset[] {
  return [
    createOfficeTowerAsset(),
    createBlueRoofHouseAsset(),
    createTerraHouseAsset(),
    createKonbiniAsset(),
    createConcreteShopAptAsset(),
    createKobanAsset(),
    createSubwayEntranceAsset(),
    createCityBusAsset(),
    createBoxTruckAsset(),
    createSedanAsset("jp_sedan_teal", "Teal Japanese Sedan", JP_PAL.sedanTeal, JP_PAL.sedanTealHi),
    createSedanAsset("jp_sedan_silver", "Silver Japanese Sedan", JP_PAL.sedanSilver, JP_PAL.concHi),
    createKeiTruckAsset(),
    createStreetTreeAsset(),
    createParkBushAsset(),
    createUtilityPoleAsset(),
    createTrafficLightAsset(),
    createVendingMachineAsset(),
    createPostboxAsset(),
    createGuardrailAsset(),
    createParkBenchAsset(),
    createSparkChipAsset(),
    createSawMechBodyAsset(),
    createSawBladeAsset(),
    createRescueHeliBodyAsset(),
    createHeliMainRotorAsset(),
    createHeliTailRotorAsset(),
    createCanalBoatAsset(),
  ];
}
