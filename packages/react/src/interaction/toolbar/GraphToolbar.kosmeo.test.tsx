/**
 * GraphToolbar's kosmeo entries: `kosmeo:<preset>` ids map to the
 * kosmeo Cytoscape layout with no panel tuning keys (kosmeo throws on
 * an option it does not know), run on the live instance only once the
 * engine entry is loaded, and are a warned no-op without registration.
 * The default dropdown is unchanged; a shell opts in via `layouts`.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import type { Core } from "cytoscape";
import { UGM } from "@g3-toolkit/core";
import { GraphToolbar, layoutConfig, runGraphLayout } from "./GraphToolbar";
import {
  DEFAULT_LAYOUT_OPTIONS,
  LAYOUTS,
} from "../layout-manager/LayoutManager";
import {
  resetKosmeoRuntimeForTests,
  setKosmeoEngineLoader,
} from "../../views/canvas/kosmeo-runtime";

afterEach(() => {
  cleanup();
  resetKosmeoRuntimeForTests();
});

function fakeCy() {
  const run = vi.fn();
  const layout = vi.fn(() => ({ run }));
  const cy = { layout, destroyed: () => false } as unknown as Core;
  return { cy, layout, run };
}

describe("GraphToolbar kosmeo layouts", () => {
  it("maps kosmeo:<preset> to the kosmeo layout without panel tuning keys", () => {
    const config = layoutConfig("kosmeo:stress", DEFAULT_LAYOUT_OPTIONS);
    expect(config.name).toBe("kosmeo");
    expect(config.preset).toBe("stress");
    expect(config.nodeRepulsion).toBeUndefined();
    expect(config.idealEdgeLength).toBeUndefined();
  });

  it("runs on the live instance with the loaded engine entry", async () => {
    const engine = { tag: "engine" };
    const loader = vi.fn(() => Promise.resolve(engine));
    setKosmeoEngineLoader(loader);
    const { cy, layout, run } = fakeCy();
    runGraphLayout(cy, "kosmeo:classic", DEFAULT_LAYOUT_OPTIONS);
    expect(layout).not.toHaveBeenCalled();
    await Promise.resolve();
    await Promise.resolve();
    expect(loader).toHaveBeenCalledWith("classic");
    expect(layout).toHaveBeenCalledTimes(1);
    const arg = (
      layout.mock.calls[0] as unknown as [Record<string, unknown>]
    )[0];
    expect(arg.name).toBe("kosmeo");
    expect(arg.engine).toBe(engine);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("is a warned no-op without registration (never silently another engine)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { cy, layout } = fakeCy();
    runGraphLayout(cy, "kosmeo:classic", DEFAULT_LAYOUT_OPTIONS);
    expect(layout).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("offers the default layouts unless a shell passes its own list", () => {
    const ugm = new UGM();
    const { unmount } = render(<GraphToolbar ugm={ugm} />);
    const options = () =>
      Array.from(
        (screen.getByLabelText("Layout") as HTMLSelectElement).options,
      ).map((o) => o.value);
    expect(options()).toEqual(LAYOUTS.map((l) => l.id));
    unmount();
    render(
      <GraphToolbar
        ugm={ugm}
        layouts={[
          ...LAYOUTS,
          { id: "kosmeo:classic", label: "kosmeo", group: "external" },
        ]}
      />,
    );
    expect(options()).toContain("kosmeo:classic");
  });
});
