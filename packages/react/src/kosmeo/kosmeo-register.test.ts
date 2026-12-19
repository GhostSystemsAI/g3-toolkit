// @vitest-environment node
/**
 * registerKosmeoLayout against the REAL kosmeo package and a REAL
 * headless Cytoscape: the extension registers once, the runtime slot
 * the canvas reads is filled, and a kosmeo layout run through Cytoscape
 * with the per-preset engine entry is deterministic for a seed.
 */
import { describe, it, expect } from "vitest";
import cytoscape from "cytoscape";
import { registerKosmeoLayout } from "./index";
import { getKosmeoEngineLoader } from "../views/canvas/kosmeo-runtime";

function elements() {
  const nodes = Array.from({ length: 16 }, (_, i) => ({
    data: { id: `n${i}` },
  }));
  const edges = Array.from({ length: 16 }, (_, i) => ({
    data: { id: `e${i}`, source: `n${i}`, target: `n${(i + 1) % 16}` },
  }));
  return [...nodes, ...edges];
}

async function runOnce(preset: string, seed: number) {
  const loader = getKosmeoEngineLoader();
  if (!loader) throw new Error("slot empty");
  const engine = await loader(preset);
  const cy = cytoscape({ headless: true, elements: elements() });
  await new Promise<void>((resolve, reject) => {
    cy.one("layoutstop", () => resolve());
    cy.layout({
      name: "kosmeo",
      preset,
      seed,
      engine,
      animate: false,
      fit: false,
      error: reject,
    } as never).run();
  });
  const out = cy.nodes().map((n) => [n.id(), n.position()] as const);
  cy.destroy();
  return out;
}

describe("registerKosmeoLayout (real kosmeo, headless Cytoscape)", () => {
  it("is idempotent and fills the runtime slot", async () => {
    const a = registerKosmeoLayout();
    const b = registerKosmeoLayout();
    expect(a).toBe(b);
    await a;
    expect(getKosmeoEngineLoader()).not.toBeNull();
  });

  it("lays out through Cytoscape deterministically (classic, kosmeo/force)", async () => {
    await registerKosmeoLayout();
    const first = await runOnce("classic", 9);
    const second = await runOnce("classic", 9);
    expect(second).toEqual(first);
    const distinct = new Set(first.map(([, p]) => `${p.x},${p.y}`));
    expect(distinct.size).toBe(first.length);
  });
});
