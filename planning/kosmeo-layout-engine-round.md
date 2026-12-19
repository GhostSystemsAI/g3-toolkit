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
