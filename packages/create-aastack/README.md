# `create-aastack`

Zero-dependency Vite + TypeScript project scaffolder and 1-click browser Eject generator for **AASpriteStacker** games.

## CLI Quick Start

Requires Node.js >= 20. Zero transitive runtime dependencies.

```bash
npm create aastack@latest my-voxel-game
cd my-voxel-game
npm install
npm run dev
```

### Templates

| Template | Highlights |
| --- | --- |
| `unstack-arcade` *(default)* | Isometric miniature-daylight arena with 1-draw-call Sprite Un-Stacking (`unstackEntity`) and GPU/physics `ForceField` downwash |
| `isometric-rpg` | 2:1 dimetric courtyard with `NavGrid` + `findPath` A* navigation, `moveAndSlide` terrace step-up, and trigger sensors |
| `flight-6dof` | Full 6-DOF quaternion jet flight over procedural island archipelago terrain (`TERRAIN_FS`) with wingtip contrail ribbons |
| `blank` | Minimal starter with a single voxel asset, pure zero-DOM `KernelPlugin`, and headless determinism test |

### CLI Options

```text
Usage:
  create-aastack <project-name> [options]

Options:
  -t, --template <name>     unstack-arcade | isometric-rpg | flight-6dof | blank
  -d, --dir <path>          Output directory (default: ./<project-name>)
      --engine-version <v>  Semver range for @aastack/* packages (default: ^0.2.0)
      --no-devtools         Omit @aastack/devtools dependency and F3 overlay hook
      --no-mcp              Omit .mcp.json coding-agent configuration
  -f, --force               Allow scaffolding into a non-empty directory
  -v, --version             Show CLI version
  -h, --help                Show help
```

## Programmatic & Browser 1-Click Eject API

All template and eject generators live in `create-aastack/templates` with zero DOM and zero Node filesystem imports, so they run directly in browser studios to produce downloadable ZIP/File maps.

```ts
import {
  generateProjectFiles,
  ejectSceneToProjectFiles,
} from "create-aastack/templates";

// 1. Generate a template in memory (browser or Node)
const files = generateProjectFiles({
  name: "tokyo-mech",
  template: "unstack-arcade",
  includeDevtools: true,
  includeMcpConfig: true,
});

// 2. 1-click Eject an existing SceneDocument into a standalone Vite + TS repo
const ejected = ejectSceneToProjectFiles({
  name: "my-studio-scene",
  scene: world.doc,
  assetsJson: blueprints,
});
```

On Node >= 20, the main entrypoint also exports path-traversal-safe filesystem writers:

```ts
import { scaffoldProjectToDir, ejectSceneToDir } from "create-aastack";

const res = await scaffoldProjectToDir("./my-rpg", {
  name: "my-rpg",
  template: "isometric-rpg",
});
console.log(res.dir, res.files);
```

## Generated Project Contents

Every scaffolded or ejected project includes:

- `package.json` (`dev`, `build`, `preview`, `typecheck`, `test` scripts)
- `tsconfig.json` (strict ES2022 + Bundler resolution)
- `vite.config.ts` (relative `base: "./"` for itch.io and static hosts)
- `index.html` (fullscreen WebGL2 + 2D HUD shell)
- `src/game.ts` (pure zero-DOM `KernelPlugin` and procedural voxel assets)
- `src/main.ts` (browser entrypoint with `createGameApp()` and optional `F3` `@aastack/devtools` in `import.meta.env.DEV`)
- `tests/headless-sim.test.mjs` (`node --test` deterministic simulation + `computeWorldChecksum()` suite)
- `.mcp.json` (pre-configured for `npx -y @aastack/mcp`)
- `README.md`
