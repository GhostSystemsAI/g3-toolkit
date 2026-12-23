/**
 * A26: kosmeo placement over the g3t layered template, on the REAL
 * kosmeo package (an optional peer installed in this workspace).
 */
import { describe, it, expect } from "vitest";
import { layoutStructural } from "@g3-toolkit/core";
import type {
  StructuralGeometry,
  StructuralGraphInput,
} from "@g3-toolkit/core";
import { DEFAULT_ROUTING_SCENARIO, ROUTING_SCENARIOS } from "./scenarios";
import { gradeRoutes } from "./quality";
import { KOSMEO_PRESETS } from "@g3-toolkit/core/kosmeo";
import {
  placeWithKosmeo,
  removeOverlaps,
  topLevelOwners,
} from "./kosmeo-placement";

const ROUTE = { nudge: true, smartAttach: true, longEdgeNear: 12 };
const GAP = 80;

async function template(
  input: StructuralGraphInput,
  direction: "RIGHT" | "DOWN",
): Promise<StructuralGeometry> {
  return layoutStructural(input, {
    direction,
    layerSpacing: GAP,
    routeEdges: true,
    ...ROUTE,
  });
}

function topBoxes(g: StructuralGeometry) {
  const owners = topLevelOwners(g);
  return Object.entries(g.nodes)
    .filter(([id, n]) => n.kind !== "row" && owners.get(id) === id)
    .map(([id, n]) => ({ id, ...n }));
}

function assertClear(g: StructuralGeometry, clearance: number) {
  const boxes = topBoxes(g);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const gapX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
      const gapY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
      // Offsets are rounded to whole px, so allow 1px of rounding.
      expect(Math.max(gapX, gapY), `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(
        clearance - 1,
      );
    }
  }
}

describe("placeWithKosmeo", () => {
  const sc = DEFAULT_ROUTING_SCENARIO;

  it("is deterministic: same scenario, size, preset and seed give the same geometry", async () => {
    const input = sc.build("M");
    const tpl = await template(input, sc.direction);
    const opts = { direction: sc.direction, clearance: GAP, route: ROUTE };
    const a = await placeWithKosmeo(input, tpl, "stress", 7, opts);
    const b = await placeWithKosmeo(input, tpl, "stress", 7, opts);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    const c = await placeWithKosmeo(input, tpl, "stress", 8, opts);
    expect(JSON.stringify(c.nodes)).not.toBe(JSON.stringify(a.nodes));
  });

  it("default scenario at M: no box overlaps, every edge routed, zero violations, for every preset", async () => {
    const input = sc.build("M");
    const tpl = await template(input, sc.direction);
    for (const preset of KOSMEO_PRESETS) {
      const g = await placeWithKosmeo(input, tpl, preset, 7, {
        direction: sc.direction,
        clearance: GAP,
        route: ROUTE,
      });
      assertClear(g, GAP);
      const q = gradeRoutes(input, g);
      expect(q.routed + q.unrouted, preset).toBe(input.edges.length);
      expect(q.unrouted, preset).toBe(0);
      expect(q.violations, preset).toBe(0);
    }
  }, 60000);

  it("keeps nested geometry and ports with their top-level box", async () => {
    const ports = ROUTING_SCENARIOS.find((s) => s.id === "port-storm")!;
    const input = ports.build("M");
    const tpl = await template(input, ports.direction);
    const g = await placeWithKosmeo(input, tpl, "classic", 7, {
      direction: ports.direction,
      clearance: GAP,
      route: ROUTE,
    });
    const owners = topLevelOwners(tpl);
    for (const [id, n] of Object.entries(tpl.nodes)) {
      const top = owners.get(id)!;
      const dx = g.nodes[top]!.x - tpl.nodes[top]!.x;
      const dy = g.nodes[top]!.y - tpl.nodes[top]!.y;
      expect(g.nodes[id]!.x - n.x).toBe(dx);
      expect(g.nodes[id]!.y - n.y).toBe(dy);
    }
    for (const [id, p] of Object.entries(tpl.ports)) {
      const top = owners.get(p.node) ?? p.node;
      expect(g.ports[id]!.x - p.x, id).toBe(
        g.nodes[top]!.x - tpl.nodes[top]!.x,
      );
    }
    const q = gradeRoutes(input, g);
    expect(q.routed + q.unrouted).toBe(input.edges.length);
  });

  it("turns the directed presets to the selected flow", async () => {
    const input = sc.build("S");
    for (const direction of ["RIGHT", "DOWN"] as const) {
      const tpl = await template(input, direction);
      const opts = { direction, clearance: GAP, routeEdges: false };
      // layered: edges run with the flow, and mostly along it.
      const g = await placeWithKosmeo(input, tpl, "layered", 7, opts);
      expect(g.edges).toBeUndefined();
      let along = 0;
      let across = 0;
      for (const e of input.edges) {
        const s = g.nodes[e.source]!;
        const t = g.nodes[e.target]!;
        along += direction === "RIGHT" ? t.x - s.x : t.y - s.y;
        across += Math.abs(direction === "RIGHT" ? t.y - s.y : t.x - s.x);
      }
      expect(along, direction).toBeGreaterThan(across);
      // tree, on a real tree: every child sits further along the flow
      // than its parent (the root comes first).
      const tree: StructuralGraphInput = {
        nodes: ["r", "a", "b", "a1", "a2", "b1", "b2"].map((id) => ({
          id,
          header: { name: id },
          width: 96,
          height: 44,
        })),
        edges: [
          ["r", "a"],
          ["r", "b"],
          ["a", "a1"],
          ["a", "a2"],
          ["b", "b1"],
          ["b", "b2"],
        ].map(([s, t]) => ({ id: `${s}-${t}`, source: s!, target: t! })),
      };
      const tt = await placeWithKosmeo(
        tree,
        await template(tree, direction),
        "tree",
        7,
        opts,
      );
      for (const e of tree.edges) {
        const s = tt.nodes[e.source]!;
        const t = tt.nodes[e.target]!;
        const d = direction === "RIGHT" ? t.x - s.x : t.y - s.y;
        expect(d, `${direction} ${e.id}`).toBeGreaterThan(0);
      }
    }
  });

  // KNOWN DEFECT, reproduced (gotcha kosmeo-tree-preset-roots-itself):
  // kosmeo's `tree` roots at its own choice (Options.mainNode unset =
  // the top node by PageRank), not at the directed tree's source, and
  // placeWithKosmeo only fixes ONE sign for the whole cloud from the
  // signed mean edge. On an in-tree (edges child -> parent) kosmeo
  // roots at an inner node, so some edges point against the flow
  // whatever sign is chosen. `it.fails` keeps this green while the
  // defect stands; the fix (root the tree at a zero-in-degree source)
  // turns it red, and the marker then comes off.
  it.fails("tree on an in-tree: every edge runs with the flow", async () => {
    const tree: StructuralGraphInput = {
      nodes: ["r", "a", "b", "a1", "a2", "b1", "b2"].map((id) => ({
        id,
        header: { name: id },
        width: 96,
        height: 44,
      })),
      edges: [
        ["a", "r"],
        ["b", "r"],
        ["a1", "a"],
        ["a2", "a"],
        ["b1", "b"],
        ["b2", "b"],
      ].map(([s, t]) => ({ id: `${s}-${t}`, source: s!, target: t! })),
    };
    const g = await placeWithKosmeo(
      tree,
      await template(tree, "DOWN"),
      "tree",
      7,
      {
        direction: "DOWN",
        clearance: GAP,
        routeEdges: false,
      },
    );
    for (const e of tree.edges) {
      const d = g.nodes[e.target]!.y - g.nodes[e.source]!.y;
      expect(d, e.id).toBeGreaterThan(0);
    }
  });
});

describe("removeOverlaps", () => {
  it("separates coincident boxes by at least the clearance", () => {
    const boxes = [0, 1, 2, 3].map((i) => ({
      id: `b${i}`,
      cx: 0,
      cy: 0,
      w: 100,
      h: 40,
    }));
    removeOverlaps(boxes, 20);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const okX = Math.abs(a.cx - b.cx) >= (a.w + b.w) / 2 + 20 - 1e-6;
        const okY = Math.abs(a.cy - b.cy) >= (a.h + b.h) / 2 + 20 - 1e-6;
        expect(okX || okY).toBe(true);
      }
    }
  });
});
