/**
 * Zero-dependency static site builder for aasprite.com (Cloudflare Workers Static Assets).
 * Builds site/dist/ in <100ms with:
 *   /                -> Flagship landing page + live interactive WebGL2 hero canvas
 *   /play/           -> Fullscreen SkyStack 6-DOF Flight Demo (desktop + mobile)
 *   /studio/         -> 4-View Look-Dev & A/B AA Studio (viewer.html)
 *   /docs/...        -> Static HTML docs rendered directly from repo docs/*.md (zero drift!)
 *   /llms-full.txt   -> Frontier AI SDK spec served straight from aasprite.com/llms-full.txt
 *   /404.html        -> Custom branded 404 page
 *   /_headers        -> Security & immutable cache headers for Workers Static Assets
 */

import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = resolve(ROOT, "site/dist");

rmSync(DIST, { recursive: true, force: true });
mkdirSync(resolve(DIST, "assets"), { recursive: true });
mkdirSync(resolve(DIST, "iso"), { recursive: true });
mkdirSync(resolve(DIST, "play"), { recursive: true });
mkdirSync(resolve(DIST, "geofield"), { recursive: true });
mkdirSync(resolve(DIST, "heli"), { recursive: true });
mkdirSync(resolve(DIST, "xmas"), { recursive: true });
mkdirSync(resolve(DIST, "unstack"), { recursive: true });
mkdirSync(resolve(DIST, "field"), { recursive: true });
mkdirSync(resolve(DIST, "normandy"), { recursive: true });
mkdirSync(resolve(DIST, "studio"), { recursive: true });
mkdirSync(resolve(DIST, "docs"), { recursive: true });

const ALIASES = {
  "@aastack/core/terrain": resolve(ROOT, "packages/core/dist/terrain-shader.js"),
  "@aastack/core/sim": resolve(ROOT, "packages/core/dist/sim.js"),
  "@aastack/core/spatial": resolve(ROOT, "packages/core/dist/spatial.js"),
  "@aastack/core/input": resolve(ROOT, "packages/core/dist/input.js"),
  "@aastack/core/audio": resolve(ROOT, "packages/core/dist/audio.js"),
  "@aastack/core/save": resolve(ROOT, "packages/core/dist/save.js"),
  "@aastack/core/viewport": resolve(ROOT, "packages/core/dist/viewport.js"),
  "@aastack/core/assets": resolve(ROOT, "packages/core/dist/assets.js"),
  "@aastack/core/ui": resolve(ROOT, "packages/core/dist/ui.js"),
  "@aastack/core": resolve(ROOT, "packages/core/dist/index.js"),
  "@aastack/kernel/sim": resolve(ROOT, "packages/kernel/dist/sim.js"),
  "@aastack/kernel/scene": resolve(ROOT, "packages/kernel/dist/scene.js"),
  "@aastack/kernel/anim": resolve(ROOT, "packages/kernel/dist/anim.js"),
  "@aastack/kernel/combat": resolve(ROOT, "packages/kernel/dist/combat.js"),
  "@aastack/kernel/pilot": resolve(ROOT, "packages/kernel/dist/pilot.js"),
  "@aastack/kernel/physics": resolve(ROOT, "packages/kernel/dist/physics.js"),
  "@aastack/kernel/nav": resolve(ROOT, "packages/kernel/dist/nav.js"),
  "@aastack/kernel": resolve(ROOT, "packages/kernel/dist/index.js"),
  "@aastack/geofield": resolve(ROOT, "packages/geofield/dist/index.js"),
  "@aastack/blueprint/canvas": resolve(ROOT, "packages/blueprint/dist/canvas.js"),
  "@aastack/blueprint/rig": resolve(ROOT, "packages/blueprint/dist/rig.js"),
  "@aastack/blueprint/preview": resolve(ROOT, "packages/blueprint/dist/preview.js"),
  "@aastack/blueprint": resolve(ROOT, "packages/blueprint/dist/index.js"),
  "@aastack/bridge/client": resolve(ROOT, "packages/bridge/dist/client.js"),
  "@aastack/bridge": resolve(ROOT, "packages/bridge/dist/index.js"),
};

// Unified persistent global navigation bar shared identically across /, /play/, /studio/, /docs/*, and /404.html
const GLOBAL_NAV_CSS = `<style id="aa-global-nav-css">
  .aa-gnav {
    position: sticky; top: 0; z-index: 90; width: 100%; height: 56px; flex: 0 0 56px;
    background: rgba(8, 13, 26, 0.94); backdrop-filter: blur(14px);
    border-bottom: 1px solid rgba(148, 178, 224, 0.22);
    font: 600 13.5px/1 ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #ffffff;
  }
  .aa-gnav * { box-sizing: border-box; }
  .aa-gnav-inner {
    max-width: 1220px; height: 100%; margin: 0 auto; padding: 0 18px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
  }
  .aa-gnav.fullbleed .aa-gnav-inner { max-width: none; padding: 0 14px; }
  .aa-gbrand {
    display: inline-flex; align-items: center; gap: 9px; text-decoration: none;
    color: #ffffff; font-weight: 800; font-size: 15px; letter-spacing: -0.02em; white-space: nowrap;
  }
  .aa-gbrand:hover { text-decoration: none; opacity: 0.95; }
  .aa-gmark {
    width: 26px; height: 26px; border-radius: 7px; flex: none;
    background: linear-gradient(135deg, #00d4ff, #2554ff);
    display: grid; place-items: center;
    box-shadow: 0 0 16px rgba(0, 212, 255, 0.45);
    font: 800 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace; color: #041022;
  }
  .aa-gchip {
    font: 700 10.5px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
    padding: 4px 7px; border-radius: 6px;
    background: rgba(0, 212, 255, 0.16); color: #5ce8ff;
    border: 1px solid rgba(0, 212, 255, 0.36);
  }
  .aa-glinks { display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; }
  .aa-glink {
    display: inline-flex; align-items: center; padding: 7px 10px; border-radius: 8px;
    color: #b6c8e2; text-decoration: none; font-weight: 600; font-size: 13px; white-space: nowrap;
    transition: color 120ms ease, background-color 120ms ease;
  }
  .aa-glink:hover { color: #ffffff; background: rgba(0, 212, 255, 0.14); text-decoration: none; }
  .aa-glink[aria-current="page"] {
    color: #5ce8ff; background: rgba(0, 212, 255, 0.18);
    box-shadow: 0 0 0 1px rgba(0, 212, 255, 0.34) inset;
  }
  .aa-ggh {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 8px;
    color: #ffffff; background: rgba(24, 39, 72, 0.85);
    border: 1px solid rgba(148, 178, 224, 0.30);
    text-decoration: none; font-weight: 700; font-size: 12.5px; white-space: nowrap; margin-left: 2px;
    transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
  }
  .aa-ggh:hover { color: #ffffff; background: rgba(0, 212, 255, 0.18); border-color: #00d4ff; text-decoration: none; }
  .aa-ggh svg { width: 15px; height: 15px; fill: currentColor; flex: none; }
  .aa-gstars { font: 700 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace; color: #ffd400; display: none; }
  .aa-gstars.loaded { display: inline; }
  .aa-gcta {
    display: inline-flex; align-items: center; padding: 7px 12px; border-radius: 8px;
    background: linear-gradient(135deg, #0095ff, #2554ff); color: #ffffff !important;
    border: 1px solid rgba(92, 232, 255, 0.65); font-weight: 700; font-size: 12.5px;
    text-decoration: none; white-space: nowrap; margin-left: 4px;
    box-shadow: 0 4px 16px rgba(0, 149, 255, 0.35);
  }
  .aa-gcta:hover { background: linear-gradient(135deg, #00b8ff, #386bff); text-decoration: none; }
  @media (max-width: 720px) {
    .aa-ghide-sm { display: none !important; }
    .aa-glink { padding: 6px 8px; font-size: 12.5px; }
    .aa-ggh { padding: 6px 7px; }
    .aa-gbrand span.aa-gtitle { font-size: 14px; }
  }
  @media (max-width: 440px) {
    .aa-gbrand span.aa-gtitle { display: none; }
    .aa-gnav-inner { padding: 0 8px; gap: 4px; }
    .aa-glinks { gap: 2px; }
    .aa-glink { padding: 5px 5.5px; font-size: 11px; }
    .aa-ggh { padding: 5px 6px; margin-left: 1px; }
  }
</style>`;

const GH_ICON_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>`;

const GH_STARS_SCRIPT = `<script>(function(){var els=document.querySelectorAll("[data-aa-stars]");if(!els.length)return;var k="aa_gh_stars_v1",now=Date.now();function show(n){if(!(n>0))return;var t="★ "+n;els.forEach(function(e){e.textContent=t;e.classList.add("loaded");});}try{var c=JSON.parse(sessionStorage.getItem(k)||"null");if(c&&now-c.t<18e5){show(c.n);return;}}catch(e){}fetch("https://api.github.com/repos/dmsimon1/AASpriteStacker").then(function(r){return r.ok?r.json():null;}).then(function(d){if(d&&typeof d.stargazers_count==="number"){try{sessionStorage.setItem(k,JSON.stringify({n:d.stargazers_count,t:now}));}catch(e){}show(d.stargazers_count);}}).catch(function(){});})();</script>`;

function renderGlobalNav(active, fullbleed = false) {
  const cur = (k) => (active === k ? ` aria-current="page"` : "");
  return `<nav class="aa-gnav${fullbleed ? " fullbleed" : ""}" aria-label="Site navigation">
  <div class="aa-gnav-inner">
    <a class="aa-gbrand" href="/">
      <span class="aa-gmark">AA</span>
      <span class="aa-gtitle">AASpriteStacker</span>
    </a>
    <div class="aa-glinks">
      <a class="aa-glink aa-ghide-sm" href="/"${cur("home")}>Home</a>
      <a class="aa-glink" href="/unstack/"${cur("unstack")}>Un-Stack</a>
      <a class="aa-glink" href="/field/"${cur("field")}>The Field</a>
      <a class="aa-glink" href="/primer/"${cur("primer")}>Primer</a>
      <a class="aa-glink" href="/geofield/"${cur("geofield")}>GeoField</a>
      <a class="aa-glink aa-ghide-sm" href="/iso/"${cur("iso")}>2.5D Iso</a>
      <a class="aa-glink" href="/play/"${cur("play")}>6-DOF</a>
      <a class="aa-glink aa-ghide-sm" href="/heli/"${cur("heli")}>Airwolf</a>
      <a class="aa-glink aa-ghide-sm" href="/xmas/"${cur("xmas")}>Xmas</a>
      <a class="aa-glink aa-ghide-sm" href="/normandy/"${cur("normandy")}>Normandy</a>
      <a class="aa-glink" href="/studio/"${cur("studio")}>Studio</a>
      <a class="aa-glink" href="/docs/"${cur("docs")}>Docs</a>
      <a class="aa-ggh" href="https://github.com/dmsimon1/AASpriteStacker" target="_blank" rel="noopener" aria-label="AASpriteStacker open-source repository on GitHub">${GH_ICON_SVG}<span class="aa-ghide-sm">GitHub</span><span class="aa-gstars aa-ghide-sm" data-aa-stars></span></a>
    </div>
  </div>
</nav>${GH_STARS_SCRIPT}`;
}

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#00d4ff"/><stop offset="100%" stop-color="#2554ff"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#041022" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-weight="800" font-size="28">AA</text></svg>`;
const FAVICON_LINK = `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`;
writeFileSync(resolve(DIST, "favicon.svg"), FAVICON_SVG, "utf-8");

function escAttr(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderSocialMeta({ title, description, url, image, width = 1200, height = 630, alt, type = "website" }) {
  const t = escAttr(title);
  const d = escAttr(description);
  const u = escAttr(url);
  const img = escAttr(image);
  const a = escAttr(alt || title);
  return `  <meta name="description" content="${d}" />
  <meta property="og:title" content="${t}" />
  <meta property="og:description" content="${d}" />
  <meta property="og:type" content="${escAttr(type)}" />
  <meta property="og:url" content="${u}" />
  <meta property="og:image" content="${img}" />
  <meta property="og:image:width" content="${width}" />
  <meta property="og:image:height" content="${height}" />
  <meta property="og:image:alt" content="${a}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${t}" />
  <meta name="twitter:description" content="${d}" />
  <meta name="twitter:image" content="${img}" />
  <meta name="twitter:image:alt" content="${a}" />`;
}

// 1. Build landing page + visual primer with unified global nav, copy stylesheet, verified screenshots, and llms-full.txt
let homeHtml = readFileSync(resolve(ROOT, "site/index.html"), "utf-8");
homeHtml = homeHtml.replace("</head>", `${FAVICON_LINK}\n${GLOBAL_NAV_CSS}\n</head>`).replace("<!--AA_GLOBAL_NAV-->", renderGlobalNav("home"));
writeFileSync(resolve(DIST, "index.html"), homeHtml, "utf-8");

mkdirSync(resolve(DIST, "primer"), { recursive: true });
let primerHtml = readFileSync(resolve(ROOT, "site/primer.html"), "utf-8");
primerHtml = primerHtml.replace("</head>", `${FAVICON_LINK}\n${GLOBAL_NAV_CSS}\n</head>`).replace("<!--AA_GLOBAL_NAV-->", renderGlobalNav("primer"));
writeFileSync(resolve(DIST, "primer/index.html"), primerHtml, "utf-8");
cpSync(resolve(ROOT, "site/src/styles.css"), resolve(DIST, "assets/styles.css"));
cpSync(resolve(ROOT, "docs/assets"), resolve(DIST, "assets"), { recursive: true });
cpSync(resolve(ROOT, "shaders"), resolve(DIST, "shaders"), { recursive: true });
cpSync(resolve(ROOT, "llms-full.txt"), resolve(DIST, "llms-full.txt"));
cpSync(resolve(ROOT, "llms-full.txt"), resolve(DIST, "llms.txt"));

// 2. Bundle live interactive hero showcase
await build({
  entryPoints: [resolve(ROOT, "site/src/hero-demo.ts")],
  outfile: resolve(DIST, "assets/hero-demo.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  alias: ALIASES,
});

// 2b. Bundle interactive 2.5D Isometric & Oblique Transparent Overlay sandbox into /iso/!
let isoHtml = readFileSync(resolve(ROOT, "examples/minimal-2d/index.html"), "utf-8");
const isoLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { display: flex !important; flex-direction: column; align-items: center; min-height: 100dvh; }
  .demo-wrap { margin: auto 0; }
</style>`;
const isoMeta = renderSocialMeta({
  title: "2.5D Isometric & Oblique Sprite-Stacking Sandbox | AASpriteStacker",
  description: "Interactive WebGL2 2.5D isometric, dimetric, oblique, and 3/4 top-down transparent overlay sandbox with 64x hardware instancing.",
  url: "https://aasprite.com/iso/",
  image: "https://aasprite.com/assets/og-card.png",
  width: 1200,
  height: 630,
  alt: "AASpriteStacker anti-aliased isometric sprite stacking comparison",
});
isoHtml = isoHtml
  .replace("</title>", `</title>\n${isoMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${isoLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("iso")}`);
writeFileSync(resolve(DIST, "iso/index.html"), isoHtml, "utf-8");

await build({
  entryPoints: [resolve(ROOT, "examples/minimal-2d/src/main.ts")],
  outfile: resolve(DIST, "iso/bundle.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  alias: ALIASES,
});

// 3. Bundle fullscreen playable SkyStack 6-DOF Flight Demo into /play/ with persistent global nav!
let playHtml = readFileSync(resolve(ROOT, "examples/flight-6dof/index.html"), "utf-8");
const playLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  #stage { flex: 1 1 auto; height: auto !important; min-height: 0; }
</style>`;
const playMeta = renderSocialMeta({
  title: "SkyStack 6-DOF Flight Demo | AASpriteStacker",
  description: "Playable WebGL2 6-DOF anti-aliased sprite-stacking flight demo with Chase, Overhead, and Cockpit views plus live Eco 2x / Bal 4x / Ultra 8x quality toggles.",
  url: "https://aasprite.com/play/",
  image: "https://aasprite.com/assets/skystack-chase-8bit.png",
  width: 1024,
  height: 640,
  alt: "SkyStack 6-DOF anti-aliased sprite-stacking fighter jet flying over islands",
});
playHtml = playHtml
  .replace("</title>", `</title>\n${playMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${playLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("play", true)}`);
writeFileSync(resolve(DIST, "play/index.html"), playHtml, "utf-8");

await build({
  entryPoints: { bundle: resolve(ROOT, "examples/flight-6dof/src/main.ts") },
  outdir: resolve(DIST, "play"),
  bundle: true,
  splitting: true,
  chunkNames: "dev-bridge-[name]-[hash]",
  format: "esm",
  target: "es2022",
  minify: true,
  alias: ALIASES,
});

// 3a0. Bundle AA-GeoField Continuous R16F SDF + Periodic Wrapped UV Showcase into /geofield/
let geoHtml = readFileSync(resolve(ROOT, "examples/geofield-showcase/index.html"), "utf-8");
const geoLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  body.nohud .aa-gnav { display: none !important; }
  canvas { flex: 1 1 auto; width: 100%; height: auto !important; min-height: 0; }
  #panel, #controls { top: 68px; }
  #splitBar { top: 56px; }
</style>`;
const geoMeta = renderSocialMeta({
  title: "AA-GeoField Continuous SDF & Wrapped Surface UVs | AASpriteStacker",
  description: "Interactive AA-GeoField showcase: unquantized R16F continuous SDFs, seam-free periodic wrapped surface UVs, amortized 1x shading, live 3D point and spot lights, A/B split vs blocky voxels, and 1-draw-call Exploded 46-Slice inspection.",
  url: "https://aasprite.com/geofield/",
  image: "https://aasprite.com/assets/og-geofield.jpg",
  width: 1200,
  height: 630,
  alt: "Sunken Bioluminescent Roman Rotunda and Brass Bathysphere rendered with AA-GeoField continuous R16F SDF and wrapped surface UVs",
});
geoHtml = geoHtml
  .replace("</title>", `</title>\n${geoMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${geoLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("geofield", true)}`);
writeFileSync(resolve(DIST, "geofield/index.html"), geoHtml, "utf-8");

await build({
  entryPoints: [resolve(ROOT, "examples/geofield-showcase/src/main.ts")],
  outfile: resolve(DIST, "geofield/bundle.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  alias: ALIASES,
});

// 3a. Bundle playable Airwolf Midnight Pixel City (28-slice 6-DOF helicopter + volumetric searchlight) into /heli/
let heliHtml = readFileSync(resolve(ROOT, "examples/airwolf-city/index.html"), "utf-8");
const heliLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  body.nohud .aa-gnav { display: none !important; }
  canvas { flex: 1 1 auto; width: 100%; height: auto !important; min-height: 0; }
  #panel, #controls { top: 68px; }
  #splitBar { top: 56px; }
</style>`;
const heliMeta = renderSocialMeta({
  title: "Airwolf Midnight Pixel City (28-Slice 6-DOF AA) | AASpriteStacker",
  description: "Playable 28-layer sprite-stacked Airwolf helicopter flying over a midnight pixel city and coastal lighthouse with 6-DOF physics, Mach turbo boost, volumetric nose searchlight, and 1-draw-call Exploded 28-Slice assembly.",
  url: "https://aasprite.com/heli/",
  image: "https://aasprite.com/assets/og-heli.jpg",
  width: 1200,
  height: 630,
  alt: "Airwolf 28-slice anti-aliased helicopter sweeping a volumetric searchlight across a midnight pixel city and coastal lighthouse",
});
heliHtml = heliHtml
  .replace("</title>", `</title>\n${heliMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${heliLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("heli", true)}`);
writeFileSync(resolve(DIST, "heli/index.html"), heliHtml, "utf-8");

await build({
  entryPoints: [resolve(ROOT, "examples/airwolf-city/src/main.ts")],
  outfile: resolve(DIST, "heli/bundle.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  alias: ALIASES,
});

// 3a2. Bundle Main Street Christmas x Airwolf (HD-2D Micro-Voxel Winter Village Patrol) into /xmas/
let xmasHtml = readFileSync(resolve(ROOT, "examples/xmas-mainstreet/index.html"), "utf-8");
const xmasLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  body.nohud .aa-gnav { display: none !important; }
  canvas { flex: 1 1 auto; width: 100%; height: auto !important; min-height: 0; }
  #panel, #controls { top: 68px; }
  #splitBar { top: 56px; }
</style>`;
const xmasMeta = renderSocialMeta({
  title: "Main Street Christmas x Airwolf (HD-2D Winter Village) | AASpriteStacker",
  description: "Playable HD-2D micro-voxel winter village diorama with 56-slice articulated Airwolf helicopter patrol, sweeping volumetric searchlight, 132-slice Clocktower, 116-slice Christmas Tree, Frozen Ice Rink, Heritage Trolley, and 6-DOF Santa Sleigh.",
  url: "https://aasprite.com/xmas/",
  image: "https://aasprite.com/assets/og-xmas.jpg",
  width: 1200,
  height: 630,
  alt: "Main Street Christmas HD-2D winter village diorama with Airwolf sweeping a golden volumetric searchlight over snowy Victorian shops, Heritage Trolley, Giant Christmas Tree, and Frozen Ice Rink",
});
xmasHtml = xmasHtml
  .replace("</title>", `</title>\n${xmasMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${xmasLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("xmas", true)}`);
writeFileSync(resolve(DIST, "xmas/index.html"), xmasHtml, "utf-8");

await build({
  entryPoints: [resolve(ROOT, "examples/xmas-mainstreet/src/main.ts")],
  outfile: resolve(DIST, "xmas/bundle.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  alias: ALIASES,
});

// 3a3. Bundle playable Tokyo Un-Stacking Micro-Voxel City Showcase into /unstack/
let unstackHtml = readFileSync(resolve(ROOT, "examples/unstack-city/index.html"), "utf-8");
const unstackLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  body.nohud .aa-gnav { display: none !important; }
  canvas { flex: 1 1 auto; width: 100%; height: auto !important; min-height: 0; }
  #hintPill, #toolbar { top: 68px !important; }
</style>`;
const unstackMeta = renderSocialMeta({
  title: "Tokyo Un-Stacking: Micro-Voxel Japanese City | AASpriteStacker",
  description: "Playable v0.3.0 micro-voxel Japanese city showcase powered by @aastack/core and @aastack/kernel with 1-draw-call Center-of-Mass thin-sheet sprite un-stacking, OBB collision recoil, reactive traffic, and GPU rotor downwash.",
  url: "https://aasprite.com/unstack/",
  image: "https://aasprite.com/assets/og-unstack.jpg",
  width: 1200,
  height: 630,
  alt: "Tokyo Un-Stacking micro-voxel Japanese city diorama rendered with AASpriteStacker miniature-daylight style",
});
unstackHtml = unstackHtml
  .replace("</title>", `</title>\n${unstackMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${unstackLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("unstack", true)}`);
writeFileSync(resolve(DIST, "unstack/index.html"), unstackHtml, "utf-8");

await build({
  entryPoints: [resolve(ROOT, "examples/unstack-city/src/main.ts")],
  outfile: resolve(DIST, "unstack/bundle.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  alias: ALIASES,
});

// 3a4. Bundle playable The Field (34k GPU Foliage + PCF Shadows + 255 Tiled Lights) into /field/
cpSync(resolve(ROOT, "examples/the-field/LICENSE-baylel.txt"), resolve(DIST, "field/LICENSE-baylel.txt"));
let fieldHtml = readFileSync(resolve(ROOT, "examples/the-field/index.html"), "utf-8");
const fieldLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  body.nohud .aa-gnav { display: none !important; }
  canvas#c { flex: 1 1 auto; width: 100%; height: auto !important; min-height: 0; }
  #toolbar, #hudVitals { top: 68px !important; }
  #splitBar { top: 56px; }
  #splitTags { top: 116px; }
  #titleOverlay, #gameOverOverlay { top: 56px; }
  body.nohud #splitBar, body.nohud #titleOverlay, body.nohud #gameOverOverlay { top: 0; }
  body.nohud #splitTags { top: 60px; }
</style>`;
const fieldMeta = renderSocialMeta({
  title: "The Field | AASpriteStacker WebGL2 Showcase",
  description: "Playable WebGL2 samurai combat diorama in a twilight susuki reed meadow with 34,000+ GPU foliage tufts, Pass 0.5 PCF shadows, 255 tiled lights, 8x RGSS anti-aliasing, and procedural gust-synced audio.",
  url: "https://aasprite.com/field/",
  image: "https://aasprite.com/assets/og-field.jpg",
  width: 1200,
  height: 630,
  alt: "The Field twilight susuki reed meadow samurai showcase rendered with AASpriteStacker WebGL2",
});
fieldHtml = fieldHtml
  .replace("</title>", `</title>\n${fieldMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${fieldLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("field", true)}`);
writeFileSync(resolve(DIST, "field/index.html"), fieldHtml, "utf-8");

await build({
  entryPoints: [resolve(ROOT, "examples/the-field/src/main.ts")],
  outfile: resolve(DIST, "field/bundle.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  alias: ALIASES,
});

// 3b. Copy Normandy 1944 Deferred AA + 6-DOF Showcase (MIT attribution to @loktar00) into /normandy/
cpSync(resolve(ROOT, "examples/normandy-aa/js"), resolve(DIST, "normandy/js"), { recursive: true });
cpSync(resolve(ROOT, "examples/normandy-aa/LICENSE-loktar00.txt"), resolve(DIST, "normandy/LICENSE-loktar00.txt"));
let normandyHtml = readFileSync(resolve(ROOT, "examples/normandy-aa/index.html"), "utf-8");
const normandyLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { display: flex; flex-direction: column; height: 100dvh; overflow: hidden; }
  canvas { flex: 1 1 auto; width: 100%; height: auto !important; min-height: 0; }
  #panel, #controls { top: 68px; }
  #badge { top: 72px; }
  #splitBar { top: 56px; }
</style>`;
const normandyMeta = renderSocialMeta({
  title: "Normandy 1944 Deferred AA + 6-DOF | AASpriteStacker",
  description: "Single-OBB 3D volume DDA, 4x RGSS sub-pixel anti-aliasing, exact overdraw telemetry, and a banking 6-DOF Spitfire running inside @loktar00's Normandy 1944 village (MIT).",
  url: "https://aasprite.com/normandy/",
  image: "https://aasprite.com/assets/og-normandy.jpg",
  width: 1200,
  height: 630,
  alt: "Normandy 1944 voxel village rendered in WebGL2 with single-OBB 3D volume DDA and 4x RGSS anti-aliasing",
});
normandyHtml = normandyHtml
  .replace("</title>", `</title>\n${normandyMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${normandyLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("normandy", true)}`);
writeFileSync(resolve(DIST, "normandy/index.html"), normandyHtml, "utf-8");

// 4. Copy 4-View Look-Dev & A/B AA Studio into /studio/ with persistent global nav!
let studioHtml = readFileSync(resolve(ROOT, "skills/aa-sprite-stacking/scripts/viewer.html"), "utf-8");
const studioLayoutPatch = `${GLOBAL_NAV_CSS}
<style>
  body { grid-template-rows: auto auto 1fr auto !important; }
</style>`;
const studioMeta = renderSocialMeta({
  title: "4-View A/B Anti-Aliasing Studio | AASpriteStacker",
  description: "Drop in MagicaVoxel .vox models or slice strips, inspect edges under a 4x pixel loupe, and export 16-direction anti-aliased sprite sheets.",
  url: "https://aasprite.com/studio/",
  image: "https://aasprite.com/assets/studio-preview.png",
  width: 1024,
  height: 566,
  alt: "AASpriteStacker 4-View A/B Studio inspecting anti-aliased sprite stacks with a 4x pixel loupe",
});
studioHtml = studioHtml
  .replace("</title>", `</title>\n${studioMeta}`)
  .replace("</head>", `${FAVICON_LINK}\n${studioLayoutPatch}\n</head>`)
  .replace("<body>", `<body>\n${renderGlobalNav("studio", true)}`);
writeFileSync(resolve(DIST, "studio/index.html"), studioHtml, "utf-8");

// 5. Render repo docs/*.md cleanly into /docs/* static pages (zero external markdown deps!)
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderInline(text) {
  let out = escapeHtml(text);
  // Images
  out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt, src) => {
    const fixed = src.replace(/^(?:\.\.\/)?(?:docs\/)?assets\//, "/assets/");
    return `<img src="${fixed}" alt="${alt}" loading="lazy" />`;
  });
  // Links (rewrite internal .md links cleanly to /docs/<slug>/ and repo paths cleanly)
  const GH_BLOB = "https://github.com/dmsimon1/AASpriteStacker/blob/main";
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
    let target = href;
    if (target.endsWith("llms-full.txt")) target = "/llms-full.txt";
    else if (/^\.\.\/shaders\//.test(target)) {
      target = target.replace(/^\.\./, "");
    } else if (/^\.\.\/(examples|skills|packages)\//.test(target)) {
      return `<a href="${GH_BLOB}/${target.replace(/^\.\.\//, "")}" target="_blank" rel="noopener">${label}</a>`;
    } else if (/^(?:\.\/)?(getting-started|architecture|geofield-architecture|api-reference|flight-demo|ai-integration)\.md/.test(target)) {
      const slug = target.replace(/^(?:\.\/)?/, "").replace(/\.md.*$/, "");
      target = `/docs/${slug}/`;
    } else if (/^https?:\/\//.test(target)) {
      return `<a href="${target}" target="_blank" rel="noopener">${label}</a>`;
    }
    return `<a href="${target}">${label}</a>`;
  });
  // Inline code, bold, italic
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return out;
}

function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inCode = false;
  let codeLang = "";
  let codeBuf = [];
  let inList = false;
  let listTag = "ul";
  let tableRows = [];

  const flushList = () => {
    if (inList) { out.push(`</${listTag}>`); inList = false; }
  };
  const flushTable = () => {
    if (tableRows.length === 0) return;
    const rows = tableRows.filter((r) => !/^\|\s*[-:|\s]+\|$/.test(r.trim()));
    if (rows.length > 0) {
      out.push("<table>");
      rows.forEach((row, idx) => {
        const cells = row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        const tag = idx === 0 ? "th" : "td";
        if (idx === 0) out.push("<thead>");
        if (idx === 1) out.push("<tbody>");
        out.push(`<tr>${cells.map((c) => `<${tag}>${renderInline(c)}</${tag}>`).join("")}</tr>`);
        if (idx === 0) out.push("</thead>");
      });
      if (rows.length > 1) out.push("</tbody>");
      out.push("</table>");
    }
    tableRows = [];
  };

  for (const line of lines) {
    if (line.startsWith("```")) {
      flushList();
      flushTable();
      if (!inCode) {
        inCode = true;
        codeLang = line.slice(3).trim();
        codeBuf = [];
      } else {
        out.push(`<pre><code class="lang-${escapeHtml(codeLang)}">${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flushList();
      tableRows.push(line);
      continue;
    }
    flushTable();

    if (/^\s*---\s*$/.test(line)) {
      flushList();
      out.push("<hr />");
      continue;
    }
    const hMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (hMatch) {
      flushList();
      const lvl = hMatch[1].length;
      out.push(`<h${lvl}>${renderInline(hMatch[2])}</h${lvl}>`);
      continue;
    }
    if (line.startsWith("> ")) {
      flushList();
      out.push(`<blockquote><p>${renderInline(line.slice(2))}</p></blockquote>`);
      continue;
    }
    const ulMatch = /^\s*[-*]\s+(.+)$/.exec(line);
    const olMatch = /^\s*\d+\.\s+(.+)$/.exec(line);
    if (ulMatch || olMatch) {
      const nextTag = olMatch ? "ol" : "ul";
      if (!inList || listTag !== nextTag) {
        flushList();
        listTag = nextTag;
        out.push(`<${listTag}>`);
        inList = true;
      }
      out.push(`<li>${renderInline((ulMatch ?? olMatch)[1])}</li>`);
      continue;
    }
    if (line.trim() === "") {
      flushList();
      continue;
    }
    flushList();
    out.push(`<p>${renderInline(line)}</p>`);
  }
  flushList();
  flushTable();
  return out.join("\n");
}

const DOC_PAGES = [
  { slug: "", title: "Getting Started", src: "docs/getting-started.md" },
  { slug: "getting-started", title: "Getting Started", src: "docs/getting-started.md" },
  { slug: "architecture", title: "Architecture & AA Math", src: "docs/architecture.md" },
  { slug: "geofield-architecture", title: "AA-GeoField SDF Architecture", src: "docs/geofield-architecture.md" },
  { slug: "api-reference", title: "API Reference", src: "docs/api-reference.md" },
  { slug: "flight-demo", title: "SkyStack 6-DOF Demo", src: "docs/flight-demo.md" },
  { slug: "ai-integration", title: "AI & Live MCP Bridge", src: "docs/ai-integration.md" },
];

const NAV_DOCS = DOC_PAGES.filter((p) => p.slug !== "");

for (const page of DOC_PAGES) {
  const md = readFileSync(resolve(ROOT, page.src), "utf-8");
  const bodyHtml = markdownToHtml(md);
  const activeSlug = page.slug || "getting-started";
  const sidebarHtml = NAV_DOCS.map(
    (n) => `<li><a href="/docs/${n.slug}/" class="${n.slug === activeSlug ? "active" : ""}">${n.title}</a></li>`,
  ).join("");

  const docUrl = page.slug ? `https://aasprite.com/docs/${page.slug}/` : "https://aasprite.com/docs/";
  const docMeta = renderSocialMeta({
    title: `${page.title} | AASpriteStacker Docs`,
    description: `Documentation for AASpriteStacker v0.4.0 (${page.title}): zero-dependency WebGL2 anti-aliased sprite-stacking game engine, 34K GPU foliage, combat & physics kernel, frontier AI codecs, and live MCP App.`,
    url: docUrl,
    image: "https://aasprite.com/assets/og-card.png",
    width: 1200,
    height: 630,
    alt: "AASpriteStacker anti-aliased sprite-stacking engine documentation",
    type: "article",
  });

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="color-scheme" content="dark" />
  <title>${escapeHtml(page.title)} | AASpriteStacker Docs</title>
${docMeta}
  ${FAVICON_LINK}
  <link rel="stylesheet" href="/assets/styles.css" />
  ${GLOBAL_NAV_CSS}
</head>
<body>
  ${renderGlobalNav("docs")}
  <div class="container docs-layout">
    <aside class="docs-sidebar" aria-label="Documentation Navigation">
      <h4>Documentation</h4>
      <ul class="docs-nav">
        <li><a href="/primer/">Sprite Stacking Primer</a></li>
        ${sidebarHtml}
        <li><a href="/llms-full.txt">llms-full.txt (Agent Spec)</a></li>
      </ul>
    </aside>
    <article class="prose">${bodyHtml}</article>
  </div>
  <footer class="site-footer">
    <div class="container footer-inner">
      <div><strong>AASpriteStacker</strong> · MIT License · <a href="/">aasprite.com</a></div>
      <div class="footer-links">
        <a href="/field/">The Field</a>
        <a href="/unstack/">Tokyo Un-Stacking</a>
        <a href="/geofield/">AA-GeoField</a>
        <a href="/play/">Play Demo</a>
        <a href="/heli/">Airwolf City</a>
        <a href="/normandy/">Normandy AA</a>
        <a href="/studio/">4-View Studio</a>
        <a href="/llms-full.txt">llms-full.txt</a>
      </div>
    </div>
  </footer>
</body>
</html>`;

  const outDir = page.slug ? resolve(DIST, "docs", page.slug) : resolve(DIST, "docs");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, "index.html"), html, "utf-8");
}

// 6. Custom 404 page & Cloudflare Workers Static Assets _headers
writeFileSync(
  resolve(DIST, "404.html"),
  `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>404 | AASpriteStacker</title>
  <link rel="stylesheet" href="/assets/styles.css" />
  ${GLOBAL_NAV_CSS}
</head>
<body style="min-height:100dvh;display:flex;flex-direction:column">
  ${renderGlobalNav("")}
  <main style="flex:1;display:grid;place-items:center;padding:24px;text-align:center">
    <div class="card" style="max-width:440px">
      <span class="card-tag orange">404 · Out of Bounds</span>
      <h1 style="margin:8px 0">Slice Not Found</h1>
      <p style="margin-bottom:20px">That route doesn't exist in this volume. Jump back to the homepage or launch the 6-DOF demo.</p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <a class="btn btn-primary" href="/">← aasprite.com</a>
        <a class="btn" href="/unstack/">Tokyo Un-Stacking</a>
        <a class="btn" href="/play/">6-DOF Demo</a>
      </div>
    </div>
  </main>
</body>
</html>`,
  "utf-8",
);

writeFileSync(
  resolve(DIST, "_headers"),
  `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN

/play/dev-bridge-*
  Cache-Control: public, max-age=31536000, immutable
`,
  "utf-8",
);

console.log("Built aasprite.com static site into site/dist/");
