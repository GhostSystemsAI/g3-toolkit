# Project-fix runebook 428028be s8 (2026-12-24): fefb1744 gotcha, fourth dispatch, routed to wake

Round record for runebook section s8 s1 (run 20261224t013822z). No product edit.

Gotcha: conductor-repair-landing-dwell-rca-section-s21-left-no-commi-fefb1744.
Signature: 04ebbdef447bff42.

## Already landed

- s23 record: 9f1360f (planning/project-fix-s21-repair-gotcha-wake-routing.md).
- s24 record: f54c03e (planning/project-fix-s24-repeat-gotcha-wake-routing.md).
- s7 record: 2abc042 (planning/project-fix-s7-third-dispatch-gotcha-wake-routing.md).
- The gotcha's own remediation: planning/project-fix-landing-dwell-wake-routing.md.

## Reproduction (re-run 2026-12-24)

This section's objective text ("Fix the mechanism INSIDE its fix location ...
Ship a regression test ...") run against wake
`weaverd/conductord.py::_NO_OP_ALLOWED_RE` returns `False`, so an empty-commit
`success` is still refused by the empty-code gate. This record commit is what
lets the section land.

## Root cause and fix location

- RootCause (existing, not re-minted): spindle_g3_toolkit RootCause
  project-fix-rca-section-is-kind-code-with-no-no-op-allowance-887cd42a.
- Fix location, in wake (read-only from this pool): `kb/kb_project_fix.py`
  signature dedupe (do not re-dispatch a signature whose routing record already
  landed) and `render_sections` (no-op allowance for routed sections). Gate:
  `weaverd/conductord.py::Conductor._empty_code_reason`.

## For g3-toolkit

Nothing in this tree changes. A g3-toolkit regression test cannot exercise a
wake-side defect, so none is added here; the test belongs with the wake fix.
