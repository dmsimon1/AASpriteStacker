/**
 * Pure ES2022, zero-DOM RGBA image comparison and golden-diff table formatting
 * for AASprite-Bench (`@aastack/bench`).
 */

export interface ImageCompareOptions {
  /** Maximum per-channel absolute delta (0..255) allowed before marking a pixel mismatched (default 2). */
  maxChannelDelta?: number;
  /** Maximum allowed fraction of mismatched pixels in [0, 1] for pass === true (default 0.005). */
  maxDiffRatio?: number;
  /** When true, allocate and return a visual diff RGBA buffer (default false). */
  generateDiff?: boolean;
}

export interface ImageCompareResult {
  pass: boolean;
  width: number;
  height: number;
  totalPixels: number;
  diffPixels: number;
  diffRatio: number;
  maxChannelDelta: number;
  meanAbsError: number;
  psnrDb: number;
  diffRgba?: Uint8Array;
}

export interface NamedImageCompareResult extends ImageCompareResult {
  name: string;
}

/**
 * Compare two tightly packed RGBA8 buffers of size `width * height * 4`.
 * Computes per-pixel max RGBA channel delta, mismatched pixel ratio, MAE, PSNR (dB),
 * and an optional magenta-highlighted diff visualization buffer.
 */
export function compareImages(
  gotRgba: Uint8Array,
  refRgba: Uint8Array,
  width: number,
  height: number,
  opts: ImageCompareOptions = {},
): ImageCompareResult {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`Invalid image dimensions: ${width}x${height}`);
  }
  const totalPixels = width * height;
  const expectedBytes = totalPixels * 4;
  if (gotRgba.length !== expectedBytes) {
    throw new RangeError(
      `gotRgba length ${gotRgba.length} does not match expected ${expectedBytes} (${width}x${height}x4).`,
    );
  }
  if (refRgba.length !== expectedBytes) {
    throw new RangeError(
      `refRgba length ${refRgba.length} does not match expected ${expectedBytes} (${width}x${height}x4).`,
    );
  }

  const channelTolerance = Math.max(0, opts.maxChannelDelta ?? 2);
  const maxDiffRatio = Math.max(0, opts.maxDiffRatio ?? 0.005);
  const generateDiff = opts.generateDiff === true;
  const diffRgba = generateDiff ? new Uint8Array(expectedBytes) : undefined;

  let diffPixels = 0;
  let maxDelta = 0;
  let sumAbsError = 0;
  let sumSqError = 0;

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    const gr = gotRgba[p];
    const gg = gotRgba[p + 1];
    const gb = gotRgba[p + 2];
    const ga = gotRgba[p + 3];

    const rr = refRgba[p];
    const rg = refRgba[p + 1];
    const rb = refRgba[p + 2];
    const ra = refRgba[p + 3];

    const dr = gr >= rr ? gr - rr : rr - gr;
    const dg = gg >= rg ? gg - rg : rg - gg;
    const db = gb >= rb ? gb - rb : rb - gb;
    const da = ga >= ra ? ga - ra : ra - ga;

    let pixMax = dr > dg ? dr : dg;
    if (db > pixMax) pixMax = db;
    if (da > pixMax) pixMax = da;
    if (pixMax > maxDelta) maxDelta = pixMax;

    sumAbsError += dr + dg + db + da;
    sumSqError += dr * dr + dg * dg + db * db + da * da;

    const mismatched = pixMax > channelTolerance;
    if (mismatched) {
      diffPixels++;
    }

    if (diffRgba) {
      if (mismatched) {
        diffRgba[p] = 255;
        diffRgba[p + 1] = 32;
        diffRgba[p + 2] = 168;
        diffRgba[p + 3] = 255;
      } else {
        const luma = Math.round((0.299 * rr + 0.587 * rg + 0.114 * rb) * 0.42);
        diffRgba[p] = luma;
        diffRgba[p + 1] = luma;
        diffRgba[p + 2] = luma;
        diffRgba[p + 3] = 255;
      }
    }
  }

  const totalChannels = totalPixels * 4;
  const diffRatio = diffPixels / totalPixels;
  const meanAbsError = sumAbsError / totalChannels;
  const mse = sumSqError / totalChannels;
  const psnrDb = mse === 0 ? Infinity : 20 * Math.log10(255 / Math.sqrt(mse));
  const pass = diffRatio <= maxDiffRatio;

  const result: ImageCompareResult = {
    pass,
    width,
    height,
    totalPixels,
    diffPixels,
    diffRatio,
    maxChannelDelta: maxDelta,
    meanAbsError,
    psnrDb,
  };
  if (diffRgba) {
    result.diffRgba = diffRgba;
  }
  return result;
}

/**
 * Format an array of named image comparisons as a clean Markdown / CLI ASCII table.
 */
export function formatCompareTable(results: readonly NamedImageCompareResult[]): string {
  const lines: string[] = [
    "| Name | Status | Diff % | Max dCh | PSNR | Size |",
    "| :--- | :---: | ---: | ---: | ---: | :---: |",
  ];

  for (const r of results) {
    const status = r.pass ? "PASS" : "FAIL";
    const diffPct = `${(r.diffRatio * 100).toFixed(3)}%`;
    const psnr = Number.isFinite(r.psnrDb) ? `${r.psnrDb.toFixed(2)} dB` : "Inf dB";
    const size = `${r.width}x${r.height}`;
    lines.push(`| ${r.name} | ${status} | ${diffPct} | ${r.maxChannelDelta} | ${psnr} | ${size} |`);
  }

  return lines.join("\n");
}
