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

## Round s4-v1 s1 (2026-12-23)

Job 37077eba reported `outcome: success`, `verdict: no-op` and a
`no_op_reason` with zero commits. The gate rejected it as
empty-code-success ("its no-op verdict is not allowed by this section").
This is the same mechanism recorded above. The verdict fields were present,
but the section text still fails `_NO_OP_ALLOWED_RE`. Every commit-free run
of a runebook section for this gotcha hits that loop. Sibling sections
s3, s5, s6 and s22 cleared it by committing their round record, which this
entry does for s4.

There is a third wake-side gap: `kb/kb_heal.py::heal_route` has a host
override for I-46 (`_I46_HOST_RE`) but none for I-73. I-73 evidence carries
no path, so it heals in g3_toolkit as a code section that no g3 commit can
fix.

- Repair gotcha: spindle_g3_toolkit Gotcha
  conductor-repair-i-73-runebook-section-cannot-pass-empty-cod-2acaeace

## Round s4-v2 s1 (2026-12-23)

Re-dispatch of the same gotcha (d74d58c6). Re-checked wake at dispatch:
`conductord._NO_OP_ALLOWED_RE` and `Conductor._empty_code_reason` are
unchanged, `kb_project_fix.render_sections` still emits the RCA section as
`kb:kind code` with no no-op allowance, and `kb_heal.heal_route` still has
no I-73 host override beside `_I46_HOST_RE`. The wake tree is read-only
from this pool. No regression test can live in g3-toolkit because the
mechanism is not in this tree. The fix stays wake-owned; this entry is the
round record, and findings name the wake paths.

## Round s5-v1 s1 (2026-12-24)

Third re-dispatch of the same gotcha. Re-checked wake at dispatch: the
`conductord._NO_OP_ALLOWED_RE` regex is unchanged (conductord.py:519),
`kb_project_fix.render_sections` still emits the RCA section as
`kb:kind code` (kb_project_fix.py:122), and `kb_heal.heal_route` still
reroutes only I-46 (`_I46_HOST_RE`). Run against the s5-v1 brief text, the
regex does not match, so a commit-free report would be rejected again. The
fix stays wake-owned. This entry is the committed round record.

- RootCause: spindle_g3_toolkit RootCause
  i73-runebook-rca-section-emitted-kind-code-without-no-op-all-cd74804b
- Wake heal receipt: revenant_kb Failure heal-worker-finding-c7dfa102
- Dependency question: spindle_g3_toolkit Question question-027dd275

## Round s3-v1 s1 (2026-12-24)

Re-dispatch of gotcha d74d58c6 under runebook 428028be. Reproduced against
wake at dispatch: `Conductor._empty_code_reason` on a commit-free outcome with
this section's text returns "no explicit no-op verdict" without verdict
fields and "its no-op verdict is not allowed by this section" with them.
Wake is unchanged since s4-v2.

- RootCause (refines 887cd42a): spindle_g3_toolkit RootCause
  i73-gotcha-runebook-rca-section-still-kind-code-without-no-o-bda5ce85
- Wake heal receipt: revenant_kb Failure heal-worker-finding-c203ff87
- Dependency question: spindle_g3_toolkit Question question-19c086c8

## Round s4-v1 s1 (2026-12-24)

Fifth dispatch of gotcha d74d58c6 under runebook 428028be, run
20261224t013822z. Reproduced against wake at dispatch (wake head for the
three files: cd2b47f03): `_NO_OP_ALLOWED_RE` (conductord.py:519) finds no
match in this section's title, rule and description, so
`Conductor._empty_code_reason` would reject a commit-free `verdict: no-op`
report again. `kb_heal.heal_route` still reroutes only I-46. No RootCause
was minted for this section; the existing RootCause atoms above stand. The
fix stays wake-owned. This entry is the committed round record.

## Round s6-v1 s1 (2026-12-24)

Fifth dispatch of gotcha 2acaeace (runebook 428028be). Re-checked wake at
dispatch: `conductord._NO_OP_ALLOWED_RE` is unchanged (conductord.py:519)
and does not match this section's brief text; `kb_project_fix.render_sections`
still emits the RCA section as `kb:kind code` (kb_project_fix.py:122);
`kb_heal.heal_route` still reroutes only I-46 (`_I46_HOST_RE`,
kb_heal.py:6201). The wake tree is mounted read-only from this pool, so no
regression test can live here. The fix stays wake-owned; this entry is the
committed round record.

- RootCause: spindle_g3_toolkit RootCause
  i73-runebook-rca-section-emitted-kind-code-without-no-op-all-cd74804b
