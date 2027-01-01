import { describe, it, expect, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildOverlayStore,
  foreignWorkspaceLinks,
  nodeModulesState,
  overlayRoot,
  planInstall,
  resolvePnpm,
  storeIsWritable,
  withWritableCorepackHome,
} from "../../scripts/install-deps.mjs";

// Fence for heal e793bdc7: pnpm 11 writes <store>/projects and index.db on
// every install, so `pnpm install` died EROFS in worktrees whose store is
// mounted read-only. install-deps.mjs detects that and installs through an
// overlay store; these tests pin the detection and the overlay shape.
const tmp: string[] = [];
function mkTmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "g3t-install-deps-"));
  tmp.push(d);
  return d;
}
afterEach(() => {
  for (const d of tmp.splice(0)) {
    fs.chmodSync(d, 0o700);
    for (const e of fs.readdirSync(d, { recursive: true }) as string[]) {
      const p = path.join(d, e);
      if (!fs.lstatSync(p).isSymbolicLink()) fs.chmodSync(p, 0o700);
    }
    fs.rmSync(d, { recursive: true, force: true });
  }
});

function fakeStore(): string {
  const store = path.join(mkTmp(), "v11");
  fs.mkdirSync(path.join(store, "files", "00"), { recursive: true });
  fs.writeFileSync(path.join(store, "files", "00", "blob"), "pkg");
  fs.mkdirSync(path.join(store, "links"));
  fs.mkdirSync(path.join(store, "projects"));
  fs.writeFileSync(path.join(store, "index.db"), "sqlite");
  fs.writeFileSync(path.join(store, "index.db-wal"), "");
  return store;
}

const runAsRoot = process.getuid?.() === 0;

describe("install-deps overlay store", () => {
  it("reports a writable store as writable", () => {
    expect(storeIsWritable(fakeStore())).toBe(true);
  });

  it.skipIf(runAsRoot)("reports a read-only store as not writable", () => {
    const store = fakeStore();
    fs.chmodSync(path.join(store, "projects"), 0o500);
    expect(storeIsWritable(store)).toBe(false);
  });

  it("overlays a read-only store with writable registry and index", () => {
    const store = fakeStore();
    const overlay = buildOverlayStore(store, mkTmp());
    expect(path.basename(overlay)).toBe("v11");
    // Content is shared, never copied.
    expect(fs.lstatSync(path.join(overlay, "files")).isSymbolicLink()).toBe(
      true,
    );
    expect(
      fs.readFileSync(path.join(overlay, "files", "00", "blob"), "utf8"),
    ).toBe("pkg");
    expect(fs.lstatSync(path.join(overlay, "links")).isSymbolicLink()).toBe(
      true,
    );
    // What pnpm writes is private to the overlay.
    for (const name of ["projects", ".tmp"]) {
      const st = fs.lstatSync(path.join(overlay, name));
      expect(st.isDirectory() && !st.isSymbolicLink()).toBe(true);
    }
    for (const name of ["index.db", "index.db-wal"]) {
      const st = fs.lstatSync(path.join(overlay, name));
      expect(st.isFile() && !st.isSymbolicLink()).toBe(true);
    }
    expect(storeIsWritable(overlay)).toBe(true);
    // The read-only store is untouched.
    expect(fs.readdirSync(path.join(store, "projects"))).toEqual([]);
  });

  it("is idempotent over an existing overlay", () => {
    const store = fakeStore();
    const root = mkTmp();
    buildOverlayStore(store, root);
    expect(() => buildOverlayStore(store, root)).not.toThrow();
  });

  // Fence for heal b4083ff3 (gotcha worker-pnpm-install-erofs-shared-store):
  // a pool worker's overlay lives in its job scratch root, not private /tmp.
  it("puts the overlay under the pool worker's scratch root", () => {
    const job = mkTmp();
    const root = overlayRoot({ WEAVER_JOB_DIR: job });
    expect(root).toBe(path.join(job, "work", "pnpm-store"));
    expect(fs.statSync(root).isDirectory()).toBe(true);
    expect(overlayRoot({ WEAVER_JOB_DIR: job })).toBe(root);
  });

  it("prefers an explicit overlay location over the job scratch root", () => {
    expect(
      overlayRoot({ G3T_PNPM_OVERLAY_STORE: "/x", WEAVER_JOB_DIR: mkTmp() }),
    ).toBe("/x");
  });

  it("falls back to a fresh temp dir outside a pool worker", () => {
    const a = overlayRoot({});
    tmp.push(a);
    expect(a.startsWith(os.tmpdir())).toBe(true);
  });

  it("is exposed as a package script", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../../package.json"), "utf8"),
    ) as { scripts: Record<string, string> };
    expect(pkg.scripts["install:deps"]).toBe("node scripts/install-deps.mjs");
  });
});

// Fence for heal 09cf2530: plan worktrees had no node_modules, and workers
// symlinked the main checkout's, which resolves every `@g3-toolkit/*` workspace
// link into the main checkout.
describe("install-deps node_modules provisioning", () => {
  const root = path.resolve(__dirname, "../..");

  it("every package script that runs node scripts/<file> names a real file", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
    ) as { scripts: Record<string, string> };
    const missing = Object.entries(pkg.scripts).flatMap(([name, cmd]) =>
      [...cmd.matchAll(/\bnode\s+(scripts\/\S+)/g)]
        .flatMap((m) => (m[1] ? [m[1]] : []))
        .filter((p) => !fs.existsSync(path.join(root, p)))
        .map((p) => `${name}: ${p}`),
    );
    expect(missing).toEqual([]);
  });

  it("classifies node_modules as missing, symlink or installed", () => {
    const d = mkTmp();
    expect(nodeModulesState(d)).toBe("missing");
    const donor = mkTmp();
    fs.mkdirSync(path.join(donor, "node_modules"));
    fs.writeFileSync(path.join(donor, "node_modules", ".modules.yaml"), "");
    expect(nodeModulesState(donor)).toBe("installed");
    fs.symlinkSync(
      path.join(donor, "node_modules"),
      path.join(d, "node_modules"),
    );
    expect(nodeModulesState(d)).toBe("symlink");
  });

  it("replaces a borrowed symlink with a real install, never keeps it", () => {
    expect(planInstall({ state: "installed", writable: true })).toEqual({
      action: "none",
    });
    expect(planInstall({ state: "symlink", writable: true })).toEqual({
      action: "install",
      unlinkSymlink: true,
      overlay: false,
    });
    expect(planInstall({ state: "missing", writable: false })).toMatchObject({
      action: "install",
      overlay: true,
    });
  });

  // realpath, not path.resolve(readlink): the links are relative, so a
  // lexical check reads as in-tree even through a symlinked node_modules
  // (gotcha symlinked-node-modules-resolves-g3t-into-main-checkout).
  it("this checkout's workspace links resolve inside it", () => {
    expect(nodeModulesState(root)).toBe("installed");
    expect(foreignWorkspaceLinks(root)).toEqual([]);
    expect(
      fs.realpathSync(path.join(root, "node_modules", "@g3-toolkit", "core")),
    ).toBe(fs.realpathSync(path.join(root, "packages", "core")));
  });

  // A pnpm-shaped checkout: packages/core plus a relative @g3-toolkit/core link.
  function fakeCheckout(): string {
    const d = mkTmp();
    fs.mkdirSync(path.join(d, "packages", "core"), { recursive: true });
    fs.mkdirSync(path.join(d, "node_modules", "@g3-toolkit"), {
      recursive: true,
    });
    fs.writeFileSync(path.join(d, "node_modules", ".modules.yaml"), "");
    fs.symlinkSync(
      path.join("..", "..", "packages", "core"),
      path.join(d, "node_modules", "@g3-toolkit", "core"),
    );
    return d;
  }

  it("flags @g3t links that resolve into another checkout", () => {
    const main = fakeCheckout();
    expect(nodeModulesState(main)).toBe("installed");
    expect(foreignWorkspaceLinks(main)).toEqual([]);
    // The anti-pattern: a real node_modules dir whose @g3t scope is
    // borrowed from the main checkout. Relative links now land there.
    const wt = mkTmp();
    fs.mkdirSync(path.join(wt, "packages", "core"), { recursive: true });
    fs.mkdirSync(path.join(wt, "node_modules"));
    fs.writeFileSync(path.join(wt, "node_modules", ".modules.yaml"), "");
    fs.symlinkSync(
      path.join(main, "node_modules", "@g3-toolkit"),
      path.join(wt, "node_modules", "@g3-toolkit"),
    );
    expect(foreignWorkspaceLinks(wt)).toEqual(["core"]);
    expect(nodeModulesState(wt)).toBe("foreign");
    expect(planInstall({ state: "foreign", writable: true })).toEqual({
      action: "install",
      unlinkSymlink: false,
      overlay: false,
    });
  });

  it("sees through a whole-node_modules symlink to the donor checkout", () => {
    const main = fakeCheckout();
    const wt = mkTmp();
    fs.mkdirSync(path.join(wt, "packages", "core"), { recursive: true });
    fs.symlinkSync(
      path.join(main, "node_modules"),
      path.join(wt, "node_modules"),
    );
    expect(nodeModulesState(wt)).toBe("symlink");
    expect(foreignWorkspaceLinks(wt)).toEqual(["core"]);
  });

  it("runs the dependency preflight first in the gates script", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
    ) as { scripts: Record<string, string> };
    expect(pkg.scripts.gates?.split(" && ")[0]).toBe(
      "node scripts/install-deps.mjs --check",
    );
  });
});

// Fence for RootCause install-deps-resolves-pnpm-by-bare-path-absent-from-
// conducto-19be234e: conductord's PATH has no pnpm; the script must resolve
// its own launcher or fail with a named error, never an uncaught ENOENT.
describe("install-deps pnpm resolution", () => {
  it("resolvePnpm prefers PNPM_BIN, then falls to the home bin dir", () => {
    const probe = (f: string) => f === "/x/pnpm" || f === "/h/.local/bin/pnpm";
    expect(
      resolvePnpm({ PNPM_BIN: "/x/pnpm", PATH: "" }, "/h", probe).cmd,
    ).toBe("/x/pnpm");
    const hit = resolvePnpm({ PATH: "/usr/bin" }, "/h", probe);
    expect(hit.cmd).toBe("/h/.local/bin/pnpm");
  });

  it("resolvePnpm error names every probed path", () => {
    expect(() => resolvePnpm({ PATH: "/nope" }, "/h", () => false)).toThrow(
      /\/nope\/pnpm \(PATH\)[\s\S]*\/h\/\.local\/bin\/pnpm/,
    );
  });

  it("main under a PATH without pnpm exits 1 with a named error", () => {
    const root = mkTmp();
    fs.mkdirSync(path.join(root, "scripts"));
    const script = path.join(root, "scripts", "install-deps.mjs");
    fs.copyFileSync(
      path.resolve(__dirname, "../../scripts/install-deps.mjs"),
      script,
    );
    const r = spawnSync(process.execPath, [script], {
      encoding: "utf8",
      env: { PATH: "/nonexistent", HOME: root },
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("cannot find pnpm");
    expect(r.stderr).toContain("/nonexistent/pnpm (PATH)");
    expect(r.stderr).not.toContain("ENOENT");
  });
});

// Fence for RootCause install-deps-corepack-fallback-inherits-uncreatable-
// home-cac-8309c2d9: corepack died creating its cache under a home that a
// sandbox mounts read-only or lacks. A home below a regular file cannot be
// created by any user, root included.
describe("install-deps corepack home", () => {
  function uncreatableHome(): string {
    const file = path.join(mkTmp(), "not-a-dir");
    fs.writeFileSync(file, "");
    return path.join(file, "home");
  }

  it("keeps an explicit COREPACK_HOME", () => {
    const env = { COREPACK_HOME: "/x", WEAVER_JOB_DIR: mkTmp() };
    expect(withWritableCorepackHome(env, uncreatableHome())).toBe(env);
    expect(fs.readdirSync(env.WEAVER_JOB_DIR)).toEqual([]);
  });

  it("keeps a writable default home and leaves nothing behind in it", () => {
    const home = mkTmp();
    const env = { WEAVER_JOB_DIR: mkTmp() };
    expect(withWritableCorepackHome(env, home)).toBe(env);
    expect(fs.readdirSync(home)).toEqual([]);
    expect(fs.readdirSync(env.WEAVER_JOB_DIR)).toEqual([]);
  });

  it("moves an uncreatable home to the job scratch root, repeatably", () => {
    const env = { WEAVER_JOB_DIR: mkTmp(), KEEP: "1" };
    const home = uncreatableHome();
    const want = path.join(env.WEAVER_JOB_DIR, "work", "corepack");
    for (let i = 0; i < 2; i++) {
      expect(withWritableCorepackHome(env, home)).toEqual({
        ...env,
        COREPACK_HOME: want,
      });
    }
    expect(fs.statSync(path.join(want, "v1")).isDirectory()).toBe(true);
  });

  it("moves an uncreatable home to a temp dir outside a pool worker", () => {
    const got = withWritableCorepackHome({}, uncreatableHome()).COREPACK_HOME;
    expect(got).toBeTruthy();
    tmp.push(got as string);
    expect(path.dirname(got as string)).toBe(os.tmpdir());
    expect(fs.statSync(path.join(got as string, "v1")).isDirectory()).toBe(
      true,
    );
  });

  it.skipIf(runAsRoot)("links cached versions out of a read-only home", () => {
    const home = mkTmp();
    const v1 = path.join(home, ".cache", "node", "corepack", "v1");
    const cached = path.join(v1, "pnpm", "10.0.0");
    fs.mkdirSync(cached, { recursive: true });
    fs.writeFileSync(path.join(cached, "pnpm.cjs"), "cached");
    fs.chmodSync(v1, 0o500);
    const job = mkTmp();
    const target = withWritableCorepackHome(
      { WEAVER_JOB_DIR: job },
      home,
    ).COREPACK_HOME;
    expect(target).toBe(path.join(job, "work", "corepack"));
    const pnpmDir = path.join(target as string, "v1", "pnpm");
    expect(fs.realpathSync(path.join(pnpmDir, "10.0.0"))).toBe(
      fs.realpathSync(cached),
    );
    expect(
      fs.readFileSync(path.join(pnpmDir, "10.0.0", "pnpm.cjs"), "utf8"),
    ).toBe("cached");
    // Only the versions are links: corepack can still add another one.
    fs.mkdirSync(path.join(pnpmDir, "11.0.0"));
    expect(fs.readdirSync(path.join(v1, "pnpm"))).toEqual(["10.0.0"]);
  });

  it("main installs through corepack when the home cannot be created", () => {
    const root = mkTmp();
    fs.mkdirSync(path.join(root, "scripts"));
    const script = path.join(root, "scripts", "install-deps.mjs");
    fs.copyFileSync(
      path.resolve(__dirname, "../../scripts/install-deps.mjs"),
      script,
    );
    // Stands in for corepack: creates its home the way corepack does, logs
    // it, then answers `store path` and `install`.
    const bin = path.join(root, "bin");
    fs.mkdirSync(bin);
    fs.symlinkSync(process.execPath, path.join(bin, "node"));
    fs.writeFileSync(
      path.join(bin, "corepack"),
      `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const root = ${JSON.stringify(root)};
const home =
  process.env.COREPACK_HOME ??
  path.join(process.env.HOME, ".cache", "node", "corepack");
fs.mkdirSync(path.join(home, "v1"), { recursive: true });
const args = process.argv.slice(2);
fs.appendFileSync(path.join(root, "calls"), args[1] + " " + home + "\\n");
if (args[1] === "store") console.log(path.join(root, "store", "v11"));
else {
  fs.mkdirSync(path.join(root, "node_modules"));
  fs.writeFileSync(path.join(root, "node_modules", ".modules.yaml"), "");
}
`,
      { mode: 0o755 },
    );
    const job = path.join(root, "job");
    const r = spawnSync(process.execPath, [script], {
      encoding: "utf8",
      env: { PATH: bin, HOME: uncreatableHome(), WEAVER_JOB_DIR: job },
    });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    const home = path.join(job, "work", "corepack");
    expect(
      fs.readFileSync(path.join(root, "calls"), "utf8").trim().split("\n"),
    ).toEqual([`store ${home}`, `install ${home}`]);
  });
});
