#!/usr/bin/env node
// CLI check: are the codex and claude CLIs on PATH current and logged in. Read-only: it installs nothing,
// logs nobody in and only names the command that would. Zero dependencies.
//
// Usage: node cli-check.mjs [--json] [(--until <HH:MM | ISO time> | --for <hours>) [--start <time>]]
// Exit codes: 0 checked, also with problems; 2 bad usage.
// The newest versions are the public dist-tags of the npm registry, asked for without anything about the
// user. `claude auth status` also prints an e-mail address and an organization: only `loggedIn` and
// `loginExpiresAt` are read from it, and no text of either CLI is passed on, not in an error either.
// What cannot be read (no network, out of time, another format) is "unknown", which is never a problem.

import { neutralDir, dropDir, runCli, which } from './lib/cli.mjs';
import { isMain } from './lib/hook.mjs';
import { LockError, timeBox } from './night-lock.mjs';

// All checks run at once, so the whole run stays below 5 seconds, with the time to stop what hangs.
const TIMEOUT_MS = 3500;

const USAGE = `Usage: node cli-check.mjs [--json] [(--until <HH:MM | ISO time> | --for <hours>) [--start <time>]]

Checks the codex and claude CLIs on PATH: the installed version against the npm registry (codex below
latest and claude below stable are outdated) and the login. Changes nothing.

  --json    the result as JSON: { clis: { codex, claude }, problems: [{ cli, kind, text, command }] }
  --until, --for, --start
            the time box of a night run, as night-lock.mjs acquire takes it: a claude login that ends
            before the box does is a problem too

Exit codes: 0 checked (also with problems), 2 bad usage.`;

/** Per CLI: its npm package, the dist-tag it is measured against, the tags to show and the repairs. */
const CLIS = {
  codex: { pkg: '@openai/codex', track: 'latest', tags: ['latest'], status: ['login', 'status'], readLogin: codexLogin, update: 'codex update', login: 'codex login' },
  claude: { pkg: '@anthropic-ai/claude-code', track: 'stable', tags: ['stable', 'latest'], status: ['auth', 'status'], readLogin: claudeLogin, update: 'claude update', login: 'claude auth login' },
};

// ---------------------------------------------------------------------------
// Versions

const VERSION = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?`;
const WHOLE = new RegExp(`^${VERSION}$`);
const asVersion = (v) => (typeof v === 'string' && v.length <= 64 && WHOLE.test(v) ? v : null);

/** The first version number in what `--version` printed, or null. */
function versionIn(text) {
  return asVersion(new RegExp(`(?:^|\\s)(${VERSION})(?=\\s|$)`).exec(text)?.[1]);
}

/** Below 0 when version a is older than b, 0 when equal, above 0 when newer; null when one is no version. */
export function compareVersions(a, b) {
  if (!asVersion(a) || !asVersion(b)) return null;
  const parse = (v) => {
    const [core, ...pre] = v.split('-');
    return { core: core.split('.').map(Number), pre: pre.length ? pre.join('-').split('.') : null };
  };
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
  // A pre-release comes before its release; its parts compare as numbers where both are numbers.
  if (!x.pre || !y.pre) return (x.pre ? 0 : 1) - (y.pre ? 0 : 1);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === q) continue;
    if (p === undefined || q === undefined) return p === undefined ? -1 : 1;
    const [np, nq] = [/^\d+$/.test(p), /^\d+$/.test(q)];
    if (np && nq) return Number(p) - Number(q);
    if (np !== nq) return np ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/** The dist-tags of an npm package that look like a version, or {} when they cannot be read. */
async function distTags(pkg) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://registry.npmjs.org/-/package/${pkg}/dist-tags`, { headers: { accept: 'application/json' }, signal: stop.signal });
    if (!res.ok) {
      await res.body?.cancel();
      return {};
    }
    const tags = await res.json();
    return Object.fromEntries(Object.entries(tags ?? {}).filter(([, v]) => asVersion(v)));
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Login

/** `codex login status` answers with its exit code; its text is not needed. */
function codexLogin({ status }) {
  return { login: status === 0 ? 'in' : status === 1 ? 'out' : 'unknown' };
}

/** Reads `loggedIn` and `loginExpiresAt` of `claude auth status` and nothing else of it. */
function claudeLogin({ status, stdout }, now) {
  let loggedIn;
  let expires;
  try {
    ({ loggedIn, loginExpiresAt: expires } = JSON.parse(stdout));
  } catch {
    // Not JSON: unknown. The error would quote the text, so it goes nowhere.
  }
  const ms = typeof expires === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:?\d\d)$/.test(expires) ? Date.parse(expires) : NaN;
  const loginExpiresAt = Number.isNaN(ms) ? null : new Date(ms).toISOString();
  if (status === null) return { login: 'unknown', loginExpiresAt: null };
  if (loggedIn === false) return { login: 'out', loginExpiresAt: null };
  if (loggedIn !== true || status !== 0) return { login: 'unknown', loginExpiresAt: null };
  return { login: ms <= now ? 'expired' : 'in', loginExpiresAt };
}

// ---------------------------------------------------------------------------
// The check

async function checkOne(name, cwd, now) {
  const cli = CLIS[name];
  const bin = which(name);
  if (!bin) return { installed: false };
  const [version, login, tags] = await Promise.all([
    runCli(bin, ['--version'], cwd, { timeout: TIMEOUT_MS }).then((r) => (r.status === 0 ? versionIn(r.stdout) : null)),
    runCli(bin, cli.status, cwd, { timeout: TIMEOUT_MS }).then((r) => cli.readLogin(r, now)),
    distTags(cli.pkg),
  ]);
  const order = compareVersions(version, tags[cli.track]);
  return {
    installed: true,
    version,
    ...Object.fromEntries(cli.tags.map((t) => [t, tags[t] ?? null])),
    versionState: order === null ? 'unknown' : order < 0 ? 'outdated' : 'current',
    ...login,
  };
}

function problemsOf(name, state, box) {
  const { track, update, login } = CLIS[name];
  const out = [];
  const add = (kind, text, command) => out.push({ cli: name, kind, text, command });
  if (state.versionState === 'outdated') add('outdated', `${name} ${state.version} is outdated (${track} ${state[track]})`, update);
  if (state.login === 'out') add('login', `${name} is not logged in`, login);
  if (state.login === 'expired') add('login', `the ${name} login has expired`, login);
  if (state.login === 'in' && state.loginCoversWindow === false) add('window', `the ${name} login ends at ${state.loginExpiresAt}, before the time box does (${box.end})`, login);
  return out;
}

/**
 * Whether the claude login outlasts the time box: true, false or null (unknown). A CLI without any login
 * says nothing about the session that asks, which then runs on another one (an API key, the desktop app).
 */
function coversBox({ loginExpiresAt }, endMs) {
  return loginExpiresAt ? Date.parse(loginExpiresAt) >= endMs : null;
}

/**
 * Checks both CLIs. box: { startMs, endMs } of a night run, optional. Returns { clis, problems } and with
 * a box also `window`, plus `loginCoversWindow` on claude.
 */
export async function checkClis({ box, now = Date.now() } = {}) {
  // An empty folder: no config of a project answers for the CLIs.
  const cwd = neutralDir();
  try {
    const names = Object.keys(CLIS);
    const states = await Promise.all(names.map((name) => checkOne(name, cwd, now)));
    const clis = Object.fromEntries(names.map((name, i) => [name, states[i]]));
    const window = box && { start: new Date(box.startMs).toISOString(), end: new Date(box.endMs).toISOString() };
    if (box && clis.claude.installed) clis.claude.loginCoversWindow = coversBox(clis.claude, box.endMs);
    return { clis, problems: names.flatMap((name) => problemsOf(name, clis[name], window)), ...(window ? { window } : {}) };
  } finally {
    dropDir(cwd);
  }
}

// ---------------------------------------------------------------------------
// CLI

const LOGIN_TEXT = { in: 'logged in', out: 'not logged in', expired: 'login expired', unknown: 'login unknown' };

function lineOf(name, s) {
  if (!s.installed) return `${name} not installed`;
  const tags = CLIS[name].tags.map((t) => `${t} ${s[t] ?? 'unknown'}`).join(', ');
  const until = s.login === 'in' && s.loginExpiresAt ? ` until ${s.loginExpiresAt}` : '';
  return `${name} ${s.version ?? 'version unknown'} (${s.versionState}; ${tags}), ${LOGIN_TEXT[s.login]}${until}`;
}

function render({ clis, problems }) {
  const lines = Object.entries(clis).map(([name, state]) => lineOf(name, state));
  return [...lines, '', ...(problems.length ? ['Problems, each with its command:', ...problems.map((p) => `- ${p.text}: ${p.command}`)] : ['No problems.'])].join('\n');
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const [, key, inline] = /^--([a-z]+)(?:=(.*))?$/.exec(argv[i]) ?? [];
    if (['json', 'help'].includes(key) && inline === undefined) out[key] = true;
    else if (['until', 'for', 'start'].includes(key)) {
      out[key] = inline ?? argv[++i];
      if (out[key] === undefined) throw new LockError(`--${key} needs a value`, 2);
    } else throw new LockError(`unknown option: ${argv[i]}`, 2);
  }
  if (out.start !== undefined && out.until === undefined && out.for === undefined) throw new LockError('--start needs --until or --for', 2);
  return out;
}

async function main(argv) {
  let args;
  let box;
  try {
    args = parseArgs(argv);
    if (args.until !== undefined || args.for !== undefined) box = timeBox(args, Date.now());
  } catch (err) {
    console.error(`cli-check: ${err.message}\n\n${USAGE}`);
    return 2;
  }
  if (args.help) {
    console.log(USAGE);
    return 0;
  }
  const result = await checkClis({ box });
  console.log(args.json ? JSON.stringify(result, null, 2) : render(result));
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
