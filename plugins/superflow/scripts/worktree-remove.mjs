#!/usr/bin/env node
// Removes finished worktrees, and what a failed removal left of one, without asking.
// Usage: node worktree-remove.mjs <path> [<path>...]   (from the main checkout)
//
// Why not `git worktree remove`: on Windows it stops at paths over 260 characters (pnpm links between
// workspace packages make them), leaves part of the folder behind and drops its record of it.
// Node takes long paths, and a link is removed as a link: nothing behind it is touched.

import fs from 'node:fs';
import path from 'node:path';
import { makeContext, worktreeRemovable } from '../hooks/guard-bash.mjs';
import { isInside, normalizePath, toAbsolute } from './lib/config.mjs';
import { isMain } from './lib/hook.mjs';
import { mainCheckout } from './lib/night.mjs';

const lc = (p) => (process.platform === 'win32' ? normalizePath(p).toLowerCase() : normalizePath(p));
const real = (p) => fs.realpathSync.native(p);
const lstat = (p) => fs.lstatSync(p, { throwIfNoEntry: false });

/** Deletes p and what lies under it. Links and junctions are unlinked, never followed. */
export function removeTree(p) {
  const st = lstat(p);
  if (!st) return;
  if (st.isDirectory()) {
    for (const name of fs.readdirSync(p)) removeTree(path.join(p, name));
    fs.rmdirSync(p, { maxRetries: 3 });
    return;
  }
  try {
    fs.unlinkSync(p);
  } catch (err) {
    if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;
    // A read-only file, or a junction that only rmdir takes. chmod would follow a link, so not on one.
    if (st.isSymbolicLink()) fs.rmdirSync(p);
    else {
      fs.chmodSync(p, 0o666);
      fs.unlinkSync(p);
    }
  }
}

/** The worktrees git knows: [{ path, locked }], the main one first. */
function registered(ctx, main) {
  const out = String(ctx.call('git', ['worktree', 'list', '--porcelain'], { cwd: main }));
  return out
    .split(/\r?\n\r?\n/)
    .map((block) => ({ path: /^worktree (.+)$/m.exec(block)?.[1].trim(), locked: /^locked\b/m.test(block) }))
    .filter((t) => t.path);
}

/** True when the folder is no checkout of anything any more: no .git, or one that points nowhere. */
function isLeftover(dir) {
  const dotGit = path.join(dir, '.git');
  const st = lstat(dotGit);
  if (!st) return true;
  if (!st.isFile()) return false;
  const to = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(dotGit, 'utf8'))?.[1];
  return Boolean(to) && !fs.existsSync(path.resolve(dir, to));
}

/** Removes one worktree or leftover. Returns { ok, message }. */
export function removeWorktree(target, ctx, cwd = ctx.cwd) {
  const no = (why) => ({ ok: false, message: `kept ${target}: ${why}` });
  const main = mainCheckout(ctx.repoRoot);
  if (!main) return no('the main checkout of this repository was not found.');
  // PowerShell and cmd users write the long path form, \\?\C:\...
  const abs = path.resolve(cwd, String(target).replace(/^[\\/]{2}\?[\\/]/, ''));
  const trees = registered(ctx, main);
  const entry = trees.find((t) => lc(t.path) === lc(abs));
  const forget = () => {
    if (entry) ctx.exec('git', ['worktree', 'remove', '--force', entry.path], { cwd: main });
  };

  const st = lstat(abs);
  if (!st) {
    if (entry?.locked) return no('the worktree is locked.');
    forget();
    return { ok: true, message: `already gone: ${target}` };
  }
  if (!st.isDirectory()) return no('it is not a folder.');
  const dir = real(abs);
  const roots = ['.claude/worktrees', ctx.config.worktree?.root]
    .filter(Boolean)
    .map((r) => toAbsolute(r, main))
    .filter((r) => fs.existsSync(r))
    .map((r) => real(r));
  if (!roots.some((r) => isInside(normalizePath(dir), normalizePath(r), { strict: true }))) return no('it is not under .claude/worktrees or worktree.root.');
  if ([cwd, main].some((p) => lc(real(p)) === lc(dir) || isInside(lc(real(p)), lc(dir)))) return no('the current folder is inside it. Run this from the main checkout.');
  if (trees.some((t) => fs.existsSync(t.path) && isInside(lc(real(t.path)), lc(dir), { strict: true }))) return no('another worktree lies inside it.');
  if (entry?.locked) return no('the worktree is locked (an agent may still run in it).');

  if (isLeftover(dir)) {
    if (!roots.some((r) => lc(path.dirname(dir)) === lc(r))) return no('it is not a worktree folder.');
  } else if (!entry || !worktreeRemovable(abs, ctx, main)) {
    return no('it is not a finished worktree of this repository (uncommitted or untracked files, or ignored files the guard protects). Check git status --ignored there.');
  }

  try {
    // .git goes first: a run that stops half way leaves a leftover, which the next run finishes.
    fs.rmSync(path.join(dir, '.git'), { force: true });
    removeTree(dir);
  } catch (err) {
    return no(`a file could not be deleted (${err.code ?? err.message}: ${err.path ?? ''}). Stop the process that holds it and run this again.`);
  }
  forget();
  return { ok: true, message: `removed ${target}` };
}

if (isMain(import.meta.url)) {
  const targets = process.argv.slice(2);
  if (!targets.length) {
    console.error('usage: node worktree-remove.mjs <path> [<path>...]');
    process.exit(2);
  }
  let failed = false;
  for (const target of targets) {
    let r;
    try {
      r = removeWorktree(target, makeContext({ cwd: process.cwd() }));
    } catch (err) {
      r = { ok: false, message: `kept ${target}: ${err.message}` };
    }
    console.log(r.message);
    if (!r.ok) failed = true;
  }
  process.exit(failed ? 1 : 0);
}
