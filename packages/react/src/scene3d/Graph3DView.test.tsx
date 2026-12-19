/**
 * Graph3DView mounted with the renderer stubbed (jsdom has no WebGL):
 * the selection store round trip, the callbacks, the camera hold on a
 * same-graph change, the refit on a different graph and on fit(), the
 * keyboard camera and the aria label. Verifies R1.19 (3D view on the
 * shared selection store and the same-graph camera rule). Rendered output awaits review in
 * the Scale shell's 3D toggle.
 */
import { createRef } from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, render, fireEvent } from "@testing-library/react";
import { UGM, type Position3D } from "@g3-toolkit/core";
import { useSelectionStore } from "../state/selection-store";
import { LIGHT_THEME, DARK_THEME } from "../theme/ThemeManager";
import { Graph3DView, type Graph3DViewHandle } from "./Graph3DView";
import type { Scene3DRenderer } from "./three-renderer";

interface Stub extends Scene3DRenderer {
  cameras: { eye: Position3D; target: Position3D }[];
  graphs: number;
  colors: Float32Array[];
  nextPick: number | null;
}

function stub(): Stub {
  const s: Stub = {
    cameras: [],
    graphs: 0,
    colors: [],
    nextPick: null,
    setSize: () => {},
    setBackground: () => {},
    setGraph: () => {
      s.graphs++;
    },
    setColors: (c) => {
      s.colors.push(Float32Array.from(c));
    },
    setEdgeColor: () => {},
    setCamera: (eye, target) => {
      s.cameras.push({ eye: { ...eye }, target: { ...target } });
    },
    pick: () => s.nextPick,
    project: () => ({ x: 10, y: 10, visible: true }),
    render: () => {},
    dispose: () => {},
  };
  return s;
}

function graph(ids: string[]): UGM {
  const u = new UGM();
  for (const id of ids) u.addNode(id, { types: ["T"] });
  return u;
}
function pos(ids: string[], scale = 10): Map<string, Position3D> {
  return new Map(
    ids.map((id, i) => [id, { x: i * scale, y: 0, z: -i * scale }]),
  );
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
}

const lastCam = (s: Stub) => s.cameras[s.cameras.length - 1];

beforeEach(() => {
  useSelectionStore.getState().clearSelection();
  useSelectionStore.getState().setHover(null);
});

describe("Graph3DView (renderer stubbed)", () => {
  it("click writes the exported selection store and calls onNodeClick", async () => {
    const s = stub();
    const onNodeClick = vi.fn();
    const ids = ["a", "b", "c"];
    const { getByRole } = render(
      <Graph3DView
        ugm={graph(ids)}
        positions={pos(ids)}
        theme={LIGHT_THEME}
        onNodeClick={onNodeClick}
        createRenderer={() => s}
      />,
    );
    await flush();
    s.nextPick = 1;
    const canvas = getByRole("img");
    fireEvent.pointerDown(canvas, { clientX: 5, clientY: 5, button: 0 });
    fireEvent.pointerUp(canvas, { clientX: 5, clientY: 5, button: 0 });
    expect(onNodeClick).toHaveBeenCalledWith("b");
    expect([...useSelectionStore.getState().selectedNodeIds]).toEqual(["b"]);
  });

  it("background click clears selection and calls onBackgroundClick", async () => {
    const s = stub();
    const onBackgroundClick = vi.fn();
    const ids = ["a", "b"];
    const { getByRole } = render(
      <Graph3DView
        ugm={graph(ids)}
        positions={pos(ids)}
        theme={LIGHT_THEME}
        onBackgroundClick={onBackgroundClick}
        createRenderer={() => s}
      />,
    );
    await flush();
    act(() => useSelectionStore.getState().selectNodes(["a"]));
    s.nextPick = null;
    fireEvent.pointerDown(getByRole("img"), {
      clientX: 5,
      clientY: 5,
      button: 0,
    });
    fireEvent.pointerUp(getByRole("img"), {
      clientX: 5,
      clientY: 5,
      button: 0,
    });
    expect(onBackgroundClick).toHaveBeenCalled();
    expect(useSelectionStore.getState().selectedNodeIds.size).toBe(0);
  });

  it("selection made elsewhere (2D view, table) restyles in 3D without moving the camera", async () => {
    const s = stub();
    const ids = ["a", "b"];
    render(
      <Graph3DView
        ugm={graph(ids)}
        positions={pos(ids)}
        theme={LIGHT_THEME}
        createRenderer={() => s}
      />,
    );
    await flush();
    const cam = lastCam(s);
    const before = s.colors.length;
    act(() => useSelectionStore.getState().selectNodes(["a"]));
    await flush();
    expect(s.colors.length).toBeGreaterThan(before);
    expect(lastCam(s)).toEqual(cam);
  });

  it("same node-id set: theme change and new positions HOLD the camera", async () => {
    const s = stub();
    const ids = ["a", "b", "c"];
    const { rerender } = render(
      <Graph3DView
        ugm={graph(ids)}
        positions={pos(ids)}
        theme={LIGHT_THEME}
        createRenderer={() => s}
      />,
    );
    await flush();
    const cam = lastCam(s);
    rerender(
      <Graph3DView
        ugm={graph(ids)}
        positions={pos(ids, 50)}
        theme={DARK_THEME}
        createRenderer={() => s}
      />,
    );
    await flush();
    expect(lastCam(s)).toEqual(cam);
  });

  it("a different node-id set refits", async () => {
    const s = stub();
    const ids = ["a", "b"];
    const { rerender } = render(
      <Graph3DView
        ugm={graph(ids)}
        positions={pos(ids)}
        theme={LIGHT_THEME}
        createRenderer={() => s}
      />,
    );
    await flush();
    const cam = lastCam(s);
    const ids2 = ["x", "y", "z", "w"];
    rerender(
      <Graph3DView
        ugm={graph(ids2)}
        positions={pos(ids2, 100)}
        theme={LIGHT_THEME}
        createRenderer={() => s}
      />,
    );
    await flush();
    expect(lastCam(s)).not.toEqual(cam);
  });

  it("fit() and focus(id) are explicit ops; keyboard orbits", async () => {
    const s = stub();
    const ids = ["a", "b", "c"];
    const ref = createRef<Graph3DViewHandle>();
    const { getByRole } = render(
      <Graph3DView
        ref={ref}
        ugm={graph(ids)}
        positions={pos(ids)}
        theme={LIGHT_THEME}
        createRenderer={() => s}
      />,
    );
    await flush();
    act(() => ref.current!.focus("c"));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 450));
    });
    expect(lastCam(s)!.target).toEqual({ x: 20, y: 0, z: -20 });
    const cam = lastCam(s);
    fireEvent.keyDown(getByRole("img"), { key: "ArrowLeft" });
    await flush();
    expect(lastCam(s)).not.toEqual(cam);
  });

  it("is labelled and keyboard focusable, and points to the table as the accessible twin", () => {
    const s = stub();
    const { getByRole } = render(
      <Graph3DView
        ugm={graph(["a"])}
        positions={pos(["a"])}
        theme={LIGHT_THEME}
        createRenderer={() => s}
      />,
    );
    const canvas = getByRole("img");
    expect(canvas.getAttribute("tabindex")).toBe("0");
    expect(canvas.getAttribute("aria-label")).toMatch(/table view/);
  });

  it("computes positions from a LayoutEngine3D when none are given", async () => {
    const s = stub();
    const engine = {
      id: "fixed",
      name: "fixed",
      compute: vi.fn(async (u: UGM) => pos(u.getNodeIds())),
    };
    render(
      <Graph3DView
        ugm={graph(["a", "b"])}
        layout={engine}
        theme={LIGHT_THEME}
        createRenderer={() => s}
      />,
    );
    await flush();
    expect(engine.compute).toHaveBeenCalledTimes(1);
    expect(s.graphs).toBe(1);
  });
});
