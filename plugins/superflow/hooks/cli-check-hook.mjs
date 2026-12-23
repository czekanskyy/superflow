#!/usr/bin/env node
// SessionStart hook: tells the user, at most once in 24 hours, that the codex or claude CLI is outdated or
// not logged in. Only in a project with .claude/workflow.json. Silent without a problem; it always exits 0
// and never blocks a session.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkClis } from '../scripts/cli-check.mjs';
import { PROJECT_CONFIG, findRepoRoot } from '../scripts/lib/config.mjs';
import { isMain, readHookInput } from '../scripts/lib/hook.mjs';

const EVERY_MS = 24 * 3600 * 1000;

const stampFile = (env) => path.join(env.CLAUDE_PLUGIN_DATA || path.join(os.tmpdir(), 'superflow'), 'cli-check.json');

/** True when the last check is 24 hours old, unknown, or dated in the future (the clock was set back). */
function isDue(file, now) {
  try {
    const { at } = JSON.parse(fs.readFileSync(file, 'utf8'));
    return !(at <= now && now - at < EVERY_MS);
  } catch {
    return true;
  }
}

/** One short line for the user, or null without a problem. */
export function messageFor(problems) {
  if (!problems.length) return null;
  return `Superflow: ${problems.map((p) => `${p.text}, run \`${p.command}\``).join('; ')}.`;
}

/** The message for a session that starts in cwd, or null. deps: { env, now, check } for tests. */
export async function sessionMessage(cwd, { env = process.env, now = Date.now(), check = checkClis } = {}) {
  const root = findRepoRoot(cwd);
  if (!root || !fs.existsSync(path.join(root, PROJECT_CONFIG))) return null;
  const file = stampFile(env);
  if (!isDue(file, now)) return null;
  // Written before the check: a session that starts meanwhile, or a check that hangs, does not repeat it.
  // When it cannot be written the limit could not be kept, so this throws and nothing is checked.
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ at: now }));
  return messageFor((await check()).problems);
}

if (isMain(import.meta.url)) {
  try {
    const input = readHookInput();
    const systemMessage = await sessionMessage(input?.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd());
    if (systemMessage) process.stdout.write(JSON.stringify({ systemMessage }));
  } catch {
    // The check is a courtesy: the session starts without it.
  }
}
