// S9 (docs/04): arquivos `.env` versionados. Pura: recebe a lista do `git ls-files`.

const ENV_FILE = /^\.env(?:\..+)?(?![\s\S])/;
const ENV_EXAMPLE = /^\.env\.(?:example|sample|template)(?![\s\S])/i;

/** Arquivos `.env` e `.env.*` versionados, exceto os de exemplo. Caminhos relativos à raiz. */
export function trackedEnvFiles(tracked: readonly string[]): string[] {
  return tracked.filter((p) => {
    const base = p.split('/').pop() ?? '';
    return ENV_FILE.test(base) && !ENV_EXAMPLE.test(base);
  }).sort();
}
