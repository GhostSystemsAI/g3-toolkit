import { describe, it, expect } from "vitest";
import { ESLint } from "eslint";
import { resolve } from "node:path";

// Fence for gotcha check-specs-specl-venv-in-tools-breaks-eslint-dot:
// scripts/check_specs.py provisions specl into the gitignored
// .tools/specl-venv/ when specl is not on PATH, and the first `eslint .`
// after it failed on the venv's vendored emscripten worker .js. Flat
// config does not read .gitignore, so every in-repo directory a gate
// script materializes has to sit in eslint.config.js ignores. This
// asserts the repo's own config ignores each of them.
const root = resolve(__dirname, "../..");

const MATERIALIZED = [
  // scripts/check_specs.py TOOLS_VENV (specl venv)
  ".tools/specl-venv/lib/python3.12/site-packages/pyodide/worker.js",
  // scripts/check-readme-snippets.mjs scratch dir
  ".verify-snippets/snippet-0.mjs",
  // `pixi install` conda environment
  ".pixi/envs/default/lib/node_modules/x/index.js",
];

describe("lint: gate-materialized directories are ignored", () => {
  it.each(MATERIALIZED)(
    "eslint ignores %s",
    async (file) => {
      const eslint = new ESLint({ cwd: root });
      expect(await eslint.isPathIgnored(resolve(root, file))).toBe(true);
    },
    30_000,
  );

  it("still lints authored scripts beside them", async () => {
    const eslint = new ESLint({ cwd: root });
    expect(
      await eslint.isPathIgnored(
        resolve(root, "scripts/check-readme-snippets.mjs"),
      ),
    ).toBe(false);
  }, 30_000);
});
