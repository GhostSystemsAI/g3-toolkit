/**
 * `@g3-toolkit/react/kosmeo`: the OPT-IN entry for the kosmeo layout
 * engine on CytoscapeCanvas. Importing it is the decision to install the
 * optional peer `kosmeo`; nothing in the main entry reaches it (enforced
 * by scripts/check-optional-peers.mjs).
 *
 * ```ts
 * import { registerKosmeoLayout } from "@g3-toolkit/react/kosmeo";
 * await registerKosmeoLayout(); // once; later calls share the promise
 * <CytoscapeCanvas ugm={ugm} layout="kosmeo" layoutOptions={{ preset: "classic", seed: 7 }} />
 * ```
 */
import cytoscape from "cytoscape";
import {
  KOSMEO_MISSING_MESSAGE,
  loadKosmeoEntry,
} from "@g3-toolkit/core/kosmeo";
import {
  setKosmeoEngineLoader,
  setKosmeoRegistrationPending,
} from "../views/canvas/kosmeo-runtime";

let pending: Promise<void> | null = null;

/**
 * Register kosmeo's Cytoscape layout (`kosmeo/cytoscape`) once, lazily,
 * and let CytoscapeCanvas (`layout="kosmeo"`) and GraphToolbar load the
 * per-preset engine entry on demand. Idempotent: every call returns the
 * same promise. Rejects with an error naming the package when the
 * optional peer is not installed (and a later call retries).
 */
export function registerKosmeoLayout(): Promise<void> {
  if (pending) return pending;
  setKosmeoRegistrationPending(true);
  pending = import("kosmeo/cytoscape").then(
    (mod) => {
      cytoscape.use(mod.default as unknown as cytoscape.Ext);
      setKosmeoRegistrationPending(false);
      setKosmeoEngineLoader(loadKosmeoEntry);
    },
    (cause: unknown) => {
      pending = null;
      setKosmeoRegistrationPending(false);
      throw new Error(KOSMEO_MISSING_MESSAGE, { cause });
    },
  );
  return pending;
}
