# CLAUDE.md

Agent handoff for g3-toolkit. Current state: the CURRENT FOCUS block
below, which is the only current-state prose in the repository. History:
planning/ round logs (planning/archive/ is gitignored and NOT in a
fresh clone; for the retired efforts read the retirement records that
are tracked, e.g. planning/flagship-retirement.md);
milestone-era tracking is archived in planning/milestone-history.md
(do not update it). Design records: roadmap/design/ (indexed in
roadmap/CLAUDE.md). Adopter surface: docs/wiring-guide.md (snippets
run in CI at examples/wiring/). Hand-maintained counts have drifted
several times; when a number disagrees with a gate script, the script
is right.

**CURRENT FOCUS (2026-08-20): the specifications are a specl 1.0.0
family; the demo/adoption thread is paused behind it.** `specs/` is a
seven-member family (parent `specs/g3t/`, five migrated peers at their
original numbered paths, and `specs/routing/`), translated to `.ttl`
beside each root and gated by `scripts/check_specs.py`. Requirement
state is `implementation:`, not `status:`; the values are specl's
(`not-started`/`in-progress`/`implemented`/`verified`).

**Do not hand-maintain a number that a gate produces.** Maturity and
progress come from `specl-validate score`, and the trend from each
member's `history.ttl`. Current maturity is honest and low where the
evidence is thin: `functional` reads 18% because 26 of its requirements
have no test, not because it regressed. This file's CURRENT FOCUS block
is now the ONLY current-state prose in the repository; `/STATUS.md` was
deleted 2026-08-20 and its 75 superseded snapshots moved to
planning/status-history.md (do not update it). Two current-state
documents had already drifted six weeks apart, which is why there is
one.

Open decisions for the owner are tracked in
planning/spec-family-owner-needs.md; the round record is
planning/spec-family-round-log.md.

**3D view (2026-12-19, Jake A11).** `Graph3DView` on three.js in the
opt-in `@g3-toolkit/react/scene3d` entry (`three` an optional peer,
like `kosmeo`), spec R1.19. It keeps the three channels (selection
store both ways, callbacks, UGM input), the adapters' colour
resolution and the same-graph camera rule in 3D. Reached in the Scale
shell's 2D/3D toggle. This is the owner's local branch, so nothing
here waits on Zach's review. Rendered output and the GPU frame time are
still unmeasured by the gates (only software-GL timings exist; see
planning/kosmeo-layout-engine-round.md, Section 5).

The library remains feature-stable at 1.0.0 (package.json is the
authority). The cinematic flagship demo was RETIRED per maintainer
ruling: the four dev-server shells replaced it, and every public API it
alone demonstrated was folded first (planning/flagship-retirement.md is
the audit, and it is the tracked record; the flagship planning docs were
moved to the gitignored planning/archive/, so they are NOT in a fresh
clone). The two standalone single-file demos (scripts/demo,
scripts/thread-demo) were retired in the same round; the Pages-deployed
playground supersedes
them, and the projection-pipeline story they carried now lives in the
wiring guide plus the biomedical shell's raw-vs-projected toggle. The
demo/adoption plan is planning/demo-adoption-plan.md.

## What this is

A composable graph-visualization component LIBRARY (not a framework):
@g3-toolkit/core (zero React), @g3-toolkit/react, @g3-toolkit/charts. Hosts integrate via
three channels only: exported zustand stores, props/callbacks, and
versioned JSON documents (encoding spec, workspace snapshots,
algorithm results). New capability = expose through one of these +
wiring-guide snippet + executable twin in examples/wiring/.
TypeScript, React 19, Vite 8, pnpm (enforced), Cytoscape + Graphology,
Zustand, Vitest + RTL.

THREE channels, and the count is a ruling rather than an omission:
`@g3-toolkit/core/events` was assessed 2026-08-16 and ruled a context-action
COMMAND BUS, not a fourth integration channel. 13 of its 21 declared
event types were emitted by nothing and were deleted; the `eventBus`
singleton is deprecated (it carries the cross-instance identity hazard
the stores had). Do not promote events to a channel without revisiting
that ruling.

**The packages publish ESM ONLY** as of 2026-08-16. No `require`
condition in any exports entry, no `main` field, no `.cjs` in dist,
`formats: ["es"]` in all three vite configs. Typed CJS never worked
(TS1479 from one ESM-flavored `.d.ts` per entry), and that failure was
the only thing stopping a consumer from mixing formats and duplicating
the exported store singletons, which presents as selection silently not
propagating between views. Paired `.d.cts` was REJECTED for fixing the
compile error while worsening the hazard. `tests/dist/public-api.test.ts`
asserts the absence per package; do not "restore dual format" without
reading that reasoning.

## Non-negotiable gates (run before claiming done)

    pnpm run gates
    # = typecheck && lint && verify && test && gates:spec, the exact
    # ci.yml order. FIVE steps: gates:spec runs the three Python spec
    # scripts, so running the four listed below it is not the gate.
    # check_specs.py provisions specl==1.0.0 itself into the gitignored
    # .tools/specl-venv when PATH lacks it (no manual venv in a pool
    # worker; G3T_SPECL_NO_PROVISION=1 forbids the install offline);
    # it delegates every structural check to the specl CLI and adds
    # the whole-family check no CLI does.
    # verify builds the packages and runs the dist/export/smoke/bundle
    # checks; a round is not done on unit tests alone. Environment
    # self-test if typecheck seems suspiciously quiet: inject a
    # deliberate type error in src/ and confirm the gate goes red.
    pnpm run install:deps    # worktree with no node_modules / read-only pnpm store
    pnpm run verify          # build, exports, snippets, typedoc, bundle ledger
    python3 scripts/check_specs.py
    python3 scripts/sync_spec_status.py
    python3 scripts/check_roadmap_coverage.py

NEVER pipe gate scripts through tail/head: it masks exit codes (this
shipped a red zip once). Check `$?` directly. Bundle growth requires
a written rationale in scripts/check-bundle-size.mjs (the ledger).

## Editing discipline (every lesson here was paid for)

- Every programmatic string replace gets an assert that the anchor
  exists, INCLUDING boring import edits. Prettier reflows anchors;
  silent no-ops recurred six times before this rule.
- Heredoc `cat >>` to a wrong filename creates an importless orphan
  test. Verify the target exists first.
- View a file immediately before editing it; re-view after edits.
- Spec citation policy: R-IDs in packages/ or scripts/ source strings
  COUNT as implementation citations (sync gate). Cite only what is
  truly implemented; otherwise reword. planning/ is exempt.
- Status changes ripple: flipping a requirement to implemented
  requires removing it from its roadmap Owns header AND the
  roadmap/CLAUDE.md index row (coverage gate enforces).
- One owner per destructive brief. Before a refactor that rewrites
  shared engine files (routing, layout), check `git status`, `git diff`
  and file mtimes for a parallel session already editing them, and do
  the work in that brief's own plan worktree, not the main checkout.
  Two sessions hand-implemented brief 05b in g3t-structural.ts and
  g3t-routing.ts at once; one rewrote a file between the other's Read
  and Edit. If you find a collision, back out your own footprint and
  stand down. `engine-source-fence.test.ts` keeps experiment
  scaffolding (`EXPERIMENT`, `expChannelPlan`) out of commits.
- Dispatched workers DO NOT `git push`. origin is github.com, which is
  off the forge mesh, so the export gate refuses the push. A generic
  worker contract line saying "commit and push" does not override
  this. Commit on the plan branch; the merge gate lands it.
- A refused git op drops the WHOLE Bash command. The PreToolUse git
  gate refuses `git stash` (save) in dispatched workers and `git add -A`;
  any sed/cp/edit chained before it in the same call never ran, and the
  refusal reads as if only the git step failed. Keep edits in their own
  Bash call. To compare against old source, `git show HEAD:<path>` into
  scratch instead of stashing.
- A fresh plan worktree has no node_modules. Run
  `node scripts/install-deps.mjs` first (works under a read-only pnpm
  store via an overlay). NEVER symlink node_modules from the main
  checkout: the workspace links are relative, so `@g3-toolkit/*` would resolve
  to the main checkout's packages and the gates would test the wrong tree.
  `pnpm run gates` starts with `install-deps.mjs --check`, which fails on
  that (realpath, not readlink: the relative links read as in-tree).

## Architecture doctrine (do not violate casually)

- core stays React-free. Heavy graph algorithms stay EXTERNAL
  (networkx/GraphBLAS); the toolkit consumes result documents.
- Canvas precedence by mechanism + namespace: theme = generic-selector
  stylesheet colors; spec = element data via attribute mappers
  (out-specifics theme by construction); instance overrides = bypass;
  overlays = g3t-ov-\* classes; host `stylesheetAfterOverlays` = the
  one rule slot above overlays (#69), still under label-collision and
  hidden; pins = badge rule + node:locked.
  Instance pins shadow overlay borders BY DECISION.
- SAME INPUT GRAPH => the camera (pan/zoom) and node positions HOLD.
  Never re-init the canvas, refit, or recenter on a same-graph change
  (theme, spec, decorations, selection, hover). Re-init/refit ONLY on a
  genuinely different input graph (the node-id set changes) or an EXPLICIT
  user op: fit/zoom buttons, focus/zoom-to, reheat, or layout-algorithm
  selection. Enforcers in CytoscapeCanvas: theme/spec changes are
  restyle-only (style().fromJson, never re-init); decoration rebuilds key
  on CONTENT, not object identity (structuralDecorations is a fresh literal
  each render, so selection/hover must not recreate the instance);
  structural rebuilds capture pan/zoom in the effect cleanup and restore it
  on a same-graph rebuild, fitting only on first mount or a different graph.
  Fixture graphs in React are useMemo'd (referential stability contract).
  GAP: manual drags still reset on a genuine geometry change (collapse
  recreates from layout geometry); the force-directed path does not yet
  restore the camera across a same-graph re-init. See
  specs/g3t/spec.md#decisions (camera/position stability, D15).
- Data-mapped style props (`width: data(_size)`, `opacity:
  data(_confidence)`) MUST sit on a `[field]`-scoped selector
  (`node[_size]`, `edge[_confidence]`), never a bare `node`/`edge` rule.
  Cytoscape warns for every element missing the field on EVERY render
  frame; in the block view (structural elements carry _w/_h/_label, not
  the force-graph fields) that console flood stalled the canvas
  (~1.7s/toggle, diagnosed 2026-06-17). Negative `outline-offset` is
  rejected by Cytoscape (parse-time discard + one warning); an inset ring
  needs a border, not a negative offset.
- Reserved encoding channels reject by owner name; keep it that way.

## Working agreement with Zach

Analytical tone, no sycophancy, no em-dashes in authored content, no
day estimates (priority ordering only), plain immediate correction of
mistakes, complete verified outputs. Visual changes ship through the
Pages playground (and Playwright screenshots once baselines land); the visual-acceptance page was RETIRED 2026-07-04
with copy that tells the reviewer what to exercise; every round gets
a planning log entry and a CHANGELOG entry. The packaged zip + page in
outputs/ is NO LONGER part of this: outputs/ is gitignored as of
2026-08-14 (round deliverables are point-in-time artifacts naming a
commit, and the zip is a 6 MB binary per round). Findings from his
review get root-caused, not patched.

## Open threads (head of queue)

**Routing, legibility and the merged tree (head of queue, 2026-08-17).**
`ai-agent-guide` merged with `fable-updates`; both arcs are now on one
tree; the resolution detail is in planning/status-history.md. Landed and gate-green
from the FEATURE arc (briefs 01-18): the route-nudging post-pass
(`nudge`, OPT-IN, default false), the long-edge perimeter policy with
the VR-10 travel-band collision fix, LAY-005 dummy chains, the
corridor-supply contract, the additive channel router (flag off by
default; 05b measured channel-as-default regressing crossings 2-8x),
`routeEdges` on `CytoscapeCanvas` for non-structural scenes, dense-scene
pseudo-node spreading, force-directed edge bundling, RDF 1.2
triple-term ingest plus the hyperarc and edge projections, holon
boundary projection, `buildImageExport`, `labelWrapRule`, and the
Routing Lab / RDF 1.2 Hyperarcs / Legibility Lab shells. From the
HARDENING arc: ESM-only publishing, the frozen `api-surface.json`,
adapter request hygiene, one versioned-JSON failure convention,
`ViewErrorBoundary`, whole-tree lint, and eight new gate scripts.
IMMEDIATE NEXT is e2e on the merged tree, then audit item 23. This is
the owner's local branch, so work does not wait on Zach's review.
Nothing in the gate covers rendered output; the orthogonal-on-force
look is the thing to eyeball, and the per-shell `ROUTE_EDGES`
constants revert individually.

**Structural-view rendering (LANDED 2026-06-22; kept for the rulings).**
Full state in `roadmap/design/structural-rendering.md`. Camera/position
stability (D15), port-based body-edge attachment with perpendicular
exit, the obstacle-aware routing CORE slice (`layoutStructural` emits
node-avoiding routes into `geometry.edges`, option `routeEdges`, default
on), and the CONVERTER slice that renders them: `structural-to-cytoscape.ts`
projects each route polyline onto `curve-style: segments` (enum, so via a
class) for body and synthetic-point-port edges, taxi as fallback when
routeEdges is off or a route has no interior bend; declared-port edges
keep the taxi exit on purpose (the port fixes a perpendicular the
projection would fight).
ALSO landed 2026-06-22: a Minimap component (@g3-toolkit/react interaction/camera;
Molecules/Minimap) wired into the gallery. ALSO active: the Storybook
atomic-design reshape (Atoms/Molecules titled, Minimap included; Toolbar
moved to Compounds and Charts/Features to Reference; Coordinated Selection
and Node Editor Modal now in Patterns; remaining legacy retitles,
CytoscapeCanvas/Views/UX-Surface/Layouts, tracked in
planning/status-history.md).

**Perf/warning fixes (2026-06-17, UNVERIFIED, await live review).**
Block-view lag and console floods were traced (via an instrumented
build) to per-frame Cytoscape data-mapping warnings, not React. Landed
and gate-green, but rendered behavior NOT yet confirmed by Zach: (1)
type-filtering is now a canvas `hidden` visibility op (a restyle, not a
re-init) with `animate={false}` on the demo canvases; (2) `data(_size)`
width/height scoped to `node[_size]`; (3) `data(_confidence)` opacity
scoped to `edge[_confidence]`; (4) inert `outline-offset: -2` removed
from the selected structural-row rule. LIVE CHECK NEEDED: filter hides in
place without re-layout, force view interactive immediately, block-view
console clean (no per-frame _size/_confidence warnings, no outline-offset
warning). DEFERRED, needs sign-off: theme-driven border inset for the
selected structural row (the Round-43 intent, which never rendered
because Cytoscape rejects negative outline-offset); a stable
structuralScene ref to drop the double structural re-init on
block-view-on; routing the Cytoscape Core out of React state/props
(changes GraphToolbar's public `cy` contract; profiling hygiene only,
not the felt runtime cost). The earlier block-view *freeze* (slow load)
fix from this session IS verified (Zach confirmed load is fast).

**Flagship demo (RETIRED 2026-07-03).** Removed per maintainer ruling
after the fold audit (planning/flagship-retirement.md): CoverageMeter
demonstrates in the decision-dashboards, ProvenanceTrace in the
auditor shell, and the camera/encoding/theme/path/export programmatic
APIs in the wiring guide with CI-executed examples. The beat-runner
narrative was deliberately dropped, recoverable from history.

**Demo/examples surface (supporting).** `src/demo/DemoLanding.tsx` is
the register and the authority; count from it rather than from here.
It currently registers THIRTEEN scenarios, each with its own shell: four
domain stories (Provenance Auditor, MBSE Satellite Workbench, Supply
Chain Digital Thread, Biomedical Knowledge Graph) and nine capability
surfaces (Analytics Dashboard, Scale, 3D Graph, Style Lab, Model Explorer, Routing Lab, RDF 1.2
Hyperarcs, Legibility Lab, Ontology Workbench).
The Scale shell carries a 2D/3D toggle: 3D draws the full member
graph through `Graph3DView` (`@g3-toolkit/react/scene3d`) with the
kosmeo 3D presets. The same view is also its own landing card, 3D Graph
(`src/demo/graph3d/Graph3DShell.tsx`, Jake A24).
The Routing Lab has a Placement engine selector (Jake A26): g3t layered
(default) or any kosmeo 2D preset places the top-level boxes over the
layered template (`src/demo/routing/kosmeo-placement.ts`), g3's router
draws the edges with the Lab's knobs, and the quality panel grades
both; kosmeo loads on first selection. Measured per-preset quality:
planning/routing-lab-kosmeo-engines.md.
Two are environment-gated there: Scale is hidden in DEV and Style Lab
is shown only in DEV, so the deployed page shows twelve and `pnpm run dev`
shows twelve different ones. `SHELL_MAP` in src/demo/Demo.tsx holds
LOADERS, not ready-made lazy components, because React.lazy caches a
rejected import forever and the retry path needs a fresh one;
scripts/build-landing.mjs cross-checks the register against that map in
both directions and regenerates docs/landing.html from them. `examples/decision-dashboards` exports ONE
dashboard, AnalyticsDashboard; the Schema Dashboard was retired
2026-07-07 (planning/schema-dashboard-retirement.md) with MatrixView
and SankeyView folded into Analytics, and this file kept listing it, as
did that package's own README. Showcase example deleted. Custom
raster/logo icons supported
(isImageRef passthrough) and shown in Supply Chain. These are
desktop-only and AWAIT VISUAL REVIEW: the build can verify
compile/test/bundle but not rendered output; the reviewer (Zach) checks
cinematics, layout, and legibility live.

**Library roadmap (valid, not the current focus).** The grouped roadmap
(Groups A-G, planning/status-history.md) covers SHACL views, structural
rendering,
provenance/virtualization affordances, analyst workflow, viz
algorithms, and streaming. Group A (structural rendering) and the SHACL
shape+report pair shipped. Remaining library items of note: SHACL B4
(linked shape/data views), the RDF SHACL shapes PARSER (fuller R1.16;
the biggest RDF gap, bounds in roadmap/design/shacl-views.md), and the
data-paradigm/scale gaps catalogued honestly in
planning/rdf-lpg-virtualization-audit.md (no shapes parser, no
reasoning, no canvas-level virtualization). Descope note: "Sankey
removed" / "virtualization rescoped" in older docs meant removed from
the ROADMAP, not the codebase. SankeyView and the virtualizer/
incremental-layout APIs are still shipped and exported.
