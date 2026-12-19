/**
 * Executable twin of docs/wiring-guide.md "Draw the graph in 3D
 * (Graph3DView, optional)". jsdom has no WebGL, so the view mounts with
 * its renderer stubbed; the kosmeo 3D layout and the instance buffers
 * it feeds run for real (the REAL kosmeo package). Rendered output is
 * reviewed in the Scale shell's 2D/3D toggle.
 */
import { createRef } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, fireEvent, act } from "@testing-library/react";
import { UGM } from "@g3-toolkit/core";
import { KosmeoLayout3D } from "@g3-toolkit/core/kosmeo";
import { useSelectionStore } from "@g3-toolkit/react";
import {
  Graph3DView,
  buildIndex,
  instanceMatrices,
  type Graph3DViewHandle,
  type Scene3DRenderer,
} from "@g3-toolkit/react/scene3d";

function ugm(): UGM {
  const g = new UGM();
  for (let i = 0; i < 12; i++) g.addNode(`n${i}`, { types: ["Node"] });
  for (let i = 0; i < 12; i++) {
    g.addEdge(`n${i}`, `n${(i + 1) % 12}`, { type: "next" });
  }
  return g;
}

function stubRenderer(pickIndex: number | null): Scene3DRenderer {
  return {
    setSize: () => {},
    setBackground: () => {},
    setGraph: () => {},
    setColors: () => {},
    setEdgeColor: () => {},
    setCamera: () => {},
    pick: () => pickIndex,
    project: () => ({ x: 0, y: 0, visible: true }),
    render: () => {},
    dispose: () => {},
  };
}

describe("Graph3DView (guide: Draw the graph in 3D)", () => {
  it("kosmeo 3D positions feed the instance buffers deterministically", async () => {
    const g = ugm();
    const a = await new KosmeoLayout3D({ preset: "cone", seed: 7 }).compute(g);
    const b = await new KosmeoLayout3D({ preset: "tree", seed: 7 }).compute(g);
    const idx = buildIndex(g);
    expect(Array.from(instanceMatrices(idx, b))).toEqual(
      Array.from(instanceMatrices(idx, a)),
    );
  });

  it("a 3D click selects in the shared store, so 2D views and the table follow", async () => {
    const g = ugm();
    const positions = await new KosmeoLayout3D({ seed: 7 }).compute(g);
    const onNodeClick = vi.fn();
    const ref = createRef<Graph3DViewHandle>();
    const { getByRole } = render(
      <Graph3DView
        ref={ref}
        ugm={g}
        positions={positions}
        onNodeClick={onNodeClick}
        createRenderer={() => stubRenderer(3)}
      />,
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    const canvas = getByRole("img");
    fireEvent.pointerDown(canvas, { clientX: 1, clientY: 1, button: 0 });
    fireEvent.pointerUp(canvas, { clientX: 1, clientY: 1, button: 0 });
    expect(onNodeClick).toHaveBeenCalledWith("n3");
    expect(useSelectionStore.getState().selectedNodeIds.has("n3")).toBe(true);
    expect(typeof ref.current?.fit).toBe("function");
    expect(typeof ref.current?.focus).toBe("function");
  });
});
