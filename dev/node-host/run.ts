// Roda o núcleo pelo substituto em Node. Usado por main.ts, pelo aceite e pelos testes com arquivos de verdade.
import type { FakeModel } from './fake-model';
import { generateFull } from '../../plugins/claudin/src/app/generate';
import type { DevOptions, GenerateResult } from '../../plugins/claudin/src/app/generate';
import { createHost } from './shim';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { STUB_TEST_KEY } from '../../plugins/claudin/src/license/providers/stub';

/** license.json ativado com o fornecedor de teste, para os testes e o aceite rodarem com a trava da licença (Marco 11). */
export function stubLicenseJson(at = '2026-12-01T00:00:00.000Z'): string {
  return JSON.stringify({ schemaVersion: 1, provider: 'stub', key: STUB_TEST_KEY, instanceId: '00000000-0000-4000-8000-000000000000', activationId: 'teste-ativacao-1', activatedAt: at, lastValidatedAt: at, lastAnswer: 'valid' });
}

export interface NodeRunOptions extends DevOptions {
  /** Pasta que faz o papel da casa do usuário (tem .claude/ dentro). */
  home: string;
  /** Pasta de dados do ClaudIn. Padrão: <home>/.claudin. */
  dataDir?: string;
  args?: string;
  quiet?: boolean;
  /** Pasta da sessão, para o escopo por projeto. */
  cwd?: string;
  /** Limites do plano devolvidos pelo Claude Code (Marco 6). */
  rateLimits?: { kind: string; percentUsed: number; resetsAt?: string }[];
  /** Configuração da organização (Marco 6). */
  policy?: unknown;
  /** Modelo de mentira (Marco 8). */
  model?: FakeModel;
  /** license.json: padrão, ativado com o fornecedor de teste (se ainda não houver um); null, sem licença. */
  license?: string | null;
}

export async function runNode(o: NodeRunOptions): Promise<GenerateResult & { writes: string[] }> {
  const dataDir = o.dataDir ?? `${o.home.replace(/\/+$/, '')}/.claudin`;
  const licenseFile = `${dataDir}/license.json`;
  if (o.license !== null && (o.license !== undefined || !existsSync(licenseFile))) {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(licenseFile, o.license ?? stubLicenseJson(new Date(o.now ?? Date.now()).toISOString()));
  }
  const host = createHost({
    env: { HOME: o.home, CLAUDIN_HOME: dataDir, CLAUDE_CONFIG_DIR: undefined, OS: undefined },
    writableRoot: dataDir,
    ...(o.now !== undefined ? { now: () => o.now as number } : {}),
    allowOpen: o.open === true,
    ...(o.quiet ? { log: () => undefined } : {}),
    ...(o.cwd ? { cwd: o.cwd } : {}),
    ...(o.rateLimits ? { rateLimits: o.rateLimits } : {}),
    ...(o.policy !== undefined ? { policy: o.policy } : {}),
    ...(o.model ? { model: (req: Parameters<FakeModel['complete']>[0]) => (o.model as FakeModel).complete(req) } : {}),
  });
  const { home: _h, dataDir: _d, args, quiet: _q, cwd: _c, rateLimits: _r, policy: _p, model: _m, license: _l, ...dev } = o;
  // O substituto mede tudo por padrão (testes do M1 ao M3 e aceite); para o escopo de projeto, passe args '' e cwd.
  // Idioma: português do Brasil por padrão, como os testes do M1 ao M3 e o aceite; passe `locale` para outro.
  const r = await generateFull(host, { args: args ?? 'global', surface: 'node', isInteractive: false, dev: { runAll: true, open: false, locale: 'pt-BR', ...dev } });
  // A troca de uma vez grava <nome>.tmp e renomeia: a lista mostra só o arquivo final.
  return { ...r, writes: host.writes.filter((p) => !p.endsWith('.tmp')) };
}
