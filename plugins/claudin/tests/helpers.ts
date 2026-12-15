// Disco de mentira para os testes do mod: serve o histórico embutido sob /casa.
import type { On } from 'claude-code';
import { FIXTURE_MTIME } from './fixtures/single';

export const HOME = '/casa';

export interface FakeDisk {
  writes: Map<string, string>;
  reads: string[];
  calls: string[];
  removed: string[];
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/** Ajustes com o idioma já escolhido (português), para os testes que não são da configuração inicial. */
export const PT_SETTINGS = JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: true, defaultScope: 'project', defaultPeriod: '7d' });

/** license.json ativado com o fornecedor de teste (Marco 11): os testes que não são da licença rodam com a trava aberta. */
export const STUB_LICENSE = JSON.stringify({ schemaVersion: 1, provider: 'stub', key: 'CLAUDIN-TESTE-0000', instanceId: '00000000-0000-4000-8000-000000000000', activationId: 'teste-ativacao-1', activatedAt: '2026-12-01T00:00:00.000Z', lastValidatedAt: '2026-12-01T00:00:00.000Z', lastAnswer: 'valid' });

/**
 * files: caminho relativo à casa → conteúdo. sizeOverride: tamanho informado diferente do real.
 * settings: conteúdo de ~/.claudin/settings.json; padrão, português já escolhido; null, sem arquivo.
 * license: conteúdo de ~/.claudin/license.json; padrão, ativada com o fornecedor de teste; null, sem licença.
 */
export function fakeDisk(on: On, files: Record<string, string>, opts: { sizeOverride?: Record<string, number>; denyRead?: boolean; settings?: string | null; denyWrite?: RegExp; license?: string | null } = {}): FakeDisk {
  const disk: FakeDisk = { writes: new Map(), reads: [], calls: [], removed: [] };
  const abs = new Map<string, string>();
  for (const [rel, text] of Object.entries(files)) abs.set(`${HOME}/${rel}`, text);
  const settings = opts.settings === undefined ? PT_SETTINGS : opts.settings;
  if (settings !== null) abs.set(`${HOME}/.claudin/settings.json`, settings);
  const license = opts.license === undefined ? STUB_LICENSE : opts.license;
  if (license !== null) abs.set(`${HOME}/.claudin/license.json`, license);
  const isDir = (p: string) => [...abs.keys(), ...disk.writes.keys()].some((k) => k.startsWith(p.replace(/\/$/, '') + '/'));
  const textOf = (p: string) => disk.writes.get(p) ?? abs.get(p);
  const sizeOf = (p: string) => opts.sizeOverride?.[p] ?? enc.encode(textOf(p) ?? '').length;
  on('fs.exists', ($, e) => ({ value: textOf(e.path) !== undefined || isDir(e.path) }) as never);
  on('fs.list', ($, e) => {
    const base = e.path.replace(/\/$/, '') + '/';
    const names = new Map<string, 'file' | 'dir'>();
    for (const k of [...abs.keys(), ...disk.writes.keys()]) {
      if (!k.startsWith(base)) continue;
      const rest = k.slice(base.length);
      const name = rest.split('/')[0] ?? '';
      names.set(name, rest.includes('/') ? 'dir' : 'file');
    }
    return { value: [...names].map(([name, kind]) => ({ name, kind, size: kind === 'file' ? sizeOf(base + name) : 0, mtimeMs: kind === 'file' ? FIXTURE_MTIME : 0, isLink: false })) } as never;
  });
  on('fs.stat', ($, e) => ({ value: { kind: textOf(e.path) !== undefined ? 'file' : 'dir', size: sizeOf(e.path), mtimeMs: FIXTURE_MTIME, isLink: false } }) as never);
  on('fs.read', ($, e) => {
    disk.reads.push(e.path);
    if (opts.denyRead && e.path.includes('/.claude/')) return { deny: 'leitura recusada no teste' } as never;
    const text = textOf(e.path);
    if (text === undefined) return { deny: 'não existe' } as never;
    const bytes = enc.encode(text);
    const from = e.offset ?? 0;
    const to = e.length !== undefined ? from + e.length : bytes.length;
    return { value: dec.decode(bytes.subarray(from, to)) } as never;
  });
  on('fs.write', ($, e) => {
    if (opts.denyWrite?.test(e.path)) return { deny: 'gravação recusada no teste' } as never;
    disk.writes.set(e.path, e.text);
    return { value: undefined } as never;
  });
  on('fs.rename', ($, e) => {
    const text = disk.writes.get(e.from);
    if (text === undefined) return { deny: 'não existe' } as never;
    disk.writes.delete(e.from);
    disk.writes.set(e.to, text);
    return { value: undefined } as never;
  });
  on('fs.remove', ($, e) => {
    disk.removed.push(e.path);
    disk.writes.delete(e.path);
    abs.delete(e.path);
    return { value: undefined } as never;
  });
  on('process.run', ($, e) => {
    disk.calls.push(e.argv.join(' '));
    if (e.argv[0] === 'uname') return { value: { exitCode: 0, stdout: 'Linux\n', stderr: '' } } as never;
    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never;
  });
  return disk;
}
