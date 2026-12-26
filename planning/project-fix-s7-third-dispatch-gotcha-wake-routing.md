# Project-fix runebook 428028be s7 (2026-12-24): fefb1744 gotcha, third dispatch, routed to wake

Round record for runebook section s7 s1 (run 20261224t013822z). No product edit.

Gotcha: conductor-repair-landing-dwell-rca-section-s21-left-no-commi-fefb1744.

## Already landed

- s23 record: 9f1360f (planning/project-fix-s21-repair-gotcha-wake-routing.md).
- s24 record: f54c03e (planning/project-fix-s24-repeat-gotcha-wake-routing.md).
- The gotcha's own remediation: planning/project-fix-landing-dwell-wake-routing.md.

## Reproduction (re-run 2026-12-24)

The brief text for this section renders the step as "No product edit in this
section." Run against wake `weaverd/conductord.py::_NO_OP_ALLOWED_RE`, that
text does not match (`False`), so an empty-commit `success` is still refused
by the empty-code gate. This record commit is what lets the section land.

## Root cause and fix location

- RootCause (existing, not re-minted): spindle_g3_toolkit RootCause
  project-fix-rca-section-is-kind-code-with-no-no-op-allowance-887cd42a.
- Fix location, in wake: `kb/kb_project_fix.py::render_sections` (add a no-op
  allowance to routed sections) and `kb_project_fix` signature dedupe (do not
  re-dispatch a signature whose routing record already landed). Gate:
  `weaverd/conductord.py::Conductor._empty_code_reason`.

## For g3-toolkit

Nothing in this tree changes. The signature 04ebbdef447bff42 has now been
dispatched three times; the repeat is the wake dedupe defect, filed as a
finding.
