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
import type { LayoutEngine, LayoutOptions, LayoutResult } from "./types";
import {
  KOSMEO_PINNABLE_PRESETS,
  kosmeoEntryOf,
  type KosmeoEntry,
  type KosmeoLayoutOptions,
  type KosmeoPreset,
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
