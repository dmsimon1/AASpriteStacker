/**
 * Handcrafted Japanese Miniature Street Voxel Assets compiled via @aastack/blueprint sliceGrid & CSG.
 * Palette inspired by sun-washed daylight miniature street dioramas with crisp charcoal outlines.
 */

import { compileBlueprint } from "@aastack/blueprint";
import type { VolumeAsset } from "@aastack/core";

export interface StreetAssetPack {
  roadTile: VolumeAsset;
  ramenShop: VolumeAsset;
  konbini: VolumeAsset;
  torii: VolumeAsset;
  vending: VolumeAsset;
  postbox: VolumeAsset;
  keiVan: VolumeAsset;
  pineTree: VolumeAsset;
  sakuraTree: VolumeAsset;
  heliHull: VolumeAsset;
  heliMainRotor: VolumeAsset;
  heliTailRotor: VolumeAsset;
  mascot: VolumeAsset;
}

export function buildStreetAssets(): StreetAssetPack {
  // 1. Ground street corner slab with sidewalk curb, asphalt road, and crisp zebra crosswalk
  const roadTile = compileBlueprint({
    id: "street-ground",
    size: [32, 32, 2],
    voxelScale: 0.65,
    pivot: [16, 16, 2],
    ops: [
      {
        op: "sliceGrid",
        palette: {
          G: [182, 198, 152], // soft courtyard moss/grass
          S: [224, 218, 206], // sun-washed stone sidewalk
          C: [204, 198, 186], // curb edge
          A: [106, 114, 126], // matte slate asphalt
          W: [246, 244, 238], // crosswalk stripe
          Y: [232, 194, 92],  // center dash
        },
        slices: [
          { z: 0, repeat: 1, rows: Array(32).fill("SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS") },
          {
            z: 1,
            repeat: 1,
            rows: [
              "GGGGGGGGGGGGGGCCAAAAAAAACCGGGGGG",
              "GGGGGGGGGGGGGGCCAAAAAAAACCGGGGGG",
              "GGSSSSSSSSSSSSCCAAAAAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAWAAWAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAWAAWAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAWAAWAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAAAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAYAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAYAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAAAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAAAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAYAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAYAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAAAAAACCSSSSGG",
              "CCCCCCCCCCCCCCCCAAAAAAAACCCCCCCC",
              "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
              "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
              "AAAWWWAAAAAWWWAAAAAAAAAAAWWWAAAA",
              "AAAAAYYAAAAAYYAAAAAYYAAAAAYYAAAA",
              "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
              "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
              "CCCCCCCCCCCCCCCCAAAAAAAACCCCCCCC",
              "GGSSSSSSSSSSSSCCAAAAAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAWAAWAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAWAAWAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAWAAWAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAAAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAYAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAYAAAACCSSSSGG",
              "GGSSSSSSSSSSSSCCAAAAAAAACCSSSSGG",
              "GGGGGGGGGGGGGGCCAAAAAAAACCGGGGGG",
              "GGGGGGGGGGGGGGCCAAAAAAAACCGGGGGG",
            ],
          },
        ],
      },
    ],
  });

  // 2. Layered Corner Ramen Shop (with real interior counter & stools visible when sliced/un-stacked!)
  const ramenShop = compileBlueprint({
    id: "ramen-shop",
    size: [16, 16, 16],
    voxelScale: 0.28,
    pivot: [8, 8, 0],
    ops: [
      {
        op: "sliceGrid",
        palette: {
          B: [212, 202, 186], // stone plinth
          F: [198, 174, 142], // tatami/wood floor
          W: [244, 238, 224], // warm cream plaster
          P: [132, 92, 60],   // dark cedar post
          D: [168, 114, 72],  // counter wood
          U: [218, 92, 74],   // red stool cushion
          G: [152, 206, 224], // window glass
          R: [206, 66, 56],   // vermilion noren awning
          L: [255, 224, 118], // glowing paper lantern
          T: [74, 84, 98],    // charcoal roof tile
          K: [54, 62, 74],    // roof ridge
        },
        emissiveKeys: ["L"],
        offset: [2, 2, 0],
        slices: [
          { z: 0, repeat: 1, rows: Array(12).fill("BBBBBBBBBBBB") },
          {
            repeat: 1,
            rows: [
              ".PWWWWWWWWP.",
              ".WFFFFFFFFW.",
              ".WFFDDDDFFW.",
              ".WFFDDDDFFW.",
              ".WFFFFFFFFW.",
              ".WFFUFFUFFW.",
              ".WFFFFFFFFW.",
              ".WFFFFFFFFW.",
              ".WFFFFFFFFW.",
              ".PWW....WWP.",
              "..BBBBBBBB..",
              "............",
            ],
          },
          {
            repeat: 3,
            rows: [
              ".PWWWWWWWWP.",
              ".W........W.",
              ".W..DDDD..W.",
              ".W........W.",
              ".G........G.",
              ".G........G.",
              ".W........W.",
              ".W........W.",
              ".W........W.",
              ".PWW....WWP.",
              "............",
              "............",
            ],
          },
          {
            repeat: 2,
            rows: [
              ".PWWWWWWWWP.",
              ".WWWWWWWWWW.",
              ".WWWWWWWWWW.",
              ".WWWWWWWWWW.",
              ".WWWWWWWWWW.",
              ".WWWWWWWWWW.",
              ".WWWWWWWWWW.",
              ".WWWWWWWWWW.",
              ".WWWWWWWWWW.",
              "RRRRRRRRRRRR",
              "RLRRRRRRRRLR",
              "RRRRRRRRRRRR",
            ],
          },
          { repeat: 2, rows: Array(12).fill("TTTTTTTTTTTT") },
          { repeat: 2, rows: Array(12).fill(".TTTTTTTTTT.") },
          { repeat: 2, rows: Array(12).fill("..TTTTTTTT..") },
          { repeat: 1, rows: Array(12).fill("...KKKKKK...") },
        ],
      },
      // Tiny rooftop vent stack
      { op: "box", min: [10, 4, 12], max: [11, 5, 15], color: [164, 170, 178] },
    ],
    sockets: { sign: { pos: [8, 12, 8] } },
  });

  // 3. Two-Story Corner Konbini & Apartment
  const konbini = compileBlueprint({
    id: "konbini",
    size: [16, 14, 20],
    voxelScale: 0.28,
    pivot: [8, 7, 0],
    ops: [
      {
        op: "sliceGrid",
        palette: {
          B: [196, 198, 202], // concrete base
          W: [242, 240, 234], // crisp off-white wall
          S: [228, 224, 214], // warm interior floor
          G: [142, 212, 232], // glowing shopfront glass
          E: [62, 168, 124],  // konbini emerald stripe
          O: [236, 126, 62],  // konbini coral stripe
          L: [255, 242, 186], // bright interior sign glow
          A: [96, 106, 118],  // metal roof trim
          R: [184, 188, 194], // flat roof deck
          M: [120, 128, 140], // AC unit
        },
        emissiveKeys: ["L"],
        offset: [1, 1, 0],
        slices: [
          { z: 0, repeat: 1, rows: Array(12).fill("BBBBBBBBBBBBBB") },
          {
            repeat: 4,
            rows: [
              "WWWWWWWWWWWWWW",
              "WSSSSSSSSSSSSW",
              "WS..MM..MM..SW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WS..MM..MM..SW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WGG..GGGG..GGW",
              "WGG..GGGG..GGW",
              "BBBBBBBBBBBBBB",
            ],
          },
          { repeat: 1, rows: Array(12).fill("EEEEEEEEEEEEEE") },
          { repeat: 1, rows: ["WWWWWWWWWWWWWW", "WWWWWWWWWWWWWW", "WWWWWWWWWWWWWW", "WWWWWWWWWWWWWW", "WWWWWWWWWWWWWW", "WWWWWWWWWWWWWW", "WWWWWWWWWWWWWW", "WWWWWWWWWWWWWW", "WWWWWWWWWWWWWW", "LLLLLLLLLLLLLL", "OOOOOOOOOOOOOO", "WWWWWWWWWWWWWW"] },
          {
            repeat: 5,
            rows: [
              "WWWWWWWWWWWWWW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WSSSSSSSSSSSSW",
              "WWGGWWGGWWGGWW",
              "WWGGWWGGWWGGWW",
              "WWWWWWWWWWWWWW",
            ],
          },
          { repeat: 1, rows: Array(12).fill("AAAAAAAAAAAAAA") },
          {
            repeat: 2,
            rows: [
              "AAAAAAAAAAAAAA",
              "ARRRRRRRRRRRRA",
              "ARMMM..RRRRRRA",
              "ARMMM..RRRRRRA",
              "ARRRRRRRRRRRRA",
              "ARRRRRRRRRRRRA",
              "ARRRRRRMMRRRRA",
              "ARRRRRRMMRRRRA",
              "ARRRRRRRRRRRRA",
              "ARRRRRRRRRRRRA",
              "ARRRRRRRRRRRRA",
              "AAAAAAAAAAAAAA",
            ],
          },
        ],
      },
    ],
  });

  // 4. Vermilion Torii Shrine Gate
  const torii = compileBlueprint({
    id: "torii-gate",
    size: [14, 6, 14],
    voxelScale: 0.26,
    pivot: [7, 3, 0],
    ops: [
      { op: "box", min: [2, 2, 0], max: [4, 4, 2], color: [72, 76, 84], mirrorX: true },
      { op: "box", min: [2, 2, 2], max: [3, 3, 11], color: [212, 62, 52], mirrorX: true },
      { op: "box", min: [1, 2, 9], max: [12, 3, 10], color: [212, 62, 52] },
      { op: "box", min: [0, 1, 11], max: [13, 4, 12], color: [212, 62, 52] },
      { op: "box", min: [0, 1, 13], max: [13, 4, 13], color: [48, 52, 60] },
      { op: "box", min: [6, 2, 10], max: [7, 3, 11], color: [48, 52, 60] },
    ],
  });

  // 5. Japanese Drink Vending Machine
  const vending = compileBlueprint({
    id: "vending-machine",
    size: [6, 6, 10],
    voxelScale: 0.24,
    pivot: [3, 3, 0],
    ops: [
      { op: "box", min: [1, 1, 0], max: [4, 4, 9], color: [242, 244, 248] },
      { op: "box", min: [1, 4, 0], max: [4, 4, 3], color: [46, 122, 212] },
      { op: "box", min: [1, 4, 5], max: [4, 4, 8], color: [255, 244, 186], emissive: true },
      { op: "box", min: [2, 4, 1], max: [3, 4, 2], color: [36, 40, 48] },
    ],
  });

  // 6. Iconic Red Japanese Postbox
  const postbox = compileBlueprint({
    id: "postbox",
    size: [5, 5, 9],
    voxelScale: 0.22,
    pivot: [2.5, 2.5, 0],
    ops: [
      { op: "box", min: [2, 2, 0], max: [2, 2, 3], color: [62, 66, 74] },
      { op: "box", min: [1, 1, 3], max: [3, 3, 8], color: [216, 56, 48] },
      { op: "box", min: [1, 3, 6], max: [3, 3, 6], color: [248, 246, 240] },
    ],
  });

  // 7. Cute Cream & Mint Japanese Kei Delivery Van
  const keiVan = compileBlueprint({
    id: "kei-van",
    size: [10, 16, 10],
    voxelScale: 0.22,
    pivot: [5, 8, 0],
    ops: [
      // Wheels
      { op: "box", min: [1, 3, 0], max: [2, 5, 2], color: [42, 46, 54], mirrorX: true },
      { op: "box", min: [1, 11, 0], max: [2, 13, 2], color: [42, 46, 54], mirrorX: true },
      // Lower mint body
      { op: "box", min: [1, 1, 1], max: [8, 14, 4], color: [112, 198, 174] },
      // Upper cream cabin
      { op: "box", min: [1, 1, 5], max: [8, 13, 8], color: [246, 242, 228] },
      // Roof rack
      { op: "box", min: [2, 3, 9], max: [7, 10, 9], color: [176, 132, 86] },
      // Windows
      { op: "box", min: [2, 13, 5], max: [7, 14, 7], color: [128, 196, 224] },
      { op: "box", min: [1, 4, 5], max: [1, 11, 7], color: [128, 196, 224], mirrorX: true },
      // Glowing headlights & taillights
      { op: "box", min: [2, 14, 2], max: [2, 14, 3], color: [255, 244, 180], emissive: true, mirrorX: true },
      { op: "box", min: [2, 1, 2], max: [2, 1, 3], color: [236, 72, 62], emissive: true, mirrorX: true },
    ],
  });

  // 8. Layered Pine Tree (optimized for GPU rotor-downwash aSliceBend!)
  const pineTree = compileBlueprint({
    id: "pine-tree",
    size: [12, 12, 22],
    voxelScale: 0.25,
    pivot: [6, 6, 0],
    ops: [
      { op: "capsule", a: [6, 6, 0], b: [6, 6, 8], rA: 1.5, rB: 1.1, color: [124, 86, 56] },
      { op: "ellipsoid", center: [6, 6, 10], radii: [5.0, 5.0, 3.2], color: [88, 166, 94] },
      { op: "ellipsoid", center: [6, 6, 14], radii: [4.0, 4.0, 2.8], color: [108, 186, 108] },
      { op: "ellipsoid", center: [6, 6, 18], radii: [2.6, 2.6, 2.4], color: [130, 204, 122] },
    ],
  });

  // 9. Stylized Sakura Cherry Blossom Tree
  const sakuraTree = compileBlueprint({
    id: "sakura-tree",
    size: [14, 14, 20],
    voxelScale: 0.25,
    pivot: [7, 7, 0],
    ops: [
      { op: "capsule", a: [7, 7, 0], b: [7, 7, 9], rA: 1.6, rB: 1.1, color: [110, 76, 62] },
      { op: "ellipsoid", center: [7, 7, 13], radii: [5.8, 5.8, 4.0], color: [244, 168, 192] },
      { op: "ellipsoid", center: [5, 8, 15], radii: [3.6, 3.6, 3.0], color: [252, 198, 214] },
      { op: "ellipsoid", center: [9, 6, 14], radii: [3.4, 3.4, 2.8], color: [236, 148, 178] },
    ],
  });

  // 10. Articulated Rescue Helicopter (Hull + Main Rotor + Tail Rotor sockets!)
  const heliHull = compileBlueprint({
    id: "heli-hull",
    size: [12, 20, 10],
    voxelScale: 0.22,
    pivot: [6, 10, 4],
    ops: [
      { op: "ellipsoid", center: [6, 12, 5], radii: [3.8, 5.6, 3.2], color: [232, 72, 62] },
      { op: "box", min: [4, 13, 5], max: [8, 16, 7], color: [132, 214, 242] },
      { op: "box", min: [3, 9, 4], max: [9, 13, 5], color: [248, 244, 236] },
      { op: "capsule", a: [6, 8, 5.5], b: [6, 1, 6.2], rA: 1.3, rB: 0.8, color: [244, 242, 236] },
      { op: "box", min: [5, 0, 5], max: [7, 2, 9], color: [232, 72, 62] },
      { op: "capsule", a: [3, 15, 1], b: [3, 8, 1], rA: 0.5, rB: 0.5, color: [58, 64, 74], mirrorX: true },
      { op: "box", min: [3, 10, 1], max: [4, 10, 3], color: [58, 64, 74], mirrorX: true },
      { op: "box", min: [3, 13, 1], max: [4, 13, 3], color: [58, 64, 74], mirrorX: true },
      { op: "box", min: [5, 17, 4], max: [6, 17, 4], color: [255, 238, 150], emissive: true },
    ],
    sockets: {
      mainRotor: { pos: [6, 12, 9] },
      tailRotor: { pos: [7.6, 1.2, 7.5] },
    },
  });

  const heliMainRotor = compileBlueprint({
    id: "heli-main-rotor",
    size: [24, 24, 2],
    voxelScale: 0.22,
    pivot: [12, 12, 0],
    ops: [
      { op: "box", min: [1, 11, 0], max: [22, 12, 0], color: [52, 58, 68] },
      { op: "box", min: [11, 1, 0], max: [12, 22, 0], color: [52, 58, 68] },
      { op: "box", min: [11, 11, 0], max: [12, 12, 1], color: [244, 206, 82] },
    ],
  });

  const heliTailRotor = compileBlueprint({
    id: "heli-tail-rotor",
    size: [2, 7, 7],
    voxelScale: 0.22,
    pivot: [1, 3.5, 3.5],
    ops: [
      { op: "box", min: [0, 3, 0], max: [1, 3, 6], color: [52, 58, 68] },
      { op: "box", min: [0, 0, 3], max: [1, 6, 3], color: [52, 58, 68] },
    ],
  });

  // 11. Bouncing Golden Cat/Daruma Mascot (volume-preserving squashStretch!)
  const mascot = compileBlueprint({
    id: "street-mascot",
    size: [8, 8, 8],
    voxelScale: 0.22,
    pivot: [4, 4, 0],
    ops: [
      { op: "ellipsoid", center: [4, 4, 4], radii: [3.4, 3.4, 3.4], color: [252, 198, 66] },
      { op: "box", min: [1, 3, 6], max: [2, 4, 7], color: [252, 198, 66], mirrorX: true },
      { op: "box", min: [2, 6, 4], max: [3, 7, 5], color: [30, 34, 42] },
      { op: "box", min: [5, 6, 4], max: [6, 7, 5], color: [30, 34, 42] },
      { op: "box", min: [3, 6, 3], max: [4, 7, 3], color: [224, 72, 62] },
    ],
  });

  return {
    roadTile,
    ramenShop,
    konbini,
    torii,
    vending,
    postbox,
    keiVan,
    pineTree,
    sakuraTree,
    heliHull,
    heliMainRotor,
    heliTailRotor,
    mascot,
  };
}
