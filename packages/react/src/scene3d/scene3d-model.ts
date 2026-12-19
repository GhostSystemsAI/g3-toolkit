/**
 * Pure model of the 3D graph view (Graph3DView). Everything here runs
 * without WebGL so jsdom tests it: UGM + positions to instance
 * matrices and edge segments, colour and size resolution, pick index
 * to node id, the label set, the orbit camera and its keyboard map,
 * and the same-graph camera-hold rule (D15 in 3D).
 *
 * No three.js import: the view copies these typed arrays into three's
 * buffers, so the model is also what a different renderer would take.
 */
import type { Position3D, UGM, VisualAttributes } from "@g3-toolkit/core";

/** Default world radius of a node sphere when no size is given. */
export const DEFAULT_NODE_RADIUS = 4;
/** Fallback node colour when neither `resolved` nor the theme palette
 *  says anything (matches the display-list edge fallback grey family). */
export const FALLBACK_NODE_COLOR = "#64748b";
export const FALLBACK_EDGE_COLOR = "#94a3b8";

/** The theme slice the 3D view reads; a G3tTheme satisfies it. */
export interface Scene3DTheme {
  canvasBg: string;
  edgeColor: string;
  nodeLabelColor: string;
  selectionHighlight: string;
  typePalette: readonly string[];
}

/** The node order the GPU buffers use: index i is instance i. */
export interface Scene3DIndex {
  ids: readonly string[];
  indexOf: ReadonlyMap<string, number>;
}

export function buildIndex(ugm: UGM): Scene3DIndex {
  const ids = ugm.getNodeIds();
  const indexOf = new Map<string, number>();
  ids.forEach((id, i) => indexOf.set(id, i));
  return { ids, indexOf };
}

/**
 * Same-graph key: the sorted node-id set. Two UGMs with the same key
 * are the SAME graph for the camera doctrine (D15): the camera and the
 * positions hold. Edges are not part of it, as in CytoscapeCanvas's
 * sharesScene rule, which also keys on nodes.
 */
export function nodeSetKey(ids: Iterable<string>): string {
  return [...ids].sort().join("\u0000");
}

/** Why the camera may refit. Everything else holds. */
export type RefitReason = "first-mount" | "different-graph" | "explicit";

/**
 * The camera-hold rule. Refit on first mount, on a different node-id
 * set, or on an explicit op (fit button, focus, layout selection).
 * Theme, spec, selection and hover changes never reach here with
 * `explicit`, so they hold.
 */
export function refitDecision(
  prevKey: string | null,
  nextKey: string,
  explicit = false,
): RefitReason | null {
  if (prevKey === null) return "first-mount";
  if (prevKey !== nextKey) return "different-graph";
  return explicit ? "explicit" : null;
}

/** Node radius: a host size map wins, else the default. */
export function nodeRadius(
  id: string,
  sizes: ReadonlyMap<string, number> | undefined,
): number {
  const s = sizes?.get(id);
  return typeof s === "number" && Number.isFinite(s) && s > 0
    ? s
    : DEFAULT_NODE_RADIUS;
}

/**
 * Column-major 4x4 instance matrices (three's Matrix4.elements order):
 * a uniform scale by the node radius and a translation to its
 * position. A node without a position sits at the origin, scaled to
 * zero so it does not draw or pick.
 */
export function instanceMatrices(
  index: Scene3DIndex,
  positions: ReadonlyMap<string, Position3D>,
  sizes?: ReadonlyMap<string, number>,
): Float32Array {
  const out = new Float32Array(index.ids.length * 16);
  index.ids.forEach((id, i) => {
    const p = positions.get(id);
    const r = p ? nodeRadius(id, sizes) : 0;
    const o = i * 16;
    out[o] = r;
    out[o + 5] = r;
    out[o + 10] = r;
    out[o + 12] = p?.x ?? 0;
    out[o + 13] = p?.y ?? 0;
    out[o + 14] = p?.z ?? 0;
    out[o + 15] = 1;
  });
  return out;
}

/** Edge endpoints as one line-segments buffer (6 floats per edge).
 *  Edges with an unpositioned endpoint are skipped. */
export function edgeSegments(
  ugm: UGM,
  positions: ReadonlyMap<string, Position3D>,
): Float32Array {
  const flat: number[] = [];
  ugm.forEachEdge((_id, _attrs, s, t) => {
    const a = positions.get(s);
    const b = positions.get(t);
    if (!a || !b) return;
    flat.push(a.x, a.y, a.z, b.x, b.y, b.z);
  });
  return Float32Array.from(flat);
}

/** Parse `#rgb`, `#rrggbb` or `rgb(r, g, b)` to 0..1 floats; null if
 *  the string is none of those (named colours are not resolved). */
export function parseColor(
  c: string | undefined,
): [number, number, number] | null {
  if (!c) return null;
  const s = c.trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) {
    const h = m[1] ?? "";
    return [0, 1, 2].map(
      (k) => parseInt(h.charAt(k) + h.charAt(k), 16) / 255,
    ) as [number, number, number];
  }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (m) {
    const h = m[1] ?? "";
    return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16) / 255) as [
      number,
      number,
      number,
    ];
  }
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
  if (m) {
    return [m[1], m[2], m[3]].map((v) => Math.min(255, Number(v)) / 255) as [
      number,
      number,
      number,
    ];
  }
  return null;
}

/**
 * A node's fill, by the same precedence the svg/canvas2d adapters use:
 * the style engine's resolved `fill` first; else the theme's
 * categorical palette by the node's first type (stable over the
 * sorted type vocabulary); else the fallback.
 */
export function nodeFill(
  id: string,
  ugm: UGM,
  resolved: ReadonlyMap<string, VisualAttributes> | undefined,
  theme: Scene3DTheme | undefined,
  typeOrder: ReadonlyMap<string, number>,
): string {
  const fill = resolved?.get(id)?.fill;
  if (fill && parseColor(fill)) return fill;
  const palette = theme?.typePalette ?? [];
  const type = ugm.getNode(id)?.types?.[0];
  if (type !== undefined && palette.length > 0) {
    const k = typeOrder.get(type) ?? 0;
    const c = palette[k % palette.length];
    if (c) return c;
  }
  return FALLBACK_NODE_COLOR;
}

/** The sorted type vocabulary of a UGM, as palette indices. */
export function typeOrderOf(ugm: UGM): Map<string, number> {
  const types = new Set<string>();
  for (const id of ugm.getNodeIds()) {
    for (const t of ugm.getNode(id)?.types ?? []) types.add(t);
  }
  const order = new Map<string, number>();
  [...types].sort().forEach((t, i) => order.set(t, i));
  return order;
}

/**
 * Per-instance RGB (3 floats per node). Selected nodes take the
 * theme's selection highlight; the hovered node is lightened. This is
 * a restyle: it rewrites colours only, never positions or the camera.
 */
export function instanceColors(
  index: Scene3DIndex,
  ugm: UGM,
  resolved: ReadonlyMap<string, VisualAttributes> | undefined,
  theme: Scene3DTheme | undefined,
  selected: ReadonlySet<string> = new Set(),
  hovered: string | null = null,
): Float32Array {
  const out = new Float32Array(index.ids.length * 3);
  const order = typeOrderOf(ugm);
  const highlight = parseColor(theme?.selectionHighlight) ?? [1, 0.8, 0];
  index.ids.forEach((id, i) => {
    let rgb: [number, number, number] = selected.has(id)
      ? highlight
      : (parseColor(nodeFill(id, ugm, resolved, theme, order)) ?? [
          0.4, 0.45, 0.55,
        ]);
    if (id === hovered) rgb = rgb.map((v) => v + (1 - v) * 0.4) as typeof rgb;
    out.set(rgb, i * 3);
  });
  return out;
}

/** Instance index from a raycast to node id (null for a miss). */
export function pickToNodeId(
  index: Scene3DIndex,
  instanceId: number | undefined | null,
): string | null {
  if (instanceId === undefined || instanceId === null) return null;
  return index.ids[instanceId] ?? null;
}

// ── Camera ────────────────────────────────────────────────────────────

/** An orbit camera: a target and spherical offset (radians, world units). */
export interface OrbitState {
  target: Position3D;
  distance: number;
  /** Azimuth around +Y. */
  theta: number;
  /** Polar angle from +Y, clamped away from the poles. */
  phi: number;
}

const PHI_MIN = 0.05;
const PHI_MAX = Math.PI - 0.05;
export const MIN_DISTANCE = 1;

export function clampOrbit(s: OrbitState): OrbitState {
  return {
    target: s.target,
    distance: Math.max(MIN_DISTANCE, s.distance),
    theta: s.theta,
    phi: Math.min(PHI_MAX, Math.max(PHI_MIN, s.phi)),
  };
}

/** Camera eye position of an orbit state. */
export function orbitEye(s: OrbitState): Position3D {
  const sp = Math.sin(s.phi);
  return {
    x: s.target.x + s.distance * sp * Math.sin(s.theta),
    y: s.target.y + s.distance * Math.cos(s.phi),
    z: s.target.z + s.distance * sp * Math.cos(s.theta),
  };
}

/** Bounding sphere of the positioned nodes. */
export function boundingSphere(positions: ReadonlyMap<string, Position3D>): {
  center: Position3D;
  radius: number;
} {
  if (positions.size === 0) return { center: { x: 0, y: 0, z: 0 }, radius: 1 };
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (const p of positions.values()) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const center = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    z: (minZ + maxZ) / 2,
  };
  let r = 0;
  for (const p of positions.values()) {
    r = Math.max(r, Math.hypot(p.x - center.x, p.y - center.y, p.z - center.z));
  }
  return { center, radius: Math.max(r, 1) };
}

/** The orbit that frames a sphere in a vertical field of view (degrees),
 *  keeping the current viewing angles. */
export function fitOrbit(
  sphere: { center: Position3D; radius: number },
  fovDeg: number,
  angles: Pick<OrbitState, "theta" | "phi"> = { theta: 0.6, phi: 1.1 },
): OrbitState {
  const half = (fovDeg * Math.PI) / 360;
  const distance = (sphere.radius + DEFAULT_NODE_RADIUS) / Math.sin(half);
  return clampOrbit({ target: sphere.center, distance, ...angles });
}

/** Focus one node: target it, close in, keep the angles. */
export function focusOrbit(
  current: OrbitState,
  p: Position3D,
  radius = DEFAULT_NODE_RADIUS,
): OrbitState {
  return clampOrbit({ ...current, target: { ...p }, distance: radius * 12 });
}

export function rotate(
  s: OrbitState,
  dTheta: number,
  dPhi: number,
): OrbitState {
  return clampOrbit({ ...s, theta: s.theta + dTheta, phi: s.phi + dPhi });
}

export function zoom(s: OrbitState, factor: number): OrbitState {
  return clampOrbit({ ...s, distance: s.distance * factor });
}

/** Pan the target in the camera's screen plane by (dx, dy) in units of
 *  the camera distance (so a pan feels the same at every zoom). */
export function pan(s: OrbitState, dx: number, dy: number): OrbitState {
  // Right vector (horizontal, perpendicular to the view azimuth) and
  // the camera up vector of the spherical frame.
  const right = { x: Math.cos(s.theta), y: 0, z: -Math.sin(s.theta) };
  const up = {
    x: -Math.cos(s.phi) * Math.sin(s.theta),
    y: Math.sin(s.phi),
    z: -Math.cos(s.phi) * Math.cos(s.theta),
  };
  const k = s.distance;
  return {
    ...s,
    target: {
      x: s.target.x + (right.x * dx + up.x * dy) * k,
      y: s.target.y + (right.y * dx + up.y * dy) * k,
      z: s.target.z + (right.z * dx + up.z * dy) * k,
    },
  };
}

/** Keyboard camera controls. Arrows orbit, Shift+arrows pan, +/- zoom,
 *  `f` or `0` fits. Returns null for keys the camera does not own. */
export type CameraKeyOp =
  | { kind: "rotate"; dTheta: number; dPhi: number }
  | { kind: "pan"; dx: number; dy: number }
  | { kind: "zoom"; factor: number }
  | { kind: "fit" };

const STEP = Math.PI / 24;
const PAN_STEP = 0.05;

export function cameraKeyOp(key: string, shift = false): CameraKeyOp | null {
  switch (key) {
    case "ArrowLeft":
      return shift
        ? { kind: "pan", dx: -PAN_STEP, dy: 0 }
        : { kind: "rotate", dTheta: -STEP, dPhi: 0 };
    case "ArrowRight":
      return shift
        ? { kind: "pan", dx: PAN_STEP, dy: 0 }
        : { kind: "rotate", dTheta: STEP, dPhi: 0 };
    case "ArrowUp":
      return shift
        ? { kind: "pan", dx: 0, dy: PAN_STEP }
        : { kind: "rotate", dTheta: 0, dPhi: -STEP };
    case "ArrowDown":
      return shift
        ? { kind: "pan", dx: 0, dy: -PAN_STEP }
        : { kind: "rotate", dTheta: 0, dPhi: STEP };
    case "+":
    case "=":
      return { kind: "zoom", factor: 1 / 1.2 };
    case "-":
    case "_":
      return { kind: "zoom", factor: 1.2 };
    case "f":
    case "F":
    case "0":
      return { kind: "fit" };
    default:
      return null;
  }
}

export function applyCameraOp(s: OrbitState, op: CameraKeyOp): OrbitState {
  switch (op.kind) {
    case "rotate":
      return rotate(s, op.dTheta, op.dPhi);
    case "pan":
      return pan(s, op.dx, op.dy);
    case "zoom":
      return zoom(s, op.factor);
    case "fit":
      return s; // the view owns fit (it needs the bounding sphere)
  }
}

/**
 * The label set: hovered and selected nodes always, plus the `nearK`
 * positioned nodes closest to the camera eye. Labels are DOM overlays,
 * so this bound is what keeps a 20k-node scene cheap.
 */
export function labelIds(
  positions: ReadonlyMap<string, Position3D>,
  eye: Position3D,
  selected: ReadonlySet<string>,
  hovered: string | null,
  nearK = 12,
): string[] {
  const out = new Set<string>();
  if (hovered && positions.has(hovered)) out.add(hovered);
  for (const id of selected) if (positions.has(id)) out.add(id);
  if (nearK > 0) {
    // Partial selection by a bounded insertion list: O(n * k).
    const best: { id: string; d: number }[] = [];
    for (const [id, p] of positions) {
      const d = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2;
      if (best.length < nearK || d < (best[best.length - 1]?.d ?? Infinity)) {
        let i = best.length;
        while (i > 0 && (best[i - 1]?.d ?? 0) > d) i--;
        best.splice(i, 0, { id, d });
        if (best.length > nearK) best.pop();
      }
    }
    for (const b of best) out.add(b.id);
  }
  return [...out];
}

/** The label text: the resolved labelText, else the `name`/`label`
 *  property, else the id (the 2D canvas's precedence). */
export function labelText(
  id: string,
  ugm: UGM,
  resolved: ReadonlyMap<string, VisualAttributes> | undefined,
): string {
  const t = resolved?.get(id)?.labelText;
  if (t) return t;
  const props = ugm.getNode(id)?.properties ?? {};
  const name = props["label"] ?? props["name"];
  return typeof name === "string" && name !== "" ? name : id;
}
