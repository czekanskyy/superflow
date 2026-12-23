---
name: cli
description: Checks whether the codex and claude command line tools are current and logged in, and gives the command that fixes each problem. Read-only; needs no project.
model: haiku
---

# Command line tools (read-only)

This skill only reads: it never installs, updates or logs in, also when a problem is found. It needs no
`.claude/workflow.json` and works in any folder. Answer in the language the user writes in.

## 1. Run the check

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/cli-check.mjs" --json`. It takes at most 5 seconds. It asks the
npm registry for the newest versions and both CLIs for their version and login.

Never run `claude auth status` or `codex login status` yourself: the first also prints the e-mail
address and the organization of the account, which the script leaves out.

If the script fails, show its message as it is and stop.

## 2. Show the result

One table, a row per CLI, from `clis`:

| CLI | Installed | Newest | Login |
|---|---|---|---|
| codex | `version`, and `outdated` when `versionState` says so | `latest` | `login` |
| claude | the same | `stable` and `latest` | `login`, with the date of `loginExpiresAt` |

- `installed: false`: write "not installed" and leave the other cells empty. That is not a problem:
  without Codex, reviews come from Claude alone.
- claude counts as outdated only below `stable`, codex below `latest`.
- `unknown` is not a problem either (no network, no answer in time, another format): write "unknown".

Then, for each entry of `problems`, its `text` in one line and below it its `command`, exactly as
printed, in a code block of its own, so each copies with one click. Without problems say so in one line.

**Next step:** run the commands above in a terminal of your own (a login opens the browser), then check
again. Without a problem there is none.

```
/superflow:cli
```
