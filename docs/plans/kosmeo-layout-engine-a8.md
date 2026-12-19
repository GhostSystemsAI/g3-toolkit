---
project: g3_toolkit
slug: kosmeo-layout-engine-a8
title: Adopt kosmeo as an opt-in layout engine in g3-toolkit, prove the merged main, refresh the served site
merge_target: main
abstract: Take the kosmeo layout engine (npm `kosmeo`, Apache-2.0, Rust/WASM with a JS fallback) into g3-toolkit as an OPT-IN layout engine behind the existing LayoutEngine interface and the CytoscapeCanvas layout name; then add a 3D graph view to g3 (own three.js renderer, kosmeo 3D presets for positions; Jake A11); leave kosmeo-view and the non-JS bindings out. First prove main is gate-green after the 2026-12-18 merges; last rebuild docs-out so g3.ghostsystems.ai serves current main.
tags: kosmeo, layout, g3-toolkit
---

# Plan -- kosmeo layout engine in g3-toolkit (A8, 2026-12-18)

Requirement (Jake, A8): "review https://kosmeo.dev/ and merge the pieces we need in".

## What kosmeo is (reviewed 2026-12-18 from kosmeo.dev)

- Graph in, positions out. Twelve presets on one call: `kosmeo` (energy layout scoring
  crossings, clearances, angles), `classic` (force-directed), `multilevel`, `springs`,
  `stress`, `focus`, `grouped`, `layered`, `tree`, `radial`, `balloon`, `circle`.
- Deterministic: same input and seed give the same bytes in Rust, WASM and Python. No clock
  inside; a work budget in machine-independent units. Steppable, abortable, resumable
  (`runLayout(nodeCount, edges, options, {onFrame, signal, resumeFrom})`).
- npm package `kosmeo`. Per-engine entries so a page loads only what it draws:
  `kosmeo/force` (classic, multilevel; 237 KB gz), `kosmeo/layered` (226 KB gz),
  `kosmeo/energy` (401 KB gz), full `kosmeo` (483 KB gz). `kosmeo/js` is a plain-JS build
  with byte-identical positions for pages that refuse WebAssembly.
- Adapters that match this stack: `kosmeo/cytoscape` (`cytoscape.use(kosmeo)`, then
  `cy.layout({name: "kosmeo", preset})`) and `kosmeo/graphology` (`fromGraphology`,
  `assignPositions`).
- Published numbers: `classic` lays out 9,001 nodes / 36,004 edges in about 0.6 s and
  20,000 / 80,000 in about 1 s in the browser; the `kosmeo` preset above 300 nodes takes a
  coarse path (2,890 nodes in 1.09 s with 186 crossings against classic's 6,358).
- Code licence Apache-2.0. The gallery datasets carry their own licences and are NOT needed.

## What we take and what we leave

TAKE: the layout engine, as an optional, lazily loaded engine. It fits the doctrine
"heavy graph algorithms stay external": g3-toolkit consumes positions.
TAKE ALSO (Jake A11, 2026-12-19, option 2 of A10): kosmeo's 3D presets as the position
source for a NEW g3 3D view that g3 renders itself (§4, §5).
LEAVE: `kosmeo-view` (a second React canvas; CytoscapeCanvas is ours), 2.5D, the
Rust and Python bindings, `kosmeo/reactflow`, the gallery datasets.

Verify every API name above against the installed package before coding against it; the
names here come from the public docs page, not from the package source.

<!-- kb:order 1 kb:kind code kb:executor claude kb:model opus kb:touches packages/ scripts/ specs/ CLAUDE.md CHANGELOG.md package.json -->
## §1 Prove merged main is gate-green

Main took four merges on 2026-12-18 (`work/post-rc007` with `origin/main`, then
`upstream/ccr-c4510dd9-yul4qe`, `upstream/ccr-d0944562-nbsggm`, `upstream/specl-upgrade`,
HEAD `de7979b`). Only `tsc --noEmit` ran after the first; nothing ran after the last three,
and the last had conflicts in `ci.yml`, `CHANGELOG.md`, `CLAUDE.md`, `package.json`,
`pixi.toml` and `planning/status-history.md`.

- `node scripts/install-deps.mjs`, then `pnpm run gates` (all five steps; `gates:spec`
  needs `specl==1.0.0` on PATH). Never pipe a gate through head/tail; check `$?`.
- Fix what the merges broke, by root cause. Check the six conflicted files for leftover
  conflict markers and for resolutions that dropped either side's content.
- Done when `pnpm run gates` exits 0 on the plan branch. Record what was red and why in a
  planning log entry and CHANGELOG entry.

<!-- kb:order 2 kb:kind code kb:executor claude kb:model opus kb:dependsOn 1 kb:touches packages/core/src/layout/ packages/react/src/views/canvas/ docs/wiring-guide.md examples/wiring/ scripts/check-bundle-size.mjs src/demo/ CHANGELOG.md -->
## §2 kosmeo as an opt-in layout engine

Core (`packages/core/src/layout/`, stays React-free):
- `kosmeo-layout.ts`: `KosmeoLayout implements LayoutEngine` (`types.ts`), `id: "kosmeo"`,
  constructor option `preset` (default `classic`), plus `seed` and `budget`. Convert the UGM
  to `(nodeCount, Uint32Array edges)`, run, return the `Map<string, Position>`.
- `kosmeo` is an OPTIONAL peer dependency loaded by dynamic `import()` of the per-engine
  entry for the chosen preset. It must not enter the core bundle; if it is absent, `compute`
  rejects with an error naming the package to install. Any bundle growth needs a written
  rationale in `scripts/check-bundle-size.mjs`.
- `LayoutOptions.pinned` must be honored. Find how kosmeo fixes nodes (the docs mention
  `frame`, `start` and `resumeFrom`); if a preset cannot hold a pinned node, the adapter
  refuses that preset with pins rather than moving them.
- Export from `layout/index.ts`; update the frozen `api-surface.json` deliberately.
- Tests: determinism (same UGM and seed give identical positions twice), pinned nodes hold,
  missing-package error, one test per engine entry actually used.

React (`packages/react/src/views/canvas/CytoscapeCanvas.tsx`):
- Accept `layout="kosmeo"` with a preset, registered through `kosmeo/cytoscape` the same
  lazy, once-only way fcose is registered there. fcose stays the default; nothing changes
  for a host that does not ask for kosmeo.
- The camera doctrine holds: no re-init, refit or recenter on a same-graph change; a layout
  run is an explicit user op only.
- Add kosmeo to the layout selector of ONE shell where scale shows it (the Scale shell),
  so Zach can compare it against fcose live. Rendered output awaits his review.

Docs: a wiring-guide snippet with its executable twin in `examples/wiring/`, a CHANGELOG
entry, a planning log entry, a version bump. No R-ID is cited unless truly implemented.

Done when `pnpm run gates` exits 0 and the determinism and pinned tests pass against the
real package (not a mock). If the pool cannot reach the npm registry to install `kosmeo`,
stop and report that; do not vendor a copy.

<!-- kb:order 3 kb:kind code kb:executor claude kb:model sonnet kb:dependsOn 2,5 kb:touches docs-out/ -->
## §3 Refresh the site g3.ghostsystems.ai serves

`g3-demo-site.service` on forge serves `/GSystems/src/misc/g3-toolkit/docs-out` on :8650,
published as `g3.ghostsystems.ai` through the Forge Cloudflare tunnel (hostname and DNS
restored 2026-12-18). The directory holds a build from 2026-08-22.

- After §2 and §5 land on main, build the docs site from main (`pnpm run docs:build` or the
  script `docs.yml` runs; read `package.json` for the real name) and replace the contents
  of the main checkout's `docs-out/` with the result. `docs-out/` is a served directory:
  build elsewhere, then swap, so the site never serves a half-written tree.
- Done when `https://g3.ghostsystems.ai/`, `/playground/` and `/storybook/` return 200 and
  the playground loads the current shells (twelve registered in `src/demo/DemoLanding.tsx`).

<!-- kb:order 4 kb:kind code kb:executor claude kb:model opus kb:dependsOn 2 kb:touches packages/core/src/layout/ packages/core/api-surface.json scripts/check-bundle-size.mjs CHANGELOG.md -->
## §4 3D positions in core (Jake A11)

kosmeo 0.4.0 (checked 2026-12-19 from the published package types) computes 3D layouts:
`dimensions: 3`, or a 3D preset name sets it (`orbit`, `islands`, `stack`, `cone`, `onion`,
`bubble`, `ball`; `layoutName("tree", 3)` is `"cone"`), `dimensions` floats per node, and a
`pinned` mask. Verify each name against the installed package before using it.

- Keep the 2D contract untouched: `Position`, `LayoutOptions`, `LayoutEngine` and
  `LayoutResult` are frozen API and 2D. Add NEW types beside them in `types.ts`:
  `Position3D {x, y, z}`, `LayoutOptions3D` (pinned as `Map<string, Position3D>`),
  `LayoutEngine3D` with `compute(ugm, options): Promise<Map<string, Position3D>>`.
- `KosmeoLayout3D implements LayoutEngine3D` in the §2 module or beside it, same lazy
  `import()` of the per-engine entry (`entryOf`), same missing-package error, `seed` and
  `budget` options, preset by its 2D or 3D name.
- Pinned nodes hold in 3D exactly as in 2D (kosmeo's `pinned` mask plus start positions).
- Update `api-surface.json` deliberately; core stays React-free and three-free.
- Tests against the real package: determinism in 3D, pins hold, a 2D preset name maps to
  its 3D name, z is not constant for a non-trivial graph.

<!-- kb:order 5 kb:kind code kb:executor claude kb:model opus kb:dependsOn 4 kb:touches packages/react/src/views/ packages/react/package.json packages/react/vite.config.ts packages/react/api-surface.json src/demo/ docs/wiring-guide.md examples/wiring/ scripts/ specs/ planning/ CHANGELOG.md CLAUDE.md -->
## §5 Graph3DView: g3's own 3D renderer (Jake A11)

A 3D graph view that g3 draws itself on three.js (MIT). It must keep the toolkit's three
integration channels and doctrine; that is why it is ours and not `kosmeo-view`.

Packaging (same pattern as the opt-in `./timeline` entry in `packages/react/vite.config.ts`):
- New entry `@g3-toolkit/react/scene3d`, ESM only, its own `dist/scene3d.mjs`.
- `three` is an OPTIONAL peer dependency (`peerDependenciesMeta`), never bundled; it must not
  enter the main `.` or `./views` entries. Ledger rationale in `scripts/check-bundle-size.mjs`.
- `kosmeo` stays optional too; a host can pass its own `Map<string, Position3D>` instead.

Component `Graph3DView`:
- Input: the UGM (or the same graph shape `CytoscapeCanvas` takes; pick one and say why) plus
  either `positions: Map<string, Position3D>` or `layout: {engine: "kosmeo", preset, seed}`.
- Draw for scale: nodes as ONE instanced mesh, edges as one line-segments geometry, labels
  only for hovered, selected and near-camera nodes. Target: the 20,000-node graph the Scale
  shell uses stays interactive. Measure and record the frame time; do not claim a number
  you did not measure.
- Style: node colour and size from the SAME resolution the svg/canvas2d adapters use
  (`VisualAttributes` via the style engine, theme tokens). No second colour system. Theme
  and spec changes restyle in place.
- Selection: click (raycast) writes the exported `useSelectionStore`; the view reads it and
  highlights. Selecting in a 2D view or the table highlights in 3D and the reverse.
- Callbacks: `onNodeClick`, `onNodeHover`, `onBackgroundClick`, matching the 2D canvas names.
- Camera doctrine (CLAUDE.md, D15) in 3D: orbit, pan, zoom by pointer and keyboard. Same
  node-id set: camera and positions HOLD (no refit on theme, spec, selection or hover).
  Refit only on a different node-id set or an explicit op (fit button, focus-on-node,
  layout selection). Imperative handle `fit()`, `focus(id)`.
- Accessibility: keyboard camera controls, an aria label, `prefers-reduced-motion` turns off
  camera tweens. A 3D canvas is not screen-reader navigable; say so in the docs and point
  to the table view as the accessible twin.
- Tests: jsdom has no WebGL, so keep the logic pure and test it there (UGM + positions to
  instance matrices, colour/size mapping, pick index to node id, the same-graph camera-hold
  rule). Mount test with the renderer stubbed. Rendered output awaits Zach's review.

Demo, docs, spec:
- A 2D/3D toggle in the Scale shell (layout preset selector includes the 3D names). Do not
  add a new landing card unless the toggle cannot carry it; if a card is added, update
  `DemoLanding.tsx`, `SHELL_MAP` and regenerate `docs/landing.html` with `build-landing.mjs`.
- Wiring-guide snippet plus its executable twin in `examples/wiring/`.
- Add a requirement for the 3D view to the right specl family member through the normal
  specl path so `check_specs.py` stays green; cite its R-ID only where it is truly
  implemented. Record in `planning/spec-family-owner-needs.md` that 3D was added by owner
  direction (Jake A11, 2026-12-19).
- CHANGELOG entry, planning log entry, version bump, and the CURRENT FOCUS / Demo surface
  lines in `CLAUDE.md` updated to name the 3D view.

Done when `pnpm run gates` exits 0 on the plan branch with three and kosmeo installed from
the registry (not vendored, not mocked in the determinism tests).
