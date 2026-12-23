// @vitest-environment node
/**
 * KosmeoLayout against the REAL kosmeo package (devDependency), not a
 * mock: determinism, pinned nodes, the pin refusal on presets that
 * cannot hold a pin, one run per engine entry the adapter imports
 * (force, energy, layered), and the missing-package error. The node
 * environment keeps kosmeo on its Node entry (the WASM file read from
 * disk); jsdom would not change the engine, only the loader.
 */
import { describe, it, expect } from "vitest";
import { UGM } from "../ugm";
import {
  KosmeoLayout,
  KOSMEO_MISSING_MESSAGE,
  loadKosmeoEntry,
} from "./kosmeo-layout";
import { KOSMEO_PRESETS, kosmeoEntryOf } from "./kosmeo-presets";
import { entryOf } from "kosmeo/entries";
import type { Position } from "./types";

function ring(n: number, chords = true): UGM {
  const ugm = new UGM();
  for (let i = 0; i < n; i++) ugm.addNode(`n${i}`, { types: ["Node"] });
  for (let i = 0; i < n; i++) {
    ugm.addEdge(`n${i}`, `n${(i + 1) % n}`, { type: "next" });
    if (chords && i % 3 === 0) {
      ugm.addEdge(`n${i}`, `n${(i + 5) % n}`, { type: "chord" });
    }
  }
  return ugm;
}

function tree(depth: number, branching: number): UGM {
  const ugm = new UGM();
  let next = 0;
  const grow = (parent: string, d: number) => {
    if (d >= depth) return;
    for (let b = 0; b < branching; b++) {
      const id = `n${next++}`;
      ugm.addNode(id, { types: ["Leaf"] });
      ugm.addEdge(parent, id, { type: "child" });
      grow(id, d + 1);
    }
  };
  const root = `n${next++}`;
  ugm.addNode(root, { types: ["Root"] });
  grow(root, 0);
  return ugm;
}

function finite(result: Map<string, Position>, ugm: UGM): void {
  expect(result.size).toBe(ugm.getNodeIds().length);
  for (const id of ugm.getNodeIds()) {
    const p = result.get(id);
    expect(p).toBeDefined();
    expect(Number.isFinite(p!.x) && Number.isFinite(p!.y)).toBe(true);
  }
}

describe("KosmeoLayout (real kosmeo package)", () => {
  it("is a LayoutEngine with id kosmeo and preset classic by default", () => {
    const layout = new KosmeoLayout();
    expect(layout.id).toBe("kosmeo");
    expect(layout.preset).toBe("classic");
  });

  it("is deterministic: same UGM and seed give identical positions", async () => {
    const ugm = ring(30);
    const a = await new KosmeoLayout({ seed: 11 }).compute(ugm);
    const b = await new KosmeoLayout({ seed: 11 }).compute(ugm);
    finite(a, ugm);
    expect([...b]).toEqual([...a]);
  });

  it("a different seed gives a different layout", async () => {
    const ugm = ring(30);
    const a = await new KosmeoLayout({ seed: 1 }).compute(ugm);
    const b = await new KosmeoLayout({ seed: 2 }).compute(ugm);
    expect([...b]).not.toEqual([...a]);
  });

  it("holds pinned nodes at their exact positions (classic)", async () => {
    const ugm = ring(24);
    const pinned = new Map<string, Position>([
      ["n0", { x: 412.3, y: -97.1 }],
      ["n7", { x: -250, y: 333.33 }],
    ]);
    const result = await new KosmeoLayout({ seed: 5 }).compute(ugm, {
      pinned,
    });
    finite(result, ugm);
    expect(result.get("n0")).toEqual({ x: 412.3, y: -97.1 });
    expect(result.get("n7")).toEqual({ x: -250, y: 333.33 });
    // The free nodes were laid out around the pins, not left at NaN or
    // stacked on one point.
    const free = ugm
      .getNodeIds()
      .filter((id) => !pinned.has(id))
      .map((id) => result.get(id)!);
    expect(new Set(free.map((p) => `${p.x},${p.y}`)).size).toBe(free.length);
  });

  it("kosmeo itself holds the pin (within Float32 precision), not just the adapter's overwrite", async () => {
    // Guards the overwrite in compute() from masking an engine that
    // ignored the mask: the neighbour of a pinned node must sit near
    // it, which it would not if the engine had laid out freely and
    // the adapter only patched the pinned entry afterwards.
    const ugm = ring(12, false);
    const far = { x: 5000, y: 5000 };
    const result = await new KosmeoLayout({ seed: 3 }).compute(ugm, {
      pinned: new Map([["n0", far]]),
    });
    const n1 = result.get("n1")!;
    expect(Math.hypot(n1.x - far.x, n1.y - far.y)).toBeLessThan(1000);
  });

  it("refuses pins on a preset that cannot hold them rather than moving them", async () => {
    const ugm = ring(10);
    await expect(
      new KosmeoLayout({ preset: "stress" }).compute(ugm, {
        pinned: new Map([["n0", { x: 0, y: 0 }]]),
      }),
    ).rejects.toThrow(/cannot hold pinned nodes/);
  });

  it("ignores pins on nodes outside the graph", async () => {
    const ugm = ring(10);
    const result = await new KosmeoLayout({ preset: "stress" }).compute(ugm, {
      pinned: new Map([["absent", { x: 0, y: 0 }]]),
    });
    finite(result, ugm);
    expect(result.has("absent")).toBe(false);
  });

  it("returns an empty map for an empty graph", async () => {
    expect((await new KosmeoLayout().compute(new UGM())).size).toBe(0);
  });

  it("entry kosmeo/force: classic and multilevel lay out", async () => {
    const ugm = ring(40);
    for (const preset of ["classic", "multilevel"] as const) {
      finite(await new KosmeoLayout({ preset }).compute(ugm), ugm);
    }
  });

  it("entry kosmeo/energy: the kosmeo preset lays out deterministically", async () => {
    const ugm = ring(20);
    const a = await new KosmeoLayout({ preset: "kosmeo", seed: 4 }).compute(
      ugm,
    );
    const b = await new KosmeoLayout({ preset: "kosmeo", seed: 4 }).compute(
      ugm,
    );
    finite(a, ugm);
    expect([...b]).toEqual([...a]);
  });

  it("entry kosmeo/layered: the tree preset puts a child below or beside its root, never on it", async () => {
    const ugm = tree(3, 3);
    const result = await new KosmeoLayout({ preset: "tree" }).compute(ugm);
    finite(result, ugm);
    const root = result.get("n0")!;
    const child = result.get("n1")!;
    expect(root.x !== child.x || root.y !== child.y).toBe(true);
  });

  it("mainNode roots the tree preset at the given node", async () => {
    // A path a-b-c-d-e: kosmeo's own PageRank pick is an inner node;
    // rooted at an end, the levels rise or fall monotonically along it.
    const ugm = new UGM();
    const ids = ["a", "b", "c", "d", "e"];
    for (const id of ids) ugm.addNode(id, { types: ["T"] });
    for (let i = 1; i < ids.length; i++) {
      ugm.addEdge(ids[i - 1]!, ids[i]!, { type: "link" });
    }
    const rooted = await new KosmeoLayout({
      preset: "tree",
      mainNode: "a",
    }).compute(ugm);
    const ys = ids.map((id) => rooted.get(id)!.y);
    const steps = ys.slice(1).map((y, i) => Math.sign(y - ys[i]!));
    expect(new Set(steps).size, ys.join(",")).toBe(1);
    expect(steps[0]).not.toBe(0);
  });

  it("ignores a mainNode outside the graph", async () => {
    const ugm = tree(2, 2);
    const plain = await new KosmeoLayout({ preset: "tree" }).compute(ugm);
    const stray = await new KosmeoLayout({
      preset: "tree",
      mainNode: "missing",
    }).compute(ugm);
    expect([...stray]).toEqual([...plain]);
  });

  it("refuses a mainNode on a preset that cannot start from one", () => {
    expect(
      () => new KosmeoLayout({ preset: "classic", mainNode: "a" }),
    ).toThrow(/cannot start from a main node/);
  });

  it("honors a numeric budget on an iterative preset", async () => {
    const ugm = ring(30);
    const result = await new KosmeoLayout({
      preset: "classic",
      budget: 5000,
    }).compute(ugm);
    finite(result, ugm);
  });

  it("rejects an unknown preset at construction", () => {
    expect(
      () => new KosmeoLayout({ preset: "nope" as unknown as "classic" }),
    ).toThrow(/unknown kosmeo preset/);
  });

  it("rejects with an error naming the package when kosmeo is absent", async () => {
    const missing = () =>
      Promise.reject(
        Object.assign(new Error("Cannot find package 'kosmeo'"), {
          code: "ERR_MODULE_NOT_FOUND",
        }),
      );
    const layout = new KosmeoLayout({ importer: missing });
    const err = await layout.compute(ring(5)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe(KOSMEO_MISSING_MESSAGE);
    expect((err as Error).message).toMatch(/"kosmeo"/);
    expect(((err as Error).cause as Error).message).toMatch(/Cannot find/);
  });

  it("the real loader resolves each entry once and caches it", async () => {
    const a = loadKosmeoEntry("classic");
    const b = loadKosmeoEntry("multilevel");
    expect(a).toBe(b);
    expect(typeof (await a).runLayout).toBe("function");
  });

  it("the preset table mirrors the installed kosmeo/entries", () => {
    for (const preset of KOSMEO_PRESETS) {
      expect(kosmeoEntryOf(preset)).toBe(entryOf(preset));
    }
  });
});
