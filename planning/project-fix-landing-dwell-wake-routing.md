# Project-fix runebook 428028be s21: landing-dwell sentinel routed to wake

Round record for runebook section s21 (2026-12-23). No product edit.

Sentinel: check:landing-dwell:g3_toolkit.

## Reproduction

The plan rune-fix-g3-toolkit-428028be-20261223t015511z-s1-v2 reached main by
git ancestry, not through the landing queue. A scratch call to wake's
`kb_sentinel_checks.check_landing_dwell` with that plan's shape (every
section `done`, no live job, not stamped merged, 35 minutes old) raises the
landing-dwell incident. It keeps raising it on every pass.

## Root cause

- `weaverd/landing/receipt.py::v1_ancestry` returns
  `Landing(True, "v1:ancestry-no-branch")`, so the plan counts as landed.
  Nothing on that path writes a landing receipt or the plan's merged stamp.
- `kb/kb_sentinel_checks.py::check_landing_dwell` skips a plan only when it
  is stamped `merged`. That means an ancestry-landed plan looks like a plan
  still waiting to land.
- RootCause: spindle_g3_toolkit RootCause
  landing-dwell-trips-on-ancestry-landed-plan-reconcile-writes-ca4ec67f
- Wake heal receipt: revenant_kb Failure heal-worker-finding-be954926.
- Dependency question: spindle_g3_toolkit Question question-af2cab5a.

## Why this record exists

The first s21 run (job ada647de) diagnosed this correctly. It then reported
success without a commit or a no-op verdict, so the acceptance gate rejected
it as empty-code-success. Repair gotcha:
conductor-repair-landing-dwell-rca-section-s21-left-no-commi-fefb1744.

## For g3-toolkit

Nothing in this tree changes. Do not patch g3-toolkit to clear this alert.

## s22 (fix section) outcome

The RootCause names two fix locations, both in the wake engine tree:
`weaverd/landing/receipt.py::v1_ancestry` and
`kb/kb_sentinel_checks.py::check_landing_dwell`. That tree is mounted
read-only in the g3_toolkit pool, so the fix and its regression test are
filed as a worker finding against those absolute paths and routed to wake's
own pool and merge gate. A g3-toolkit change cannot clear the alert. Any
change here would only patch the symptom, so nothing in this tree changes.
