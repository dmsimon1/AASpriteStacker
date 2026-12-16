/**
 * Multi-frame Sprite-Stack Animation Controller & Animated Slice-Grid Loaders.
 * Re-exports pure ES2022 animator core plus browser image URL loader.
 */

export {
  createSpriteStackClip,
  loadAnimatedStripGridPixels,
  SpriteStackAnimator,
  type SpriteStackClip,
  type CreateClipOptions,
  type AnimatedStripGridOptions,
} from "./animator-core.js";

import {
  loadAnimatedStripGridPixels,
  type AnimatedStripGridOptions,
  type SpriteStackClip,
} from "./animator-core.js";

/** Browser drop-in loader: fetch an animated strip-grid PNG URL into a SpriteStackClip. */
export async function loadAnimatedStripGridUrl(
  url: string,
  opts: AnimatedStripGridOptions,
): Promise<SpriteStackClip> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Failed to load animated strip grid from "${url}".`));
    el.src = url;
  });
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w < 1 || h < 1) {
    throw new Error(`Animated strip grid "${opts.id}" has empty dimensions (${w}x${h}).`);
  }
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const ctx = off.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable for loadAnimatedStripGridUrl.");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  return loadAnimatedStripGridPixels(data, w, h, opts);
}
