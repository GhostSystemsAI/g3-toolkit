"""Regression fence: install-deps.mjs must resolve pnpm independent of PATH.

RootCause install-deps-resolves-pnpm-by-bare-path-absent-from-conducto-19be234e:
conductord's systemd PATH has no user-local bin dir, so the bare-PATH pnpm
spawn threw ENOENT and exited 1 before installing anything.
"""
import shutil
import stat
import subprocess
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
SCRIPT = REPO / "scripts" / "install-deps.mjs"
NODE = shutil.which("node")

pytestmark = pytest.mark.skipif(NODE is None, reason="node not installed")

FAKE_PNPM = """#!/bin/sh
if [ "$1" = "store" ]; then
  mkdir -p "$FAKE_STORE/projects"
  echo "$FAKE_STORE"
  exit 0
fi
mkdir -p node_modules
: > node_modules/.modules.yaml
echo ran-fake-pnpm
"""


def _run(tmp_path, with_fake):
    root = tmp_path / "repo"
    (root / "scripts").mkdir(parents=True)
    shutil.copy(SCRIPT, root / "scripts" / "install-deps.mjs")
    home = tmp_path / "home"
    (home / ".local" / "bin").mkdir(parents=True)
    if with_fake:
        p = home / ".local" / "bin" / "pnpm"
        p.write_text(FAKE_PNPM)
        p.chmod(p.stat().st_mode | stat.S_IXUSR)
    bare = tmp_path / "bin"
    bare.mkdir()
    env = {
        "PATH": str(bare),  # no pnpm, like conductord's systemd PATH
        "HOME": str(home),
        "FAKE_STORE": str(tmp_path / "store"),
    }
    res = subprocess.run(
        [NODE, str(root / "scripts" / "install-deps.mjs")],
        cwd=root, env=env, capture_output=True, text=True, timeout=60,
    )
    return root, res


def test_pnpm_found_in_user_local_bin_when_path_lacks_it(tmp_path):
    root, res = _run(tmp_path, with_fake=True)
    assert res.returncode == 0, res.stderr
    assert "ran-fake-pnpm" in res.stdout
    assert (root / "node_modules" / ".modules.yaml").exists()


def test_missing_pnpm_fails_with_named_error_not_uncaught_throw(tmp_path):
    _root, res = _run(tmp_path, with_fake=False)
    assert res.returncode == 1
    assert "cannot find pnpm" in res.stderr
    assert "PNPM_BIN" in res.stderr
    assert "Uncaught" not in res.stderr and "at Object" not in res.stderr
