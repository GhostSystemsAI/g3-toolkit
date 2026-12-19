/**
 * The Scale shell's 3D mode (Jake A11, 2026-12-19): the FULL seeded
 * graph (every member node, not the supernodes) drawn by Graph3DView
 * from `@g3-toolkit/react/scene3d`, laid out by kosmeo in 3D. Loaded
 * lazily, so `three` and the kosmeo engine reach the page only when
 * the reviewer flips the 2D/3D toggle.
 *
 * Selection is the shared store: a node picked here is selected in
 * every other view over the same ids. The preset selector lists the
 * kosmeo 3D names; choosing one is an explicit op and refits. The
 * header shows the MEASURED mean and worst frame time of the last
 * 60 rendered frames. Rendered output awaits owner review.
 */
import { lazy, Suspense, useCallback, useRef, useState } from "react";
import type { UGM } from "@g3-toolkit/core";
import { KOSMEO_PRESETS_3D } from "@g3-toolkit/core/kosmeo";
import type { Graph3DViewHandle } from "@g3-toolkit/react/scene3d";

const Graph3DView = lazy(() =>
  import("@g3-toolkit/react/scene3d").then((m) => ({ default: m.Graph3DView })),
);

const btn = {
  font: "inherit",
  fontSize: 11,
  padding: "3px 10px",
  border: "1px solid #7ee081",
  borderRadius: 4,
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
} as const;

export function Scale3D({ ugm }: { ugm: UGM }) {
  const [preset, setPreset] = useState<string>("classic");
  const [error, setError] = useState<string | null>(null);
  const [frame, setFrame] = useState<{ mean: number; max: number } | null>(
    null,
  );
  const samples = useRef<number[]>([]);
  const ref = useRef<Graph3DViewHandle>(null);
  const onFrame = useCallback((ms: number) => {
    const s = samples.current;
    s.push(ms);
    if (s.length > 60) s.shift();
    if (s.length % 10 === 0) {
      setFrame({
        mean: s.reduce((a, b) => a + b, 0) / s.length,
        max: Math.max(...s),
      });
    }
  }, []);
  const n = ugm.getNodeIds().length;

  return (
    <div style={{ position: "absolute", inset: 0 }} data-testid="scale-3d">
      <div
        style={{
          position: "absolute",
          top: 6,
          left: 6,
          zIndex: 5,
          display: "flex",
          gap: 8,
          alignItems: "center",
          fontSize: 11,
        }}
      >
        <label>
          3D layout{" "}
          <select
            data-testid="scale-3d-preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            style={{ font: "inherit", fontSize: 11 }}
          >
            {KOSMEO_PRESETS_3D.map((p) => (
              <option key={p} value={p}>
                kosmeo 3D: {p}
              </option>
            ))}
          </select>
        </label>
        <button type="button" style={btn} onClick={() => ref.current?.fit()}>
          Fit
        </button>
        <span data-testid="scale-3d-frame" style={{ opacity: 0.75 }}>
          {n.toLocaleString()} nodes.{" "}
          {frame
            ? `Frame ${frame.mean.toFixed(1)} ms mean, ${frame.max.toFixed(1)} ms worst (last 60, measured live).`
            : "Laying out in 3D..."}
        </span>
        {error && <span style={{ color: "#f87171" }}>{error}</span>}
      </div>
      <Suspense
        fallback={<div style={{ padding: 40 }}>Loading 3D view...</div>}
      >
        <Graph3DView
          ref={ref}
          ugm={ugm}
          layout={{ engine: "kosmeo", preset, seed: 7 }}
          onFrame={onFrame}
          onLayoutError={(e) => setError(e.message)}
          labelBudget={8}
        />
      </Suspense>
    </div>
  );
}
