/**
 * Asset loaders for @aastack/core:
 *  - Pure parsers re-exported from ./parsers.js (MagicaVoxel .vox + raw slice-strip pixels)
 *  - Browser helpers for loading horizontal slice-strip images and remote .vox URLs
 */

export {
  parseVox,
  loadSliceStripPixels,
  type VoxParseOptions,
  type SliceStripOptions,
} from "./parsers.js";

import {
  parseVox,
  loadSliceStripPixels,
  type VoxParseOptions,
  type SliceStripOptions,
} from "./parsers.js";
import type { VolumeAsset } from "./types.js";

/**
 * Browser helper: build a VolumeAsset directly from a loaded HTMLImageElement or ImageBitmap
 * containing a horizontal `slices.png` strip (width = W * slices, height = L).
 */
export function loadSliceStripFromImage(
  img: HTMLImageElement | ImageBitmap,
  opts: SliceStripOptions,
): VolumeAsset {
  const w = "naturalWidth" in img ? img.naturalWidth : img.width;
  const h = "naturalHeight" in img ? img.naturalHeight : img.height;
  if (w < 1 || h < 1) {
    throw new Error(`Slice strip image "${opts.id}" has empty dimensions (${w}x${h}).`);
  }
  if (typeof OffscreenCanvas !== "undefined") {
    const off = new OffscreenCanvas(w, h);
    const ctx = off.getContext("2d");
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, w, h).data;
      return loadSliceStripPixels(data, w, h, opts);
    }
  }
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const ctx = off.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable for loadSliceStripFromImage.");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  return loadSliceStripPixels(data, w, h, opts);
}

/**
 * Browser drop-in loader: fetch a horizontal `slices.png` strip URL and compile it into an AA-ready VolumeAsset.
 * Compatible with Aseprite, SpriteStack, and standard horizontal slice strips.
 */
export async function loadSliceStripUrl(url: string, opts: SliceStripOptions): Promise<VolumeAsset> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Failed to load slice strip image from "${url}".`));
    el.src = url;
  });
  return loadSliceStripFromImage(img, opts);
}

/**
 * Browser / Node 18+ drop-in loader: fetch a MagicaVoxel `.vox` binary file and compile it into an AA-ready VolumeAsset.
 */
export async function loadVoxUrl(url: string, opts: VoxParseOptions): Promise<VolumeAsset> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch .vox asset from "${url}" (HTTP ${res.status}).`);
  }
  const buf = await res.arrayBuffer();
  return parseVox(buf, opts);
}
