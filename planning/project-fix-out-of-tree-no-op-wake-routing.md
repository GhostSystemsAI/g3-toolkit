# Project-fix runebook 428028be s5: out-of-tree no-op section routed to wake

Round record for runebook section s5-v2 s1 (2026-12-23). No product edit.

Gotcha: conductor-repair-out-of-tree-no-op-success-lacked-verdict-no-f698f03b.
Repair gotcha: spindle_g3_toolkit Gotcha
conductor-repair-routed-out-of-tree-section-has-no-op-verdic-f024d4f1.

## Reproduction

Failed job 7b86c182 reported `outcome: success`, `verdict: no-op` and a
`no_op_reason` naming the wake files, with zero commits. The acceptance gate
rejected it: "kb:kind code section landed no commit on its branch (its no-op
verdict is not allowed by this section) (empty-code-success)".

`conductord._NO_OP_ALLOWED_RE` only accepts "no-op ... allowed" or "may be a
no-op" wording. The runebook text from `kb_project_fix.render_sections` says
to end the section as routed, which never matches. So a commit-free routed
section is rejected whichever way it reports.

## Root cause

The fix belongs in wake, not in this tree:

- `kb/kb_project_fix.py::render_sections`: the routed step should allow a
  no-op and name `verdict` / `no_op_reason`.
- `weaverd/conductord.py::Conductor._empty_code_reason`: the gate that
  refuses it.
- RootCause: spindle_g3_toolkit RootCause
  routed-out-of-tree-runebook-section-cannot-pass-empty-code-g-7c5da4bb
  (same mechanism as RootCause
  project-fix-rca-section-is-kind-code-with-no-no-op-allowance-887cd42a).
- Dependency question: spindle_g3_toolkit Question question-b4d25b3b.

## For g3-toolkit

This committed record is what lets the section pass the gate. Nothing in the
product tree changes. Do not patch g3-toolkit to clear this gotcha.

## Section s6-v1 s1 (2026-12-23)

Re-dispatched for the same gotcha. Checked the wake tree at dispatch: it
is still unfixed (`_NO_OP_ALLOWED_RE` and `_empty_code_reason` unchanged)
and mounted read-only in this pool, so the fix and its regression test
cannot ship from here. Routed again as a finding naming
`weaverd/conductord.py` and `kb/kb_project_fix.py`. No product edit.

## Section s11-v1 s1 (2026-12-24)

Re-dispatched for the same gotcha. Reproduced against the live read-only
wake tree: `Conductor._empty_code_reason` on this section's text with
`verdict: no-op` and a `no_op_reason` still returns "its no-op verdict is
not allowed by this section". The live RootCause is spindle_g3_toolkit
RootCause runebook-routed-root-cause-section-cannot-close-commit-free-bfcaec28
(a second mint was refused as a duplicate). Re-routed to wake as heal
receipt revenant_kb Failure heal-worker-finding-7d1b3e72; dependency
question spindle_g3_toolkit Question question-1124bdaf. No product edit.

## Section s12-v1 s1 (2026-12-24)

Re-dispatched for the same gotcha (fifth dispatch). The wake tree is still
mounted read-only here (EROFS). `_NO_OP_ALLOWED_RE` at
`weaverd/conductord.py:519` does not match this section's brief text, so
`_empty_code_reason` still has no accepted commit-free close. The live
RootCause is unchanged (bfcaec28). Routed again as a finding naming
`weaverd/conductord.py`. No product edit.
