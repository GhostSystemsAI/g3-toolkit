# Project-fix runebook 428028be: I-73 no-op gotcha routed to wake

Round record for runebook section s3-v1 s1 (2026-12-23). No product edit.

Gotcha: conductor-repair-i-73-no-op-success-lacked-verdict-fields-fi-d74d58c6.

## Reproduction

Driving wake's `conductord.Conductor._empty_code_reason` with a
commit-free outcome and the section text the runebook generates
(`kb:kind code`, "No product edit in this section."):

- no verdict: rejected, "no explicit no-op verdict (verdict + no_op_reason)"
- `verdict: no-op` plus `no_op_reason`: rejected, "its no-op verdict is not
  allowed by this section"

So a correct no-op report from this section cannot pass the gate either.

## Root cause

The generated root-cause section is `kb:kind code` and its text does not
match `conductord._NO_OP_ALLOWED_RE`. The defect it carries (I-73, seat-ledger
reconcile) is wake-owned, so the section can only end commit-free and loops
through repair. Fix location, in wake:
`kb/kb_project_fix.py::render_sections` and
`weaverd/conductord.py::Conductor._empty_code_reason`.

- RootCause: spindle_g3_toolkit RootCause
  project-fix-rca-section-is-kind-code-with-no-no-op-allowance-887cd42a
  (refines i73-seat-lease-finding-not-routed-to-wake-heals-as-g3-code-s-e5550bbb)
- Wake heal receipt: revenant_kb Failure heal-worker-finding-e7eb51ff
- Dependency question: spindle_g3_toolkit Question question-584e9bb2

## For g3-toolkit

Nothing in this tree changes. Sections of this runebook that wait on the wake
fix stay idle until it lands; do not patch g3-toolkit to clear I-73.
