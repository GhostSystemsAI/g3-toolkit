/**
 * A26: a kosmeo engine that fails to load or place shows the error in
 * the canvas area and the Lab falls back to `g3t layered` (never a
 * blank canvas). The placement module is mocked to reject, standing in
 * for a missing optional peer.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";

vi.mock("@g3-toolkit/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@g3-toolkit/react")>();
  return {
    ...actual,
    StructuralSvgView: () => <div data-testid="rlab-svg-stub" />,
  };
});
vi.mock("./kosmeo-placement", () => ({
  placeWithKosmeo: () =>
    Promise.reject(new Error("the optional kosmeo package is not installed")),
}));

import { RoutingShell } from "./RoutingShell";

afterEach(cleanup);

describe("RoutingShell kosmeo failure", () => {
  it("shows the error and falls back to g3t layered", async () => {
    render(<RoutingShell onBack={() => {}} />);
    await waitFor(() => screen.getByTestId("rlab-svg-stub"));
    fireEvent.change(screen.getByTestId("rlab-engine-select"), {
      target: { value: "classic" },
    });
    const alert = await screen.findByTestId("rlab-engine-error");
    expect(alert.textContent).toContain("not installed");
    expect(
      (screen.getByTestId("rlab-engine-select") as HTMLSelectElement).value,
    ).toBe("g3t");
    // The layered scene is back on the canvas, not a blank host.
    await waitFor(() => screen.getByTestId("rlab-svg-stub"));
  });
});
