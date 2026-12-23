/**
 * kosmeo preset table: the 2D presets of the optional `kosmeo` layout
 * engine and the per-engine package entry that draws each one.
 *
 * This module imports nothing from `kosmeo`, so it is safe in the
 * `./layout` entry (which the root barrel re-exports). The adapter
 * that DOES import kosmeo lives behind the opt-in `@g3-toolkit/core/kosmeo`
 * subpath: a literal `import("kosmeo/...")` reachable from a main entry
 * fails the build of every host that did not install the optional peer
 * (Vite/rolldown refuse an unresolvable specifier even inside try/catch).
 *
 * The table mirrors kosmeo 0.4.0's own `kosmeo/entries`; a test checks
 * the mirror against the installed package so a kosmeo upgrade that
 * moves a preset fails loudly instead of loading the wrong entry.
 */

/** The 2D presets of kosmeo 0.4.0, as `Options.preset` takes them. */
export const KOSMEO_PRESETS = [
  "classic",
  "multilevel",
  "kosmeo",
  "stress",
  "springs",
  "focus",
  "grouped",
  "layered",
  "tree",
  "radial",
  "balloon",
  "circle",
] as const;

/** One of the 2D kosmeo presets. */
export type KosmeoPreset = (typeof KOSMEO_PRESETS)[number];

/** The per-engine package entry (`kosmeo/<entry>`) that draws a preset. */
export type KosmeoEntry = "force" | "energy" | "layered";

const ENTRY_OF: Record<KosmeoPreset, KosmeoEntry> = {
  classic: "force",
  multilevel: "force",
  kosmeo: "energy",
  stress: "energy",
  springs: "energy",
  focus: "energy",
  grouped: "energy",
  layered: "layered",
  tree: "layered",
  radial: "layered",
  balloon: "layered",
  circle: "layered",
};

/**
 * Presets that can hold a pinned node. kosmeo pins through a warm start
 * (`Options.previous` plus the `pinned` mask), and in 0.4.0 only
 * `classic` accepts a warm start; every other preset throws
 * `Unsupported`. The adapter refuses pins on the others rather than
 * moving a node the caller fixed.
 */
export const KOSMEO_PINNABLE_PRESETS: readonly KosmeoPreset[] = ["classic"];

/** Whether `name` is a 2D kosmeo preset. */
export function isKosmeoPreset(name: string): name is KosmeoPreset {
  return Object.hasOwn(ENTRY_OF, name);
}

/** The package entry that draws `preset`. Throws for an unknown name. */
export function kosmeoEntryOf(preset: string): KosmeoEntry {
  if (!isKosmeoPreset(preset)) {
    throw new Error(
      `unknown kosmeo preset "${preset}"; expected one of ${KOSMEO_PRESETS.join(", ")}`,
    );
  }
  return ENTRY_OF[preset];
}

/** Constructor options of `KosmeoLayout` (`@g3-toolkit/core/kosmeo`). */
export interface KosmeoLayoutOptions {
  /** The kosmeo preset; `classic` (force-directed) when unset. */
  preset?: KosmeoPreset;
  /** The seed; kosmeo's own default (7) when unset. Same graph and
   *  seed give the same positions on every machine. */
  seed?: number;
  /** The work budget in kosmeo's machine-independent units, or
   *  `"auto"` (kosmeo's default). The placed-at-once presets (`tree`,
   *  `layered`, `radial`, `balloon`, `circle`) refuse a number. */
  budget?: number | "auto";
  /** The node to start from, by id: the root of `tree`, `radial` and
   *  `balloon`, the middle of `focus`, the start of `circle`'s order.
   *  Unset (or an id not in the graph), kosmeo picks the top node by
   *  PageRank, which ignores edge direction. The other presets cannot
   *  take one; setting it there throws. */
  mainNode?: string;
}

/**
 * The 3D name of each 2D preset, as kosmeo 0.4.0's `layoutName(name, 3)`
 * gives it (a test checks the mirror against the installed package). A
 * preset without its own 3D name keeps its 2D name in 3D.
 */
const NAME_3D_OF: Record<KosmeoPreset, string> = {
  classic: "classic",
  multilevel: "multilevel",
  kosmeo: "kosmeo",
  stress: "stress",
  springs: "springs",
  focus: "orbit",
  grouped: "islands",
  layered: "stack",
  tree: "cone",
  radial: "onion",
  balloon: "bubble",
  circle: "ball",
};

/** The 3D layout names of kosmeo 0.4.0, as `Options.preset` takes them
 *  with `dimensions: 3`. */
export const KOSMEO_PRESETS_3D = [
  "classic",
  "multilevel",
  "kosmeo",
  "stress",
  "springs",
  "orbit",
  "islands",
  "stack",
  "cone",
  "onion",
  "bubble",
  "ball",
] as const;

/** One of the 3D kosmeo layout names. */
export type KosmeoPreset3D = (typeof KOSMEO_PRESETS_3D)[number];

/**
 * 3D layouts that can hold a pinned node. In 3D kosmeo 0.4.0 takes a
 * warm start (`previous` plus the `pinned` mask) on `classic` AND
 * `multilevel` (in 2D only `classic`); every other 3D layout throws
 * `Unsupported`, and the 3D adapter refuses pins on those.
 */
export const KOSMEO_PINNABLE_PRESETS_3D: readonly KosmeoPreset3D[] = [
  "classic",
  "multilevel",
];

/**
 * The 3D layout name of a preset given by its 2D or its 3D name
 * (`"tree"` and `"cone"` both give `"cone"`). Throws for an unknown name.
 */
export function kosmeoName3D(name: string): KosmeoPreset3D {
  if (isKosmeoPreset(name)) return NAME_3D_OF[name] as KosmeoPreset3D;
  if ((KOSMEO_PRESETS_3D as readonly string[]).includes(name)) {
    return name as KosmeoPreset3D;
  }
  throw new Error(
    `unknown kosmeo preset "${name}"; expected a 2D name (${KOSMEO_PRESETS.join(", ")}) or a 3D name (${KOSMEO_PRESETS_3D.join(", ")})`,
  );
}

/** The 2D preset whose 3D layout is `name3d` (`"cone"` gives `"tree"`). */
export function kosmeoName2DOf(name3d: KosmeoPreset3D): KosmeoPreset {
  for (const p of KOSMEO_PRESETS) if (NAME_3D_OF[p] === name3d) return p;
  // Unreachable: every 3D name is the image of a 2D preset.
  throw new Error(`unknown kosmeo 3D layout "${name3d}"`);
}

/** Constructor options of `KosmeoLayout3D` (`@g3-toolkit/core/kosmeo`). */
export interface KosmeoLayout3DOptions {
  /** The preset by its 2D name (`"tree"`) or its 3D name (`"cone"`);
   *  `classic` when unset. Stored as the 3D name. */
  preset?: KosmeoPreset | KosmeoPreset3D;
  /** The seed; kosmeo's own default (7) when unset. */
  seed?: number;
  /** The work budget in kosmeo's units, or `"auto"` (the default). */
  budget?: number | "auto";
}
