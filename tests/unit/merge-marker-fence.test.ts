import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

// Fence for the 2026-12-18 merge round (planning/merge-gate-2026-12-18.md):
// merge de7979b conflicted in ci.yml, CHANGELOG.md, CLAUDE.md,
// package.json, pixi.toml and planning/status-history.md, and nothing ran
// on the merged tree afterwards. A leftover conflict marker in a Markdown
// or YAML file passes typecheck, lint (CHANGELOG and planning are not
// linted) and most tests, so this asks git for any tracked line that is a
// conflict marker. `git grep` searches tracked files only, so it stays fast on the
// whole tree and ignores untracked scratch.
const root = resolve(__dirname, "../..");
// Line-anchored markers only: a bare "=======" is a valid Markdown
// setext underline, so the separator is required to stand alone between
// the other two markers to count, which is approximated by requiring the
// opening or closing marker (both carry a trailing space and a label).
const MARKER = "^(<<<<<<< |>>>>>>> )";

function markerLines(): string[] {
  try {
    const out = execFileSync(
      "git",
      ["grep", "-n", "-I", "-E", MARKER, "--", ".", ":(exclude)*.test.ts"],
      { cwd: root, encoding: "utf8" },
    );
    return out.split("\n").filter(Boolean);
  } catch (err) {
    // git grep exits 1 when nothing matches; anything else is a real error.
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
}

describe("merge-marker fence", () => {
  it("no tracked file carries a leftover conflict marker", () => {
    expect(markerLines()).toEqual([]);
  }, 30_000);
});
