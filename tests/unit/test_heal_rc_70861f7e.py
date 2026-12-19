"""Regression fence: gates:spec must not require specl pre-installed on PATH.

project-fix 70861f7e: the worker pools ship python3 without specl, so
`python3 scripts/check_specs.py` exited at `tool()` with "specl-translate
not found on PATH" and `pnpm run gates` died at its fifth step. The script
now provisions specl==1.0.0 into a repo-local venv and re-execs under it.
"""
import importlib.util
import subprocess
from pathlib import Path


REPO = Path(__file__).resolve().parents[2]
SCRIPT = REPO / "scripts" / "check_specs.py"


def _load():
    spec = importlib.util.spec_from_file_location("check_specs_fence", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_ensure_specl_provisions_venv_when_path_lacks_specl(tmp_path, monkeypatch):
    mod = _load()
    calls = []
    venv = tmp_path / "venv"

    def fake_run(args, check=False, **kw):
        calls.append([str(a) for a in args])
        if args[1:3] == ["-m", "venv"]:
            mod._venv_bin(venv).mkdir(parents=True)
        else:
            (mod._venv_bin(venv) / "specl-translate").write_text("")
        return subprocess.CompletedProcess(args, 0)

    monkeypatch.setattr(mod.shutil, "which", lambda name: None)
    monkeypatch.setattr(mod.sys, "executable", str(tmp_path / "nobin" / "python3"))
    monkeypatch.setattr(mod.subprocess, "run", fake_run)
    monkeypatch.delenv("G3T_SPECL_NO_PROVISION", raising=False)

    py = mod.ensure_specl(venv)

    assert py == mod._venv_python(venv)
    assert any("venv" in c for c in calls[0])
    assert calls[1][-1] == mod.SPECL_PIN
    # Second call reuses the venv: no further installs.
    assert mod.ensure_specl(venv) == py
    assert len(calls) == 2


def test_ensure_specl_noop_when_specl_on_path(tmp_path, monkeypatch):
    mod = _load()
    monkeypatch.setattr(mod.shutil, "which", lambda name: "/x/" + name)
    assert mod.ensure_specl(tmp_path / "venv") is None
    assert not (tmp_path / "venv").exists()


def test_tool_finds_cli_beside_interpreter(tmp_path, monkeypatch):
    mod = _load()
    (tmp_path / "specl-validate").write_text("")
    monkeypatch.setattr(mod.shutil, "which", lambda name: None)
    monkeypatch.setattr(mod.sys, "executable", str(tmp_path / "python"))
    assert mod.tool("specl-validate") == str(tmp_path / "specl-validate")
