// Stands in for the npm registry: loaded with `node --import`, it replaces fetch, so no test reaches the
// network. FAKE_REGISTRY is a JSON object from a package to its dist-tags, to a number (an HTTP status),
// or to "offline", "hang" or "text" (an answer that is no JSON). FAKE_REGISTRY_LOG gets one JSON line per
// request: the URL and what was sent with it.
import fs from 'node:fs';

const answers = JSON.parse(process.env.FAKE_REGISTRY || '{}');
globalThis.fetch = async (url, init = {}) => {
  const { signal, ...sent } = init;
  if (process.env.FAKE_REGISTRY_LOG) fs.appendFileSync(process.env.FAKE_REGISTRY_LOG, `${JSON.stringify({ url: String(url), sent })}\n`);
  const name = /^https:\/\/registry\.npmjs\.org\/-\/package\/(.+)\/dist-tags$/.exec(String(url))?.[1];
  const answer = answers[name];
  if (answer === undefined || answer === 'offline') throw new TypeError('fetch failed');
  if (answer === 'hang') {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 30_000);
      signal?.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)));
    });
  }
  if (answer === 'text') return new Response('<html>down for maintenance</html>');
  if (typeof answer === 'number') return new Response('{}', { status: answer });
  return new Response(JSON.stringify(answer));
};
