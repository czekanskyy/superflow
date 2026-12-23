# Browser checks

Read this when `prove` reaches a criterion only the browser can show (step 2, item 3).

## What to check, in order

For a web criterion check the four failure modes in this order and stop at the first that fails:

1. It compiles.
2. It runs without errors (terminal and console).
3. It behaves as intended.
4. React-level behaviour.

The first two come from the cheap tier: a dev server started from this checkout (for Next.js,
`.next/dev/lock` inside it), its compile issues and its terminal errors.

## The server

No server from this checkout: start `commands.dev` from it when that is set (in the background; step 6
of `prove` stops it). Without `commands.dev`, or with its port taken by another server, the browser
rows are manual-untested.

## The driver

- Next.js 16.3 or later on Turbopack with `agent-browser` installed: next-dev-loop (the built-in
  `/_next/mcp` endpoint plus agent-browser);
- otherwise `playwright-cli`, when installed;
- otherwise the row is manual-untested.

A Tauri webview: only Windows WebView2 offers a debugging port; on macOS and Linux the rendered check
is manual-untested.
