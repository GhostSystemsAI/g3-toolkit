# Project-fix runebook 428028be: ExplorerShell test teardown race

Round record for runebook section s7-v1 s1 (2026-12-23). No product edit.

Gotcha: explorershell-test-teardown-race-on-lazy-layout-engine-impor-664a7262
(implemented by `b20a4d4`).

## Mechanism

`ExplorerShell`'s mount effect runs `void computeMapLayout(DOC, ...)`
(`src/demo/explorer/ExplorerShell.tsx`). `computeMapLayout`
(`src/demo/explorer/derive.ts`) awaits `layoutStructural`, which reaches
`runLayoutDispatch` in `packages/core/src/layout/structural.ts`. That
function lazy imports `./g3t-engine/g3t-structural`. Under vitest the lazy
import is a `fetchModule` RPC from the worker to the main thread. The
ExplorerShell tests were synchronous, so nothing awaited that promise. When
the main thread was slow (load average around 40), the file's tests finished
and the worker closed its RPC channel while the fetch was still pending.
vitest then rejected it with
`EnvironmentTeardownError: [vitest-worker]: Closing rpc while "fetchModule" was pending`,
reported that as an unhandled error, and failed a run in which every test
had passed.

The defect is in the test file, not the product: the lazy import is
intentional (it keeps the engine out of the main entry chunk), and the
effect's `live` flag already handles unmount correctly.

Fix location: `src/demo/explorer/ExplorerShell.test.tsx` (the `beforeAll`
that awaits one `computeMapLayout`, so the engine module is cached before
the first render). Landed in `b20a4d4`.

## Reproduction

- Recorded with the fix (CHANGELOG, `test:` entry): 2 of 2 full-suite runs
  failed at load average ~40 before `b20a4d4`, 0 of 2 after.
- Attempted a deterministic reproduction this round (2026-12-23, vitest
  4.1.7). The test file as it was before `b20a4d4` was run alone, and then
  together with `derive.test.ts` using `--maxWorkers=1`. A scratch config
  slowed the `g3t-structural` transform by 100 to 3000 ms, with
  `server.preTransformRequests: false`. Timestamps showed the fetch
  starting during the tests and finishing up to 3 s after the last
  `afterEach`. All runs passed. The error depends on the order of the
  worker's cleanup (pending-RPC rejection compared with removal of the
  unhandled-rejection handler), and slowing one transform does not
  reproduce that order. So the error is shown only by the loaded
  full-suite runs above, and no `it.fails` test is pinned for it.

## Residual risk

Any other test that renders a component calling `layoutStructural` from an
effect without awaiting it has the same exposure the first time the
engine loads in that worker. The rule is the gotcha's: settle one layout
(or `await vi.dynamicImportSettled()`) before the file ends.
