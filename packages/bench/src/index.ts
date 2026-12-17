/**
 * @aastack/bench - AASprite-Bench Stage-1 pure-Node deterministic benchmark suite
 * for micro-voxel craft, physics, destruction, navigation, determinism, and AI tooling.
 */

export {
  BUILTIN_BENCH_TASKS,
  type BenchAssertion,
  type BenchCategory,
  type BenchTaskDef,
  type BenchTaskResult,
} from "./tasks.js";

export {
  formatBenchMarkdown,
  runBenchmarkSuite,
  type BenchReport,
  type BenchRunOptions,
  type BenchRuntimeInfo,
} from "./runner.js";

export {
  compareImages,
  formatCompareTable,
  type ImageCompareOptions,
  type ImageCompareResult,
  type NamedImageCompareResult,
} from "./compare.js";
