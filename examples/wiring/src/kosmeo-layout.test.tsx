// @vitest-environment node
/**
 * Executable twin of docs/wiring-guide.md "Lay out with kosmeo
 * (optional engine)", against the REAL kosmeo package: the
 * LayoutEngine recipe (deterministic, pins hold, pins refused on a
 * preset that cannot hold them) and the canvas registration.
 */
import { describe, it, expect } from "vitest";
import { UGM } from "@g3-toolkit/core";
import { KosmeoLayout } from "@g3-toolkit/core/kosmeo";
import { registerKosmeoLayout } from "@g3-toolkit/react/kosmeo";

function ugm(): UGM {
  const g = new UGM();
  for (let i = 0; i < 12; i++) g.addNode(`n${i}`, { types: ["Node"] });
  for (let i = 0; i < 12; i++) {
    g.addEdge(`n${i}`, `n${(i + 1) % 12}`, { type: "next" });
  }
  return g;
}

describe("kosmeo (guide: Lay out with kosmeo (optional engine))", () => {
  it("positions without a canvas: same seed, same positions; the pin holds", async () => {
    const pinned = new Map([["n0", { x: 0, y: 0 }]]);
    const layout = new KosmeoLayout({ preset: "classic", seed: 7 });
    const a = await layout.compute(ugm(), { pinned });
    const b = await layout.compute(ugm(), { pinned });
    expect([...b]).toEqual([...a]);
    expect(a.get("n0")).toEqual({ x: 0, y: 0 });
    expect(a.size).toBe(12);
  });

  it("refuses pins on a preset that cannot hold them", async () => {
    await expect(
      new KosmeoLayout({ preset: "stress" }).compute(ugm(), {
        pinned: new Map([["n0", { x: 0, y: 0 }]]),
      }),
    ).rejects.toThrow(/cannot hold pinned nodes/);
  });

  it("registerKosmeoLayout is idempotent and resolves", async () => {
    const first = registerKosmeoLayout();
    expect(registerKosmeoLayout()).toBe(first);
    await expect(first).resolves.toBeUndefined();
  });
});
