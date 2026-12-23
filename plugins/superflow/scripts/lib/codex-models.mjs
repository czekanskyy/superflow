// Codex has no aliases for its models: `--model sol` fails. A config names a family (sol, astra) and this
// picks the newest model of it from the list Codex itself prints, so no model name is written down here.

/** A name of letters alone is a family; anything else (gpt-6.2-sol) is a model's own name. */
const FAMILY = /^[a-z]+$/i;
const SLUG = /^gpt-(\d+(?:\.\d+)*)-([a-z]+)$/i;

/** True when version a (its numbers, in order) is higher than b: 6.10 is newer than 6.9. */
function newer(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

/**
 * The listed model named gpt-<version>-<family> with the highest version, or null. Neither the order of
 * the list nor its priority field counts.
 */
export function newestOf(family, models) {
  let best = null;
  for (const m of models) {
    if (m?.visibility !== 'list') continue;
    const [slug, version, name] = SLUG.exec(m.slug) ?? [];
    if (name?.toLowerCase() !== family.toLowerCase()) continue;
    const numbers = version.split('.').map(Number);
    if (!best || newer(numbers, best.numbers)) best = { slug, numbers };
  }
  return best?.slug ?? null;
}

/** The models of a list Codex printed, or null when the text is no such list. */
function modelsIn(text) {
  try {
    const { models } = JSON.parse(text);
    return Array.isArray(models) ? models : null;
  } catch {
    return null;
  }
}

/**
 * The model to give Codex for a name of the config: { model, note }. A full name passes unchanged, with no
 * note. A family becomes its newest listed model; `run(args)` runs codex and returns what it printed, null
 * when it failed. Without a list or without that family model is undefined, so Codex takes its default.
 */
export function resolveModel(name, run) {
  if (!FAMILY.test(name)) return { model: name, note: '' };
  let models = modelsIn(run(['debug', 'models']));
  const bundled = !models;
  if (bundled) models = modelsIn(run(['debug', 'models', '--bundled']));
  const model = models && newestOf(name, models);
  if (model) return { model, note: `Codex model ${name} -> ${model}${bundled ? ' (from the bundled list, the current one could not be read)' : ''}` };
  const why = models ? 'no such family in the list of `codex debug models`' : 'the list of `codex debug models` could not be read';
  return { model: undefined, note: `no Codex model for "${name}" (${why}): Codex runs on its default model` };
}
