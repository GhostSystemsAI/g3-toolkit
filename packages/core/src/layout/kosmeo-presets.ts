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
}
