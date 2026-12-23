#!/usr/bin/env node
// A stand-in for a program on PATH (`codex`, `claude`), started by the shims of fakeBin() in helpers.mjs
// with its name as the first argument. It logs the call to FAKE_BIN_LOG (one JSON line: name, args, cwd, pid)
// and does what FAKE_BIN_PLAN says: a JSON object from "<name> <args>" to
//   { out, err, code, sleep, write }
// text for stdout and stderr, the exit code (0), milliseconds to wait first, a file to write.
// A call the plan does not name exits 9.
import fs from 'node:fs';

const [name, ...args] = process.argv.slice(2);
if (process.env.FAKE_BIN_LOG) fs.appendFileSync(process.env.FAKE_BIN_LOG, `${JSON.stringify({ name, args, cwd: process.cwd(), pid: process.pid })}\n`);
const step = JSON.parse(process.env.FAKE_BIN_PLAN || '{}')[[name, ...args].join(' ')];
if (!step) process.exit(9);
if (step.write) fs.writeFileSync(step.write, 'written by the fake program\n');
if (step.sleep) await new Promise((done) => setTimeout(done, step.sleep));
if (step.err) fs.writeSync(2, step.err);
if (step.out) fs.writeSync(1, step.out);
process.exitCode = step.code ?? 0;
