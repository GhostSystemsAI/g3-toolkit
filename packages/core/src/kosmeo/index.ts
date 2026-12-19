/**
 * `@g3-toolkit/core/kosmeo`: the OPT-IN entry for the kosmeo layout
 * engine. Importing it is the decision to install the optional peer
 * `kosmeo`; nothing else in @g3-toolkit/core reaches it (enforced by
 * scripts/check-optional-peers.mjs). The preset table and option types
 * are also exported from `./layout`, which imports no kosmeo code.
 */
export {
  KosmeoLayout,
  KosmeoLayout3D,
  loadKosmeoEntry,
  KOSMEO_MISSING_MESSAGE,
} from "../layout/kosmeo-layout";
export type { KosmeoEngineModule } from "../layout/kosmeo-layout";
export {
  KOSMEO_PRESETS,
  KOSMEO_PINNABLE_PRESETS,
  KOSMEO_PRESETS_3D,
  KOSMEO_PINNABLE_PRESETS_3D,
  isKosmeoPreset,
  kosmeoEntryOf,
  kosmeoName3D,
} from "../layout/kosmeo-presets";
export type {
  KosmeoPreset,
  KosmeoEntry,
  KosmeoLayoutOptions,
  KosmeoPreset3D,
  KosmeoLayout3DOptions,
} from "../layout/kosmeo-presets";
