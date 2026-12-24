# Project-fix runebook 428028be s19: empty-code gotcha routed to wake

Round record for runebook section s19-r2 s1 (2026-12-23). No product edit.

Gotcha: conductor-repair-out-of-project-fix-reported-as-empty-code-s-62eb8e7b.

## Reproduction

Rendering the runebook's root-cause section with wake's
`kb_project_fix.render_sections(1, kind="gotcha", ...)` and passing it to
`conductord.Conductor._empty_code_reason` with a commit-free outcome:

- section kind: `code`; text contains "No product edit in this section."
- `conductord._NO_OP_ALLOWED_RE` matches the section text: False
- `verdict: no-op` plus `no_op_reason`: rejected, "its no-op verdict is not
  allowed by this section ... (empty-code-success)"

A correctly routed section therefore cannot report a no-op. It either
reports a bare empty success, which is the gotcha, or commits a record like
this one to get past the gate.

## Root cause

Same mechanism as the I-73 section of this runebook. The existing RootCause
covers it, so no second one was minted (the dedup gate matched it at 84%):

- RootCause: spindle_g3_toolkit RootCause
  project-fix-rca-section-is-kind-code-with-no-no-op-allowance-887cd42a
- Fix location, in wake: `kb/kb_project_fix.py::render_sections`. Gate:
  `weaverd/conductord.py::Conductor._empty_code_reason`.
- Wake heal receipt: revenant_kb Failure heal-worker-finding-e7eb51ff. A
  re-file from this section failed because revenant_kb was compacting. That
  is recorded as Failure wake-heal-refile-refused-revenant-kb-compacting-16947790
  and passed on through the outcome findings.
- Dependency question: spindle_g3_toolkit Question question-2e233d7a.

## For g3-toolkit

Nothing in this tree changes. Do not patch g3-toolkit to clear this gotcha.

## Re-dispatch s9-v1 s1 (2026-12-24)

Reproduced again on wake HEAD 08397c810 with the same probe: the rendered
section text does not match `_NO_OP_ALLOWED_RE`, and `_empty_code_reason`
rejects both a bare empty success and `verdict: no-op`. The wake fix has not
landed. No new RootCause (887cd42a still covers it).

- Wake heal receipt: revenant_kb Failure heal-worker-finding-ca3a6882
- Discovery: spindle_g3_toolkit Discovery
  empty-code-gotcha-still-reproduces-on-wake-08397c810-b39fdd29
- Dependency question: spindle_g3_toolkit Question question-1025c07e

## s10 re-dispatch (428028be s10, 2026-12-24)

Third dispatch of the same project-fix signature (718c07d1b1c45722) after a
repair worker ruled it a bad premise (Gotcha
conductor-repair-wake-only-defect-minted-as-g3-kind-code-sec-3bf5cfe9).
Re-checked: the wake tree is still mounted read-only in this pool
(`touch` on weaverd/ returns EROFS), and the fix location is unchanged
(`kb/kb_project_fix.py::render_sections`, gate
`weaverd/conductord.py::Conductor._empty_code_reason`). No g3-toolkit change;
the defect is passed to wake again through the outcome findings.
