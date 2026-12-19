/**
 * The pure half of Graph3DView (jsdom has no WebGL): UGM + positions
 * to instance matrices, colour and size mapping, pick index to node
 * id, the label set, keyboard camera ops and the same-graph
 * camera-hold rule (D15 in 3D). The kosmeo case runs the REAL kosmeo
 * package, not a mock.
 */
import { describe, it, expect } from "vitest";
import { UGM, type Position3D, type VisualAttributes } from "@g3-toolkit/core";
import { KosmeoLayout3D } from "@g3-toolkit/core/kosmeo";
import { LIGHT_THEME, DARK_THEME } from "../theme/ThemeManager";
import {
  applyCameraOp,
  boundingSphere,
  buildIndex,
  cameraKeyOp,
  DEFAULT_NODE_RADIUS,
  edgeSegments,
  fitOrbit,
  instanceColors,
  instanceMatrices,
  labelIds,
  labelText,
  nodeSetKey,
  orbitEye,
  parseColor,
  pickToNodeId,
  refitDecision,
  type OrbitState,
} from "./scene3d-model";

function tri(): UGM {
  const u = new UGM();
  u.addNode("a", { types: ["Asset"], properties: { name: "Alpha" } });
  u.addNode("b", { types: ["Team"] });
  u.addNode("c", { types: ["Asset"] });
  u.addEdge("a", "b", { type: "r" });
  u.addEdge("b", "c", { type: "r" });
  return u;
}
const POS = new Map<string, Position3D>([
  ["a", { x: 1, y: 2, z: 3 }],
  ["b", { x: -4, y: 0, z: 5 }],
  ["c", { x: 0, y: 0, z: -6 }],
]);

describe("instance matrices", () => {
  it("translate to the position and scale by the node size", () => {
    const u = tri();
    const idx = buildIndex(u);
    const m = instanceMatrices(idx, POS, new Map([["b", 9]]));
    expect(m.length).toBe(idx.ids.length * 16);
    const ib = idx.indexOf.get("b")! * 16;
    expect([m[ib + 12], m[ib + 13], m[ib + 14], m[ib + 15]]).toEqual([
      -4, 0, 5, 1,
    ]);
    expect([m[ib], m[ib + 5], m[ib + 10]]).toEqual([9, 9, 9]);
    const ia = idx.indexOf.get("a")! * 16;
    expect(m[ia]).toBe(DEFAULT_NODE_RADIUS);
  });

  it("scale an unpositioned node to zero so it neither draws nor picks", () => {
    const u = tri();
    const idx = buildIndex(u);
    const m = instanceMatrices(idx, new Map([["a", { x: 0, y: 0, z: 0 }]]));
    const ic = idx.indexOf.get("c")! * 16;
    expect(m[ic]).toBe(0);
  });

  it("edge segments carry both endpoints, six floats per edge", () => {
    const seg = edgeSegments(tri(), POS);
    expect(Array.from(seg)).toEqual([1, 2, 3, -4, 0, 5, -4, 0, 5, 0, 0, -6]);
  });

  it("are deterministic over the real kosmeo 3D layout", async () => {
    const u = tri();
    const a = await new KosmeoLayout3D({ seed: 5 }).compute(u);
    const b = await new KosmeoLayout3D({ seed: 5 }).compute(u);
    const idx = buildIndex(u);
    expect(Array.from(instanceMatrices(idx, b))).toEqual(
      Array.from(instanceMatrices(idx, a)),
    );
    expect(Array.from(instanceMatrices(idx, a)).every(Number.isFinite)).toBe(
      true,
    );
  });
});

describe("colour mapping (one colour system with the 2D adapters)", () => {
  it("parses hex and rgb()", () => {
    expect(parseColor("#ff0000")).toEqual([1, 0, 0]);
    expect(parseColor("#0f0")).toEqual([0, 1, 0]);
    expect(parseColor("rgb(0, 0, 255)")).toEqual([0, 0, 1]);
    expect(parseColor("tomato")).toBeNull();
  });

  it("takes the style engine's resolved fill first", () => {
    const u = tri();
    const idx = buildIndex(u);
    const resolved = new Map<string, VisualAttributes>([
      ["a", { fill: "#ff0000" }],
    ]);
    const c = instanceColors(idx, u, resolved, LIGHT_THEME);
    const i = idx.indexOf.get("a")! * 3;
    expect(Array.from(c.slice(i, i + 3))).toEqual([1, 0, 0]);
  });

  it("falls back to the theme palette by type, same type same colour", () => {
    const u = tri();
    const idx = buildIndex(u);
    const c = instanceColors(idx, u, undefined, LIGHT_THEME);
    const at = (id: string) =>
      Array.from(
        c.slice(idx.indexOf.get(id)! * 3, idx.indexOf.get(id)! * 3 + 3),
      );
    expect(at("a")).toEqual(at("c"));
    expect(at("a")).not.toEqual(at("b"));
    expect(at("a")).toEqual(
      Array.from(Float32Array.from(parseColor(LIGHT_THEME.typePalette[0])!)),
    );
  });

  it("a theme change restyles: different palette, different colours", () => {
    const u = tri();
    const idx = buildIndex(u);
    const light = instanceColors(idx, u, undefined, LIGHT_THEME);
    const dark = instanceColors(idx, u, undefined, DARK_THEME);
    if (LIGHT_THEME.typePalette[0] !== DARK_THEME.typePalette[0]) {
      expect(Array.from(dark)).not.toEqual(Array.from(light));
    } else {
      expect(Array.from(dark)).toEqual(Array.from(light));
    }
  });

  it("selected nodes take the theme's selection highlight", () => {
    const u = tri();
    const idx = buildIndex(u);
    const c = instanceColors(idx, u, undefined, LIGHT_THEME, new Set(["b"]));
    const i = idx.indexOf.get("b")! * 3;
    expect(Array.from(c.slice(i, i + 3))).toEqual(
      Array.from(
        Float32Array.from(parseColor(LIGHT_THEME.selectionHighlight)!),
      ),
    );
  });
});

describe("picking and labels", () => {
  it("maps an instance index to its node id, a miss to null", () => {
    const idx = buildIndex(tri());
    expect(pickToNodeId(idx, idx.indexOf.get("c"))).toBe("c");
    expect(pickToNodeId(idx, null)).toBeNull();
    expect(pickToNodeId(idx, 99)).toBeNull();
  });

  it("labels hovered, selected and the nearest-K nodes only", () => {
    const ids = labelIds(POS, { x: 0, y: 0, z: -10 }, new Set(["a"]), "b", 1);
    expect(new Set(ids)).toEqual(new Set(["a", "b", "c"]));
    expect(labelIds(POS, { x: 0, y: 0, z: -10 }, new Set(), null, 1)).toEqual([
      "c",
    ]);
    expect(labelIds(POS, { x: 0, y: 0, z: 0 }, new Set(), null, 0)).toEqual([]);
  });

  it("label text: resolved labelText, else name, else id", () => {
    const u = tri();
    expect(labelText("a", u, undefined)).toBe("Alpha");
    expect(labelText("b", u, undefined)).toBe("b");
    expect(labelText("b", u, new Map([["b", { labelText: "Bee" }]]))).toBe(
      "Bee",
    );
  });
});

describe("camera doctrine in 3D (D15)", () => {
  it("holds on the same node-id set; refits on first mount, a different set, or an explicit op", () => {
    const k = nodeSetKey(["b", "a"]);
    expect(k).toBe(nodeSetKey(["a", "b"]));
    expect(refitDecision(null, k)).toBe("first-mount");
    expect(refitDecision(k, k)).toBeNull();
    expect(refitDecision(k, nodeSetKey(["a", "b", "c"]))).toBe(
      "different-graph",
    );
    expect(refitDecision(k, k, true)).toBe("explicit");
  });

  it("fit frames the bounding sphere", () => {
    const s = boundingSphere(POS);
    const o = fitOrbit(s, 50);
    expect(o.target).toEqual(s.center);
    expect(o.distance).toBeGreaterThan(s.radius);
    const eye = orbitEye(o);
    expect(
      Math.hypot(eye.x - s.center.x, eye.y - s.center.y, eye.z - s.center.z),
    ).toBeCloseTo(o.distance);
  });

  it("keyboard: arrows orbit, shift+arrows pan, +/- zoom, f fits, others pass", () => {
    const o: OrbitState = {
      target: { x: 0, y: 0, z: 0 },
      distance: 100,
      theta: 0,
      phi: 1,
    };
    const left = cameraKeyOp("ArrowLeft")!;
    expect(applyCameraOp(o, left).theta).toBeLessThan(0);
    const panned = applyCameraOp(o, cameraKeyOp("ArrowRight", true)!);
    expect(panned.target.x).toBeGreaterThan(0);
    expect(panned.distance).toBe(100);
    expect(applyCameraOp(o, cameraKeyOp("+")!).distance).toBeLessThan(100);
    expect(applyCameraOp(o, cameraKeyOp("-")!).distance).toBeGreaterThan(100);
    expect(cameraKeyOp("f")).toEqual({ kind: "fit" });
    expect(cameraKeyOp("a")).toBeNull();
  });
});
