/**
 * Routing Lab shell: an instrumentation bench for the structural
 * engine's edge routing. The sidebar lists adversarial scenarios
 * (scenarios.ts), the canvas renders the laid-out scene through the
 * SVG structural view (the geometry document drawn verbatim), and the
 * inspector grades the routed polylines live (quality.ts): routed
 * coverage, crossings, bends, orthogonality, and hard violations
 * (a route through a box it neither starts nor ends at).
 *
 * The knobs re-run the SAME scenario under different layout budgets
 * (size, direction, layer gap, routes on/off), so a reviewer can watch
 * the quality numbers move as the corridor supply changes. The Engine
 * row exposes every live routing switch (owner ask 2026-08-14): nudge
 * (default ON here so separation is evaluable), the long-edge
 * perimeter threshold, router anchor, placement/layering strategies,
 * and an effort preset over the phase time budgets.
 *
 * Anchor pitch (2026-08-18) is a layout option like the rest, but it
 * addresses CAPACITY rather than route shape and is worth separating
 * in the reviewer's head. The plain fan divides a side by `count + 1`
 * with no floor, so a small box taking many edges spaces them below
 * arrowhead width. Setting a pitch floors the separation and wraps the
 * outermost edges around the corners. Off by default here, matching
 * the library, because the bench exists to make the default visible.
 *
 * NO BUNDLING CONTROL, deliberately (removed 2026-08-18 after review).
 * Force-directed bundling assumes point-like nodes; this view has
 * compartmented boxes with declared ports, and FDEB ignores ports, box
 * geometry and obstacles by construction, so on Port Storm it drew
 * long diagonals out of port anchors across the boxes. It has a proper
 * home on the force canvas in the Scale surface, where the nodes are
 * point-like and the edges are long and roughly parallel. Do not
 * re-add it here without revisiting that.
 *
 * PLACEMENT ENGINES ARE SELECTABLE (A26, 2026-12-19). The "Placement
 * engine" control swaps the engine that places the boxes: `g3t
 * layered` (the default, byte-identical to before) or any of the
 * kosmeo 2D presets. kosmeo places the TOP-LEVEL boxes over the
 * layered geometry as a template (sizes, compartments, ports), and
 * g3's own router draws every edge with this Lab's routing knobs
 * (kosmeo-placement.ts), so the quality panel compares engines on the
 * same scenario. kosmeo loads by dynamic import on first selection;
 * a load or placement failure is shown in the canvas and the Lab
 * falls back to `g3t layered`. Under kosmeo the layered-only controls
 * are disabled and Re-layout advances the kosmeo seed.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { StructuralSvgView, useStructuralLayout } from "@g3-toolkit/react";
import type { StructuralSvgViewProps } from "@g3-toolkit/react";
import type { KosmeoPreset } from "@g3-toolkit/core/kosmeo";
import type {
  StructuralGeometry,
  StructuralGraphInput,
  StructuralLayoutOptions,
} from "@g3-toolkit/core";
import { publishScene } from "../testing/e2e-hooks";
import {
  DEFAULT_ROUTING_SCENARIO,
  ROUTING_SCENARIOS,
  type ScenarioSize,
} from "./scenarios";
import { gradeRoutes, type RouteQuality } from "./quality";
import { ROUTING_STYLES } from "./routing-styles";
import { CapabilityBubble } from "../components/CapabilityCallout";

const LAYER_GAPS = { compact: 40, default: 80, wide: 140 } as const;
type LayerGap = keyof typeof LAYER_GAPS;

/** Long-edge perimeter policy threshold (longEdgeNear): how many
 *  near-obstacle boxes make an edge prefer the outside perimeter.
 *  "off" maps to Infinity (the documented rollback value). */
const LONG_EDGE = {
  off: Number.POSITIVE_INFINITY,
  eager: 8,
  default: 12,
  conservative: 20,
} as const;
type LongEdge = keyof typeof LONG_EDGE;

/** Minimum px between adjacent anchors on one side (anchorPitch),
 *  overflowing around the corners once a side saturates. `undefined`
 *  is the library default: the plain fan divides the side by
 *  `count + 1` with no floor, so a small box taking many edges spaces
 *  them below arrowhead width. Fan-In Bus at Large is the case to
 *  watch: 17 arrivals on a 52px Collector land 2.9px apart with this
 *  off. 12 matches the arrowhead scale; 20 is deliberately coarse so
 *  the corner overflow is easy to see. */
const ANCHOR_PITCH = {
  off: undefined,
  snug: 8,
  default: 12,
  loose: 20,
} as const;
type AnchorPitch = keyof typeof ANCHOR_PITCH;

/** Nudge separation presets: the track gap the post-pass spreads
 *  parallel runs to, paired with the ceiling on how wide a corridor
 *  may grow to hold them.
 *
 *  They ship as PAIRS on purpose. The corridor gap is
 *  `min(factor * layerSpacing, demand * trackGap + 2 * clearance)`, so
 *  at the default 80px layer spacing the cap binds above 28 edges per
 *  corridor and everything past that is spread across a fixed 240px no
 *  matter how wide the tracks were asked to be. Raising trackGap 8 to
 *  12 on its own therefore does NOTHING to a 40-edge corridor (6.0px
 *  before and after) while shrinking the fully-served range from 28
 *  edges to 19. The factor is what bites at scale.
 *
 *  Measured effective gap on a 40-edge corridor: default 6.0px,
 *  roomy 8.0px, wide 10.0px.
 *
 *  The track gap is also the threshold at which the pass decides two
 *  runs are crowded enough to separate at all, so raising it widens
 *  both the spacing it produces AND the set of runs it will touch. */
const NUDGE_SPACING = {
  default: { trackGap: undefined, factor: undefined },
  roomy: { trackGap: 12, factor: 4 },
  wide: { trackGap: 16, factor: 5 },
} as const;
type NudgeSpacing = keyof typeof NUDGE_SPACING;

/** A* bend-penalty presets. Higher values make the router prefer straighter
 *  (fewer-corner) routes at the cost of longer total path length. Default 30
 *  matches the router's built-in default; 80 and 160 give progressively
 *  straighter results. Exposed so the Wide-separation setting is legible. */
const BEND_PENALTIES = {
  default: undefined, // routeOrthogonal default (30)
  high: 80,
  max: 160,
} as const;
type BendPenaltyPreset = keyof typeof BEND_PENALTIES;

/** Effort presets over the engine's anytime phase budgets (PRF-001
 *  allocation is the default; high trades latency for quality). */
const EFFORTS = {
  low: {
    layeringBudgetMs: 40,
    orderingBudgetMs: 30,
    routingBudgetMs: 40,
    maxSweeps: 4,
  },
  default: {},
  high: {
    layeringBudgetMs: 400,
    orderingBudgetMs: 300,
    routingBudgetMs: 400,
    maxSweeps: 24,
  },
} as const;
type Effort = keyof typeof EFFORTS;

type Placement = "brandes-koepf" | "median";

/** Placement engines (A26): the built-in layered engine, then every
 *  kosmeo 2D preset (all twelve produce a usable routed placement on
 *  every scenario; planning/routing-lab-kosmeo-engines.md has the
 *  measured route quality per preset). Listed here rather than read
 *  from KOSMEO_PRESETS so the shell does not load the kosmeo adapter
 *  until one is selected; a test checks the two lists agree. */
export type PlacementEngine = "g3t" | KosmeoPreset;
export const PLACEMENT_ENGINES: ReadonlyArray<{
  id: PlacementEngine;
  label: string;
}> = [
  { id: "g3t", label: "g3t layered" },
  { id: "layered", label: "kosmeo: layered" },
  { id: "tree", label: "kosmeo: tree" },
  { id: "stress", label: "kosmeo: stress" },
  { id: "classic", label: "kosmeo: classic" },
  { id: "kosmeo", label: "kosmeo: energy" },
  { id: "radial", label: "kosmeo: radial" },
  { id: "multilevel", label: "kosmeo: multilevel" },
  { id: "springs", label: "kosmeo: springs" },
  { id: "focus", label: "kosmeo: focus" },
  { id: "grouped", label: "kosmeo: grouped" },
  { id: "balloon", label: "kosmeo: balloon" },
  { id: "circle", label: "kosmeo: circle" },
];

/** kosmeo's own default seed; Re-layout under kosmeo adds one. */
const KOSMEO_SEED = 7;
type Layering = "network-simplex" | "coffman-graham" | "tight-tree";

/** Categorical palette for per-edge coloring (A9: same-gray edges made
 *  crossings untraceable). Hues picked for pairwise contrast on the
 *  near-black canvas; assignment cycles by edge index, deterministic
 *  because scenario generators are. */
const EDGE_PALETTE = [
  "#38bdf8",
  "#f472b6",
  "#4ade80",
  "#fbbf24",
  "#a78bfa",
  "#fb7185",
  "#34d399",
  "#fb923c",
  "#e879f9",
  "#22d3ee",
  "#facc15",
  "#818cf8",
  "#f87171",
  "#a3e635",
] as const;
type ColorMode = "rainbow" | "mono";

/** The SVG preview fills the canvas host via a ResizeObserver on the
 *  wrapper (the MR-11 pattern from the MBSE shell; jsdom has no
 *  ResizeObserver, so the default size carries tests). */
function SizedStructuralSvg({
  scene,
  direction,
  dragRouteOptions,
  onEdgeClick,
}: {
  scene: { input: StructuralGraphInput; geometry: StructuralGeometry };
  direction: "RIGHT" | "DOWN";
  /** The Lab's routing knobs, so a drag re-routes the way the
   *  layout did instead of with the library defaults. */
  dragRouteOptions: StructuralSvgViewProps["dragRouteOptions"];
  /** An edge click reports its id; any other click reports null so
   *  the shell can clear a pinned trace. */
  onEdgeClick: (edgeId: string | null) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({
    w: 960,
    h: 560,
  });
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        setSize({ w: Math.round(r.width), h: Math.round(r.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={hostRef} style={{ width: "100%", height: "100%" }}>
      <StructuralSvgView
        direction={direction}
        dragRouteOptions={dragRouteOptions}
        input={scene.input}
        geometry={scene.geometry}
        width={size.w}
        height={size.h}
        onElementClick={(info) => {
          const h = info.hit;
          onEdgeClick(h !== null && h.kind === "edge" ? h.elementId : null);
        }}
        data-testid="rlab-structural-svg"
      />
    </div>
  );
}

function MetricRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn" | "bad";
}) {
  const toneClass =
    tone === "ok"
      ? "rlab-ok"
      : tone === "warn"
        ? "rlab-warn"
        : tone === "bad"
          ? "rlab-bad"
          : "";
  return (
    <div className="rlab-metric-row">
      <span className="rlab-metric-label">{label}</span>
      <span className={`rlab-metric-value rlab-mono ${toneClass}`}>
        {value}
      </span>
    </div>
  );
}

export function RoutingShell({ onBack }: { onBack: () => void }) {
  const [scenarioId, setScenarioId] = useState(DEFAULT_ROUTING_SCENARIO.id);
  const scenario =
    ROUTING_SCENARIOS.find((s) => s.id === scenarioId) ??
    DEFAULT_ROUTING_SCENARIO;
  const [size, setSize] = useState<ScenarioSize>("M");
  const [direction, setDirection] = useState<"auto" | "RIGHT" | "DOWN">("auto");
  const [layerGap, setLayerGap] = useState<LayerGap>("default");
  const [routeMode, setRouteMode] = useState<"orthogonal" | "off">(
    "orthogonal",
  );
  const routeEdges = routeMode === "orthogonal";
  // Nudge defaults ON in the lab (owner ruling A35, 2026-08-14) even
  // though the library default is still false: the bench exists to
  // evaluate separation, so the post-pass must be visible by default.
  const [nudge, setNudge] = useState(true);
  // RF-B (owner Jake, 2026-08-21): crossing-aware attachment refinement
  // (within-side reorder + side flip). Library default is false; the
  // lab exposes it default ON so reviewers see the refined attachment
  // without a knob hunt.
  const [smartAttach, setSmartAttach] = useState(true);
  const [longEdge, setLongEdge] = useState<LongEdge>("default");
  const [anchor, setAnchor] = useState<"source" | "target">("source");
  // Minimum separation between anchors on one side, with overflow
  // around the corners once a side fills. Library default is off (the
  // plain fan divides the side by count+1 with no floor), and the
  // bench exists to make that visible, so "off" is the first option
  // rather than a hidden default.
  const [pitch, setPitch] = useState<AnchorPitch>("off");
  // Track gap + corridor cap, as a pair. Defaults to the library
  // values so the bench keeps showing what a host gets untouched.
  const [spacing, setSpacing] = useState<NudgeSpacing>("default");
  const [placement, setPlacement] = useState<Placement>("brandes-koepf");
  const [layering, setLayering] = useState<Layering>("network-simplex");
  const [effort, setEffort] = useState<Effort>("default");
  // A26: the engine that places the boxes. "g3t" is today's layered
  // pass; anything else is a kosmeo preset over the layered template.
  const [engine, setEngine] = useState<PlacementEngine>("g3t");
  const kosmeoPreset: KosmeoPreset | null = engine === "g3t" ? null : engine;
  const [kosmeoSeed, setKosmeoSeed] = useState(KOSMEO_SEED);
  const [kosmeoScene, setKosmeoScene] = useState<{
    key: string;
    input: StructuralGraphInput;
    geometry: StructuralGeometry;
  } | null>(null);
  // A failed kosmeo load or placement: shown in the canvas area while
  // the Lab falls back to the layered engine (never a blank canvas).
  const [kosmeoError, setKosmeoError] = useState<string | null>(null);
  const [bendPreset, setBendPreset] = useState<BendPenaltyPreset>("default");
  const [colorMode, setColorMode] = useState<ColorMode>("rainbow");
  // A9 (owner: "line crossovers are hard to tail"): a clicked edge
  // pins a trace (everything else dims); clicking anything that is
  // not an edge clears it. Hover tracing is pure CSS (ROUTING_STYLES).
  const [tracedEdge, setTracedEdge] = useState<string | null>(null);

  // A54 / brief 25: Re-layout is REAL work, not a nonce. The
  // structural engine's `orderLayers` is deterministic barycenter +
  // transpose from a canonical initial permutation, so a bare rebuild
  // lands byte-identical positions. Instead we drive the opt-in
  // seeded crossing-aware restarts. A FIXED seed with an INCREASING
  // restart count means each press adds a deterministic batch of
  // new candidate initial permutations to the already-tried set (the
  // first candidate is always the deterministic default order), so
  // best-crossings monotonically DECREASES or holds. Repeated presses
  // converge to the best seen, they do not oscillate worse.
  const RELAYOUT_SEED = 0xc0ded;
  const RELAYOUT_STEP = 6;
  const RELAYOUT_CAP = 16;
  const [orderRestarts, setOrderRestarts] = useState<number | undefined>(
    undefined,
  );
  const input: StructuralGraphInput = useMemo(
    () => scenario.build(size),
    [scenario, size],
  );
  // A new graph invalidates a pinned edge id; drop the trace (the
  // documented adjust-state-during-render pattern, as in the SVG
  // view's fit reset).
  const [lastInput, setLastInput] = useState(input);
  if (lastInput !== input) {
    setLastInput(input);
    setTracedEdge(null);
    // A new scenario resets the Re-layout accumulator so the fresh
    // scene lays out with the byte-identical default pass first; the
    // reviewer starts from the same baseline every scenario.
    setOrderRestarts(undefined);
    setKosmeoSeed(KOSMEO_SEED);
  }
  const dir = direction === "auto" ? scenario.direction : direction;
  const options: Omit<StructuralLayoutOptions, "sketch"> = useMemo(
    () => ({
      direction: dir,
      layerSpacing: LAYER_GAPS[layerGap],
      routeEdges,
      nudge,
      smartAttach,
      longEdgeNear: LONG_EDGE[longEdge],
      anchor,
      // undefined for "off", which is exactly the library default.
      anchorPitch: ANCHOR_PITCH[pitch],
      trackGap: NUDGE_SPACING[spacing].trackGap,
      corridorMaxGapFactor: NUDGE_SPACING[spacing].factor,
      bendPenalty: BEND_PENALTIES[bendPreset],
      placement,
      layering,
      ...EFFORTS[effort],
      // Only set when the user has pressed Re-layout at least once.
      // Unset (undefined) preserves the byte-identical default pass.
      ...(orderRestarts !== undefined
        ? { orderSeed: RELAYOUT_SEED, orderRestarts }
        : {}),
    }),
    [
      dir,
      layerGap,
      routeEdges,
      nudge,
      smartAttach,
      longEdge,
      anchor,
      pitch,
      spacing,
      bendPreset,
      placement,
      layering,
      effort,
      orderRestarts,
    ],
  );

  // The layered scene. Under a kosmeo engine it is the TEMPLATE the
  // placement reuses for box sizes, compartments and port offsets.
  const { structural: layeredScene } = useStructuralLayout(input, options);
  // The routing subset of `options`, so a node drag re-routes with
  // the knobs the layout used (nudge in particular). A kosmeo
  // placement is routed with exactly these too.
  const dragRouteOptions = useMemo(
    () => ({
      nudge: options.nudge ?? false,
      smartAttach: options.smartAttach,
      longEdgeNear: options.longEdgeNear,
      anchor: options.anchor,
      anchorPitch: options.anchorPitch,
      trackGap: options.trackGap,
      bendPenalty: options.bendPenalty,
    }),
    [options],
  );

  const kosmeoKey =
    kosmeoPreset === null
      ? null
      : JSON.stringify([
          kosmeoPreset,
          kosmeoSeed,
          dir,
          LAYER_GAPS[layerGap],
          routeEdges,
          dragRouteOptions,
          String(options.longEdgeNear),
        ]);
  useEffect(() => {
    if (kosmeoPreset === null || kosmeoKey === null) return;
    if (layeredScene === null) return;
    let cancelled = false;
    const template = layeredScene;
    // Dynamic import: kosmeo (and its adapter) load only when a kosmeo
    // engine is first selected, as in the Scale shell.
    import("./kosmeo-placement")
      .then((m) =>
        m.placeWithKosmeo(
          template.input,
          template.geometry,
          kosmeoPreset,
          kosmeoSeed,
          {
            direction: dir,
            clearance: LAYER_GAPS[layerGap],
            routeEdges,
            route: dragRouteOptions,
          },
        ),
      )
      .then((geometry) => {
        if (cancelled) return;
        setKosmeoError(null);
        setKosmeoScene({ key: kosmeoKey, input: template.input, geometry });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        setKosmeoError(`kosmeo (${kosmeoPreset}) failed: ${msg}`);
        setEngine("g3t");
      });
    return () => {
      cancelled = true;
    };
    // kosmeoKey carries every placement input but the template.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kosmeoKey, layeredScene]);

  // The scene on screen: the layered one, or the kosmeo placement once
  // it is ready for the current inputs (null while it computes).
  const scene = useMemo(
    () =>
      kosmeoPreset === null
        ? layeredScene
        : kosmeoScene !== null &&
            kosmeoScene.key === kosmeoKey &&
            kosmeoScene.input === layeredScene?.input
          ? { input: kosmeoScene.input, geometry: kosmeoScene.geometry }
          : null,
    [kosmeoPreset, layeredScene, kosmeoScene, kosmeoKey],
  );
  publishScene("routing", scene);
  const layeredOnly =
    kosmeoPreset === null
      ? undefined
      : "Read only by the g3t layered engine; a kosmeo engine places the boxes.";

  const quality: RouteQuality | null = useMemo(
    () => (scene ? gradeRoutes(scene.input, scene.geometry) : null),
    [scene],
  );

  /**
   * Clicking the pinned edge again unpins it.
   *
   * This is the only in-canvas escape from a pinned trace.
   * `useElementPointerEvents` resolves a click through the hit test and
   * DROPS it when nothing is hit, so a click on empty canvas never
   * reaches a handler and the old "click empty canvas to clear" was
   * unreachable. The Clear button in the Trace panel is the
   * discoverable escape; this is the convenient one.
   */
  const handleEdgeClick = (id: string | null): void => {
    setTracedEdge((cur) => (id !== null && id === cur ? null : id));
  };

  // Per-edge stroke colors + pinned-trace emphasis as generated CSS.
  // CSS rules beat SVG presentation attributes, so the demo restyles
  // the view's data-ssv-* contract without a library change. Arrow
  // heads take stroke only (a fill rule would solidify hollow heads).
  const edgeCss = useMemo(() => {
    const rules: string[] = [];
    if (scene && colorMode === "rainbow") {
      scene.input.edges.forEach((e, i) => {
        const c = EDGE_PALETTE[i % EDGE_PALETTE.length];
        rules.push(
          `.rlab-canvas-host [data-ssv-edge-path="${e.id}"],` +
            `.rlab-canvas-host [data-ssv-arrow^="${e.id}:"]` +
            `{ stroke: ${c}; }`,
        );
      });
    }
    if (tracedEdge !== null) {
      rules.push(
        `.rlab-canvas-host g[data-ssv-edge]:not([data-ssv-edge="${tracedEdge}"])` +
          ` path { opacity: 0.1; }`,
      );
      rules.push(
        `.rlab-canvas-host [data-ssv-edge-path="${tracedEdge}"]` +
          `{ stroke-width: 3.5; }`,
      );
    }
    return rules.join("\n");
  }, [scene, colorMode, tracedEdge]);

  const tracedMeta = useMemo(
    () =>
      tracedEdge !== null
        ? input.edges.find((e) => e.id === tracedEdge)
        : undefined,
    [tracedEdge, input.edges],
  );

  return (
    <div className="rlab-shell">
      <style>{ROUTING_STYLES}</style>
      {edgeCss.length > 0 && (
        <style data-testid="rlab-edge-css">{edgeCss}</style>
      )}

      <header className="rlab-topbar">
        <button type="button" className="rlab-back" onClick={onBack}>
          {"←"} Scenarios
        </button>
        <button
          type="button"
          className="rlab-back"
          data-testid="rlab-relayout"
          onClick={() =>
            kosmeoPreset !== null
              ? setKosmeoSeed((sd) => sd + 1)
              : setOrderRestarts((r) =>
                  Math.min(RELAYOUT_CAP, (r ?? 1) + RELAYOUT_STEP),
                )
          }
          title={
            kosmeoPreset !== null
              ? `Advance the kosmeo seed (now ${kosmeoSeed}) and place again.`
              : "Add more seeded initial-order candidates and keep the arrangement with the lowest crossing count."
          }
        >
          Re-layout
        </button>
        {quality && (
          <span
            className="rlab-mono"
            data-testid="rlab-crossings"
            style={{ marginLeft: 8, fontSize: 12, opacity: 0.85 }}
          >
            crossings: {quality.crossings}
          </span>
        )}
        <div className="rlab-wordmark">
          <b>Routing Lab</b>
          <span>edge-routing stress bench</span>
        </div>
        <div className="rlab-title">
          <span className="rlab-badge rlab-mono">STRESS</span>
          {scenario.title}
        </div>
      </header>

      <div className="rlab-body">
        <aside className="rlab-sidebar">
          <div className="rlab-panel-head">Scenarios</div>
          {ROUTING_SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              data-testid={`rlab-scenario-${s.id}`}
              className={`rlab-scenario${s.id === scenario.id ? " rlab-active" : ""}`}
              onClick={() => setScenarioId(s.id)}
            >
              <b>{s.title}</b>
              <span>{s.subtitle}</span>
            </button>
          ))}
        </aside>

        <main className="rlab-canvas-wrap">
          <div className="rlab-toolbar">
            <span>
              <label htmlFor="rlab-size">Size</label>
              <select
                id="rlab-size"
                data-testid="rlab-size-select"
                value={size}
                onChange={(e) => setSize(e.target.value as ScenarioSize)}
              >
                <option value="S">Small</option>
                <option value="M">Medium</option>
                <option value="L">Large</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-direction">Flow</label>
              <select
                id="rlab-direction"
                value={direction}
                onChange={(e) =>
                  setDirection(e.target.value as "auto" | "RIGHT" | "DOWN")
                }
              >
                <option value="auto">Scenario default</option>
                <option value="RIGHT">Right</option>
                <option value="DOWN">Down</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-gap">Layer gap</label>
              <select
                id="rlab-gap"
                value={layerGap}
                onChange={(e) => setLayerGap(e.target.value as LayerGap)}
              >
                <option value="compact">Compact (40)</option>
                <option value="default">Default (80)</option>
                <option value="wide">Wide (140)</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-routes">Routes</label>
              <select
                id="rlab-routes"
                value={routeMode}
                onChange={(e) =>
                  setRouteMode(e.target.value as "orthogonal" | "off")
                }
              >
                <option value="orthogonal">Routed (orthogonal)</option>
                <option value="off">Off (taxi)</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-colors">Colors</label>
              <select
                id="rlab-colors"
                data-testid="rlab-colors-select"
                value={colorMode}
                onChange={(e) => setColorMode(e.target.value as ColorMode)}
              >
                <option value="rainbow">Per-edge</option>
                <option value="mono">Monochrome</option>
              </select>
            </span>
          </div>
          <div className="rlab-toolbar rlab-toolbar-engine">
            <span className="rlab-toolbar-tag rlab-mono">ENGINE</span>
            <span title="The engine that places the boxes. g3t layered is the built-in layered pass; a kosmeo preset places the top-level boxes over the layered geometry (sizes, ports) and g3's router draws every edge with the knobs on this row, so the quality panel compares engines on the same scenario.">
              <label htmlFor="rlab-engine">Placement engine</label>
              <select
                id="rlab-engine"
                data-testid="rlab-engine-select"
                value={engine}
                onChange={(e) => {
                  setKosmeoError(null);
                  setEngine(e.target.value as PlacementEngine);
                }}
              >
                {PLACEMENT_ENGINES.map((en) => (
                  <option key={en.id} value={en.id}>
                    {en.label}
                  </option>
                ))}
              </select>
            </span>
            <span>
              <label htmlFor="rlab-nudge">Nudge</label>
              <input
                id="rlab-nudge"
                type="checkbox"
                data-testid="rlab-nudge-toggle"
                checked={nudge}
                onChange={(e) => setNudge(e.target.checked)}
              />
            </span>
            <span title="RF-B: crossing-aware attachment refinement. Within-side reorder + per-edge side flip, accepted only on a strict crossing reduction (countCrossings oracle). Library default off; the lab exposes it default on so the refined attachment is visible.">
              <label htmlFor="rlab-smart-attach">Smart attach</label>
              <input
                id="rlab-smart-attach"
                type="checkbox"
                data-testid="rlab-smart-attach-toggle"
                checked={smartAttach}
                onChange={(e) => setSmartAttach(e.target.checked)}
              />
            </span>
            <span title="Track gap the nudge post-pass spreads parallel runs to, paired with the ceiling on how wide a corridor may grow to hold them. They move together on purpose: the corridor gap is min(factor * layerSpacing, demand * trackGap + 2 * clearance), so past roughly 28 edges per corridor the cap binds and a wider track gap alone changes nothing. Effective gap on a 40-edge corridor: Default 6px, Roomy 8px, Wide 10px.">
              <label htmlFor="rlab-spacing">Separation</label>
              <select
                id="rlab-spacing"
                data-testid="rlab-spacing-select"
                value={spacing}
                onChange={(e) => setSpacing(e.target.value as NudgeSpacing)}
              >
                <option value="default">Default (8 / 3x)</option>
                <option value="roomy">Roomy (12 / 4x)</option>
                <option value="wide">Wide (16 / 5x)</option>
              </select>
            </span>
            <span title="A* bend penalty: higher values make the router prefer straighter (fewer-corner) routes. Default 30; High 80; Max 160. Particularly useful at Wide separation where loose penalty allows unnecessary corners.">
              <label htmlFor="rlab-bend-penalty">Straightness</label>
              <select
                id="rlab-bend-penalty"
                data-testid="rlab-bend-penalty-select"
                value={bendPreset}
                onChange={(e) =>
                  setBendPreset(e.target.value as BendPenaltyPreset)
                }
              >
                <option value="default">Default (30)</option>
                <option value="high">High (80)</option>
                <option value="max">Max (160)</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-longedge">Perimeter</label>
              <select
                id="rlab-longedge"
                data-testid="rlab-longedge-select"
                value={longEdge}
                onChange={(e) => setLongEdge(e.target.value as LongEdge)}
              >
                <option value="off">Off</option>
                <option value="eager">Eager (8)</option>
                <option value="default">Default (12)</option>
                <option value="conservative">Conservative (20)</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-anchor">Anchor</label>
              <select
                id="rlab-anchor"
                data-testid="rlab-anchor-select"
                value={anchor}
                onChange={(e) =>
                  setAnchor(e.target.value as "source" | "target")
                }
              >
                <option value="source">Source</option>
                <option value="target">Target</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-pitch">Anchor pitch</label>
              <select
                id="rlab-pitch"
                data-testid="rlab-pitch-select"
                value={pitch}
                onChange={(e) => setPitch(e.target.value as AnchorPitch)}
              >
                <option value="off">Off</option>
                <option value="snug">Snug (8)</option>
                <option value="default">Default (12)</option>
                <option value="loose">Loose (20)</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-placement">Placement</label>
              <select
                id="rlab-placement"
                data-testid="rlab-placement-select"
                disabled={layeredOnly !== undefined}
                title={layeredOnly}
                value={placement}
                onChange={(e) => setPlacement(e.target.value as Placement)}
              >
                <option value="brandes-koepf">Brandes-Koepf</option>
                <option value="median">Median</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-layering">Layering</label>
              <select
                id="rlab-layering"
                data-testid="rlab-layering-select"
                disabled={layeredOnly !== undefined}
                title={layeredOnly}
                value={layering}
                onChange={(e) => setLayering(e.target.value as Layering)}
              >
                <option value="network-simplex">Network simplex</option>
                <option value="coffman-graham">Coffman-Graham</option>
                <option value="tight-tree">Tight tree</option>
              </select>
            </span>
            <span>
              <label htmlFor="rlab-effort">Effort</label>
              <select
                id="rlab-effort"
                data-testid="rlab-effort-select"
                disabled={layeredOnly !== undefined}
                title={layeredOnly}
                value={effort}
                onChange={(e) => setEffort(e.target.value as Effort)}
              >
                <option value="low">Low (fast)</option>
                <option value="default">Default</option>
                <option value="high">High (quality)</option>
              </select>
            </span>
          </div>
          <div className="rlab-canvas-host">
            {kosmeoError !== null && (
              <div
                className="rlab-empty"
                role="alert"
                data-testid="rlab-engine-error"
                style={{
                  position: "absolute",
                  inset: "8px auto auto 8px",
                  zIndex: 2,
                }}
              >
                {kosmeoError}. Showing g3t layered instead.
              </div>
            )}
            {scene ? (
              <SizedStructuralSvg
                scene={scene}
                direction={dir}
                dragRouteOptions={dragRouteOptions}
                onEdgeClick={handleEdgeClick}
              />
            ) : (
              <div className="rlab-empty">
                {kosmeoPreset !== null ? "Placing" : "Laying out"}{" "}
                {scenario.title}
                {kosmeoPreset !== null ? ` with kosmeo: ${kosmeoPreset}` : ""}
                {"…"}
              </div>
            )}
          </div>
        </main>

        <aside className="rlab-inspector">
          <div className="rlab-panel-head">Route quality</div>
          <div className="rlab-section" data-testid="rlab-metrics">
            {quality ? (
              <>
                <MetricRow
                  label="Edges routed"
                  value={`${quality.routed} / ${quality.routed + quality.unrouted}`}
                  tone={quality.unrouted === 0 ? "ok" : "warn"}
                />
                <MetricRow
                  label="Box violations"
                  value={String(quality.violations)}
                  tone={quality.violations === 0 ? "ok" : "bad"}
                />
                <MetricRow
                  label="Diagonal segments"
                  value={String(quality.diagonalSegments)}
                  tone={quality.diagonalSegments === 0 ? "ok" : "warn"}
                />
                <MetricRow
                  label="Crossings"
                  value={String(quality.crossings)}
                />
                <MetricRow label="Bends" value={String(quality.bends)} />
                <MetricRow
                  label="Total route length"
                  value={`${Math.round(quality.totalLength)} px`}
                />
                <MetricRow
                  label="Graph"
                  value={`${input.nodes.length} n / ${input.edges.length} e`}
                />
              </>
            ) : (
              <p>Waiting for layout…</p>
            )}
          </div>

          <div className="rlab-panel-head">Trace</div>
          <div className="rlab-section" data-testid="rlab-trace">
            {tracedMeta !== undefined ? (
              <>
                <MetricRow label="Edge" value={tracedMeta.id} />
                <MetricRow
                  label="Path"
                  value={`${tracedMeta.source} → ${tracedMeta.target}`}
                  tone="ok"
                />
                <p style={{ marginTop: 8 }}>
                  Everything else is dimmed. Click the edge again, or use Clear.
                </p>
                {/* An explicit affordance, because the canvas cannot
                    offer one. `useElementPointerEvents` resolves a
                    click through the hit test and DROPS it when
                    nothing is hit, so a click on empty canvas never
                    reaches a handler and "click empty canvas to
                    clear" was never reachable. Toggling on re-click
                    below covers the common case; this covers the
                    rest. */}
                <button
                  type="button"
                  className="rlab-back"
                  data-testid="rlab-trace-clear"
                  onClick={() => setTracedEdge(null)}
                >
                  Clear trace
                </button>
              </>
            ) : (
              <p>
                Hover an edge to isolate it through the crossings; click it to
                pin the trace.
              </p>
            )}
          </div>

          <div className="rlab-panel-head">What this stresses</div>
          <div className="rlab-section">
            <p>{scenario.description}</p>
            <ul className="rlab-stress">
              {scenario.stresses.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>

          <CapabilityBubble
            accent="#fb7185"
            items={[
              {
                mechanism: "layoutStructural",
                anchor: "lay-out-a-structural-uml-style-view",
                how: "lays out each stress graph and emits obstacle-aware edge routes.",
              },
              {
                mechanism: "KosmeoLayout + routeStructuralEdges",
                how: "placement engines are selectable: a kosmeo preset places the boxes and g3's router draws the edges, graded by the same panel.",
              },
              {
                mechanism: "StructuralSvgView",
                how: "draws the geometry document verbatim, routes included.",
              },
              {
                mechanism: "polylineIntersectsBoxes",
                how: "grades every route against the scene's boxes: a hit is a hard violation.",
              },
            ]}
          />
        </aside>
      </div>
    </div>
  );
}
