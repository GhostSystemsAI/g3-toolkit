// Builds the Pages playground (`pnpm run docs:demo`).
//
// Fence for project-fix 352c68db: the script used to be a bare
// `vite build --outDir=docs-out/playground ...`. `pnpm run docs:demo --
// --outDir=<scratch>` forwards the literal `--`, and vite's argv parser
// treats every token after `--` as a positional, so the scratch outDir
// was dropped and the build overwrote docs-out/playground. This wrapper
// drops bare `--` tokens and lets a later option override an earlier
// one, so caller flags win over the script's defaults.
import { fileURLToPath } from "node:url";

/**
 * Fold argv into build options. Bare `--` separators are ignored and the
 * last occurrence of an option wins. Unknown tokens throw, so a typo is a
 * red build rather than a silent default.
 */
export function parseDemoArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === "--") continue;
    const m = /^--(base|outDir|emptyOutDir|no-emptyOutDir)(?:=(.*))?$/.exec(
      tok,
    );
    if (!m) throw new Error(`build-playground: unknown argument ${tok}`);
    const [, name, inline] = m;
    if (name === "emptyOutDir") opts.emptyOutDir = true;
    else if (name === "no-emptyOutDir") opts.emptyOutDir = false;
    else {
      const value = inline ?? argv[++i];
      if (value === undefined || value === "--" || value.startsWith("--")) {
        throw new Error(`build-playground: --${name} needs a value`);
      }
      opts[name] = value;
    }
  }
  return opts;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { base, outDir, emptyOutDir } = parseDemoArgs(process.argv.slice(2));
  const { build } = await import("vite");
  console.log(`build-playground: outDir=${outDir} base=${base}`);
  await build({ base, build: { outDir, emptyOutDir } });
}
