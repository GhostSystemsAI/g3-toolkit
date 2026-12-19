/**
 * Graph3DView (R1.19): g3's own 3D graph renderer, on three.js (the optional
 * peer `three`, opt-in through `@g3-toolkit/react/scene3d`).
 *
 * It keeps the toolkit's three integration channels:
 *  - stores: a click writes the exported `useSelectionStore`, hover
 *    writes its hover slot, and the view reads both back, so selecting
 *    in a 2D view or the table highlights here and the reverse;
 *  - props/callbacks: `onNodeClick`, `onNodeHover`, `onBackgroundClick`;
 *  - versioned JSON is untouched (the input is the UGM).
 *
 * Colour comes from the SAME resolution the svg/canvas2d adapters use
 * (`resolved`, the StyleEngine's VisualAttributes), else the live
 * theme's palette; theme, spec, selection and hover changes are a
 * colour-buffer rewrite, never a camera or position change (D15).
 *
 * Accessibility: the canvas is keyboard-operable (arrows orbit,
 * Shift+arrows pan, +/- zoom, f fits) and labelled, and
 * `prefers-reduced-motion` turns camera tweens off. A WebGL canvas is
 * NOT screen-reader navigable; the table view over the same UGM and
 * selection store is the accessible twin.
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  prefersReducedMotion,
  type LayoutEngine3D,
  type Position3D,
  type UGM,
  type VisualAttributes,
} from "@g3-toolkit/core";
import { useSelectionStore } from "../state/selection-store";
import { useThemeStore } from "../theme/ThemeManager";
import {
  applyCameraOp,
  boundingSphere,
  buildIndex,
  cameraKeyOp,
  edgeSegments,
  fitOrbit,
  focusOrbit,
  instanceColors,
  instanceMatrices,
  labelIds,
  labelText,
  nodeRadius,
  nodeSetKey,
  orbitEye,
  pan as panOrbit,
  pickToNodeId,
  refitDecision,
  rotate,
  zoom,
  type OrbitState,
  type Scene3DTheme,
} from "./scene3d-model";
import {
  createThreeRenderer,
  FOV_DEG,
  type Scene3DRenderer,
} from "./three-renderer";

/** A kosmeo 3D layout request. `preset` takes a 2D or 3D kosmeo name. */
export interface Graph3DKosmeoLayout {
  engine: "kosmeo";
  preset?: string;
  seed?: number;
}

export interface Graph3DViewProps {
  /** The graph, as CytoscapeCanvas takes it. Its node-id set is the
   *  same-graph key: a new UGM with the same ids keeps the camera. */
  ugm: UGM;
  /** Host-computed positions. Wins over `layout`. */
  positions?: ReadonlyMap<string, Position3D>;
  /** Compute positions: kosmeo (needs the optional peer `kosmeo`) or
   *  any LayoutEngine3D. Changing it is an explicit op: the camera refits. */
  layout?: Graph3DKosmeoLayout | LayoutEngine3D;
  /** StyleEngine output, the svg/canvas2d adapter contract. */
  resolved?: ReadonlyMap<string, VisualAttributes>;
  /** Node radius by id (world units); default 4. */
  sizes?: ReadonlyMap<string, number>;
  /** Theme slice; defaults to the live ThemeManager theme. */
  theme?: Scene3DTheme;
  onNodeClick?: (nodeId: string) => void;
  onNodeHover?: (nodeId: string | null) => void;
  onBackgroundClick?: () => void;
  /** Layout failures (kosmeo missing, engine error). */
  onLayoutError?: (error: Error) => void;
  /** Called with the wall time of each rendered frame, in ms. */
  onFrame?: (ms: number) => void;
  /** Labels for the N nodes nearest the camera (plus hover/selection). */
  labelBudget?: number;
  "aria-label"?: string;
  className?: string;
  style?: CSSProperties;
  "data-testid"?: string;
  /** @internal jsdom seam: no WebGL there, so tests pass a stub. */
  createRenderer?: (canvas: HTMLCanvasElement) => Scene3DRenderer;
}

/** Imperative camera ops (the explicit ops that may refit). */
export interface Graph3DViewHandle {
  fit(): void;
  focus(nodeId: string): void;
}

const TWEEN_MS = 350;
const CLICK_SLOP_PX = 4;

function isEngine(l: Graph3DViewProps["layout"]): l is LayoutEngine3D {
  return typeof (l as LayoutEngine3D | undefined)?.compute === "function";
}

function layoutKey(l: Graph3DViewProps["layout"]): string {
  if (!l) return "";
  if (isEngine(l)) return `engine:${l.id}`;
  return `kosmeo:${l.preset ?? "classic"}:${l.seed ?? ""}`;
}

async function runLayout(
  ugm: UGM,
  layout: Graph3DKosmeoLayout | LayoutEngine3D,
): Promise<Map<string, Position3D>> {
  if (isEngine(layout)) return layout.compute(ugm);
  // Lazy: the kosmeo adapter (and kosmeo itself) load only when asked for.
  const { KosmeoLayout3D } = await import("@g3-toolkit/core/kosmeo");
  return new KosmeoLayout3D({
    preset: layout.preset as never,
    seed: layout.seed,
  }).compute(ugm);
}

export const Graph3DView = forwardRef<Graph3DViewHandle, Graph3DViewProps>(
  function Graph3DView(props, ref) {
    const {
      ugm,
      positions: hostPositions,
      layout,
      resolved,
      sizes,
      onNodeClick,
      onNodeHover,
      onBackgroundClick,
      onLayoutError,
      onFrame,
      labelBudget = 12,
      className,
      style,
      createRenderer = createThreeRenderer,
    } = props;
    const liveTheme = useThemeStore((s) => s.theme);
    const theme = props.theme ?? liveTheme;
    const selected = useSelectionStore((s) => s.selectedNodeIds);
    const hovered = useSelectionStore((s) => s.hoveredNodeId);

    const wrapRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const labelRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<Scene3DRenderer | null>(null);
    const sizeRef = useRef({ width: 1, height: 1 });
    const orbitRef = useRef<OrbitState | null>(null);
    const graphKeyRef = useRef<string | null>(null);
    const explicitFitRef = useRef(false);
    const frameRef = useRef<number | null>(null);
    const tweenRef = useRef<number | null>(null);

    const index = useMemo(() => buildIndex(ugm), [ugm]);
    const graphKey = useMemo(() => nodeSetKey(index.ids), [index]);

    // ── positions: host map, else the layout ──────────────────────
    const [computed, setComputed] = useState<Map<string, Position3D> | null>(
      null,
    );
    const lKey = layoutKey(layout);
    const layoutRef = useRef(layout);
    layoutRef.current = layout;
    useEffect(() => {
      if (hostPositions || !layoutRef.current) return;
      let live = true;
      runLayout(ugm, layoutRef.current).then(
        (p) => {
          if (!live) return;
          setComputed(p);
        },
        (e: unknown) => {
          if (live)
            onLayoutError?.(e instanceof Error ? e : new Error(String(e)));
        },
      );
      return () => {
        live = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on layout CONTENT, not identity
    }, [ugm, lKey, hostPositions]);
    // A layout change is an explicit op: refit when its positions land.
    const prevLKey = useRef(lKey);
    if (prevLKey.current !== lKey) {
      prevLKey.current = lKey;
      explicitFitRef.current = true;
    }
    const positions = hostPositions ?? computed;

    // ── rendering ────────────────────────────────────────────────
    const drawLabels = useCallback(() => {
      const el = labelRef.current;
      const r = rendererRef.current;
      const o = orbitRef.current;
      if (!el || !r || !o || !positions) return;
      const { width, height } = sizeRef.current;
      const sel = useSelectionStore.getState();
      const ids = labelIds(
        positions,
        orbitEye(o),
        sel.selectedNodeIds,
        sel.hoveredNodeId,
        labelBudget,
      );
      const parts: string[] = [];
      el.replaceChildren();
      for (const id of ids) {
        const p = positions.get(id);
        if (!p) continue;
        const s = r.project(p, width, height);
        if (!s.visible || s.x < 0 || s.y < 0 || s.x > width || s.y > height)
          continue;
        const span = document.createElement("span");
        span.className = "g3t-scene3d-label";
        span.textContent = labelText(id, ugm, resolved);
        span.dataset.nodeId = id;
        span.style.cssText = `position:absolute;left:${s.x}px;top:${s.y - 14}px;transform:translateX(-50%);pointer-events:none;white-space:nowrap;font-size:11px;color:${theme.nodeLabelColor};text-shadow:0 0 3px ${theme.canvasBg}`;
        el.appendChild(span);
        parts.push(id);
      }
      el.dataset.labels = String(parts.length);
    }, [positions, ugm, resolved, theme, labelBudget]);

    const requestRender = useCallback(() => {
      if (frameRef.current !== null) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        const r = rendererRef.current;
        const o = orbitRef.current;
        if (!r || !o) return;
        const t0 = performance.now();
        r.setCamera(orbitEye(o), o.target);
        r.render();
        drawLabels();
        onFrame?.(performance.now() - t0);
      });
    }, [drawLabels, onFrame]);

    const setOrbit = useCallback(
      (next: OrbitState, tween: boolean) => {
        if (tweenRef.current !== null) cancelAnimationFrame(tweenRef.current);
        tweenRef.current = null;
        const from = orbitRef.current;
        if (!tween || !from || prefersReducedMotion()) {
          orbitRef.current = next;
          requestRender();
          return;
        }
        const t0 = performance.now();
        const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / TWEEN_MS);
          const e = 1 - (1 - k) ** 3;
          orbitRef.current = {
            target: {
              x: lerp(from.target.x, next.target.x, e),
              y: lerp(from.target.y, next.target.y, e),
              z: lerp(from.target.z, next.target.z, e),
            },
            distance: lerp(from.distance, next.distance, e),
            theta: lerp(from.theta, next.theta, e),
            phi: lerp(from.phi, next.phi, e),
          };
          requestRender();
          tweenRef.current = k < 1 ? requestAnimationFrame(step) : null;
        };
        step();
      },
      [requestRender],
    );

    const fitNow = useCallback(
      (tween: boolean) => {
        if (!positions) return;
        const o = orbitRef.current;
        setOrbit(
          fitOrbit(
            boundingSphere(positions),
            FOV_DEG,
            o ? { theta: o.theta, phi: o.phi } : undefined,
          ),
          tween,
        );
      },
      [positions, setOrbit],
    );

    // Renderer lifetime: one per mount.
    useEffect(() => {
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap) return;
      const r = createRenderer(canvas);
      rendererRef.current = r;
      const resize = () => {
        const width = Math.max(1, wrap.clientWidth);
        const height = Math.max(1, wrap.clientHeight);
        sizeRef.current = { width, height };
        r.setSize(width, height, Math.min(2, window.devicePixelRatio || 1));
        requestRender();
      };
      resize();
      const ro =
        typeof ResizeObserver === "function"
          ? new ResizeObserver(resize)
          : null;
      ro?.observe(wrap);
      return () => {
        ro?.disconnect();
        if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
        if (tweenRef.current !== null) cancelAnimationFrame(tweenRef.current);
        frameRef.current = null;
        tweenRef.current = null;
        r.dispose();
        rendererRef.current = null;
        graphKeyRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- one renderer per mount
    }, []);

    // Geometry: positions or graph changed. The camera HOLDS unless the
    // node-id set changed, this is the first mount, or an explicit op.
    useEffect(() => {
      const r = rendererRef.current;
      if (!r || !positions) return;
      const st = useSelectionStore.getState();
      r.setGraph(
        instanceMatrices(index, positions, sizes),
        instanceColors(
          index,
          ugm,
          resolved,
          theme,
          st.selectedNodeIds,
          st.hoveredNodeId,
        ),
        edgeSegments(ugm, positions),
      );
      const reason = refitDecision(
        graphKeyRef.current,
        graphKey,
        explicitFitRef.current,
      );
      graphKeyRef.current = graphKey;
      explicitFitRef.current = false;
      if (reason) fitNow(reason === "explicit");
      else requestRender();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- colours restyle in the effect below
    }, [index, positions, sizes, graphKey]);

    // Restyle in place: theme, spec (resolved), selection, hover.
    useEffect(() => {
      const r = rendererRef.current;
      if (!r || !positions) return;
      r.setColors(
        instanceColors(index, ugm, resolved, theme, selected, hovered),
      );
      r.setEdgeColor(theme.edgeColor);
      r.setBackground(theme.canvasBg);
      requestRender();
    }, [
      index,
      ugm,
      resolved,
      theme,
      selected,
      hovered,
      positions,
      requestRender,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        fit: () => fitNow(true),
        focus: (id: string) => {
          const p = positions?.get(id);
          const o = orbitRef.current;
          if (!p || !o) return;
          setOrbit(focusOrbit(o, p, nodeRadius(id, sizes)), true);
        },
      }),
      [fitNow, positions, setOrbit, sizes],
    );

    // ── pointer + keyboard ────────────────────────────────────────
    const drag = useRef<{
      x: number;
      y: number;
      sx: number;
      sy: number;
      button: number;
      shift: boolean;
    } | null>(null);
    const hoverFrame = useRef<number | null>(null);

    const pickAt = useCallback(
      (clientX: number, clientY: number): string | null => {
        const r = rendererRef.current;
        const canvas = canvasRef.current;
        if (!r || !canvas) return null;
        const rect = canvas.getBoundingClientRect();
        const w = rect.width || sizeRef.current.width;
        const h = rect.height || sizeRef.current.height;
        const ndcX = ((clientX - rect.left) / w) * 2 - 1;
        const ndcY = -(((clientY - rect.top) / h) * 2 - 1);
        return pickToNodeId(index, r.pick(ndcX, ndcY));
      },
      [index],
    );

    const onPointerDown = (e: React.PointerEvent) => {
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        sx: e.clientX,
        sy: e.clientY,
        button: e.button,
        shift: e.shiftKey,
      };
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: React.PointerEvent) => {
      const d = drag.current;
      const o = orbitRef.current;
      if (d && o) {
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        d.x = e.clientX;
        d.y = e.clientY;
        const { height } = sizeRef.current;
        if (d.button === 2 || d.shift)
          setOrbit(panOrbit(o, -dx / height, dy / height), false);
        else setOrbit(rotate(o, -dx * 0.008, -dy * 0.008), false);
        return;
      }
      const cx = e.clientX;
      const cy = e.clientY;
      if (hoverFrame.current !== null) return;
      hoverFrame.current = requestAnimationFrame(() => {
        hoverFrame.current = null;
        const id = pickAt(cx, cy);
        const store = useSelectionStore.getState();
        if (id !== store.hoveredNodeId) {
          store.setHover(id);
          onNodeHover?.(id);
        }
      });
    };
    const onPointerUp = (e: React.PointerEvent) => {
      const d = drag.current;
      drag.current = null;
      if (!d || d.button !== 0) return;
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > CLICK_SLOP_PX)
        return;
      const id = pickAt(e.clientX, e.clientY);
      const store = useSelectionStore.getState();
      if (id) {
        if (e.shiftKey || e.metaKey || e.ctrlKey) store.toggleNodeSelection(id);
        else store.selectNodes([id]);
        onNodeClick?.(id);
      } else {
        store.clearSelection();
        onBackgroundClick?.();
      }
    };
    const onPointerLeave = () => {
      if (useSelectionStore.getState().hoveredNodeId !== null) {
        useSelectionStore.getState().setHover(null);
        onNodeHover?.(null);
      }
    };
    const onWheel = (e: React.WheelEvent) => {
      const o = orbitRef.current;
      if (!o) return;
      setOrbit(zoom(o, Math.exp(e.deltaY * 0.001)), false);
    };
    const onKeyDown = (e: React.KeyboardEvent) => {
      const op = cameraKeyOp(e.key, e.shiftKey);
      const o = orbitRef.current;
      if (!op || !o) return;
      e.preventDefault();
      if (op.kind === "fit") fitNow(true);
      else setOrbit(applyCameraOp(o, op), false);
    };

    return (
      <div
        ref={wrapRef}
        className={["g3t-scene3d", className].filter(Boolean).join(" ")}
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          overflow: "hidden",
          ...style,
        }}
        data-testid={props["data-testid"]}
      >
        <canvas
          ref={canvasRef}
          role="img"
          tabIndex={0}
          aria-label={
            props["aria-label"] ??
            `3D graph view, ${index.ids.length} nodes. Arrow keys orbit, Shift+arrows pan, plus and minus zoom, F fits. Use the table view for a screen-reader navigable list.`
          }
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            touchAction: "none",
            outlineOffset: 2,
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
          onWheel={onWheel}
          onKeyDown={onKeyDown}
          onContextMenu={(e) => e.preventDefault()}
        />
        <div
          ref={labelRef}
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
        />
      </div>
    );
  },
);
