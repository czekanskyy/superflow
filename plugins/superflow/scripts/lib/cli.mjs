// Finds and starts the other command line tools (codex, claude, grok) the same way on every system.

import { spawnSync } from 'node:child_process';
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
