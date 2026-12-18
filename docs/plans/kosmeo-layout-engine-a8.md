---
project: g3_toolkit
slug: kosmeo-layout-engine-a8
title: Adopt kosmeo as an opt-in layout engine in g3-toolkit, prove the merged main, refresh the served site
merge_target: main
abstract: Take the kosmeo layout engine (npm `kosmeo`, Apache-2.0, Rust/WASM with a JS fallback) into g3-toolkit as an OPT-IN layout engine behind the existing LayoutEngine interface and the CytoscapeCanvas layout name; leave kosmeo-view, 3D and the non-JS bindings out. First prove main is gate-green after the 2026-12-18 merges; last rebuild docs-out so g3.ghostsystems.ai serves current main.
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
LEAVE: `kosmeo-view` (a second React canvas; CytoscapeCanvas is ours), 3D and 2.5D, the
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

<!-- kb:order 3 kb:kind code kb:executor claude kb:model sonnet kb:dependsOn 2 kb:touches docs-out/ -->
## §3 Refresh the site g3.ghostsystems.ai serves

`g3-demo-site.service` on forge serves `/GSystems/src/misc/g3-toolkit/docs-out` on :8650,
published as `g3.ghostsystems.ai` through the Forge Cloudflare tunnel (hostname and DNS
restored 2026-12-18). The directory holds a build from 2026-08-22.

- After §2 lands on main, build the docs site from main (`pnpm run docs:build` or the
  script `docs.yml` runs; read `package.json` for the real name) and replace the contents
  of the main checkout's `docs-out/` with the result. `docs-out/` is a served directory:
  build elsewhere, then swap, so the site never serves a half-written tree.
- Done when `https://g3.ghostsystems.ai/`, `/playground/` and `/storybook/` return 200 and
  the playground loads the current shells (twelve registered in `src/demo/DemoLanding.tsx`).
