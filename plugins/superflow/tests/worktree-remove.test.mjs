// worktree-remove.mjs on a real repository: long paths, links, and what it must keep.

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { evaluateBash, makeContext } from '../hooks/guard-bash.mjs';
import { removeWorktree } from '../scripts/worktree-remove.mjs';

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'superflow-rm-')));
const main = path.join(base, 'repo');
const outside = path.join(base, 'outside');
const git = (...args) => execFileSync('git', args, { cwd: main, encoding: 'utf8' });
const link = (to, at) => fs.symlinkSync(to, at, process.platform === 'win32' ? 'junction' : 'dir');
const ctx = () => makeContext({ cwd: main, tmpDir: path.join(base, 'no-tmp') });
const remove = (p) => removeWorktree(p, ctx());

/** A new agent worktree with an ignored node_modules holding a long path, a link cycle and a link out. */
function agent(name) {
  const dir = path.join(main, '.claude', 'worktrees', name);
  git('worktree', 'add', '-q', '-b', name, dir);
  const deep = path.join(dir, 'node_modules', ...Array(8).fill('a'.repeat(50)));
  fs.mkdirSync(deep, { recursive: true });
  fs.writeFileSync(path.join(deep, 'f.js'), 'x', { mode: 0o444 });
  link(path.join(dir, 'node_modules'), path.join(deep, 'cycle'));
  link(outside, path.join(dir, 'node_modules', 'out'));
  fs.mkdirSync(path.join(dir, 'media'));
  fs.writeFileSync(path.join(dir, 'media', 'upload.png'), 'x');
  return dir;
}

describe('worktree-remove', () => {
  before(() => {
    fs.mkdirSync(main);
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'keep.txt'), 'x');
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.test');
    fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules/\nmedia/\n.claude/worktrees/\n');
    git('add', '.');
    git('commit', '-q', '-m', 'init');
  });
  after(() => fs.rmSync(base, { recursive: true, force: true }));

  test('a clean agent worktree goes whole, and nothing behind a link is touched', () => {
    const dir = agent('agent-clean');
    const r = remove(dir);
    assert.equal(r.ok, true, r.message);
    assert.equal(fs.existsSync(dir), false);
    assert.equal(fs.existsSync(path.join(outside, 'keep.txt')), true);
    assert.equal(git('worktree', 'list').includes('agent-clean'), false);
  });

  test('untracked work, a lock and the current folder keep it', () => {
    const dir = agent('agent-dirty');
    fs.writeFileSync(path.join(dir, 'new.ts'), 'x');
    assert.equal(remove(dir).ok, false);
    fs.rmSync(path.join(dir, 'new.ts'));
    git('worktree', 'lock', dir);
    assert.equal(remove(dir).ok, false);
    git('worktree', 'unlock', dir);
    assert.equal(removeWorktree(dir, ctx(), dir).ok, false);
    assert.equal(fs.existsSync(path.join(dir, 'media', 'upload.png')), true);
  });

  test('what git left of a worktree goes, also written as a \\\\?\\ path', () => {
    const dir = agent('agent-left');
    fs.rmSync(path.join(dir, '.git'));
    git('worktree', 'prune');
    const r = remove(process.platform === 'win32' ? `\\\\?\\${dir}` : dir);
    assert.equal(r.ok, true, r.message);
    assert.equal(fs.existsSync(dir), false);
  });

  test('a clone, a folder elsewhere and a folder below a worktree are kept', () => {
    const clone = path.join(main, '.claude', 'worktrees', 'clone');
    fs.mkdirSync(path.join(clone, '.git'), { recursive: true });
    assert.equal(remove(clone).ok, false);
    assert.equal(remove(outside).ok, false);
    const dir = agent('agent-sub');
    assert.equal(remove(path.join(dir, 'media')).ok, false);
    assert.equal(fs.existsSync(path.join(dir, 'media')), true);
  });

  test('the guard sends a delete of a leftover to the script, and runs the script freely', () => {
    const left = path.join(main, '.claude', 'worktrees', 'agent-gone');
    fs.mkdirSync(left, { recursive: true });
    const p = left.replace(/\//g, '\\');
    for (const command of [`cmd /c rmdir /s /q "\\\\?\\${p}"`, `Remove-Item -Recurse -Force "${p}"`]) {
      const v = evaluateBash(command, { cwd: main, tmpDir: path.join(base, 'no-tmp'), dialect: 'powershell' });
      assert.equal(v?.decision, 'deny', command);
      if (process.platform === 'win32') assert.match(v.reason, /worktree-remove\.mjs/, command);
    }
    assert.equal(evaluateBash(`node "/plugin/scripts/worktree-remove.mjs" "${left}"`, { cwd: main }), null);
  });
});
