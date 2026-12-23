// Finds and starts the other command line tools (codex, claude, grok) the same way on every system.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MAX_OUTPUT = 32 * 1024 * 1024;

/** An executable named name on PATH (with PATHEXT on Windows), or null. */
export function which(name) {
  // Absolute (the CLI runs from another folder) and unquoted (Windows allows a quoted PATH entry).
  const dirs = (process.env.PATH ?? '')
    .split(path.delimiter)
    .filter(Boolean)
    .map((d) => path.resolve(process.platform === 'win32' ? d.replace(/^"(.*)"$/, '$1') : d));
  const exts = process.platform === 'win32' ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext);
      try {
        if (!fs.statSync(candidate).isFile()) continue;
        if (process.platform !== 'win32') fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      } catch {
        // not here
      }
    }
  }
  return null;
}

/**
 * How to start bin with args: a .cmd or .bat on Windows goes through cmd.exe with each argument quoted.
 * `bad` is an argument cmd.exe would read as something else.
 */
function startOf(bin, args) {
  if (process.platform !== 'win32' || !/\.(cmd|bat)$/i.test(bin)) return { file: bin, args, shell: false };
  return { file: [bin, ...args].map((a) => `"${a}"`).join(' '), args: [], shell: true, bad: args.find((a) => /["%!^\r\n]/.test(a)) };
}

/** Runs bin with args in cwd and waits for it, at most `timeout` ms. Returns what spawnSync returns. */
export function spawnCli(bin, args, cwd, { timeout } = {}) {
  const start = startOf(bin, args);
  if (start.bad !== undefined) return { status: 1, stdout: '', stderr: `delegate: cannot pass ${JSON.stringify(start.bad)} to ${bin} through cmd.exe\n` };
  return spawnSync(start.file, start.args, { cwd, encoding: 'utf8', maxBuffer: MAX_OUTPUT, timeout, shell: start.shell, windowsHide: true });
}

const STOP_WAIT_MS = 700;

/**
 * Stops a child and what it started: a .cmd runs the real program as a child of cmd.exe. Resolves when that
 * is done, at the latest after STOP_WAIT_MS: Windows ends taskkill with this process, before it did its work.
 */
function stopTree(child) {
  return new Promise((resolve) => {
    try {
      if (process.platform !== 'win32') {
        process.kill(-child.pid, 'SIGKILL');
        resolve();
        return;
      }
      const taskkill = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
      const timer = setTimeout(resolve, STOP_WAIT_MS);
      const done = () => (clearTimeout(timer), resolve());
      spawn(taskkill, ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', done).on('close', done);
    } catch {
      resolve(); // already gone
    }
  });
}

/**
 * Runs bin with args in cwd without blocking. Resolves to { status, stdout }: status null when it did not
 * start, was stopped after `timeout` ms or ended on a signal. What it writes to stderr is never read.
 */
export function runCli(bin, args, cwd, { timeout }) {
  return new Promise((resolve) => {
    let stdout = '';
    let child;
    const start = startOf(bin, args);
    try {
      child = spawn(start.file, start.args, { cwd, shell: start.shell, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      resolve({ status: null, stdout: '' });
      return;
    }
    let late = false;
    const timer = setTimeout(async () => {
      late = true;
      await stopTree(child);
      // Neither the child nor its pipe keeps this process waiting.
      child.stdout.destroy();
      child.unref();
      resolve({ status: null, stdout: '' });
    }, timeout);
    const end = (status) => {
      if (late) return;
      clearTimeout(timer);
      resolve({ status, stdout });
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (text) => {
      if (stdout.length < MAX_OUTPUT) stdout += text;
    });
    child.on('error', () => end(null));
    child.on('close', (code) => end(code));
  });
}

/** An empty folder of its own under the system temporary folder, where no project's config is found. */
export const neutralDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'superflow-cli-'));

/** Removes a neutralDir; a process that still holds it leaves it to the system's own clean-up. */
export function dropDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // still in use
  }
}
