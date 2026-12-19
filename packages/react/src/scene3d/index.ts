/**
 * `@g3-toolkit/react/scene3d`: the OPT-IN entry for Graph3DView, the
 * toolkit's own 3D renderer. Importing it is the decision to install
 * the optional peer `three`; nothing in the main `.` or `./views`
 * entries reaches it (enforced by scripts/check-optional-peers.mjs).
 * The kosmeo 3D layout is a further opt-in: `layout={{ engine:
 * "kosmeo" }}` loads `@g3-toolkit/core/kosmeo` lazily, and a host can
 * pass its own `positions` instead.
 *
 * ```tsx
 * import { Graph3DView } from "@g3-toolkit/react/scene3d";
 * <Graph3DView ugm={ugm} layout={{ engine: "kosmeo", preset: "classic", seed: 7 }} />
 * ```
 */
export { Graph3DView } from "./Graph3DView";
export type {
  Graph3DViewProps,
  Graph3DViewHandle,
  Graph3DKosmeoLayout,
} from "./Graph3DView";
export type { Scene3DRenderer } from "./three-renderer";
export {
  buildIndex,
  nodeSetKey,
  refitDecision,
  instanceMatrices,
  instanceColors,
  edgeSegments,
  pickToNodeId,
  cameraKeyOp,
  labelIds,
  DEFAULT_NODE_RADIUS,
} from "./scene3d-model";
export type {
  Scene3DIndex,
  Scene3DTheme,
  RefitReason,
  OrbitState,
  CameraKeyOp,
} from "./scene3d-model";
