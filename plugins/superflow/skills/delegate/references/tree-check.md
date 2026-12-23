# What delegate.mjs checks

Read this when a `delegate` call fails over a file you did not expect, or when the user asks how far the
check goes. `delegate.mjs` takes the same reading before and after the other CLI runs. A CLI that
changed something in it makes the call fail, and its opinion is thrown away.

## What it reads

First every git file that can hold a command, read from disk before any git runs:

- the repository's config, config.worktree, hooks and `info/attributes`;
- those of each submodule's git folder, under `.git/modules` or, run in a linked worktree, under that
  worktree's own git folder;
- the links and config.worktree of every worktree;
- the files a config includes, and every other config file git reads, global ones too.

Then the working tree, from git's lists alone (the index, untracked and ignored files), so no git
filter runs:

- each listed file, read from disk with its permission bits;
- each file inside an untracked repository or a submodule too, with a nested repository's `.git` file,
  and the config, includes, hooks and `info/attributes` of its git folder and its submodules' git
  folders, wherever they lie, inside an ignored folder or a tracked folder too;
- each file inside an ignored folder by its size, modification time and file id;
- a link, recorded as a link.

git is found on `PATH` once, before the CLI runs, and runs with fsmonitor, hooks and replace refs off.

Every tracked file and every file of a submodule or an untracked repository is read twice, and every
file of an ignored folder such as `node_modules/` is listed twice, which adds seconds in a large
repository.

## What it does not see

- A write inside an ignored folder that keeps the file's size, time and id.
- A nested repository's refs, index, objects, logs and other `info/` files.
- The files and submodules of another checkout of this repository inside it (such as
  `.claude/worktrees/`, whose `.git` file is watched).
- The submodule git folders of any other checkout (under `.git/worktrees/<id>/modules`).
- A linked worktree added or removed anywhere in the tree during the call, a removal that fails on a
  locked file too, and what is in it. Another session's look the same; `delegate.mjs` names one in the
  tree in a note on stderr.
- The worktree records of a submodule's or a nested repository's git folder.
- A git folder put below another worktree whose `.git` file the CLI deleted.
- What the CLI put in a folder whose listing it then denied to git. A folder git can list but the
  script's own walk cannot does count as a change, and so does a git folder that cannot be listed.
- What is deleted from a folder a stale worktree record names (its worktree deleted without a prune and
  the folder made again) when that folder or its record goes during the call (a `git worktree prune`
  drops such a record).
- A branch's remote or push remote set to a local path or a remote helper (a push there runs its hooks
  or the helper).
- Refs other than `HEAD` and its branch.
- Other files under `.git`.
- Files outside the repository other than git's config files.

## What it blames on the CLI although something else did it

- A file another process writes meanwhile.
- A change to a watched config file beyond branch settings, to the hooks or to `info/attributes`, by git
  elsewhere in the repository or by another tool (`git config --global`, a Git update).
- Another session's `git worktree move`, `sparse-checkout set` or `config --worktree` in its own
  checkout.
- A worktree removal under way through the whole call.
- The clean-up of what a worktree removal that failed before the call left (git drops the record even
  then).
- Run in a linked worktree: a change to the main checkout's submodule git folders under `.git/modules`.
- The `extensions.relativeWorktrees` key git adds to the config with the first worktree made under
  `worktree.useRelativePaths`. A worktree git adds or removes is not blamed on the CLI.
