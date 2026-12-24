# Project-fix runebook 428028be s24: fefb1744 gotcha re-dispatched, still routed to wake

Round record for runebook section s24 s1 (2026-12-23). No product edit.

Gotcha: conductor-repair-landing-dwell-rca-section-s21-left-no-commi-fefb1744.

## Already landed

Section s23 recorded this same gotcha in commit 9f1360f
(planning/project-fix-s21-repair-gotcha-wake-routing.md). The gotcha's own
remediation (planning/project-fix-landing-dwell-wake-routing.md) landed in
5147c48 / ea06f2f. This section is a re-dispatch of the same signature.

## Reproduction (re-run 2026-12-23)

Wake's `kb/kb_project_fix.py` still renders the routed step as "No product
edit in this section." with no no-op allowance, and
`weaverd/conductord.py::_NO_OP_ALLOWED_RE` still does not match that text.
A routed section therefore still needs an in-tree record commit to pass the
empty-code-success gate, which is why this file exists.

## Root cause and fix location

- RootCause: spindle_g3_toolkit RootCause
  project-fix-rca-section-is-kind-code-with-no-no-op-allowance-887cd42a
- Fix location, in wake: `kb/kb_project_fix.py::render_sections`. Gate:
  `weaverd/conductord.py::Conductor._empty_code_reason`.

## For g3-toolkit

Nothing in this tree changes. The repeated dispatch of an already-recorded
gotcha signature is itself a wake defect (project-fix does not dedupe a
signature whose routing record already landed); filed as a finding.
