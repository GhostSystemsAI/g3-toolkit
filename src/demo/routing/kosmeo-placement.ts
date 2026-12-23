/**
 * kosmeo placement for the Routing Lab (A26): the optional kosmeo
 * engine places the TOP-LEVEL boxes, g3's own router draws the edges.
 *
 * kosmeo returns one point per node and knows nothing about box sizes,
 * compartments or ports, so a placement is built over a TEMPLATE: the
 * g3t layered geometry of the same scenario, which already carries
 * every box size, row, compartment and port offset. The steps:
 *
 * 1. Collapse the scenario to its top-level nodes (an edge that ends on
 *    a nested element or a port maps to its top-level owner; self-loops
 *    after mapping are dropped) and run `KosmeoLayout` with the preset
 *    and seed.
 * 2. Scale the point cloud so the median edge spans a box plus the
 *    layer gap, then remove overlaps deterministically (pairwise pushes
 *    along the axis of least penetration in a fixed order, then a
 *    uniform spread about the centroid if any pair is still too close).
 *    Every pair of top-level boxes ends at least `clearance` apart on
 *    one axis, so the router always has a corridor between them.
 * 3. For the directed presets (`layered`, `tree`) rotate or mirror the
 *    cloud so the mean edge runs along the selected flow.
 * 4. Shift each top-level box, its nested geometry and its ports by one
 *    offset (the shift `StructuralSvgView` applies for a drag) and route
 *    with `routeStructuralEdges` under the Lab's routing knobs.
 *
 * Pure apart from kosmeo itself (which is seeded): no randomness, no
 * clock. Same input, template, preset, seed and options give the same
 * geometry. The shell imports this module dynamically, so kosmeo loads
 * only when a kosmeo engine is first selected.
 */
import {
  UGM,
  routeStructuralEdges,
  type StructuralGeometry,
  type StructuralGraphInput,
  type StructuralNodeGeometry,
  type StructuralPortGeometry,
} from "@g3-toolkit/core";
import { KosmeoLayout, type KosmeoPreset } from "@g3-toolkit/core/kosmeo";

/** The Lab's routing knobs, passed through to `routeStructuralEdges`. */
export type KosmeoRouteOptions = NonNullable<
  Parameters<typeof routeStructuralEdges>[2]
>;

export interface KosmeoPlacementOptions {
  /** Flow the directed presets are turned to; also the router's. */
  direction: "RIGHT" | "DOWN";
  /** Minimum clearance between two top-level boxes (the layer gap). */
  clearance: number;
  /** false leaves `geometry.edges` unset (the Lab's "Routes: off"). */
  routeEdges?: boolean;
  /** Routing knobs (nudge, smartAttach, trackGap, ...). */
  route?: Omit<KosmeoRouteOptions, "direction">;
}

/** Presets whose placement has a flow axis the Flow control applies to. */
export const DIRECTED_KOSMEO_PRESETS: readonly KosmeoPreset[] = [
  "layered",
  "tree",
];

/** The top-level owner of every geometry node id: follow `parent` to a
 *  root, falling back to the `owner::child` id convention (the one
 *  `StructuralSvgView` uses when it shifts a dragged box). */
export function topLevelOwners(
  geometry: StructuralGeometry,
): Map<string, string> {
  const owner = new Map<string, string>();
  const resolve = (id: string, depth: number): string => {
    const known = owner.get(id);
    if (known !== undefined) return known;
    const g = geometry.nodes[id];
    let top: string;
    if (g?.parent !== undefined && depth < 64 && geometry.nodes[g.parent]) {
      top = resolve(g.parent, depth + 1);
    } else if (g !== undefined && g.kind !== "row" && g.parent === undefined) {
      top = id;
    } else {
      top = id.split("::")[0] ?? id;
    }
    owner.set(id, top);
    return top;
  };
  for (const id of Object.keys(geometry.nodes).sort()) resolve(id, 0);
  return owner;
}

interface Box {
  id: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1
    ? (s[m] as number)
    : ((s[m - 1] as number) + (s[m] as number)) / 2;
}

/** Positive gap needed between a and b on each axis (negative = overlap
 *  even after clearance). */
function separation(a: Box, b: Box, clearance: number) {
  const needX = (a.w + b.w) / 2 + clearance;
  const needY = (a.h + b.h) / 2 + clearance;
  return {
    needX,
    needY,
    dx: b.cx - a.cx,
    dy: b.cy - a.cy,
  };
}

function clear(a: Box, b: Box, clearance: number): boolean {
  const s = separation(a, b, clearance);
  return Math.abs(s.dx) >= s.needX - 1e-6 || Math.abs(s.dy) >= s.needY - 1e-6;
}

/**
 * Deterministic overlap removal. Pairwise pushes in a fixed (sorted id)
 * order, each pair split along the axis of least penetration; then, if
 * any pair still violates the clearance after the push rounds, ONE
 * uniform spread about the centroid by exactly the factor the worst
 * pair needs. A uniform spread can only increase every pairwise gap,
 * so the result is guaranteed clear (coincident centres were split
 * beforehand, so the factor is finite).
 */
export function removeOverlaps(boxes: Box[], clearance: number): void {
  // Split coincident centres by index so every pair has a direction.
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i] as Box;
      const b = boxes[j] as Box;
      if (Math.abs(a.cx - b.cx) < 1e-6 && Math.abs(a.cy - b.cy) < 1e-6) {
        b.cx += 1e-3 * (j - i);
        b.cy += 1e-3 * ((j * 7) % 5) + 1e-3;
      }
    }
  }
  const ROUNDS = 60;
  for (let round = 0; round < ROUNDS; round++) {
    let moved = false;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i] as Box;
        const b = boxes[j] as Box;
        if (clear(a, b, clearance)) continue;
        const s = separation(a, b, clearance);
        const px = s.needX - Math.abs(s.dx);
        const py = s.needY - Math.abs(s.dy);
        if (px <= py) {
          const sign = s.dx > 0 || (s.dx === 0 && i < j) ? 1 : -1;
          a.cx -= (sign * px) / 2;
          b.cx += (sign * px) / 2;
        } else {
          const sign = s.dy > 0 || (s.dy === 0 && i < j) ? 1 : -1;
          a.cy -= (sign * py) / 2;
          b.cy += (sign * py) / 2;
        }
        moved = true;
      }
    }
    if (!moved) return;
  }
  // Guarantee: uniform spread by the factor the worst pair needs.
  let factor = 1;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i] as Box;
      const b = boxes[j] as Box;
      if (clear(a, b, clearance)) continue;
      const s = separation(a, b, clearance);
      const fx = Math.abs(s.dx) > 0 ? s.needX / Math.abs(s.dx) : Infinity;
      const fy = Math.abs(s.dy) > 0 ? s.needY / Math.abs(s.dy) : Infinity;
      factor = Math.max(factor, Math.min(fx, fy) * (1 + 1e-9));
    }
  }
  if (factor > 1 && Number.isFinite(factor)) {
    const mx = boxes.reduce((t, b) => t + b.cx, 0) / boxes.length;
    const my = boxes.reduce((t, b) => t + b.cy, 0) / boxes.length;
    for (const b of boxes) {
      b.cx = mx + (b.cx - mx) * factor;
      b.cy = my + (b.cy - my) * factor;
    }
  }
}

/**
 * The root under which the most edges run one way along the levels.
 * Each candidate's breadth-first depth over the undirected graph
 * stands in for the level `tree` gives it; an edge agrees when it
 * goes one level down (root first) or, counted separately, one level
 * up (root last: an in-tree, which step 3's sign then turns). The
 * score is the larger count, so an out-tree roots at its source and
 * an in-tree at its sink. Ties go to the first id in `tops` order.
 */
export function flowRoot(
  tops: readonly string[],
  pairs: ReadonlyArray<readonly [string, string]>,
): string | undefined {
  const adj = new Map<string, string[]>(tops.map((id) => [id, []]));
  for (const [s, t] of pairs) {
    adj.get(s)?.push(t);
    adj.get(t)?.push(s);
  }
  let best: string | undefined;
  let bestScore = -1;
  for (const root of tops) {
    const depth = new Map<string, number>([[root, 0]]);
    const queue = [root];
    for (const u of queue) {
      const du = depth.get(u) ?? 0;
      for (const v of adj.get(u) ?? []) {
        if (depth.has(v)) continue;
        depth.set(v, du + 1);
        queue.push(v);
      }
    }
    let down = 0;
    let up = 0;
    for (const [s, t] of pairs) {
      const ds = depth.get(s);
      const dt = depth.get(t);
      if (ds === undefined || dt === undefined) continue;
      if (dt === ds + 1) down++;
      else if (ds === dt + 1) up++;
    }
    const score = Math.max(down, up);
    if (score > bestScore) {
      best = root;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Place the scenario's top-level boxes with a kosmeo preset over the
 * template geometry and route every edge with g3's router.
 */
export async function placeWithKosmeo(
  input: StructuralGraphInput,
  template: StructuralGeometry,
  preset: KosmeoPreset,
  seed: number,
  options: KosmeoPlacementOptions,
): Promise<StructuralGeometry> {
  const owners = topLevelOwners(template);
  const portOwner = new Map<string, string>();
  for (const n of input.nodes) {
    for (const p of n.ports ?? []) portOwner.set(p.id, n.id);
  }
  const ownerOfEnd = (node: string, port: string | undefined): string =>
    owners.get(port !== undefined ? (portOwner.get(port) ?? node) : node) ??
    owners.get(node) ??
    node.split("::")[0] ??
    node;

  // Top-level boxes in a canonical (sorted) order.
  const tops = Object.entries(template.nodes)
    .filter(([id, g]) => g.kind !== "row" && owners.get(id) === id)
    .map(([id]) => id)
    .sort();
  if (tops.length === 0) return { ...template, edges: {} };
  const topSet = new Set(tops);

  // 1. The collapsed top-level graph, as kosmeo takes it.
  const ugm = new UGM();
  for (const id of tops) ugm.addNode(id, { types: ["Box"] });
  const seen = new Set<string>();
  const pairs: Array<[string, string]> = [];
  for (const e of input.edges) {
    const s = ownerOfEnd(e.source, e.sourcePort);
    const t = ownerOfEnd(e.target, e.targetPort);
    if (s === t || !topSet.has(s) || !topSet.has(t)) continue;
    pairs.push([s, t]);
    const key = s < t ? `${s}\u0000${t}` : `${t}\u0000${s}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ugm.addEdge(s, t, { type: "link" });
  }
  // `tree` roots at kosmeo's PageRank pick unless told otherwise, and
  // a root that contradicts the edge direction leaves edges on both
  // sides of it that no single turn in step 3 can align. Root it where
  // the edges agree.
  const mainNode =
    preset === "tree" && pairs.length > 0 ? flowRoot(tops, pairs) : undefined;
  const points = await new KosmeoLayout({ preset, seed, mainNode }).compute(
    ugm,
  );

  // 2. Scale: the median edge spans a typical box plus the clearance.
  const tg = (id: string) => template.nodes[id] as StructuralNodeGeometry;
  const typical = median(
    tops.map((id) => Math.max(tg(id).width, tg(id).height)),
  );
  const pt = (id: string) => points.get(id) ?? { x: 0, y: 0 };
  let lengths = pairs.map(([s, t]) =>
    Math.hypot(pt(s).x - pt(t).x, pt(s).y - pt(t).y),
  );
  lengths = lengths.filter((l) => l > 1e-9);
  if (lengths.length === 0) {
    // No edges: scale by nearest-neighbour spacing instead.
    lengths = tops.flatMap((a, i) => {
      let best = Infinity;
      tops.forEach((b, j) => {
        if (i === j) return;
        const d = Math.hypot(pt(a).x - pt(b).x, pt(a).y - pt(b).y);
        if (d > 1e-9) best = Math.min(best, d);
      });
      return Number.isFinite(best) ? [best] : [];
    });
  }
  const unit = median(lengths) || 1;
  const scale = (typical + options.clearance) / unit;

  // 3. Directed presets: turn the cloud so the mean edge runs along
  //    the selected flow (RIGHT = +x, DOWN = +y).
  let rx = (p: { x: number; y: number }) => p.x;
  let ry = (p: { x: number; y: number }) => p.y;
  if (DIRECTED_KOSMEO_PRESETS.includes(preset) && pairs.length > 0) {
    // kosmeo 0.4.0 stacks the levels of both presets on y (measured:
    // every point sits on a multiple of the level spacing in y). The
    // tests check the turned result, so a kosmeo upgrade that moves
    // the level axis fails there rather than drawing sideways. The
    // flow sign is the mean edge's along y: `layered` runs its edges
    // toward -y, and `tree` is rooted by flowRoot above so its edges
    // all run one way; a zero sum keeps kosmeo's own sense (root first).
    const flowIsY = true;
    let m = 0;
    for (const [s, t] of pairs) m += pt(t).y - pt(s).y;
    const sign = m < 0 ? -1 : 1;
    const wantY = options.direction === "DOWN";
    // `along` is the flow coordinate made positive; `across` the other.
    const along = (p: { x: number; y: number }) => sign * (flowIsY ? p.y : p.x);
    const across = (p: { x: number; y: number }) => (flowIsY ? p.x : p.y);
    rx = wantY ? across : along;
    ry = wantY ? along : across;
  }
  const boxes: Box[] = tops.map((id) => ({
    id,
    cx: rx(pt(id)) * scale,
    cy: ry(pt(id)) * scale,
    w: tg(id).width,
    h: tg(id).height,
  }));
  removeOverlaps(boxes, options.clearance);

  // Anchor the placement at the template's top-left corner.
  const minX = Math.min(...boxes.map((b) => b.cx - b.w / 2));
  const minY = Math.min(...boxes.map((b) => b.cy - b.h / 2));
  const ox = Math.min(...tops.map((id) => tg(id).x));
  const oy = Math.min(...tops.map((id) => tg(id).y));
  const offset = new Map<string, { dx: number; dy: number }>();
  for (const b of boxes) {
    const g = tg(b.id);
    // Rounded to keep the document free of float noise.
    offset.set(b.id, {
      dx: Math.round(b.cx - b.w / 2 - minX + ox - g.x),
      dy: Math.round(b.cy - b.h / 2 - minY + oy - g.y),
    });
  }

  // 4. One shift per top-level node over its nested geometry and ports.
  const nodes: Record<string, StructuralNodeGeometry> = {};
  for (const [id, g] of Object.entries(template.nodes)) {
    const off = offset.get(owners.get(id) ?? id);
    nodes[id] = off ? { ...g, x: g.x + off.dx, y: g.y + off.dy } : { ...g };
  }
  const ports: Record<string, StructuralPortGeometry> = {};
  for (const [id, p] of Object.entries(template.ports ?? {})) {
    const own = portOwner.get(id) ?? owners.get(p.node) ?? p.node;
    const off = offset.get(owners.get(own) ?? own);
    ports[id] = off ? { ...p, x: p.x + off.dx, y: p.y + off.dy } : { ...p };
  }
  const placed: StructuralGeometry = {
    version: 1,
    nodes,
    ports,
    headerHeight: template.headerHeight,
  };
  if (options.routeEdges === false) return placed;
  const routes = routeStructuralEdges(input, placed, {
    ...options.route,
    direction: options.direction,
  });
  return { ...placed, edges: routes };
}
