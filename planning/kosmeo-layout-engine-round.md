# kosmeo as an opt-in layout engine (A8 brief section 2, 2026-12-19)

Plan item: rune-kosmeo-layout-engine-a8-s2-v1-s1 (brief at
docs/plans/kosmeo-layout-engine-a8.md, section 2). Version 1.2.1-rc002.

## What landed

- `@g3-toolkit/core/kosmeo`: `KosmeoLayout` (LayoutEngine, id `kosmeo`,
  `preset` default `classic`, `seed`, `budget`) and `loadKosmeoEntry`.
  Source in `packages/core/src/layout/kosmeo-layout.ts`; the preset table
  (`kosmeo-presets.ts`) is exported from `./layout` too.
- `@g3-toolkit/react/kosmeo`: `registerKosmeoLayout()`, once and lazy.
  `CytoscapeCanvas layout="kosmeo"` reads a kosmeo-free runtime slot
  (`views/canvas/kosmeo-runtime.ts`) that the registration fills.
- `GraphToolbar layouts` prop; the Scale shell lists four kosmeo presets
  beside fcose.
- Wiring-guide recipe and its twin, CHANGELOG entry, bundle ledger,
  api-surface snapshot.

## Findings that shaped it

1. Packaging. The brief asked for the class to be exported from
   `layout/index.ts`. Measured in scratch with this repo's Vite 8
   (rolldown), a host build fails when a dependency carries a literal
   `import("kosmeo/force")` and kosmeo is not installed, even inside
   try/catch or behind a thunk. `./layout` is re-exported by the core
   root barrel, so the class in `./layout` would break every host
   without kosmeo. The class lives in the opt-in `./kosmeo` subpath
   instead, matching `./timeline`. `./layout` exports the types and the
   preset table, which import nothing from kosmeo. The
   optional-peer gate enforces this (`OPT_IN` lists kosmeo for
   `./kosmeo` only).
2. Pins. kosmeo 0.4.0 pins through `Options.previous` (NaN for free
   nodes) plus the `pinned` mask. A probe over all twelve 2D presets:
   only `classic` accepts `previous`, and the other eleven throw
   `Unsupported`. The adapter rejects a pinned layout on those presets
   instead of moving the pins. Every preset was deterministic for a
   fixed seed.
3. `kosmeo/cytoscape` imports the whole `kosmeo` package (483 KB gz)
   unless it is given an `engine` module. The canvas and toolbar always
   pass the per-preset entry.

## Camera doctrine

The canvas defers its FIRST build until the preset's engine entry has
loaded, so there is never an fcose pass that kosmeo replaces and never
a second fit. `kosmeoReady` is null for every other layout and is not a
re-init trigger. A same-graph rerender keeps the instance, as the test
shows. A preset change is a layout selection, so it is an explicit op.
Toolbar runs go through the live instance, as every toolbar layout
does.

## Verification

- `pnpm run gates` exits 0 on the plan branch, with specl 1.0.0 on PATH:
  2759 tests passed, and the spec family is clean.
- The playground production build (`vite build`, outside the gate)
  succeeds. It emits the kosmeo WASM as separate lazy assets. None of
  them is referenced by `index.html` or the landing chunk, so kosmeo
  bytes load only when the Scale shell mounts. The build emits four
  WASM files: one each for `force`, `energy` and `layered`, plus the
  whole-package build (1.18 MB). The whole-package build is reachable
  only through `kosmeo/cytoscape`'s fallback `import("kosmeo")`, which
  runs when no `engine` is passed. The canvas and toolbar always pass
  one, so that asset is emitted but not fetched.

## Open

- Rendered output in the Scale shell (kosmeo against fcose on the
  clusters view and on a drilled community) awaits Zach's review in the
  Pages playground. Nothing in the gate covers it.
- WASM loading in the deployed playground is not verified by any gate
  (the browser entry fetches its `.wasm` beside the module). If it is
  refused, kosmeo's own JS fallback should load. This needs to be
  confirmed during the review.
- Brief sections 3 to 5 (site refresh, 3D positions, Graph3DView) are
  separate plan items.

## Section 4: 3D positions in core (2026-12-19)

- Landed: `Position3D`, `LayoutOptions3D`, `LayoutResult3D`,
  `LayoutEngine3D` in `packages/core/src/layout/types.ts`, beside the
  frozen 2D types (untouched). `KosmeoLayout3D` in
  `kosmeo-layout.ts`, exported only through `./kosmeo`.
- Names verified against the installed kosmeo 0.4.0 (`presetNames()`
  and `layoutName(name, 3)` per entry): focus/orbit, grouped/islands,
  layered/stack, tree/cone, radial/onion, balloon/bubble, circle/ball;
  classic, multilevel, kosmeo, stress and springs keep their names.
- Measured: the 3D warm start (pins) works on classic and multilevel;
  every other 3D layout throws `Unsupported`. In 2D multilevel throws,
  so the pinnable sets differ by dimension.
- Tests: `kosmeo-layout-3d.test.ts` (real package): determinism, pins
  held exactly and by the engine, 2D name to 3D name, z not constant,
  pin refusal, missing-package error, name-table mirror.
- Gates run: typecheck, lint, verify (api surface and bundle ledger
  updated deliberately). Section 5 (Graph3DView) consumes this.

## Section 5: Graph3DView, g3's own 3D renderer (Jake A11, 2026-12-19)

- Landed: `@g3-toolkit/react/scene3d` (ESM only, `dist/scene3d.mjs`),
  `three` an OPTIONAL peer (`peerDependenciesMeta`), confined to that
  entry by `check-optional-peers.mjs` (`three: ["./scene3d"]`).
  `Graph3DView` (UGM input, the same as `CytoscapeCanvas`, because
  its node-id set is already the same-graph key there), `positions`
  or `layout: {engine: "kosmeo", preset, seed}` (or any
  `LayoutEngine3D`), `resolved` VisualAttributes (the svg/canvas2d
  adapter contract) with the live theme palette as fallback.
- Drawing: one `InstancedMesh` for all nodes (80-triangle sphere,
  20-triangle icosahedron from 4,000 nodes), one `LineSegments` for
  all edges, render on demand, DOM labels only for hovered, selected
  and the N nearest nodes.
- Channels: click (raycast) writes `useSelectionStore`, hover writes
  its hover slot, the view restyles from both; `onNodeClick`,
  `onNodeHover`, `onBackgroundClick`. Note: CytoscapeCanvas itself
  has no props by those names (it exposes `onReady` and the store);
  the names follow the brief.
- Camera (D15): pure orbit model in `scene3d-model.ts`; same node-id
  set holds camera and positions through theme, spec, selection,
  hover and new positions; refit on first mount, a different node-id
  set, `fit()`, `focus(id)` or a layout change. Keyboard: arrows
  orbit, Shift+arrows pan, +/- zoom, f fits. Reduced motion: no
  camera tweens.
- Demo: Scale shell 2D/3D toggle; 3D draws all 8,000 member nodes
  with a kosmeo 3D preset selector (the twelve 3D names). No new
  landing card.
- Spec: R1.19 in the functional member, implemented, verified by the
  scene3d tests; recorded as S18 in planning/spec-family-owner-needs.md.
- Measured (headless Chromium, SwiftShader software GL, no GPU on the
  worker host; 120 keyboard-orbit frames): 20,000 nodes / 60,766
  edges, render submit p50 2.7 ms, p95 11 ms; frame interval p50
  527 ms (software rasterization). 8,000 nodes / 24,327 edges: submit
  p50 0.9 ms, interval p50 186 ms. kosmeo 3D classic layout 2.3 s at
  20k. The coarse mesh cut the 20k interval from 1,354 ms. GPU frame
  time is NOT measured; the shell shows the live measured frame time.
  The Scale shell's graph is 8,000 nodes, not the 20,000 the brief
  states; the 20k figure is from a scratch harness with the same
  generator.

### Open

- Rendered output, interactivity on real hardware and the GPU frame
  time await Zach's review in the Scale shell 3D toggle.
