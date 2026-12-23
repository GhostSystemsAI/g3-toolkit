import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import * as prettier from "prettier";

// Reproduction for Gotcha prettier-write-on-changelog-reflows-unrelated-history
// (spindle_g3_toolkit). Markdown is outside the lint glob
// (`prettier --check "**/*.{ts,tsx,js,mjs,cjs,json,css}"`), so nothing
// holds CHANGELOG.md or planning/*.md to Prettier's format. But
// .prettierignore does not exclude them either, so an explicit
// `prettier --write CHANGELOG.md` after appending one entry formats the
// whole file. Commit 0e57f0a did exactly that: twelve continuation lines
// in unrelated history entries lost their list indent.
const root = resolve(__dirname, "../..");
const ignorePath = resolve(root, ".prettierignore");

// A list item whose inline code span wraps onto the continuation line:
// the shape 0e57f0a rewrote (e.g. "`{ offset, size, total, totalExact }`").
const HISTORY_ENTRY = [
  "- core: `pageResult(nodes,",
  "  { offset, size })` returns the page and its bounds for the",
  "  virtualized list.",
  "",
].join("\n");

describe("prettier markdown fence", () => {
  it("prettier rewrites an untouched history entry it is pointed at", async () => {
    const out = await prettier.format(HISTORY_ENTRY, {
      parser: "markdown",
      filepath: "CHANGELOG.md",
    });
    // The continuation line loses its list indent: a diff in history the
    // author never edited.
    expect(out).not.toBe(HISTORY_ENTRY);
    expect(out).toContain("\n{ offset, size })`");
  });

  // Fails today: the defect. When .prettierignore fences hand-authored
  // Markdown, this flips red; drop `.fails` then.
  it.fails(
    "CHANGELOG.md and planning/*.md are ignored by prettier --write",
    async () => {
      for (const file of ["CHANGELOG.md", "planning/status-history.md"]) {
        const info = await prettier.getFileInfo(resolve(root, file), {
          ignorePath,
        });
        expect(info.ignored, file).toBe(true);
      }
    },
  );
});
