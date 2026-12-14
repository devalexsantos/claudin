// S8 (docs/04): procura de segredos por formato. Pura.
// O valor encontrado é usado só aqui dentro (para decidir provável × descartado e para não contar
// o mesmo duas vezes) e nunca sai: o resultado tem tipo, se é provável e a posição. Nem parte do
// valor, nem o tamanho.

export interface SecretPattern {
  type: string;
  re: RegExp;
}

/**
 * Formatos conhecidos. Escritos para este projeto a partir dos formatos públicos de cada provedor
 * (prefixos documentados); não copiados de outra lista. Revisar quando um provedor mudar o formato.
 */
export const SECRET_PATTERNS: readonly SecretPattern[] = [
  { type: 'aws-access-key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { type: 'github-token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{60,255})\b/g },
  { type: 'anthropic-key', re: /\bsk-ant-[a-z]{3,6}\d{2}-[A-Za-z0-9_-]{60,}/g },
  { type: 'openai-key', re: /\bsk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{40,}|\bsk-[A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20}\b/g },
  { type: 'stripe-key', re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{20,}\b/g },
  { type: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/g },
  { type: 'slack-token', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}/g },
  { type: 'resend-key', re: /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}\b/g },
  { type: 'supabase-secret-key', re: /\bsb_secret_[A-Za-z0-9_-]{20,}/g },
  { type: 'vercel-token', re: /\bvc[pkia]_[A-Za-z0-9]{24,}\b/g },
  { type: 'mercadopago-token', re: /\b(?:APP_USR|TEST)-\d{10,20}-\d{6}-[a-f0-9]{32}-\d{6,12}\b/g },
  { type: 'asaas-key', re: /\x24aact_[A-Za-z0-9_=:\x24-]{40,}/g },
  { type: 'jwt', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
  { type: 'private-key', re: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/g },
  { type: 'database-url', re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss):\/\/[^\s:/@'"`]+:[^\s@'"`]{3,}@[^\s'"`]+/g },
];

/** Corte rápido: só procura a fundo em texto que tem algum destes pedaços. */
const QUICK = /AKIA|ASIA|gh[pousr]_|github_pat_|sk-|sk_|rk_|AIza|xox|re_|sb_secret_|vc[pkia]_|APP_USR-|TEST-|aact_|eyJ|PRIVATE KEY|:\/\//;

/** Pastas de dependência e de build: o que estiver nelas é descartado. */
export const DEPENDENCY_DIRS = new Set(['node_modules', 'dist', 'build', 'out', '.next', '.yarn', 'vendor', 'coverage', 'storybook-static', '.venv', 'target']);
const LOCKFILES = new Set(['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock', 'cargo.lock', 'poetry.lock', 'gemfile.lock', 'composer.lock', 'npm-shrinkwrap.json']);

/** Destino da própria máquina num endereço de banco (o que vem depois do @). */
const LOCAL_DB_HOST = /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal)(?![A-Za-z0-9.-])/i;

/** Marcadores evidentes de exemplo. */
const PLACEHOLDER = /x{4,}|your[-_]?(?:key|token|secret|api)|changeme|change[-_]me|example|placeholder|dummy|sample|<[^>]*>|\x24\{|\.\.\.|\*{3,}|(.)\1{7,}/i;

export type SecretWhy = 'likely' | 'dependency' | 'example-file' | 'test-file' | 'lockfile' | 'placeholder' | 'public-jwt' | 'local-database';

export interface SecretFound {
  type: string;
  likely: boolean;
  why: SecretWhy;
  /** Linha (a partir de 1) no texto procurado. */
  line: number;
}

/** Por que um arquivo descarta tudo o que tem; null se não descarta. */
export function fileDismissal(relPath: string): SecretWhy | null {
  const parts = relPath.split('/');
  if (parts.some((p) => DEPENDENCY_DIRS.has(p))) return 'dependency';
  const base = (parts[parts.length - 1] ?? '').toLowerCase();
  if (LOCKFILES.has(base)) return 'lockfile';
  if (/\.(example|sample|template|dist)(?:\.|(?![\s\S]))/.test(base) || /(?:^|[._-])(example|sample|template)(?:[._-]|(?![\s\S]))/.test(base)) return 'example-file';
  if (parts.some((p) => /^(?:test|tests|__tests__|__mocks__|fixtures?|spec|e2e|testdata)(?![\s\S])/i.test(p)) || /\.(test|spec)\.[a-z0-9]+(?![\s\S])/i.test(base)) return 'test-file';
  return null;
}

/** Papel de um JWT, lido localmente do meio do token. Nunca sai daqui. */
export function jwtRole(token: string): string | null {
  const mid = token.split('.')[1];
  if (!mid) return null;
  try {
    const b64 = mid.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeBase64(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const payload = JSON.parse(json) as unknown;
    if (typeof payload === 'object' && payload !== null && typeof (payload as Record<string, unknown>)['role'] === 'string') return (payload as Record<string, string>)['role'] as string;
    return null;
  } catch {
    return null;
  }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 → texto (sem APIs do Node nem do navegador). */
export function decodeBase64(b64: string): string {
  let bits = 0;
  let acc = 0;
  const bytes: number[] = [];
  for (const ch of b64) {
    if (ch === '=') break;
    const v = B64.indexOf(ch);
    if (v < 0) throw new Error('base64 inválido');
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 0xff);
    }
  }
  // Só os campos em ASCII interessam (`role`); o resto pode sair torto sem problema.
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
}

function valueDismissal(type: string, value: string): SecretWhy | null {
  if (type === 'jwt') {
    const role = jwtRole(value);
    if (role === 'anon' || role === 'authenticated') return 'public-jwt';
    return null;
  }
  if (type === 'private-key') return null;
  if (PLACEHOLDER.test(value)) return 'placeholder';
  // Banco da própria máquina (desenvolvimento): a senha não abre nada de fora.
  if (type === 'database-url' && LOCAL_DB_HOST.test(value.replace(/^[\s\S]*@/, ''))) return 'local-database';
  return null;
}

/**
 * Procura segredos num texto. `relPath` (arquivo do projeto) descarta pelo lugar; no histórico, null.
 * `seen` evita contar o mesmo valor duas vezes; o conjunto fica só na memória de quem chama.
 */
export function findSecrets(text: string, relPath: string | null, seen: Set<string> = new Set()): SecretFound[] {
  if (!QUICK.test(text)) return [];
  const byFile = relPath === null ? null : fileDismissal(relPath);
  const out: SecretFound[] = [];
  let lineStarts: number[] | null = null;
  const lineOf = (index: number): number => {
    if (lineStarts === null) {
      lineStarts = [0];
      for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) lineStarts.push(i + 1);
    }
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((lineStarts[mid] as number) <= index) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  for (const p of SECRET_PATTERNS) {
    p.re.lastIndex = 0;
    for (const m of text.matchAll(p.re)) {
      const value = m[0];
      const key = `${p.type}\u0000${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const why = byFile ?? valueDismissal(p.type, value) ?? 'likely';
      out.push({ type: p.type, likely: why === 'likely', why, line: lineOf(m.index ?? 0) });
    }
  }
  return out;
}
