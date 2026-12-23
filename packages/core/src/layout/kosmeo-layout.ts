/**
 * KosmeoLayout: the optional kosmeo engine behind the LayoutEngine
 * interface. Shipped ONLY through the opt-in `@g3-toolkit/core/kosmeo`
 * subpath (see kosmeo-presets.ts for why it must stay out of
 * `./layout`). `kosmeo` is an optional peer dependency, loaded by
 * dynamic `import()` of the per-engine entry the preset needs, so a
 * host pays for one engine (`kosmeo/force`, `kosmeo/energy` or
 * `kosmeo/layered`) and only when a layout first runs.
 *
 * Heavy layout stays external (doctrine): this module converts the UGM
 * to kosmeo's `(nodeCount, Uint32Array edges)` input and maps the
 * positions back; it does no layout of its own.
 */

import type { UGM } from "../ugm";
import type {
  LayoutEngine,
  LayoutEngine3D,
  LayoutOptions,
  LayoutOptions3D,
  LayoutResult,
  LayoutResult3D,
} from "./types";
import {
  KOSMEO_PINNABLE_PRESETS,
  KOSMEO_PINNABLE_PRESETS_3D,
  kosmeoEntryOf,
  kosmeoName2DOf,
  kosmeoName3D,
  type KosmeoEntry,
  type KosmeoLayout3DOptions,
  type KosmeoLayoutOptions,
  type KosmeoPreset,
  type KosmeoPreset3D,
} from "./kosmeo-presets";

/** The slice of a kosmeo engine entry the adapters use. Typed here
 *  rather than from kosmeo's own .d.ts so the published declarations
 *  never reference an optional peer a host may not have installed. */
export interface KosmeoEngineModule {
  default: () => Promise<void>;
  Options: new () => KosmeoEngineOptions;
  runLayout: (
    nodeCount: number,
    edges: Uint32Array,
    options: KosmeoEngineOptions,
    run?: { frames?: boolean },
  ) => Promise<{ positions: Float32Array; free?: () => void }>;
}

interface KosmeoEngineOptions {
  preset?: string | null;
  seed?: number | null;
  budget?: unknown;
  previous?: Float32Array | null;
  pinned?: Uint8Array | null;
  mainNode?: number | null;
  dimensions?: number | null;
  free?: () => void;
}

/** The error message when the optional peer is not installed. */
export const KOSMEO_MISSING_MESSAGE =
  'The kosmeo layout engine needs the optional peer dependency "kosmeo". Install it: pnpm add kosmeo (or npm install kosmeo).';

const loaded = new Map<KosmeoEntry, Promise<KosmeoEngineModule>>();

/**
 * Load and initialize the per-engine kosmeo entry that draws `preset`,
 * once per entry. Rejects with KOSMEO_MISSING_MESSAGE (cause attached)
 * when the package is absent. The three literal specifiers are what a
 * host bundler code-splits on.
 */
export function loadKosmeoEntry(
  preset: string,
  importer: (entry: KosmeoEntry) => Promise<unknown> = importEntry,
): Promise<KosmeoEngineModule> {
  let entry: KosmeoEntry;
  try {
    entry = kosmeoEntryOf(preset);
  } catch (e) {
    return Promise.reject(e);
  }
  // Only the real importer shares the once-per-entry cache.
  const shared = importer === importEntry;
  const cached = shared ? loaded.get(entry) : undefined;
  if (cached) return cached;
  const pending = importer(entry).then(
    async (raw) => {
      const mod = raw as KosmeoEngineModule;
      await mod.default();
      return mod;
    },
    (cause: unknown) => {
      if (shared) loaded.delete(entry);
      throw new Error(KOSMEO_MISSING_MESSAGE, { cause });
    },
  );
  if (shared) loaded.set(entry, pending);
  return pending;
}

/** The 2D presets kosmeo 0.4.0 lets start from a chosen node
 *  (`Options.mainNode`); it refuses the option on every other preset. */
const KOSMEO_MAIN_NODE_PRESETS: readonly KosmeoPreset[] = [
  "focus",
  "tree",
  "radial",
  "balloon",
  "circle",
];

function importEntry(entry: KosmeoEntry): Promise<unknown> {
  switch (entry) {
    case "force":
      return import("kosmeo/force");
    case "energy":
      return import("kosmeo/energy");
    case "layered":
      return import("kosmeo/layered");
  }
}

export class KosmeoLayout implements LayoutEngine {
  readonly name = "kosmeo";
  readonly id = "kosmeo";
  readonly preset: KosmeoPreset;
  private readonly seed: number | undefined;
  private readonly budget: number | "auto" | undefined;
  private readonly importer:
    | ((entry: KosmeoEntry) => Promise<unknown>)
    | undefined;
  private readonly mainNode: string | undefined;

  constructor(
    options: KosmeoLayoutOptions & {
      /** @internal test seam (the missing-package test); hosts never
       *  pass it. Defaults to the real dynamic import. */
      importer?: (entry: KosmeoEntry) => Promise<unknown>;
    } = {},
  ) {
    this.preset = options.preset ?? "classic";
    // Validate eagerly: an unknown preset is a programming error.
    kosmeoEntryOf(this.preset);
    this.seed = options.seed;
    this.budget = options.budget;
    this.importer = options.importer;
    if (
      options.mainNode !== undefined &&
      !KOSMEO_MAIN_NODE_PRESETS.includes(this.preset)
    ) {
      throw new Error(
        `kosmeo preset "${this.preset}" cannot start from a main node (only ${KOSMEO_MAIN_NODE_PRESETS.join(", ")} can)`,
      );
    }
    this.mainNode = options.mainNode;
  }

  async compute(ugm: UGM, options?: LayoutOptions): Promise<LayoutResult> {
    const ids = ugm.getNodeIds();
    const index = new Map<string, number>();
    ids.forEach((id, i) => index.set(id, i));

    // Pins on nodes outside the graph are ignored, as ForceLayout does.
    const pins = [...(options?.pinned ?? new Map())].filter(([id]) =>
      index.has(id),
    );
    if (pins.length > 0 && !KOSMEO_PINNABLE_PRESETS.includes(this.preset)) {
      throw new Error(
        `kosmeo preset "${this.preset}" cannot hold pinned nodes (only ${KOSMEO_PINNABLE_PRESETS.join(", ")} can); refusing rather than moving them`,
      );
    }

    const result: LayoutResult = new Map();
    if (ids.length === 0) return result;

    const flat: number[] = [];
    ugm.forEachEdge((_edgeId, _attrs, source, target) => {
      const s = index.get(source);
      const t = index.get(target);
      // Self-loops carry no layout information.
      if (s === undefined || t === undefined || s === t) return;
      flat.push(s, t);
    });

    const mod = await loadKosmeoEntry(this.preset, this.importer);
    const engineOptions = new mod.Options();
    try {
      engineOptions.preset = this.preset;
      if (this.seed !== undefined) engineOptions.seed = this.seed;
      if (this.budget !== undefined) engineOptions.budget = this.budget;
      // A main node outside the graph is ignored, as pins are.
      const main =
        this.mainNode !== undefined ? index.get(this.mainNode) : undefined;
      if (main !== undefined) engineOptions.mainNode = main;
      if (pins.length > 0) {
        const previous = new Float32Array(ids.length * 2).fill(NaN);
        const mask = new Uint8Array(ids.length);
        for (const [id, pos] of pins) {
          const i = index.get(id) as number;
          previous[2 * i] = pos.x;
          previous[2 * i + 1] = pos.y;
          mask[i] = 1;
        }
        engineOptions.previous = previous;
        engineOptions.pinned = mask;
      }
      const run = await mod.runLayout(
        ids.length,
        new Uint32Array(flat),
        engineOptions,
        { frames: false },
      );
      try {
        const p = run.positions;
        ids.forEach((id, i) => {
          result.set(id, { x: p[2 * i] ?? 0, y: p[2 * i + 1] ?? 0 });
        });
      } finally {
        run.free?.();
      }
    } finally {
      engineOptions.free?.();
    }
    // kosmeo holds pins at their Float32 value; report the caller's
    // exact numbers so the LayoutEngine contract (pins appear at their
    // pinned positions) holds to the bit.
    for (const [id, pos] of pins) result.set(id, { x: pos.x, y: pos.y });
    return result;
  }
}

/**
 * KosmeoLayout3D: the same optional kosmeo engine behind the 3D layout
 * contract (`LayoutEngine3D`). kosmeo draws 3D when given a 3D layout
 * name (`"cone"` for `"tree"`) and `dimensions: 3`, and returns three
 * floats per node. The preset is taken by its 2D or its 3D name and
 * stored as the 3D one; the engine entry loaded is the one that draws
 * the 2D preset of that layout (the same entry in 0.4.0). Pins hold as
 * in 2D: start positions in `previous` plus the `pinned` mask, on the
 * layouts that take a warm start in 3D (KOSMEO_PINNABLE_PRESETS_3D).
 */
export class KosmeoLayout3D implements LayoutEngine3D {
  readonly name = "kosmeo 3D";
  readonly id = "kosmeo-3d";
  readonly preset: KosmeoPreset3D;
  private readonly seed: number | undefined;
  private readonly budget: number | "auto" | undefined;
  private readonly importer:
    | ((entry: KosmeoEntry) => Promise<unknown>)
    | undefined;

  constructor(
    options: KosmeoLayout3DOptions & {
      /** @internal test seam, as on KosmeoLayout. */
      importer?: (entry: KosmeoEntry) => Promise<unknown>;
    } = {},
  ) {
    // Validates eagerly: an unknown name throws here.
    this.preset = kosmeoName3D(options.preset ?? "classic");
    this.seed = options.seed;
    this.budget = options.budget;
    this.importer = options.importer;
  }

  async compute(ugm: UGM, options?: LayoutOptions3D): Promise<LayoutResult3D> {
    const ids = ugm.getNodeIds();
    const index = new Map<string, number>();
    ids.forEach((id, i) => index.set(id, i));

    const pins = [...(options?.pinned ?? new Map())].filter(([id]) =>
      index.has(id),
    );
    if (pins.length > 0 && !KOSMEO_PINNABLE_PRESETS_3D.includes(this.preset)) {
      throw new Error(
        `kosmeo 3D layout "${this.preset}" cannot hold pinned nodes (only ${KOSMEO_PINNABLE_PRESETS_3D.join(", ")} can); refusing rather than moving them`,
      );
    }

    const result: LayoutResult3D = new Map();
    if (ids.length === 0) return result;

    const flat: number[] = [];
    ugm.forEachEdge((_edgeId, _attrs, source, target) => {
      const s = index.get(source);
      const t = index.get(target);
      if (s === undefined || t === undefined || s === t) return;
      flat.push(s, t);
    });

    const mod = await loadKosmeoEntry(
      kosmeoName2DOf(this.preset),
      this.importer,
    );
    const engineOptions = new mod.Options();
    try {
      engineOptions.preset = this.preset;
      engineOptions.dimensions = 3;
      if (this.seed !== undefined) engineOptions.seed = this.seed;
      if (this.budget !== undefined) engineOptions.budget = this.budget;
      if (pins.length > 0) {
        const previous = new Float32Array(ids.length * 3).fill(NaN);
        const mask = new Uint8Array(ids.length);
        for (const [id, pos] of pins) {
          const i = index.get(id) as number;
          previous[3 * i] = pos.x;
          previous[3 * i + 1] = pos.y;
          previous[3 * i + 2] = pos.z;
          mask[i] = 1;
        }
        engineOptions.previous = previous;
        engineOptions.pinned = mask;
      }
      const run = await mod.runLayout(
        ids.length,
        new Uint32Array(flat),
        engineOptions,
        { frames: false },
      );
      try {
        const p = run.positions;
        ids.forEach((id, i) => {
          result.set(id, {
            x: p[3 * i] ?? 0,
            y: p[3 * i + 1] ?? 0,
            z: p[3 * i + 2] ?? 0,
          });
        });
      } finally {
        run.free?.();
      }
    } finally {
      engineOptions.free?.();
    }
    // Report the caller's exact pin numbers (kosmeo holds them at Float32).
    for (const [id, pos] of pins) {
      result.set(id, { x: pos.x, y: pos.y, z: pos.z });
    }
    return result;
  }
}
