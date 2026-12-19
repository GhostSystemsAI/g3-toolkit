# Merge gate round, 2026-12-18

Main took four merges on 2026-12-18 (`work/post-rc007` with
`origin/main`, then `upstream/ccr-c4510dd9-yul4qe`,
`upstream/ccr-d0944562-nbsggm`, `upstream/specl-upgrade`, HEAD
`de7979b`). Only `tsc --noEmit` ran after the first. This round ran
`pnpm run gates` (all five steps, specl 1.0.0 on PATH) and fixed what
was red by root cause.

## Conflicted files

`ci.yml`, `CHANGELOG.md`, `CLAUDE.md`, `package.json`, `pixi.toml` and
`planning/status-history.md` conflicted in `de7979b`. No leftover
markers anywhere in the tree (`git grep` on `<<<<<<<`/`>>>>>>>`). The
combined diff keeps both sides: `lint_specs.py` is replaced by
`check_specs.py` (the specl-upgrade side) while the `install-deps
--check` gate prefix, `python3`, the bounded pixi pins and the
gitignored-archive wording (the post-rc007 side) all survive.

## What was red

1. lint (Prettier): `src/demo/DemoLanding.test.tsx`, an over-long
   `arrayContaining` line from the hand resolution in `82c2aef`.
2. verify (README snippet typecheck): `docs/wiring-guide.md` lost the
   closing fence of the `buildExport` example in merge `5a6e499`
   (2026-10-30; both its parents had it). The next prose section was
   compiled as TypeScript. This predates today's merges; it was latent
   because nothing ran `verify` on the merged line since.
3. test: 2727 tests passed but the run exited 1 on one unhandled
   `EnvironmentTeardownError` attributed to
   `src/demo/explorer/ExplorerShell.test.tsx`. Mechanism: the shell's
   mount effect calls `computeMapLayout`, and `layoutStructural`
   reaches the engine through `await import("./g3t-engine/g3t-structural")`.
   The tests are synchronous, so under load (avg ~40 on 20 cores) the
   file finished and the worker tore down mid-import. Green in
   isolation 3 of 3; red in the full suite 2 of 2. Fix: `beforeAll`
   settles one `computeMapLayout`, loading the engine before any
   render; full suite then clean 2 of 2. The engine is unchanged.

4. lint again, on the v2 plan branch (2026-12-19): the first round's
   commits were carried over from the v1 branch, and with them the
   Binder version-intent file `.wake/version-intent/*.json`, which
   `binder_version_intent` writes with its own JSON layout. Prettier
   rejected it. Root cause is the glob: generator-owned files belong in
   `.prettierignore` (as `api-surface.json` already is), so `.wake/`
   was added there rather than reformatting tool output that the next
   write would undo.

## Result

`pnpm run gates` exits 0 on the plan branch.
