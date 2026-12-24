# Project-fix runebook 428028be s23: s21 empty-success gotcha routed to wake

Round record for runebook section s23 s1 (2026-12-23). No product edit.

Gotcha: conductor-repair-landing-dwell-rca-section-s21-left-no-commi-fefb1744.

## Reproduction

The first s21 run (job ada647de) reported `outcome: success` with no commit
and no no-op verdict. The acceptance gate rejected it as empty-code-success.
Running wake's `conductord._NO_OP_ALLOWED_RE` against this runebook's section
text ("No product edit in this section ... end the section as routed") gives
False. A routed section with no commit is rejected whether or not it reports
a no-op, so the only passing shape is an in-tree record commit.

## Already remediated

The gotcha's remediation has landed. Commit 5147c48 added
planning/project-fix-landing-dwell-wake-routing.md, and it is on main
through c612d54. The gotcha was observed on ad1f1bf (2026-12-19), which
predates that commit.

## Root cause

This is the same mechanism as sections s5 and s19 of this runebook, so no new
RootCause was minted:

- RootCause: spindle_g3_toolkit RootCause
  project-fix-rca-section-is-kind-code-with-no-no-op-allowance-887cd42a
- Fix location, in wake: `kb/kb_project_fix.py::render_sections` (the routed
  step allows no no-op). Gate: `weaverd/conductord.py::Conductor._empty_code_reason`.
- Wake heal receipt: revenant_kb Failure heal-worker-finding-e7eb51ff.

## For g3-toolkit

Nothing in this tree changes. Do not patch g3-toolkit to clear this gotcha.
