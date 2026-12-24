# Project-fix runebook 428028be s18: sandbox cwd-missing gotcha routed to wake

Round record for runebook section s18-v1 s1 (2026-12-23). No product edit.

Gotcha: spindle_g3_toolkit Gotcha
sandbox-gate-refusal-fault-a51d52d3db5a-f0bacee0-a680-4c01-8342-ddb7e5b11e36
(minted by weaverd 2026-12-19T15:32:58Z, job f0bacee0).

## Reproduction

weaverd's pre-spawn cwd gate (`weaverd/daemon.py::_cwd_writable_gate`)
refused job f0bacee0 with `cwd-missing`: its cwd
`.kb-worktrees-g3-toolkit/rune-fix-g3-toolkit-c18a2d71-20261219t002257z-s1-v3--s1`
did not exist. It still does not; only the s3 worktrees of that runebook
were ever created. The refusal is the gate working: no worker was spawned.

Recurrence check (2026-12-23): this is the only `cwd-missing` refusal in
the g3_toolkit dataset and nothing has refused since, which is past
`heal-outage-gotcha-quiet-h` (24 h). The previous sandbox refusals are
`cwd-not-writable` from 2026-10-21.

## Root cause

The fix belongs in wake, not in this tree:

- `kb/kb_heal.py` classifies `sandbox-gate-refusal-*` with reason
  `cwd-missing` / `cwd-not-writable` as a TRANSIENT pool state
  (`TRANSIENT_OUTAGE_REASONS`, heal 7dc0c010): no project code can fix it,
  and a quiet one is settled, not filed.
- `kb/kb_project_fix.py::file_defect` (and its nightly caller
  `kb/kb_heal_nightly.py::project_fix_cells`) do not apply that
  classification. They filed this refusal Gotcha as a project-fix
  runebook section in g3-toolkit, a tree with nothing to change.
- Separately, the conductor dispatched into a plan worktree it had not
  created (s1-v3--s1). That is a conductor worktree-provisioning question,
  also in wake.

## For g3-toolkit

This committed record is what lets the section pass the gate. Nothing in the
product tree changes, and no in-tree regression test can reproduce a wake
pool state. Do not patch g3-toolkit to clear this gotcha.
