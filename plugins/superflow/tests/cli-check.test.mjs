// cli-check.mjs and its SessionStart hook: are the codex and claude CLIs current and logged in. Fake
// programs on PATH and a fake registry stand in for both CLIs and for npm; nothing reaches the network.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareVersions } from '../scripts/cli-check.mjs';
import { fakeBin, fakeCalls, fakeRepo, write } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.resolve(HERE, '..');
const SCRIPT = path.join(PLUGIN, 'scripts', 'cli-check.mjs');
const HOOK = path.join(PLUGIN, 'hooks', 'cli-check-hook.mjs');
const REGISTRY = new URL('./fixtures/fake-cli/fake-registry.mjs', import.meta.url).href;
const tmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const HOUR = 3600_000;

// What `claude auth status` prints besides the two fields the check may read.
const PRIVATE = { authMethod: 'claude.ai', email: 'someone@private.example', orgId: 'org-0000-private', orgName: 'Private Org Ltd', subscriptionType: 'max' };
const LEAK = /private|someone|org-0000|claude\.ai/i;
const auth = (fields) => JSON.stringify({ ...PRIVATE, ...fields });

const EXPIRES = '2030-01-02T03:04:05.000Z';
const TAGS = { '@openai/codex': { latest: '0.180.0', alpha: '0.181.0-alpha.6' }, '@anthropic-ai/claude-code': { stable: '2.1.352', latest: '2.1.357', next: '2.1.357' } };
/** Both CLIs current and logged in; a test overrides the calls it is about. */
const GOOD = {
  'codex --version': { out: 'codex-cli 0.180.0\n' },
  'codex login status': { out: 'Logged in\n' },
  'claude --version': { out: '2.1.357 (Claude Code)\n' },
  'claude auth status': { out: auth({ loggedIn: true, loginExpiresAt: EXPIRES }) },
};

/** Runs a script with the fake CLIs named in `on` alone on PATH and the fake registry in place of fetch. */
function start(script, args, { plan = {}, tags = TAGS, on = ['codex', 'claude'], cwd = tmp('superflow-cwd-'), input = '', env: extra = {} } = {}) {
  const logs = tmp('superflow-log-');
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^(path|claude_plugin_data|claude_project_dir|fake_\w+)$/i.test(k)) env[k] = v;
  Object.assign(env, {
    PATH: fakeBin(...on),
    FAKE_BIN_PLAN: JSON.stringify({ ...GOOD, ...plan }),
    FAKE_BIN_LOG: path.join(logs, 'bin.jsonl'),
    FAKE_REGISTRY: JSON.stringify(tags),
    FAKE_REGISTRY_LOG: path.join(logs, 'registry.jsonl'),
    ...extra,
  });
  const at = Date.now();
  const r = spawnSync(process.execPath, ['--import', REGISTRY, script, ...args], { cwd, env, input, encoding: 'utf8', timeout: 60_000 });
  const out = `${r.stdout}${r.stderr}`;
  assert.doesNotMatch(out, LEAK, 'nothing about the account may show');
  return { status: r.status, stdout: r.stdout, out, ms: Date.now() - at, calls: fakeCalls(env.FAKE_BIN_LOG), asked: fakeCalls(env.FAKE_REGISTRY_LOG) };
}

/** The check as JSON. */
function check(opts = {}, args = []) {
  const r = start(SCRIPT, ['--json', ...args], opts);
  assert.equal(r.status, 0, r.out);
  return { ...r, ...JSON.parse(r.stdout) };
}
const brief = (problems) => problems.map((p) => [p.cli, p.kind, p.command]);

describe('cli-check.mjs: versions', () => {
  test('compares versions as numbers, a pre-release below its release, and says when it cannot', () => {
    const sign = (a, b) => Math.sign(compareVersions(a, b));
    assert.equal(sign('2.1.99', '2.1.352'), -1);
    assert.equal(sign('0.180.0', '0.180.0'), 0);
    assert.equal(sign('1.0.0', '0.999.999'), 1);
    assert.equal(sign('0.181.0-alpha.6', '0.181.0'), -1);
    assert.equal(sign('0.181.0-alpha.6', '0.180.0'), 1);
    assert.equal(sign('0.181.0-alpha.6', '0.181.0-alpha.10'), -1);
    for (const bad of [null, undefined, '', 'latest', '1.2', '1.2.3.4', 'v1.2.3 evil']) assert.equal(compareVersions(bad, '1.0.0'), null, String(bad));
  });

  test('both current and logged in: no problem, and the numbers of both', () => {
    const r = check();
    assert.deepEqual(r.problems, []);
    assert.deepEqual(r.clis.codex, { installed: true, version: '0.180.0', latest: '0.180.0', versionState: 'current', login: 'in' });
    assert.deepEqual(r.clis.claude, { installed: true, version: '2.1.357', latest: '2.1.357', stable: '2.1.352', versionState: 'current', login: 'in', loginExpiresAt: EXPIRES });
  });

  test('codex counts as outdated below latest, claude only below stable, and latest shows either way', () => {
    const old = check({ plan: { 'codex --version': { out: 'codex-cli 0.179.9\n' }, 'claude --version': { out: '2.1.351 (Claude Code)\n' } } });
    assert.deepEqual([old.clis.codex.versionState, old.clis.claude.versionState], ['outdated', 'outdated']);
    assert.deepEqual(brief(old.problems), [['codex', 'outdated', 'codex update'], ['claude', 'outdated', 'claude update']]);
    const between = check({ plan: { 'claude --version': { out: '2.1.352 (Claude Code)\n' } } });
    assert.equal(between.clis.claude.versionState, 'current', 'stable is enough');
    assert.equal(between.clis.claude.latest, '2.1.357');
    assert.deepEqual(between.problems, []);
    const text = start(SCRIPT, [], { plan: { 'claude --version': { out: '2.1.352 (Claude Code)\n' } } }).stdout;
    assert.match(text, /claude 2\.1\.352 .*stable 2\.1\.352.*latest 2\.1\.357/);
  });

  test('a CLI that is not on PATH is no problem, and nothing is asked about it', () => {
    const r = check({ on: ['claude'] });
    assert.deepEqual(r.clis.codex, { installed: false });
    assert.deepEqual(r.problems, []);
    assert.ok(!r.asked.some((a) => a.url.includes('codex')));
    assert.deepEqual(check({ on: [] }).clis, { codex: { installed: false }, claude: { installed: false } });
  });

  test('no network, an error status, a page that is no JSON, tags of another shape or a strange version are unknown, not a problem', () => {
    const both = (a) => ({ '@openai/codex': a, '@anthropic-ai/claude-code': a });
    for (const answer of ['offline', 503, 'text', {}, { latest: 7, stable: null }, { latest: 'rm -rf /', stable: 'x' }, []]) {
      const r = check({ tags: both(answer) });
      assert.deepEqual([r.clis.codex.versionState, r.clis.claude.versionState], ['unknown', 'unknown'], JSON.stringify(answer));
      assert.deepEqual([r.clis.codex.latest, r.clis.claude.stable], [null, null], JSON.stringify(answer));
      assert.deepEqual(r.problems, [], JSON.stringify(answer));
    }
    for (const step of [{ out: 'unreleased build\n' }, { code: 3 }]) {
      const r = check({ plan: { 'codex --version': step } });
      assert.deepEqual([r.clis.codex.installed, r.clis.codex.version, r.clis.codex.versionState], [true, null, 'unknown']);
      assert.deepEqual(r.problems, []);
    }
  });
});

describe('cli-check.mjs: login', () => {
  test('codex: exit 0 is logged in, exit 1 is not, anything else is unknown', () => {
    for (const [step, login, problems] of [
      [{ code: 0 }, 'in', []],
      [{ code: 1, err: 'Not logged in\n' }, 'out', [['codex', 'login', 'codex login']]],
      [{ code: 2, err: 'unrecognized subcommand\n' }, 'unknown', []],
    ]) {
      const r = check({ plan: { 'codex login status': step } });
      assert.equal(r.clis.codex.login, login);
      assert.deepEqual(brief(r.problems), problems);
    }
  });

  test('claude: loggedIn and the date it ends; a login that ended counts as none', () => {
    const past = '2020-01-02T03:04:05.000Z';
    for (const [step, login, expires, problems] of [
      [{ out: auth({ loggedIn: true, loginExpiresAt: EXPIRES }) }, 'in', EXPIRES, []],
      [{ out: auth({ loggedIn: true }) }, 'in', null, []],
      [{ out: auth({ loggedIn: false }), code: 1 }, 'out', null, [['claude', 'login', 'claude auth login']]],
      [{ out: auth({ loggedIn: true, loginExpiresAt: past }) }, 'expired', past, [['claude', 'login', 'claude auth login']]],
    ]) {
      const r = check({ plan: { 'claude auth status': step } });
      assert.deepEqual([r.clis.claude.login, r.clis.claude.loginExpiresAt], [login, expires]);
      assert.deepEqual(brief(r.problems), problems);
    }
  });

  test('claude: an answer of another shape is unknown, and none of its text shows', () => {
    for (const step of [
      { out: 'Logged in as someone@private.example\n' },
      { out: `${auth({ loggedIn: true })} trailing` },
      { out: auth({ loggedIn: 'someone@private.example' }) },
      { out: auth({ loggedIn: true }), code: 1 },
      { err: 'error: someone@private.example has no access\n', code: 1 },
      { out: '[]' },
      { out: 'null' },
    ]) {
      const r = check({ plan: { 'claude auth status': step } });
      assert.equal(r.clis.claude.login, 'unknown', JSON.stringify(step));
      assert.deepEqual(r.problems, []);
    }
    const odd = check({ plan: { 'claude auth status': { out: auth({ loggedIn: true, loginExpiresAt: 'someone@private.example' }) } } });
    assert.deepEqual([odd.clis.claude.login, odd.clis.claude.loginExpiresAt], ['in', null]);
  });

  test('no e-mail and no organization in any output: text or JSON, good or bad (start() checks each run)', () => {
    for (const args of [[], ['--json']]) {
      for (const plan of [{}, { 'claude auth status': { out: auth({ loggedIn: false }), code: 1 } }, { 'claude auth status': { out: auth({ loggedIn: true }).slice(0, -3) } }]) {
        const r = start(SCRIPT, args, { plan });
        assert.equal(r.status, 0, r.out);
        assert.ok(r.calls.some((c) => c.args.join(' ') === 'auth status'), 'the fake that prints them was asked');
      }
    }
  });
});

describe('cli-check.mjs: the run itself', () => {
  test('asks only for versions, the login and the public tags, with nothing about the user in the request', () => {
    const r = check();
    assert.deepEqual(r.calls.map((c) => [c.name, ...c.args].join(' ')).sort(), ['claude --version', 'claude auth status', 'codex --version', 'codex login status']);
    assert.deepEqual(r.asked.map((a) => a.url).sort(), [
      'https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags',
      'https://registry.npmjs.org/-/package/@openai/codex/dist-tags',
    ]);
    for (const { sent } of r.asked) assert.deepEqual(sent, { headers: { accept: 'application/json' } });
  });

  test('the CLIs run outside the project, so no config of it answers for them', () => {
    const cwd = tmp('superflow-project-');
    const r = check({ cwd });
    for (const c of r.calls) assert.notEqual(path.basename(c.cwd), path.basename(cwd));
  });

  test('everything hangs: unknown everywhere, no problem, and the run ends within 5 seconds', () => {
    const slow = { sleep: 20_000 };
    const r = check({ plan: Object.fromEntries(Object.keys(GOOD).map((k) => [k, slow])), tags: { '@openai/codex': 'hang', '@anthropic-ai/claude-code': 'hang' } });
    assert.deepEqual(r.problems, []);
    assert.deepEqual([r.clis.codex.versionState, r.clis.codex.login, r.clis.claude.versionState, r.clis.claude.login], ['unknown', 'unknown', 'unknown', 'unknown']);
    assert.ok(r.ms < 5000, `${r.ms} ms`);
    // The programs are stopped too, not only no longer waited for: a .cmd runs them as children of cmd.exe.
    assert.equal(r.calls.length, 4);
    for (const { name, args, pid } of r.calls) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' }, `${name} ${args.join(' ')} still runs`);
  });

  test('the text names each CLI in a line and gives every problem its command', () => {
    const good = start(SCRIPT, []).stdout;
    assert.match(good, /^codex 0\.180\.0 .*latest 0\.180\.0.*logged in$/m);
    assert.match(good, /^claude 2\.1\.357 .*logged in until 2030-01-02/m);
    assert.match(good, /^No problems\.$/m);
    const bad = start(SCRIPT, [], { plan: { 'codex --version': { out: 'codex-cli 0.1.0' }, 'codex login status': { code: 1 }, 'claude --version': { out: '1.0.0' }, 'claude auth status': { out: auth({ loggedIn: false }), code: 1 } } }).stdout;
    for (const line of [/outdated.*: codex update$/m, /not logged in: codex login$/m, /outdated.*: claude update$/m, /not logged in: claude auth login$/m]) assert.match(bad, line);
    assert.match(start(SCRIPT, [], { on: [] }).stdout, /^codex not installed$/m);
  });

  test('--help prints the usage and runs nothing; an unknown option exits 2', () => {
    const help = start(SCRIPT, ['--help']);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: node cli-check\.mjs \[--json\]/);
    const odd = start(SCRIPT, ['--fix']);
    assert.equal(odd.status, 2);
    assert.deepEqual([...help.calls, ...help.asked, ...odd.calls, ...odd.asked], []);
  });
});

describe('cli-check.mjs: the time box of a night run', () => {
  const login = (hours) => ({ 'claude auth status': { out: auth({ loggedIn: true, loginExpiresAt: new Date(Date.now() + hours * HOUR).toISOString() }) } });

  test('a login that ends before the box does is a problem of its own, one that outlasts it is none', () => {
    const short = check({ plan: login(5) }, ['--for', '8']);
    assert.equal(short.clis.claude.loginCoversWindow, false);
    assert.deepEqual(brief(short.problems), [['claude', 'window', 'claude auth login']]);
    const long = check({ plan: login(9) }, ['--for', '8']);
    assert.equal(long.clis.claude.loginCoversWindow, true);
    assert.deepEqual(long.problems, []);
  });

  test('the box is the one night-lock.mjs arms: --start moves its end, --until names it', () => {
    const at = (hours) => new Date(Date.now() + hours * HOUR).toISOString();
    assert.equal(check({ plan: login(9) }, ['--for', '8', '--start', at(2)]).clis.claude.loginCoversWindow, false);
    assert.equal(check({ plan: login(9) }, ['--until', at(8)]).clis.claude.loginCoversWindow, true);
    assert.equal(check({ plan: login(9) }, ['--until', at(10)]).clis.claude.loginCoversWindow, false);
  });

  test('an unknown end of the login decides nothing, an ended login does not cover the box, a missing one says nothing about it', () => {
    const window = (step) => check({ plan: { 'claude auth status': step } }, ['--for', '1']);
    assert.equal(window({ out: auth({ loggedIn: true }) }).clis.claude.loginCoversWindow, null);
    assert.equal(window({ out: 'odd' }).clis.claude.loginCoversWindow, null);
    const ended = window({ out: auth({ loggedIn: true, loginExpiresAt: '2020-01-01T00:00:00Z' }) });
    assert.equal(ended.clis.claude.loginCoversWindow, false);
    assert.deepEqual(brief(ended.problems), [['claude', 'login', 'claude auth login']], 'one problem, not two');
    // No login of the CLI at all: the session that asks runs on another one (an API key, the desktop app).
    const none = window({ out: auth({ loggedIn: false }), code: 1 });
    assert.equal(none.clis.claude.loginCoversWindow, null);
    assert.deepEqual(brief(none.problems), [['claude', 'login', 'claude auth login']]);
    assert.equal(check().clis.claude.loginCoversWindow, undefined, 'only with a box');
  });

  test('a time night-lock.mjs refuses is bad usage here too (exit 2)', () => {
    for (const args of [['--until', '25:99'], ['--for', '-1'], ['--for', '8', '--until', '06:00'], ['--for']]) {
      const r = start(SCRIPT, args);
      assert.equal(r.status, 2, `${args.join(' ')}: ${r.out}`);
      assert.deepEqual(r.calls, []);
    }
  });
});

describe('the SessionStart hook (once a day, only on a problem)', () => {
  const project = () => {
    const dir = fakeRepo();
    write(dir, '.claude/workflow.json', '{ "project": "demo" }\n');
    return dir;
  };
  const OLD = { 'codex --version': { out: 'codex-cli 0.1.0' } };
  /** Runs the hook in cwd as a session start; `data` is CLAUDE_PLUGIN_DATA. */
  const session = (cwd, { data = tmp('superflow-data-'), env = {}, ...opts } = {}) => {
    const r = start(HOOK, [], { cwd, input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd }), env: { ...(data ? { CLAUDE_PLUGIN_DATA: data } : {}), ...env }, ...opts });
    assert.equal(r.status, 0, r.out);
    return r;
  };

  test('a problem gives one short systemMessage with the command, and nothing for the context', () => {
    const r = session(project(), { plan: { ...OLD, 'claude auth status': { out: auth({ loggedIn: false }), code: 1 } } });
    const out = JSON.parse(r.stdout);
    assert.deepEqual(Object.keys(out), ['systemMessage']);
    assert.match(out.systemMessage, /^Superflow: /);
    assert.match(out.systemMessage, /codex update/);
    assert.match(out.systemMessage, /claude auth login/);
    assert.ok(!out.systemMessage.includes('\n') && out.systemMessage.length < 300, out.systemMessage);
  });

  test('silent without a problem, with unknown answers and without codex', () => {
    assert.equal(session(project()).stdout, '');
    assert.equal(session(project(), { on: ['claude'] }).stdout, '');
    assert.equal(session(project(), { tags: {}, plan: { 'codex login status': { code: 7 }, 'claude auth status': { out: 'odd' } } }).stdout, '');
  });

  test('at most once in 24 hours, also after a problem, and again after that', () => {
    const cwd = project();
    const data = tmp('superflow-data-');
    assert.notEqual(session(cwd, { data, plan: OLD }).stdout, '');
    const again = session(cwd, { data, plan: OLD });
    assert.deepEqual([again.stdout, again.calls, again.asked], ['', [], []]);
    const [stamp] = fs.readdirSync(data);
    const file = path.join(data, stamp);
    const backdate = (hours) => fs.writeFileSync(file, JSON.stringify({ at: Date.now() - hours * HOUR }));
    backdate(23);
    assert.deepEqual(session(cwd, { data, plan: OLD }).calls, []);
    backdate(25);
    assert.notEqual(session(cwd, { data, plan: OLD }).stdout, '');
    // A clock that was set back, or a broken stamp, does not switch the check off for good.
    backdate(-1000);
    assert.notEqual(session(cwd, { data, plan: OLD }).stdout, '');
    fs.writeFileSync(file, 'broken');
    assert.notEqual(session(cwd, { data, plan: OLD }).stdout, '');
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), LEAK);
  });

  test('only in a project with .claude/workflow.json, found from a subfolder too', () => {
    const none = session(fakeRepo(), { plan: OLD });
    assert.deepEqual([none.stdout, none.calls, none.asked], ['', [], []]);
    const cwd = project();
    fs.mkdirSync(path.join(cwd, 'src'));
    assert.notEqual(session(path.join(cwd, 'src'), { plan: OLD }).stdout, '');
  });

  test('without CLAUDE_PLUGIN_DATA the stamp lies in the temporary folder; without a place for it nothing runs', () => {
    const cwd = project();
    const temp = tmp('superflow-temp-');
    const env = { TMP: temp, TEMP: temp, TMPDIR: temp };
    assert.notEqual(session(cwd, { data: null, env, plan: OLD }).stdout, '');
    assert.deepEqual(session(cwd, { data: null, env, plan: OLD }).calls, []);
    // A file where the folder should be: the limit could not be kept, so the check does not start.
    const file = path.join(temp, 'a-file');
    fs.writeFileSync(file, '');
    const r = session(cwd, { data: file, plan: OLD });
    assert.deepEqual([r.stdout, r.calls], ['', []]);
  });

  test('hooks.json runs it at startup and resume, for at most 10 seconds, and never blocks on it', () => {
    const { hooks } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'hooks', 'hooks.json'), 'utf8'));
    assert.deepEqual(hooks.SessionStart, [
      { matcher: 'startup|resume', hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/hooks/cli-check-hook.mjs'], timeout: 10 }] },
    ]);
  });
});
