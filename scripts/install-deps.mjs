#!/usr/bin/env node
// Install workspace dependencies where the pnpm store is read-only.
//
// pnpm 11 registers every project that installs from a store by writing a
// symlink into <store>/projects (registerProject, unconditional) and keeps
// the package index in a SQLite file (<store>/index.db) it opens for
// writing. Where the store is mounted read-only (sandboxed worker pools,
// heal worktrees) `pnpm install` therefore dies EROFS before it links a
// single package, even when every package it needs is already in the
// store. The workaround was symlinking node_modules from another checkout,
// which ties one tree's dependencies to another tree's lockfile.
//
// This script runs plain `pnpm install --frozen-lockfile` when the store is
// writable. When it is not, it builds an OVERLAY store: writable
// projects/ and .tmp/ directories and a private copy of index.db*, with
// every other entry (files/, links/) symlinked to the read-only store, and
// installs offline from that. Package files are copied into node_modules
// (hardlinks cannot cross the mount), so the overlay is disposable.
//
// A git worktree carries no node_modules (gitignored). The tempting fix,
// symlinking node_modules from the main checkout, is wrong: pnpm's
// workspace links are relative, so every `@g3-toolkit/*` import would resolve into
// the MAIN checkout and the worktree would test code it did not change
// (heal 09cf2530). This script removes such a symlink and does a real
// install; it is a no-op when node_modules is already installed.
//
// Usage: node scripts/install-deps.mjs [extra pnpm install args]
//        node scripts/install-deps.mjs --check   (gate preflight: exit 1
//        unless node_modules is a real install whose @g3-toolkit links resolve
//        inside this checkout)
//   G3T_PNPM_OVERLAY_STORE=<dir>  overlay location (default:
//   $WEAVER_JOB_DIR/work/pnpm-store in a pool worker, else a temp dir)
//   COREPACK_HOME=<dir>  used as given; when unset and corepack's default
//   home is not writable, a scratch one is used (withWritableCorepackHome)

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Entries pnpm writes during an install that is fully satisfied offline.
const WRITABLE_DIRS = ["projects", ".tmp"];
const isIndexFile = (name) => /^index\.db(-wal|-shm)?$/.test(name);

/**
 * Workspace packages (`node_modules/@g3-toolkit/*`) whose real path is outside
 * root. A lexical readlink check cannot see this: the links are relative,
 * so they read as in-tree even when node_modules itself (or @g3-toolkit) is a
 * symlink into another checkout. Only realpath follows the whole chain.
 */
export function foreignWorkspaceLinks(root) {
  const scope = path.join(root, "node_modules", "@g3-toolkit");
  let names;
  try {
    names = fs.readdirSync(scope);
  } catch {
    return [];
  }
  const realRoot = fs.realpathSync(root) + path.sep;
  return names.filter((name) => {
    let real;
    try {
      real = fs.realpathSync(path.join(scope, name));
    } catch {
      return false;
    }
    return !real.startsWith(realRoot);
  });
}

/**
 * State of `<root>/node_modules`: "missing", "symlink", "foreign" (a real
 * install whose @g3-toolkit links resolve into another checkout) or "installed".
 */
export function nodeModulesState(root) {
  const nm = path.join(root, "node_modules");
  let st;
  try {
    st = fs.lstatSync(nm);
  } catch {
    return "missing";
  }
  if (st.isSymbolicLink()) return "symlink";
  if (!fs.existsSync(path.join(nm, ".modules.yaml"))) return "missing";
  return foreignWorkspaceLinks(root).length ? "foreign" : "installed";
}

/** Decide what to do; pure, so the policy is testable without pnpm. */
export function planInstall({ state, writable }) {
  if (state === "installed") return { action: "none" };
  return {
    action: "install",
    unlinkSymlink: state === "symlink",
    overlay: !writable,
  };
}

/** True when pnpm can register a project in this store. */
export function storeIsWritable(storeDir) {
  const registry = path.join(storeDir, "projects");
  try {
    fs.mkdirSync(registry, { recursive: true });
    const probe = fs.mkdtempSync(path.join(registry, ".g3t-probe-"));
    fs.rmSync(probe, { recursive: true, force: true });
    return true;
  } catch (err) {
    if (["EROFS", "EACCES", "EPERM"].includes(err.code)) return false;
    throw err;
  }
}

/**
 * Build an overlay of the read-only store at storeDir under overlayRoot.
 * storeDir is the versioned directory `pnpm store path` prints (".../v11");
 * the overlay mirrors that last segment so `--store-dir overlayRoot`
 * resolves to it. Returns the overlay's versioned directory.
 */
export function buildOverlayStore(storeDir, overlayRoot) {
  const overlay = path.join(overlayRoot, path.basename(storeDir));
  fs.mkdirSync(overlay, { recursive: true });
  for (const entry of fs.readdirSync(storeDir, { withFileTypes: true })) {
    const target = path.join(overlay, entry.name);
    if (fs.existsSync(target)) continue;
    if (WRITABLE_DIRS.includes(entry.name)) {
      fs.mkdirSync(target);
    } else if (isIndexFile(entry.name)) {
      fs.copyFileSync(path.join(storeDir, entry.name), target);
    } else {
      fs.symlinkSync(path.join(storeDir, entry.name), target);
    }
  }
  for (const dir of WRITABLE_DIRS) {
    fs.mkdirSync(path.join(overlay, dir), { recursive: true });
  }
  return overlay;
}

/**
 * Where the overlay goes: G3T_PNPM_OVERLAY_STORE when set, else
 * $WEAVER_JOB_DIR/work/pnpm-store in a pool worker (its scratch root,
 * visible to `rev jobs status` and reused across installs in one job; the
 * worker's /tmp is private), else a fresh temp dir.
 */
export function overlayRoot(env = process.env) {
  if (env.G3T_PNPM_OVERLAY_STORE) return env.G3T_PNPM_OVERLAY_STORE;
  if (env.WEAVER_JOB_DIR) {
    const root = path.join(env.WEAVER_JOB_DIR, "work", "pnpm-store");
    fs.mkdirSync(root, { recursive: true });
    return root;
  }
  return fs.mkdtempSync(path.join(os.tmpdir(), "g3t-pnpm-overlay-"));
}

/** Where corepack keeps package managers when COREPACK_HOME is unset. */
function defaultCorepackHome(env, home) {
  const cache =
    env.XDG_CACHE_HOME ??
    env.LOCALAPPDATA ??
    path.join(home, process.platform === "win32" ? "AppData/Local" : ".cache");
  return path.join(cache, "node", "corepack");
}

/**
 * env with a COREPACK_HOME corepack can write. Corepack downloads the pinned
 * pnpm into $HOME/.cache/node/corepack and dies on the mkdir when a sandbox
 * mounts $HOME read-only or lacks it. An explicit COREPACK_HOME or a writable
 * default is left alone. Otherwise the home moves to $WEAVER_JOB_DIR/work/corepack
 * in a pool worker, else a temp dir, with every version already in the default
 * home linked in, so an offline sandbox keeps the pnpm it has.
 */
export function withWritableCorepackHome(
  env = process.env,
  home = os.homedir(),
) {
  if (env.COREPACK_HOME) return env;
  const source = defaultCorepackHome(env, home);
  try {
    // v1 is corepack's install folder and the parent of its download dirs.
    // Probe the nearest directory that exists rather than creating it:
    // node's recursive mkdir spins forever under a home it cannot create
    // in a filesystem that answers ENOENT (/proc).
    let dir = path.resolve(source, "v1");
    while (!fs.existsSync(dir)) dir = path.dirname(dir);
    const probe = fs.mkdtempSync(path.join(dir, ".g3t-probe-"));
    fs.rmSync(probe, { recursive: true, force: true });
    return env;
  } catch {
    // Any failure here (EROFS, EACCES, ENOENT) would fail corepack too.
  }
  const target = env.WEAVER_JOB_DIR
    ? path.join(env.WEAVER_JOB_DIR, "work", "corepack")
    : fs.mkdtempSync(path.join(os.tmpdir(), "g3t-corepack-"));
  const managers = path.join(source, "v1");
  fs.mkdirSync(path.join(target, "v1"), { recursive: true });
  for (const name of readdirOrEmpty(managers)) {
    for (const version of readdirOrEmpty(path.join(managers, name))) {
      const link = path.join(target, "v1", name, version);
      if (fs.existsSync(link)) continue;
      fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.symlinkSync(path.join(managers, name, version), link);
    }
  }
  return { ...env, COREPACK_HOME: target };
}

function readdirOrEmpty(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

/** Directories searched for a bare command name. */
function pathDirs(env) {
  return (env.PATH ?? "").split(path.delimiter).filter(Boolean);
}

function isExecutable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/**
 * Candidate pnpm launchers in priority order, independent of the caller's
 * PATH (conductord's systemd PATH has no user-local bin dir). Each is
 * { cmd, prefix, source }; prefix is prepended to the pnpm arguments.
 */
export function pnpmCandidates(env = process.env, home = os.homedir()) {
  const out = [];
  if (env.PNPM_BIN)
    out.push({ cmd: env.PNPM_BIN, prefix: [], source: "PNPM_BIN" });
  const exec = env.npm_execpath;
  if (exec && /pnpm/i.test(path.basename(exec))) {
    out.push(
      /\.[cm]?js$/.test(exec)
        ? { cmd: process.execPath, prefix: [exec], source: "npm_execpath" }
        : { cmd: exec, prefix: [], source: "npm_execpath" },
    );
  }
  if (env.PNPM_HOME)
    out.push({
      cmd: path.join(env.PNPM_HOME, "pnpm"),
      prefix: [],
      source: "PNPM_HOME",
    });
  for (const d of pathDirs(env))
    out.push({ cmd: path.join(d, "pnpm"), prefix: [], source: "PATH" });
  if (home) {
    out.push({
      cmd: path.join(home, ".local", "bin", "pnpm"),
      prefix: [],
      source: "$HOME/.local/bin",
    });
    out.push({
      cmd: path.join(home, ".local", "share", "pnpm", "pnpm"),
      prefix: [],
      source: "$HOME/.local/share/pnpm",
    });
  }
  for (const d of pathDirs(env)) {
    out.push({
      cmd: path.join(d, "corepack"),
      prefix: ["pnpm"],
      source: "corepack",
    });
  }
  return out;
}

/** First usable launcher, or throws a named error listing every probed path. */
export function resolvePnpm(
  env = process.env,
  home = os.homedir(),
  probe = isExecutable,
) {
  const cands = pnpmCandidates(env, home);
  const hit = cands.find((c) => probe(c.cmd));
  if (hit) return hit;
  throw new Error(
    `install-deps: cannot find pnpm; probed:\n${cands.map((c) => `  ${c.cmd} (${c.source})`).join("\n")}\n` +
      "set PNPM_BIN to a pnpm executable or put pnpm on PATH",
  );
}

export function main(args) {
  const root = path.resolve(fileURLToPath(import.meta.url), "../..");
  const state = nodeModulesState(root);
  if (args[0] === "--check") {
    // Gate preflight: refuse to typecheck/test through dependencies that
    // resolve into another checkout (the run would test unchanged code).
    if (state === "installed") return 0;
    const where =
      state === "symlink"
        ? `node_modules is a symlink -> ${fs.readlinkSync(path.join(root, "node_modules"))}`
        : state === "foreign"
          ? `@g3-toolkit/{${foreignWorkspaceLinks(root).join(",")}} resolve outside ${root}`
          : "node_modules is not installed";
    console.error(
      `install-deps --check: ${where}; run \`pnpm run install:deps\` (never symlink node_modules from another checkout)`,
    );
    return 1;
  }
  if (state === "installed") {
    console.log("install-deps: node_modules already installed");
    return 0;
  }
  let pnpm;
  try {
    pnpm = resolvePnpm();
  } catch (err) {
    console.error(err.message);
    return 1;
  }
  // Shebang launchers (corepack, pnpm.cjs) need `node` on PATH.
  // A PATH `pnpm` can itself be a corepack shim, so this is not limited to
  // the corepack candidate.
  const childEnv = {
    ...withWritableCorepackHome(),
    PATH: [path.dirname(process.execPath), process.env.PATH]
      .filter(Boolean)
      .join(path.delimiter),
  };
  let storeDir;
  try {
    storeDir = execFileSync(pnpm.cmd, [...pnpm.prefix, "store", "path"], {
      encoding: "utf8",
      env: childEnv,
    }).trim();
  } catch (err) {
    console.error(
      `install-deps: \`${pnpm.cmd} store path\` (${pnpm.source}) failed: ${err.message}`,
    );
    return 1;
  }
  let installArgs = ["install", "--frozen-lockfile", ...args];
  const plan = planInstall({ state, writable: storeIsWritable(storeDir) });
  if (plan.unlinkSymlink) {
    console.log(
      `install-deps: replacing node_modules symlink -> ${fs.readlinkSync(path.join(root, "node_modules"))}`,
    );
    // Unlink only the link itself; the donor checkout is untouched.
    fs.unlinkSync(path.join(root, "node_modules"));
  }
  if (plan.overlay) {
    const root = overlayRoot();
    buildOverlayStore(storeDir, root);
    console.log(
      `install-deps: store ${storeDir} is read-only; installing offline through overlay ${root}`,
    );
    installArgs = [...installArgs, "--offline", "--store-dir", root];
  }
  const res = spawnSync(pnpm.cmd, [...pnpm.prefix, ...installArgs], {
    stdio: "inherit",
    cwd: root,
    env: childEnv,
  });
  if (res.error) {
    console.error(
      `install-deps: failed to run ${pnpm.cmd} (${pnpm.source}): ${res.error.message}`,
    );
    return 1;
  }
  if (res.status) return res.status;
  return nodeModulesState(root) === "installed" ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
