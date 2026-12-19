/**
 * 3D Graph shell (Jake A24, 2026-12-19): the landing-menu entry for
 * the three.js view. It draws the seeded 8,000-node graph through
 * `Graph3DView` (`@g3-toolkit/react/scene3d`) with the kosmeo 3D
 * presets, reusing the Scale shell's Scale3D panel. `three` and the
 * kosmeo engine load only when this card is opened.
 */
import { useMemo } from "react";
import { generateScaleGraph } from "../scale/generate";
import { Scale3D } from "../scale/Scale3D";

export function Graph3DShell({ onBack }: { onBack?: () => void }) {
  const ugm = useMemo(() => generateScaleGraph(), []);
  return (
    <div
      data-testid="graph3d-shell"
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          padding: "8px 12px",
          display: "flex",
          gap: 12,
          alignItems: "center",
        }}
      >
        {onBack && (
          <button type="button" onClick={onBack}>
            Back to examples
          </button>
        )}
        <strong>3D Graph</strong>
        <span style={{ opacity: 0.7, fontSize: 12 }}>
          Drag to orbit, wheel to zoom, click a node to select. Arrows orbit, +
          / - zoom, f fits.
        </span>
      </div>
      <div style={{ position: "relative", flex: 1 }}>
        <Scale3D ugm={ugm} />
      </div>
    </div>
  );
}
