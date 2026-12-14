// Tipo de arquivo sensível pelo caminho (docs/04, seção 6.4). Guarda só o tipo; o caminho é descartado.
import type { SensitiveFileKind } from '../model/types';

export function sensitiveFileKind(path: string): SensitiveFileKind | null {
  const p = path.replace(/\\/g, '/');
  const parts = p.split('/').filter((x) => x.length > 0);
  const name = parts[parts.length - 1] ?? '';
  const dirs = parts.slice(0, -1).map((d) => d.toLowerCase());
  const lower = name.toLowerCase();
  if ((lower === '.env' || lower.startsWith('.env.')) && !['.env.example', '.env.sample', '.env.template'].includes(lower)) return 'env';
  if (/(^|\/)\.claude\/settings(\.local)?\.json$/.test(p) || lower === '.mcp.json') return 'ai-permissions';
  if (/(^|\/)\.claude\/hooks\//.test(p) || /(^|\/)hooks\/hooks\.json$/.test(p) || dirs.includes('.husky')) return 'ai-hooks';
  if (/(^|\/)\.github\/workflows\//.test(p) || ['.gitlab-ci.yml', 'azure-pipelines.yml', 'bitbucket-pipelines.yml'].includes(lower)) return 'ci-pipeline';
  if (dirs.includes('migrations') || lower === 'schema.prisma') return 'database-migration';
  if (lower === 'dockerfile' || /^docker-compose.*\.ya?ml$/.test(lower) || /^compose\.ya?ml$/.test(lower) || ['vercel.json', 'netlify.toml', 'fly.toml', 'wrangler.toml', 'railway.json'].includes(lower)) return 'deploy-script';
  if (dirs.some((d) => /deploy|publish|publicar|release/.test(d))) return 'deploy-script';
  return null;
}
