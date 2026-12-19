/**
 * The kosmeo runtime slot: how CytoscapeCanvas and GraphToolbar reach
 * the optional kosmeo engine WITHOUT importing it.
 *
 * Nothing here imports `kosmeo`. A literal `import("kosmeo/...")` in a
 * module the main entry reaches breaks the build of every host that did
 * not install the optional peer (Vite/rolldown refuse the unresolvable
 * specifier even behind try/catch), so the imports live in the opt-in
 * `@g3-toolkit/react/kosmeo` entry. Its `registerKosmeoLayout()`
 * registers `kosmeo/cytoscape` with Cytoscape once and fills this slot
 * with the per-preset engine loader; the canvas and toolbar read it.
 *
 * Internal: not exported from the package barrels.
 */

/** Resolves the initialized kosmeo engine entry that draws `preset`
 *  (passed to the Cytoscape layout as its `engine`). */
export type KosmeoEngineLoader = (preset: string) => Promise<unknown>;

let loader: KosmeoEngineLoader | null = null;
let pending = false;
const listeners = new Set<() => void>();

export function setKosmeoEngineLoader(next: KosmeoEngineLoader): void {
  loader = next;
  for (const fn of listeners) fn();
}

export function getKosmeoEngineLoader(): KosmeoEngineLoader | null {
  return loader;
}

/** Set by registerKosmeoLayout() while its import is in flight, so the
 *  canvas does not warn about a registration that is on its way. */
export function setKosmeoRegistrationPending(value: boolean): void {
  pending = value;
}

export function isKosmeoRegistrationPending(): boolean {
  return pending;
}

/** Subscribe to the slot being filled; returns the unsubscribe. */
export function onKosmeoEngineLoader(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The message both consumers log when `layout="kosmeo"` is asked for
 *  before the host registered the engine. */
export const KOSMEO_UNREGISTERED_MESSAGE =
  '[g3t] layout "kosmeo" needs the engine registered first: import { registerKosmeoLayout } from "@g3-toolkit/react/kosmeo" and call it once (it loads the optional peer "kosmeo"). The canvas waits for it and draws nothing until then.';

/** Test-only: empty the slot. */
export function resetKosmeoRuntimeForTests(): void {
  loader = null;
  pending = false;
  listeners.clear();
}
