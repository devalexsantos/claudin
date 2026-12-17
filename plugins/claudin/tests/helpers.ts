// Fake disk for the mod tests: serves the embedded history under /casa.
import type { On } from 'claude-code';
import { FIXTURE_MTIME } from './fixtures/single';

export const HOME = '/casa';

export interface FakeDisk {
  writes: Map<string, string>;
  reads: string[];
  calls: string[];
  removed: string[];
  /** Every text a file had, in order (atomic writes count when renamed into place). */
  history: [string, string][];
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/** Settings with the language already chosen (Portuguese), for the tests that are not about the first-run setup. */
export const PT_SETTINGS = JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: true, defaultScope: 'project', defaultPeriod: '7d' });

/**
 * files: path relative to home → content. sizeOverride: reported size different from the real one.
 * settings: content of ~/.claudin/settings.json; default, Portuguese already chosen; null, no file.
 */
export function fakeDisk(on: On, files: Record<string, string>, opts: { sizeOverride?: Record<string, number>; denyRead?: boolean; settings?: string | null; denyWrite?: RegExp } = {}): FakeDisk {
  const disk: FakeDisk = { writes: new Map(), reads: [], calls: [], removed: [], history: [] };
  const abs = new Map<string, string>();
  for (const [rel, text] of Object.entries(files)) abs.set(`${HOME}/${rel}`, text);
  const settings = opts.settings === undefined ? PT_SETTINGS : opts.settings;
  if (settings !== null) abs.set(`${HOME}/.claudin/settings.json`, settings);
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
    disk.history.push([e.path, e.text]);
    return { value: undefined } as never;
  });
  on('fs.rename', ($, e) => {
    const text = disk.writes.get(e.from);
    if (text === undefined) return { deny: 'não existe' } as never;
    disk.writes.delete(e.from);
    disk.writes.set(e.to, text);
    disk.history.push([e.to, text]);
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
