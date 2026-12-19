// @vitest-environment node
/**
 * KosmeoLayout3D against the REAL kosmeo package: determinism in 3D,
 * pins held exactly (and by the engine, not only the adapter), a 2D
 * preset name mapping to its 3D name, a non-flat z, the pin refusal on
 * 3D layouts without a warm start, and the 3D name table mirrored
 * against the installed package's own `layoutName` and `entryOf`.
 */
import { describe, it, expect } from "vitest";
import { UGM } from "../ugm";
import {
  KosmeoLayout,
  KosmeoLayout3D,
  KOSMEO_MISSING_MESSAGE,
  loadKosmeoEntry,
} from "./kosmeo-layout";
import {
  KOSMEO_PRESETS,
  KOSMEO_PRESETS_3D,
  kosmeoEntryOf,
  kosmeoName2DOf,
  kosmeoName3D,
} from "./kosmeo-presets";
import { entryOf } from "kosmeo/entries";
import type { Position3D } from "./types";

function ring(n: number): UGM {
  const ugm = new UGM();
  for (let i = 0; i < n; i++) ugm.addNode(`n${i}`, { types: ["Node"] });
  for (let i = 0; i < n; i++) {
    ugm.addEdge(`n${i}`, `n${(i + 1) % n}`, { type: "next" });
    if (i % 3 === 0) ugm.addEdge(`n${i}`, `n${(i + 5) % n}`, { type: "chord" });
  }
  return ugm;
}

function finite3(result: Map<string, Position3D>, ugm: UGM): void {
  expect(result.size).toBe(ugm.getNodeIds().length);
  for (const id of ugm.getNodeIds()) {
    const p = result.get(id)!;
    expect([p.x, p.y, p.z].every(Number.isFinite)).toBe(true);
  }
}

describe("KosmeoLayout3D (real kosmeo package)", () => {
  it("is a LayoutEngine3D with id kosmeo-3d and preset classic by default", () => {
    const layout = new KosmeoLayout3D();
    expect(layout.id).toBe("kosmeo-3d");
    expect(layout.preset).toBe("classic");
  });

  it("is deterministic in 3D: same UGM and seed give identical positions", async () => {
    const ugm = ring(30);
    const a = await new KosmeoLayout3D({ seed: 11 }).compute(ugm);
    const b = await new KosmeoLayout3D({ seed: 11 }).compute(ugm);
    finite3(a, ugm);
    expect([...b]).toEqual([...a]);
  });

  it("z is not constant for a non-trivial graph", async () => {
    const ugm = ring(30);
    for (const preset of ["classic", "tree"] as const) {
      const r = await new KosmeoLayout3D({ preset, seed: 2 }).compute(ugm);
      finite3(r, ugm);
      expect(new Set([...r.values()].map((p) => p.z)).size).toBeGreaterThan(1);
    }
  });

  it("a 2D preset name maps to its 3D name and draws the same layout", async () => {
    expect(new KosmeoLayout3D({ preset: "tree" }).preset).toBe("cone");
    expect(new KosmeoLayout3D({ preset: "circle" }).preset).toBe("ball");
    expect(new KosmeoLayout3D({ preset: "cone" }).preset).toBe("cone");
    const ugm = ring(16);
    const byTree = await new KosmeoLayout3D({ preset: "tree" }).compute(ugm);
    const byCone = await new KosmeoLayout3D({ preset: "cone" }).compute(ugm);
    expect([...byCone]).toEqual([...byTree]);
  });

  it("holds pinned nodes at their exact 3D positions (classic and multilevel)", async () => {
    const ugm = ring(24);
    const pinned = new Map<string, Position3D>([
      ["n0", { x: 412.3, y: -97.1, z: 55.5 }],
      ["n7", { x: -250, y: 333.33, z: -12.25 }],
    ]);
    for (const preset of ["classic", "multilevel"] as const) {
      const r = await new KosmeoLayout3D({ preset, seed: 5 }).compute(ugm, {
        pinned,
      });
      finite3(r, ugm);
      expect(r.get("n0")).toEqual({ x: 412.3, y: -97.1, z: 55.5 });
      expect(r.get("n7")).toEqual({ x: -250, y: 333.33, z: -12.25 });
    }
  });

  it("kosmeo itself holds the 3D pin, not just the adapter's overwrite", async () => {
    const ugm = ring(12);
    const far = { x: 5000, y: 5000, z: 5000 };
    const r = await new KosmeoLayout3D({ seed: 3 }).compute(ugm, {
      pinned: new Map([["n0", far]]),
    });
    const n1 = r.get("n1")!;
    expect(Math.hypot(n1.x - far.x, n1.y - far.y, n1.z - far.z)).toBeLessThan(
      1000,
    );
  });

  it("refuses pins on a 3D layout that cannot hold them", async () => {
    await expect(
      new KosmeoLayout3D({ preset: "tree" }).compute(ring(10), {
        pinned: new Map([["n0", { x: 0, y: 0, z: 0 }]]),
      }),
    ).rejects.toThrow(/cannot hold pinned nodes/);
  });

  it("returns an empty map for an empty graph", async () => {
    expect((await new KosmeoLayout3D().compute(new UGM())).size).toBe(0);
  });

  it("rejects an unknown name at construction", () => {
    expect(
      () => new KosmeoLayout3D({ preset: "nope" as unknown as "classic" }),
    ).toThrow(/unknown kosmeo preset/);
  });

  it("the 2D KosmeoLayout still refuses a 3D-only name (2D contract unchanged)", () => {
    expect(
      () => new KosmeoLayout({ preset: "cone" as unknown as "classic" }),
    ).toThrow(/unknown kosmeo preset/);
  });

  it("rejects with the missing-package error when kosmeo is absent", async () => {
    const missing = () =>
      Promise.reject(new Error("Cannot find package 'kosmeo'"));
    const err = await new KosmeoLayout3D({ importer: missing })
      .compute(ring(5))
      .catch((e: unknown) => e);
    expect((err as Error).message).toBe(KOSMEO_MISSING_MESSAGE);
  });

  it("the 3D name table mirrors the installed package (layoutName, entryOf)", async () => {
    expect(KOSMEO_PRESETS_3D.length).toBe(KOSMEO_PRESETS.length);
    for (const preset of KOSMEO_PRESETS) {
      const mod = (await loadKosmeoEntry(preset)) as unknown as {
        layoutName: (name: string, dimensions: number) => string;
      };
      const name3d = kosmeoName3D(preset);
      expect(name3d).toBe(mod.layoutName(preset, 3));
      expect(kosmeoName2DOf(name3d)).toBe(preset);
      expect(entryOf(name3d)).toBe(kosmeoEntryOf(preset));
    }
  });
});
