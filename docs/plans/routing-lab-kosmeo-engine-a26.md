---
project: g3_toolkit
slug: routing-lab-kosmeo-engine-a26
title: kosmeo as a selectable placement engine in the Routing Lab, then refresh the served site
merge_target: main
abstract: Add a Placement-engine selector to the Routing Lab shell so the kosmeo presets can place the boxes beside the built-in g3t layered engine, with g3's own router drawing the edges over either placement and the route-quality panel grading both. Then rebuild docs-out so g3.ghostsystems.ai serves the Routing Lab change and the 3D Graph landing card (A24).
tags: kosmeo, routing-lab, layout, g3-toolkit
---

# Plan -- kosmeo as an engine in the Routing Lab (A26, 2026-12-19)

Requirement (Jake, A26): "I want to be able to use this in the routing lab as the engine
along with the others, see A24 and A23." "This" is kosmeo (A23: how to use it; A24: the
3D Graph card added to the hosted app's menu). The hosted app is the playground build that
`g3.ghostsystems.ai` serves from `docs-out/`.

This is the owner's local branch. Nothing here waits on Zach's review. Workers do not
`git push` (CLAUDE.md, Editing discipline).

## State read 2026-12-19 (verify before coding against it)

- `src/demo/routing/RoutingShell.tsx` lays every scenario out with
  `useStructuralLayout(input, options)` (the g3t layered engine: layering, ordering,
  placement, then routing) and draws `scene.geometry` through `StructuralSvgView`. Its
  ENGINE toolbar row has Placement (`brandes-koepf` | `median`) and Layering
  (`network-simplex` | `coffman-graham` | `tight-tree`). Those are strategies INSIDE the
  one layered engine; there is no way to swap the engine that places the boxes.
- `routeStructuralEdges(input, geometry, options)` (exported from `@g3-toolkit/core`,
  `packages/core/src/layout/g3t-engine/g3t-routing.ts`) routes every edge over a geometry
  whose boxes have been moved. `StructuralSvgView` already uses it this way for node drags
  (`liveRoutes`, `structural-svg-view.tsx` around line 523), shifting `geometry.nodes` and
  `geometry.ports` by a per-top-level-node offset first.
- `KosmeoLayout` (`@g3-toolkit/core/kosmeo`, `packages/core/src/layout/kosmeo-layout.ts`)
  takes a UGM and returns one `{x, y}` POINT per node. It knows nothing about box sizes,
  ports or compartments. 2D presets are listed in `kosmeo-presets.ts` (`KOSMEO_PRESETS`).
  `kosmeo` is an optional peer loaded by dynamic import; the Scale shell
  (`src/demo/scale/ScaleSurface.tsx`) shows the lazy-load pattern in a demo shell.
- The main checkout has no `node_modules/kosmeo`; run `node scripts/install-deps.mjs` in
  the plan worktree first.

<!-- kb:order 1 kb:kind code kb:executor claude kb:model opus kb:touches src/demo/routing/ src/demo/DemoLanding.tsx docs/landing.html planning/ CHANGELOG.md CLAUDE.md DEVELOPER.md -->
## §1 Placement-engine selector in the Routing Lab

Add a "Placement engine" control to the Routing Lab's ENGINE row: `g3t layered` (default,
today's behaviour, byte-identical when selected) plus the kosmeo 2D presets. Offer at least
`layered`, `tree`, `stress`, `classic`, `kosmeo` (label it "kosmeo: energy" as the Scale
shell does) and `radial`; offer the rest of `KOSMEO_PRESETS` unless one cannot produce a
usable placement, and record which were left out and why.

How a kosmeo placement becomes a routed scene:

1. Run the existing g3t layout once for the scenario to get box SIZES, compartments and
   port offsets (kosmeo does not size boxes). Keep that geometry as the template.
2. Build the node/edge graph kosmeo needs from the scenario's TOP-LEVEL nodes and the edges
   between them (map an edge that ends on a nested element or port to its top-level owner;
   drop self-loops after mapping). Call `KosmeoLayout` with the preset and a fixed seed.
3. Turn kosmeo's points into box positions: scale the point cloud and remove overlaps so no
   two top-level boxes intersect and there is at least the current layer-gap clearance
   between them for routing corridors. A deterministic method only (no randomness, no
   clock): same scenario, size, preset and seed must give the same geometry. Honour the
   Flow control where the preset has a direction (`layered`, `tree`): rotate or mirror the
   result so flow runs RIGHT or DOWN as selected.
4. Move each top-level box, its nested geometry and its ports by one offset per top-level
   node (the same shift `StructuralSvgView` applies for a drag), then call
   `routeStructuralEdges` with the Lab's routing knobs (nudge, smart attach, separation,
   straightness, perimeter, anchor, anchor pitch) and put the routes in `geometry.edges`.
5. Feed the result to the same `StructuralSvgView`, `gradeRoutes` panel, `publishScene`
   hook and edge-trace CSS, so crossings, bends, violations and route length are comparable
   between engines on the same scenario.

Rules:

- Put the placement step in its own module under `src/demo/routing/` (a pure async function
  from `(input, templateGeometry, preset, seed, options)` to a geometry), with unit tests on
  the REAL kosmeo package: determinism, no box overlaps, every edge routed or reported
  unrouted, zero box violations on at least the default scenario at size M.
- While a kosmeo engine is selected, the controls that only the layered engine reads
  (Placement strategy, Layering, Effort, Re-layout restarts) are disabled with a title that
  says why. Routing controls stay live. "Re-layout" under kosmeo advances the seed instead.
- kosmeo loads only when a kosmeo engine is first selected (dynamic import, as in the Scale
  shell). If it fails to load, show the error in the canvas area and fall back to
  `g3t layered`; never a blank canvas.
- A node drag must still re-route with the Lab's knobs under a kosmeo placement.
- The shell's header comment, the CapabilityBubble and the Routing Lab card text in
  `DemoLanding.tsx` say that placement engines are selectable. If the card text changes,
  regenerate `docs/landing.html` with `node scripts/build-landing.mjs`.
- If the library needs a change to make this work (for example a missing export), make the
  smallest one, and follow the api-surface, bundle-ledger and wiring-guide rules in
  CLAUDE.md. Prefer no library change: both seams above are already public.
- Record in `planning/` what each preset does to route quality on every scenario at size M
  (crossings, bends, violations, unrouted) beside the g3t layered numbers. Report the
  numbers as measured; a preset that routes worse stays selectable and is labelled as such
  in the record.
- CHANGELOG entry; update the Routing Lab wording in CLAUDE.md's demo/examples paragraph.

Done when `pnpm run gates` exits 0 on the plan branch (all five steps; never pipe a gate
through head/tail), the Routing Lab tests cover the selector, and
`pnpm run docs:demo -- --outDir=<scratch>` builds a playground whose Routing Lab loads.

<!-- kb:order 2 kb:kind code kb:executor claude kb:model sonnet kb:dependsOn 1 kb:touches docs-out/ -->
## §2 Refresh the site g3.ghostsystems.ai serves

`g3-demo-site.service` on forge serves `/GSystems/src/misc/g3-toolkit/docs-out` on :8650,
published as `g3.ghostsystems.ai`. It was last rebuilt 2026-12-19 20:53 UTC, before the 3D
Graph landing card (`a87e224`, A24) and before §1.

- After §1 lands on main, build the docs site from main (`pnpm run docs:build`; read
  `package.json` for the real script) in a scratch directory, then swap the result into the
  main checkout's `docs-out/` so the site never serves a half-written tree.
- Done when `https://g3.ghostsystems.ai/`, `/playground/` and `/storybook/` return 200, and
  the served playground bundle contains BOTH the 3D Graph card (the `graph3d` shell chunk,
  with `three` loaded lazily) and the Routing Lab placement-engine selector. Prove it from
  the served files (name the chunk and the string matched), not from the build log. If a
  headless browser is available, load the playground, open 3D Graph and the Routing Lab
  with a kosmeo engine selected, and report any console error.
