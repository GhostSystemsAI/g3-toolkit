/**
 * CytoscapeCanvas `layout="kosmeo"` wiring (cytoscape mocked, as in
 * CytoscapeCanvas.test.tsx). Pins: a host that does not ask for kosmeo
 * gets fcose exactly as before; with kosmeo the instance is built ONCE,
 * after the preset's engine entry arrives, with that entry as the
 * layout's engine; an unregistered kosmeo warns instead of silently
 * running another engine; a same-graph rerender does not re-init.
 * The real engine is exercised in src/kosmeo/kosmeo-register.test.ts.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, cleanup } from "@testing-library/react";
import { UGM } from "@g3-toolkit/core";
import cytoscapeMock from "cytoscape";
import {
  resetKosmeoRuntimeForTests,
  setKosmeoEngineLoader,
  KOSMEO_UNREGISTERED_MESSAGE,
} from "./kosmeo-runtime";

const mockCy = {
  on: vi.fn(),
  one: vi.fn(),
  removeListener: vi.fn(),
  destroy: vi.fn(),
  nodes: vi.fn(() => ({ length: 2, forEach: vi.fn() })),
  edges: vi.fn(() => ({ length: 1, forEach: vi.fn() })),
  batch: vi.fn((fn: () => void) => fn()),
  style: vi.fn(() => ({ fromJson: vi.fn(() => ({ update: vi.fn() })) })),
  getElementById: vi.fn(() => ({ nonempty: () => false })),
  fit: vi.fn(),
  pan: vi.fn(() => ({ x: 0, y: 0 })),
  zoom: vi.fn(() => 1),
  viewport: vi.fn(),
  elements: vi.fn(() => ({
    removeClass: vi.fn(),
    addClass: vi.fn(),
    forEach: vi.fn(),
  })),
  $id: vi.fn(() => ({ empty: () => true, json: vi.fn() })),
  remove: vi.fn(),
  collection: vi.fn(() => ({})),
  add: vi.fn(),
};

vi.mock("cytoscape", () => ({
  default: vi.fn(() => mockCy),
  __esModule: true,
}));
vi.mock("cytoscape-fcose", () => ({ default: vi.fn(), __esModule: true }));

const { CytoscapeCanvas } = await import("./CytoscapeCanvas");

type InitCall = [{ layout: Record<string, unknown> }];
const calls = () =>
  (cytoscapeMock as unknown as { mock: { calls: InitCall[] } }).mock.calls;

function graph(): UGM {
  const ugm = new UGM();
  ugm.addNode("a", { types: ["X"] });
  ugm.addNode("b", { types: ["X"] });
  ugm.addEdge("a", "b", { type: "r" });
  return ugm;
}

beforeEach(() => {
  vi.clearAllMocks();
  resetKosmeoRuntimeForTests();
});
afterEach(() => {
  cleanup();
  resetKosmeoRuntimeForTests();
});

describe("CytoscapeCanvas layout=kosmeo", () => {
  it("a host that does not ask for kosmeo still gets fcose, with no kosmeo keys", () => {
    render(<CytoscapeCanvas ugm={graph()} />);
    expect(calls()).toHaveLength(1);
    const layout = calls()[0]![0].layout;
    // fcose, or cose where the mocked cytoscape has no `use` to
    // register fcose with: the pre-kosmeo default either way.
    expect(["fcose", "cose"]).toContain(layout.name);
    expect(layout.engine).toBeUndefined();
    expect(layout.preset).toBeUndefined();
  });

  it("builds once, after the preset's engine entry loads, with that entry as the engine", async () => {
    const engine = { tag: "fake-engine" };
    const loader = vi.fn(() => Promise.resolve(engine));
    setKosmeoEngineLoader(loader);
    const ugm = graph();
    const { rerender } = render(
      <CytoscapeCanvas
        ugm={ugm}
        layout="kosmeo"
        layoutOptions={{ preset: "multilevel", seed: 3 }}
      />,
    );
    // Not built before the entry is ready: no fcose pass to replace.
    expect(calls()).toHaveLength(0);
    await act(async () => {
      await Promise.resolve();
    });
    expect(loader).toHaveBeenCalledWith("multilevel");
    expect(calls()).toHaveLength(1);
    const layout = calls()[0]![0].layout;
    expect(layout.name).toBe("kosmeo");
    expect(layout.preset).toBe("multilevel");
    expect(layout.seed).toBe(3);
    expect(layout.engine).toBe(engine);
    // fcose tuning never leaks into kosmeo (it throws on unknown keys).
    expect(layout.nodeRepulsion).toBeUndefined();

    // Same graph, same props (fresh literal): camera doctrine, no re-init.
    rerender(
      <CytoscapeCanvas
        ugm={ugm}
        layout="kosmeo"
        layoutOptions={{ preset: "multilevel", seed: 3 }}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(calls()).toHaveLength(1);
  });

  it("defaults the preset to classic", async () => {
    const loader = vi.fn(() => Promise.resolve({}));
    setKosmeoEngineLoader(loader);
    render(<CytoscapeCanvas ugm={graph()} layout="kosmeo" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(loader).toHaveBeenCalledWith("classic");
    expect(calls()[0]![0].layout.preset).toBe("classic");
  });

  it("waits for a registration that arrives after mount", async () => {
    render(<CytoscapeCanvas ugm={graph()} layout="kosmeo" />);
    expect(calls()).toHaveLength(0);
    await act(async () => {
      setKosmeoEngineLoader(() => Promise.resolve({}));
      await Promise.resolve();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(calls()).toHaveLength(1);
    expect(calls()[0]![0].layout.name).toBe("kosmeo");
  });

  it("warns, and runs no other engine, when kosmeo was never registered", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<CytoscapeCanvas ugm={graph()} layout="kosmeo" />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
    expect(warn).toHaveBeenCalledWith(KOSMEO_UNREGISTERED_MESSAGE);
    expect(calls()).toHaveLength(0);
    warn.mockRestore();
  });
});
