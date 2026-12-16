# `@aastack/bench` (AASprite-Bench)

Deterministic pure-Node Stage-1 headless benchmark suite for AASpriteStacker covering micro-voxel craft, swept-CCD physics, Sprite Un-Stacking CoM accuracy, crowd flow-field navigation, bit-exact replay and rollback, and AI tool/scaffolder interfaces.

## Built-in Stage-1 Tasks

| Task ID | Category | What It Verifies |
| :--- | :--- | :--- |
| `microvoxel-sculpt-lint` | `craft` | Multi-layer `sliceGrid` miniature Japanese house compilation, schema validation, recessed windows, single-component 6-connectivity, voxel density, and semantic socket bounds. |
| `physics-ccd-stepup` | `physics` | Headless `GameApp` swept-CCD anti-tunneling against a thin wall, `moveAndSlide()` climbing a 0.45m stair terrace, and deterministic sorted trigger enter/stay/exit dispatch over 120 ticks. |
| `sprite-unstack-com` | `destruction` | 40-slice ground-pivoted tower unstacked into 16 single-asset slabs over 180 fixed ticks, floor settling, and sub-millimeter (`< 1e-3`) roof-slab CoM resting height alignment. |
| `crowd-flowfield-nav` | `navigation` | `24x24` `NavGrid` baked from static physics walls, smoothed A* and DDA LOS checks, O(1) `FlowField` guiding 128 instanced agents over 95 steps (`>= 95%` convergence), and serialized/restored `BehaviorTree` continuation. |
| `deterministic-replay-save` | `determinism` | Bit-exact dual-run `GameApp` checksum identity with `ReplayBuffer`, `SaveSystem` FNV-1a corruption backup recovery and v1-to-v3 migrations, binary replay round-trip, and 10-frame `TimeScrubber` rollback. |
| `scaffold-and-tool-dispatch` | `tooling` | Live `aastack_live_patch` / `aastack_live_query` / `aastack_live_undo` dispatch, OpenAI/Anthropic/Gemini tool schema cleanliness, and `create-aastack` template & scene-eject JSON/test scaffolding. |

## CLI Usage

```bash
# Run full suite and print a GitHub-flavored Markdown scorecard
aastack-bench --markdown

# Emit machine-readable JSON and write to disk
aastack-bench --json --out ./bench-report.json

# Run selected tasks only
aastack-bench --task physics-ccd-stepup --task sprite-unstack-com --markdown
```

Exit code is `0` when all selected tasks pass and `1` if any task fails.

## Programmatic API

```ts
import { formatBenchMarkdown, runBenchmarkSuite } from "@aastack/bench";

const report = await runBenchmarkSuite();
console.log(formatBenchMarkdown(report));
```
