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

5. test again, on the v4 plan branch (2026-12-19), host load avg
   55-83 on 20 cores. Two full `pnpm run gates` runs each failed in
   `test` with a different set of timing tests (run 1:
   wait-budget-fence, BioShell Explore, DagreLayout 50-node < 500 ms;
   run 2: two BioShell, ScaleSurface drill, style-engine R2-scale
   budgets). All passed in isolation; with `--maxWorkers=6` only
   `wait-budget-fence` stayed red (6.9 s). Root cause there: the fence
   TS-parses every collected test file inside one `it` (2.1 s idle)
   under the global 6000 ms `testTimeout`, a ceiling the config itself
   says a heavier test should override with its own argument. It now
   carries a 30 s budget. Its comment said vitest.config.ts sets no
   `testTimeout`; that has been false since 2026-08-28. The 5000
   default it scans with is kept as a conservative floor (anything
   below 5000 is below 6000) and the comment now says so. The other
   timing tests are host contention, not merge damage, and are not
   changed here. typecheck, lint, verify and gates:spec were green in
   every run.

6. v7 plan branch (2026-12-19), load avg ~7 on 20 cores, specl 1.0.0
   on PATH: `pnpm run gates` exited 0 on the first run with no source
   change. test: 238 files passed, 2 skipped; 2727 tests passed, 6
   skipped. gates:spec: family clean, statuses consistent, roadmap
   coverage 32/32. The six conflicted files carry no markers. Nothing
   was red; the v4 host-contention timing failures did not recur at
   normal load, which supports reading them as contention. Added
   `tests/unit/merge-marker-fence.test.ts` (`git grep` for tracked
   `<<<<<<< `/`>>>>>>> ` lines), shown red on a planted marker.

## Result

`pnpm run gates` exits 0 on the plan branch.
