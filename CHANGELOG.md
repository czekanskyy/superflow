# Changelog

## 1.0.5

Removing a worktree no longer asks, and no longer leaves a folder behind on Windows.

- New `scripts/worktree-remove.mjs`, used by `build`, `night`, `review` and `prove` in place of
  `git worktree remove`. It takes paths over 260 characters, never follows a link, keeps a worktree with
  work in it, and deletes what an earlier failed removal left.
- The guard lets a finished agent worktree (`.claude/worktrees/agent-*`) go without asking: no changed or
  untracked file and no lock. Its ignored files (also `media/` or a local database there) are deleted
  with it.
- A recursive delete of a leftover worktree folder is refused with the script to run instead.

If your only copy is at scope `user` and no settings file gives the marketplace a `ref` (the README's "Install"), run:

```text
claude plugin marketplace update superflow
claude plugin update superflow@superflow --scope user
```

Otherwise, or when `claude plugin list` still shows an older version after that:

1. Set the `ref` to `v1.0.5` in every settings file that names the marketplace, also where the entry has none:
   `.claude/settings.json` and `.claude/settings.local.json` of each project, and `~/.claude/settings.json`. Do it in
   the first one also when you use a copy of your own in that project: the next person installs what it says.
2. Run `claude plugin list`. For every copy of Superflow on it, run these two commands with the scope of that copy
   (`project`, `user` or `local`), in the folder of its project (`claude plugin list --json` names it, `projectPath`;
   a copy at scope `user` has none, so any folder will do):

   ```text
   claude plugin marketplace add czekanskyy/superflow#v1.0.5 --scope <scope>
   claude plugin update superflow@superflow --scope <scope>
   ```

Run `claude plugin list` again: every copy says 1.0.5, except one whose project folder is gone. Then start a new session.

## 1.0.4

Codex models by their family name, a check of the `codex` and `claude` CLIs, and clearer skill texts. The guard is
the one of 1.0.3. If your reviews use Codex, read the new defaults and the note on `spark` below.

If your only copy is at scope `user` and no settings file gives the marketplace a `ref` (the README's "Install"), run:

```text
claude plugin marketplace update superflow
claude plugin update superflow@superflow --scope user
```

Otherwise, or when `claude plugin list` still shows an older version after that:

1. Set the `ref` to `v1.0.4` in every settings file that names the marketplace, also where the entry has none:
   `.claude/settings.json` and `.claude/settings.local.json` of each project, and `~/.claude/settings.json`. Do it in
   the first one also when you use a copy of your own in that project: the next person installs what it says.
2. Run `claude plugin list`. For every copy of Superflow on it, run these two commands with the scope of that copy
   (`project`, `user` or `local`), in the folder of its project (`claude plugin list --json` names it, `projectPath`;
   a copy at scope `user` has none, so any folder will do):

   ```text
   claude plugin marketplace add czekanskyy/superflow#v1.0.4 --scope <scope>
   claude plugin update superflow@superflow --scope <scope>
   ```

Run `claude plugin list` again: every copy says 1.0.4, except one whose project folder is gone. Then start a new session.

If you come from 1.0.2 or older, read the entries in between too: 1.0.3 closes a gap of the guard in PowerShell, and
1.0.2 says what to check when your project sets `worktree.setup`.

- A Codex model in `review.codex` can be a family, a name of letters alone such as `sol` or `astra`.
  `delegate.mjs` takes the newest listed model of it from `codex debug models` and names it on stderr
  (`sol -> gpt-6.2-sol`). Any other name passes unchanged. When no list can be read or it lacks the
  family, Codex runs on its default model and stderr says so. The Codex plugin's own short name `spark`
  is letters alone too, so it is read as a family now: write that model's full name.
- New defaults: `review.codex.T2risk` is `sol`, `review.codex.T3` is `astra`, both with effort `high`.
  Until now neither named a model, so Codex ran on its default one. A project that names a model keeps
  it; one that wants the default of Codex sets `"model": ""`.
- New key `review.codex.escalation` (default `astra`, effort `high`). A T2 task on risk paths is reviewed
  by `T2risk` in the first round and by `escalation` in every later one. A `T2risk` call that fails or
  runs out of time is repeated once with `escalation`, unless Codex changed a file.
- New mode `delegate.mjs diagnose --file <notes>`, read-only like the others: the root cause with its
  evidence, the hypotheses it rejected and the smallest fix in words. `build` asks for it in T2 after the
  second red gate, `fix` in T2 and T3 after the second failed fix, both before the retry on
  `models.implementerEscalation`. The notes go to OpenAI, so they hold no secret. Codex still writes no
  code.
- New skill `/superflow:cli` and script `cli-check.mjs`: are the `codex` and `claude` CLIs current and
  logged in. It names the command for each problem and changes nothing. The newest versions come from the
  npm registry, without anything about the user; of `claude auth status` only the login state and its
  end date are read. What cannot be read is "unknown", not a problem.
- New `SessionStart` hook: the same check in a project with `.claude/workflow.json`, at most once in 24
  hours. It prints one line when there is a problem, nothing otherwise, and never blocks a session.
- `night` checks the CLIs before it arms. A Claude login that ends before the run would stops it. A
  logged-out Codex and an outdated CLI are warnings; nothing is updated at night.
- Every prompt under "Next step" is a code block of its own now, so it copies with one click.
- Skill and agent texts that contradicted each other or pointed at something that is not there are corrected.
  `triage` ends with one next step, `build` reads the weekly usage with the usage tool of the app, every
  notification names its full command, and `fix` and `align` start explorers only for more than a couple of
  searches.

## 1.0.3

One fix of the guard, for PowerShell. Please update, above all before a night run: in 1.0.0 to 1.0.2 a command behind
an assignment passes, so `$x = Get-Content .env` reads the file and `$x = git push origin main` pushes (below).

If your only copy is at scope `user` and no settings file gives the marketplace a `ref` (the README's "Install"), run:

```text
claude plugin marketplace update superflow
claude plugin update superflow@superflow --scope user
```

Otherwise, or when `claude plugin list` still shows an older version after that:

1. Set the `ref` to `v1.0.3` in every settings file that names the marketplace, also where the entry has none:
   `.claude/settings.json` and `.claude/settings.local.json` of each project, and `~/.claude/settings.json`. Do it in
   the first one also when you use a copy of your own in that project: the next person installs what it says.
2. Run `claude plugin list`. For every copy of Superflow on it, run these two commands with the scope of that copy
   (`project`, `user` or `local`), in the folder of its project (`claude plugin list --json` names it, `projectPath`;
   a copy at scope `user` has none, so any folder will do):

   ```text
   claude plugin marketplace add czekanskyy/superflow#v1.0.3 --scope <scope>
   claude plugin update superflow@superflow --scope <scope>
   ```

Run `claude plugin list` again: every copy says 1.0.3, except one whose project folder is gone. Then start a new session.

If you come from 1.0.1 or older and your project sets `worktree.setup`, read what the 1.0.2 entry says about it before the
next task.

The guard, in PowerShell: a command in the places below is judged like the plain one, by day and in a night run. In
1.0.0 to 1.0.2 it passed there:

- behind an assignment: `$x = Get-Content .env`, `$x = git push origin main`, `$null = Remove-Item -Recurse -Force src`,
  also in a condition (`if ($x = Get-Content .env)`) and in a hash table (`@{ a = cat .env }`)
- right behind the brace of a block: `try { cat .env }`, `catch`, `finally`, `switch`, `function f { }`,
  `ForEach-Object { }`, `Invoke-Command { }` and the like, and `if ($x) {cat .env}` without the spaces
- in `@( )` and behind a cast (`[xml](Get-Content .env)`), after `return`, `throw` and `exit`, and in
  `foreach ($l in Get-Content .env)`

A `cd` in such a block is followed like one in the body of an `if`. A text is still no command
(`$x = 'git push origin main'`). Nothing that 1.0.2 refuses is allowed now.

Some lines that 1.0.2 allows are caught too, also when they do no harm:

- `ForEach-Object { Remove-Item -Recurse -Force $_ }` asks, since the path is a variable. At night asking means
  refusing.
- After a `cd` in a block that does not run there (`function f { cd .. }`), the rest of the line is judged in the
  other folder.
- At night, a file written by a relative path after `Pop-Location` in a `finally { }`, or after a `cd` to a variable in
  a block, is refused. Use an absolute path.
- A few rare lines that only name a command are refused, such as `enum M { env }`.

What the guard still does not see in PowerShell, such as a command written as a text (`Invoke-Expression '...'`), is in
the plugin's README, "Known limitations".

## 1.0.2

Fixes of the guard, of the slot names for `worktree.setup` and of the last gate of a night. Please update:
the guards of 1.0.0 and 1.0.1 still let some commands read a secret file (below).

If your only copy is at scope `user` and no settings file gives the marketplace a `ref` (the README's "Install"), run:

```text
claude plugin marketplace update superflow
claude plugin update superflow@superflow --scope user
```

Otherwise, or when `claude plugin list` still shows an older version after that:

1. Set the `ref` to `v1.0.2` in every settings file that names the marketplace, also where the entry has none:
   `.claude/settings.json` and `.claude/settings.local.json` of each project, and `~/.claude/settings.json`. Do it in
   the first one also when you use a copy of your own in that project: the next person installs what it says.
2. Run `claude plugin list`. For every copy of Superflow on it, run these two commands with the scope of that copy
   (`project`, `user` or `local`), in the folder of its project (`claude plugin list --json` names it, `projectPath`):

   ```text
   claude plugin marketplace add czekanskyy/superflow#v1.0.2 --scope <scope>
   claude plugin update superflow@superflow --scope <scope>
   ```

Run `claude plugin list` again: every copy says 1.0.2, except one whose project folder is gone. Then start a new session.

If your project sets `worktree.setup`, look at it before the next task: it now gets the name of the worktree's
folder as `{slot}` in every place ("Night mode" and "Worktrees by day" below).

Still open in 1.0.2, as in 1.0.0 and 1.0.1: in PowerShell the guard does not see a command behind an assignment, in
`try { }` and in a few other places. `$x = Get-Content .env` and, at night, `$x = git push origin main` pass. The
plugin's README lists them.

The guard. The first four pass in 1.0.1 and are refused again, or for the first time (PowerShell):

- A search that gives an option a secret file spelled like its pattern: `rg -n .env -g .env .`,
  `rg --ignore-file=.env .env docs`. The pattern is left out of the check by its place in the command now, not
  by its text.
- Any command after an option named like a member of a JavaScript object: `grep "--constructor=" f; cat .env`
  made the guard fail, and by day a failing guard lets a read through.
- In PowerShell, a wildcard behind another one that matches a dot file: `Get-Content apps/*/*`,
  `Get-Content apps/*/*env`, `Copy-Item apps/*/*.local out`. Programs such as `grep`, `rg` and `head` do not
  match dot files there and are checked as before.
- A commit message or pull request text that credits a run: "Automated run (`claude -p`)". "Run", "start",
  "call", "type" and "launch" count as telling the reader to run the command only when it follows without
  parentheses ("run `claude -p`").
- `git worktree remove` of a finished worktree no longer asks when the session stands in another task worktree
  of the same repository: `worktree.root` is read against the main checkout there too. At night asking means
  refusing, so the worktrees of merged tasks stayed. The folder the session stands in still asks.

Night mode.

- `night-branch.mjs finish` runs `worktree.setup` with a slot name of its own for every night (the name
  of its worktree's folder, `night-finish-<night branch>`) instead of one fixed `night-finish`, and
  runs `worktree.teardown` for it before it removes the worktree, also for one that a cut-off `finish`
  left behind, unless that one has changes or a lock, or git cannot read it: then nothing runs there,
  and the message names the folder and its slot. A project whose setup ties a slot to its folder
  refused the fixed name on the second night, so the last gate ran in a worktree that was not set up. A
  slot `night-finish` left by 1.0.0 or 1.0.1 is yours to tear down once. If your setup takes something
  that stays (a database, a port), set `worktree.teardown` too: without it every night now leaves its
  own slot.
- `night` names the slot for `worktree.setup` in both places it runs: the task worktree and the
  implementer's worktree each use their own folder's name.

Worktrees by day.

- `build` and `prove` name the slot for `worktree.setup` after the worktree's folder too. `build` gave the
  slug of the task and `prove` gave `proof-<n>`, so a project that ties a slot to its folder refused the second
  implementer of a task, or a second proof from another folder. Your setup now gets folder names such as
  `agent-a1b2c3` by day, one per worktree, and Superflow does not give these slots back yet.
- A `worktree.teardown` should check `{path}` before it drops anything: two clones can give one slot name.
  The schema says so, and the example passes `--path {path}`.

## 1.0.1

Fixes of the Bash and PowerShell guard only. Please update from 1.0.0: its guard lets some
commands read a secret file, above all in two cases.

- A word such as `[` or `[z-a]`, for example in a `grep` pattern, makes the 1.0.0 guard fail. By day a
  failing guard only asks about a push, a merge or a delete and lets the rest of the command through, so
  `grep "[" notes.md; cat .env` reads the secret. The word is read as plain text now.
- A wildcard in the folder and in the file name at once, as in `cat apps/*/.env*`, passes in 1.0.0.
  `cat`, `head`, `cp`, a plain `grep` and the other readers are now checked for the files such a path
  matches. Still open in 1.0.1: in PowerShell a `*`, also as a part of a name, matches names that start
  with a dot, and `Get-Content apps/*/*` or `Get-Content apps/*/*env` is not refused for them.

If your only copy is at scope `user` and no settings file gives the marketplace a `ref` (the README's "Install"), run:

```text
claude plugin marketplace update superflow
claude plugin update superflow@superflow --scope user
```

Otherwise, or when `claude plugin list` still shows an older version after that:

1. Set the `ref` to `v1.0.1` in every settings file that names the marketplace, also where the entry has none:
   `.claude/settings.json` and `.claude/settings.local.json` of each project, and `~/.claude/settings.json`. Do it in
   the first one also when you use a copy of your own in that project: the next person installs what it says.
2. Run `claude plugin list`. For every copy of Superflow on it, run these two commands with the scope of that copy
   (`project`, `user` or `local`), in the folder of its project (`claude plugin list --json` names it, `projectPath`):

   ```text
   claude plugin marketplace add czekanskyy/superflow#v1.0.1 --scope <scope>
   claude plugin update superflow@superflow --scope <scope>
   ```

Run `claude plugin list` again: no copy may say 1.0.0, except one whose project folder is gone. Then start a new session.

False refusals that are gone:

- A recursive `grep` (or `rg` with `--hidden`, `-u` or `--no-ignore`) that names only files is no longer
  refused because the current folder holds a secret file: `grep -rn x docs/map.md` and
  `grep -rn x docs/map/*.md` run next to a `.env`. The pattern is no longer read as a path, so
  `grep -rn apps docs/map.md` is not checked as a search of `apps`, and `grep -rn "\.env" docs` and
  `ls -a | grep .env` pass. A path with wildcards is checked by what it matches, so
  `grep -rn x apps/*/.env*` and a search of `*` next to a folder with a secret file are refused. A
  search without a path, or with one the guard cannot place, still counts as a search of the folders it
  names, or of the current folder when it names none.
- A commit message or pull request text may name `CLAUDE.md` and a command that manages the `claude` CLI,
  such as `claude plugin validate` or `claude --version`. What could be plain English needs a code span,
  for example `claude update`, `claude install`, a bare `claude plugin` or `claude mcp`. A command that starts a
  session (`claude -p`, `claude agents`) may be named where the text says to run it, and in a fenced code block.
  The usual forms of attribution stay refused, also when such a command is named as the author.

## 1.0.0

dev-kit is now Superflow: plugin and marketplace `superflow`, installed as `superflow@superflow`.
`MIGRATION.md` lists every change a 0.5 project makes by hand. Third-party sources and the tools
Superflow recommends are in `NOTICE.md`.

Rename.

- Skills answer as `/superflow:<name>`, and every 0.5 skill has a new name: `triage`, `tweak`,
  `fix`, `specify`, `build`, `review`, `align`, `upgrade`, `guide`, `queue`, `night`, `report`.
  Agents keep their names as `superflow:<agent>`.
- The night marker moved to `<git-common-dir>/superflow/night.json`; a live 0.5 run in the old
  folder makes a 1.0 run refuse until it expires. The environment variables are `SUPERFLOW_DEBUG`,
  `SUPERFLOW_NIGHT_LOCK_STALE_MS` and `SUPERFLOW_NIGHT_LOCK_WAIT_MS`; an old name is ignored with
  one warning. With `gate.exclusive` the gate takes the 0.5 lock first, then `superflow-gate.lock`.
- The config stays `.claude/workflow.json` with a new `$schema` URL; the status context stays
  `local-gate`. Claude Code 2.1.329 or later.
- The manifest carries an icon and lists GitHub and the docs sites of the stack skills in
  `network.hosts`.

Test policy.

- Every acceptance criterion of a spec ends with its proof (unit, integration, e2e or `prove`), and
  the Tests column names the same proof.
- `build` and the implementer apply a test rule per tier: T1 tests with the code; T2 and T3 logic
  test first, with the red output in the PR; visual work by e2e or snapshots; Rust test first for
  library and app-core code. `fix` is red first in every tier and stops after three failed fixes.
- Implementer and reviewer share one set of test quality rules, every new logic test is checked by
  breaking the code on purpose, and the reviewer returns CHANGES for a logic task without
  red-to-green evidence. `build` and `review` take findings in a fixed order and record every
  rejection with its evidence.

Invocation.

- `disable-model-invocation` only on skills that nothing else invokes and that write something:
  12 flagged, 15 listed. No skill that runs at night declares `allowed-tools` or `hooks`.
  Descriptions are at most 200 characters, main use first.
- `triage` prints the `specify` command for T2 and T3 and sends bugs to `fix`. Trigger prompts are
  written in plain words.

Night mode.

- A run cuts its own night branch from `night.target`, runs each task in a worktree on a task
  branch from the night head, merges a task into the night branch only through
  `night-branch.mjs merge` (live night branch as base, green `local-gate`, an APPROVE review for the
  head, the head containing the night head), and ends with one pull request into the target:
  ready, or a draft when `night.finalPr` is `draft`, the gate is red or the target merge conflicted.
- New keys `night.branch`, `night.target`, `night.finalPr`, `night.tiers`. `night.merge` and the
  queue's `merge:` line are removed and fail with a migration message.
- The queue refuses a task outside `night.tiers` and a base other than the target; a
  deferred task defers its dependents, and a task whose dependency merged into the night branch
  runs.
- The guard at night allows merges into the night branch only through that command, and refuses
  merges and pushes into the target or a protected branch, a force push or deletion of the night
  branch, `night-lock.mjs release` and writes to the queue, the marker and the night state. An
  internal guard error denies at night. In a day session a push or merge into a live night branch is
  refused. The PreToolUse guards carry `onFailure: "block"`.
- `report` links the final pull request and repeats its table.

New skills.

- `prove` (evidence per criterion, run by `build` for T2 and T3; when no dev server runs it starts
  the one the new optional key `commands.dev` names), `audit`, `init`, `grill`,
  `research`, `decide`, `design`, `launch`, `handoff`, `learn`, and `delegate` with
  `delegate.mjs`, which replaces `codex-review.mjs` and fails when the other CLI changed a file.
- Stack skills `nextjs`, `payload`, `rust` and `tauri`, loaded on matching files and named by
  `build`, `fix` and `specify`.
- Presets `nextjs-payload`, `rust` and `tauri` for `init`, and the project skill templates
  `deploy`, `release`, `release-stage` and `write-tests` (runner sections `vitest`, `playwright`,
  `node-test`, `cargo`) that `init` fills in.

Fixed from 0.5.

- The `notify-hook` night state write takes the state lock; the attribution check covers
  `gh pr comment`, `gh pr review` and `gh issue comment` bodies; the Codex script runs only as the
  main module; `build` no longer has a doubled step number; the stage prefix of the linked-worktree
  exemption comes from `branches.work`; stop messages point to `/superflow:init`.
- In a night task worktree the guard no longer reads a wildcard that bash's `printf` or `echo`
  prints into a file as a name of `.agent-scope` (`printf '*' > <file>` was refused), and a
  script of the plugin, run by its path, may carry that name as text: a deferral whose reason quoted
  the refusal was refused in turn, and the session stopped without deferring the task or finishing
  the run.
- The guard lets a finished agent worktree go when its root `.claude/state/` holds only the gate's
  result records (`gate/<sha>.json`), so a night run removes its task worktrees again instead of
  leaving each one. `night`, `review`, `build`, `tweak` and `prove` write a PR body or comment with
  the Write tool, at an absolute path in the system temp folder, before the `gh` command that reads
  it, and `night` writes commands with literal paths and SHAs: at night the guard refuses a body
  file it cannot read yet and a merge whose branch it cannot resolve, which deferred every task of
  the night integration run. A link on that `.claude/state/` or on a folder above a gate record
  still asks. `night` loads the routed skill, and every skill that one or `night` sends it to, with
  the Skill tool: in one integration run it did a T1 and a T2 task itself, without `build`, the
  implementer or `prove`.
- `README.md`, `WORKFLOW.md` (from idea to release, with a diagram of every skill) and `guide`
  describe the whole set, and a docs test checks their names, keys, defaults and commands against
  the code.

Known issue, to be fixed in 1.0.x.

- With the session working inside a linked worktree (after a `cd` into a task worktree), the guard
  resolves `worktree.root` against that worktree instead of the main checkout, so every
  `git worktree remove` asks, and a night run leaves the worktrees of its merged tasks. Remove them
  with `git worktree remove <path>` from a terminal or a new session started in the main checkout.

## 0.5.0

Parallel gate steps.

- `gate.maxParallel` (default `1`): the most gate steps running at the same time. `--max-parallel <n>`
  overrides it for one run.
- `"parallel": true` on a gate step, also in a subproject `gate`: the step may run next to the
  neighbouring parallel steps. A step without it is a barrier that runs alone, after everything
  before it and before everything after it, so `install` then `build:packages` then a parallel block
  stays expressible. Skipped steps never split a block.
- `"locks": [...]` on a gate step: steps that share a lock never overlap and start in config order,
  for steps that compete for memory or an output directory, or that need another step's output.
- Fail-fast in parallel blocks: after the first failure nothing new starts and the running steps are
  stopped with their whole process tree (`taskkill /T /F` on Windows, the step's process group on
  macOS and Linux). They are reported as `STOP ... (another step failed)`, not as failures.
- Ctrl+C or `SIGTERM` during a parallel run passes the signal on to the steps, kills what still runs
  after 5 seconds and only then exits and releases the gate lock.
- Output stays buffered per step. With parallel steps the gate also prints a summary in config order
  and the wall-clock time; `--dry-run` shows the parallel blocks and locks.
- A config without the new keys runs exactly as before: in order, with the same output and status.
- The gate lock's exit handler is removed again on release.

## 0.4.1

- Guard: `npx`, `bunx`, `npm exec` and `bun x` no longer ask when the package is a bare name already
  installed in a `node_modules` on the way up from the working directory (for example
  `bunx vitest run`). A version (`vitest@3`), a path, `-p`/`--package` or `pnpx` still ask.

## 0.4.0

Night mode: a planned, time-boxed, unattended run that asks nothing and defers what gets stuck.

- `/dev-kit:plan-night`: triages each request, queues a T2 or T3 item only with an accepted spec
  without open decisions, asks every remaining question in one round, writes the queue file
  (`paths.queue`), validates it and offers to arm the run or create a trigger. Refuses while a run is
  busy. Writes no code.
- `/dev-kit:night-run [--until <time> | --for <hours>] [--start <time>] [--resumable]`: arms the run,
  claims it, checks usage before each task, builds each task through `quick-fix` or `build-task` in
  its own worktree, defers instead of asking, leaves T3 and risk-path PRs open as waiting for merge
  and merges only where `night.merge` allows. A `--resumable` run pauses at the 5-hour window and a
  separate hourly bare `/dev-kit:night-run` continues it.
- `/dev-kit:run-report [--digest]`: writes the run report (merged, waiting for merge, other open PRs,
  deferred and interrupted with the action to take, not started, usage, next steps), sends one quiet
  push with counts only and releases the run. `--digest` writes a morning digest of the runs since the
  previous digest.
- New optional config key `night`: `merge` (`none` or `lowRisk`, default `none`), `rules` (path of the
  project's night rules doc) and `maxRunHours` (default 12). The existing `limits.nightWindowPauseAt` applies
  to the 5-hour window.
- `scripts/queue.mjs`: `validate`, `next`, `route`, `set`, `usage`, `heartbeat`, `busy`, `warn`, `run`
  and `summary`. Claims the run per session, recovers stale runs, hashes the queue plan and keeps run
  state in `night-state.json` next to the queue file.
- `scripts/night-lock.mjs`: `acquire`, `claim`, `status`, `keepawake` and `release` for the run marker
  and the sleep lock.
- Notify hook: a `rate_limit` stop failure in a night session marks the running task interrupted and
  sends a `high` push.
- Guard: for sessions registered in the night marker every `ask` becomes a `deny` with a `Night mode:`
  reason. The queue file and the marker are protected from writes in night sessions, including
  long-path, device and UNC path forms, symlinks and short names.
- Guard: `git commit` in a linked worktree on an unprotected work branch of another repository no longer
  asks.
- No evals for the night skills: they set `disable-model-invocation`, so the eval harness cannot start them. Their behaviour is covered by the script tests and the trial runs.

## 0.3.0

Spec template.

- `templates/spec.md`: the structure of a T2 or T3 spec (Status line, Goal, Acceptance criteria with
  what stays as today, Data model, Tasks with a Parallelism line, Decisions with a source per
  `Decided` row, Risks with a `Caught by:` check). The `planner` agent follows it instead of an
  inline outline, and `plan-feature` checks the result against it.

## 0.2.0

Four new skills, one new script and two guard fixes that remove needless prompts.

- `/dev-kit:plan-feature`: triages a T2 or T3 request, runs the planner, asks every `Needs decision`
  row in one round and stops for acceptance. Writes only the spec.
- `/dev-kit:fix-bug`: reproduce, root cause, failing regression test first, minimal fix, then the
  `build-task` steps. Two failed attempts escalate to `models.implementerEscalation`.
- `/dev-kit:update-deps`: inventory by `scripts/deps.mjs`, one `dep-researcher` per family in
  parallel, one dated report. Installs nothing. New optional config key `deps.families`.
- `/dev-kit:workflow-help`: read-only state summary and one proposed next skill.
- Guard: git commands in a sibling worktree of the same repository (`git -C <worktree>`, `cd <worktree> && ...`)
  no longer ask for confirmation. The worktree shares the git dir, so its branch is checked as usual.
- Guard: a message file written by the same command (`cat > body.md <<EOF ... EOF` then `gh pr create
  --body-file body.md` or `git commit -F`) is checked from the heredoc text instead of asking.
- `WORKFLOW.md` moved into `plugins/dev-kit/` so skills can read it.

## 0.1.1

Fewer interruptions where the agent can fix the problem itself, plus fixes from real use.

- Guard: a recursive `grep` (`-r`, `-R`, `--recursive`, `--dereference-recursive`) or an `rg` that reads
  hidden or ignored files (`--hidden`, any `-u` or `-.` including combined flags such as `-uug`,
  `--no-ignore*`) over a directory holding a secret file is denied with an instruction: use
  `git grep <pattern>` or plain `rg <pattern>`, or narrow the path. Exclusion flags are not trusted.
- Guard: dumping the environment (`printenv`, `env`, `export -p`, `set`, `Get-ChildItem env:`) or
  printing a secret-looking variable is denied with an instruction instead of asking.
- Guard: `git worktree remove` and `rm -rf` of a finished agent worktree no longer ask: real path
  strictly under `worktree.root`, listed by `git worktree list`, not the main or current checkout
  nor an ancestor, with a `.agent-scope` file and a clean `git status --porcelain --ignored` (ignored
  entries only in `guard.removableDirs` folders or as root-level `.env*` files, never directories). Anything else still asks.
- Guard: `git worktree move` is denied (it breaks symlinked `node_modules` and slot bindings).
- Guard: `gh pr merge --delete-branch` is denied; merge without it and delete the remote branch with
  `git push <remote> --delete <branch>`. Skills `build-task`, `quick-fix` and `review-changes` follow.
- Guard: `--match-head-commit` accepts a unique prefix (at least 7 hex characters) of the PR head.
- Guard: shell variables in `gh pr merge` are refused with a plain explanation.
- Stop check: files with unresolved merge conflicts are left out of the checked list; all other
  changed files are still checked.
- Gate: step option `alwaysFromTier` (runs when `when` matches or the tier is high enough, also for
  subproject steps); a hint to
  gitignore `.claude/worktrees/` when `--post-status` refuses because of agent worktrees.
- Agents `implementer` and `quick-fixer`: scratch files in their own temp directory, never run
  foreign scripts, never move a worktree.

Known gaps: the guard inspects command text and cannot see every reader. Not covered:
`find ... | xargs grep` and `find -exec grep`, PowerShell `Get-ChildItem -Recurse | Select-String`,
`grep -d recurse` and abbreviated long options, `rg --unrestricted`, positive `-g`/`--glob` rules,
secrets in directories the scan skips or beyond its limits, and secret files that are neither hidden
nor git-ignored. The primary control is the Claude Code permission deny rules for reading secret files.
The plugin README keeps the current list of known limitations.

## 0.1.0

First release.
