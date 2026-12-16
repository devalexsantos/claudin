// S9 (docs/04): versioned `.env` files. Pure: receives the list from `git ls-files`.

const ENV_FILE = /^\.env(?:\..+)?(?![\s\S])/;
const ENV_EXAMPLE = /^\.env\.(?:example|sample|template)(?![\s\S])/i;

/** Versioned `.env` and `.env.*` files, except the example ones. Paths relative to the root. */
export function trackedEnvFiles(tracked: readonly string[]): string[] {
  return tracked.filter((p) => {
    const base = p.split('/').pop() ?? '';
    return ENV_FILE.test(base) && !ENV_EXAMPLE.test(base);
  }).sort();
}
