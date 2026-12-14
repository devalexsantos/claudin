import type { EngineInterface } from 'claude-code';
import { listDir } from './dir';

export interface HistoryFile { path: string; size: number; mtimeMs: number; isSubagent: boolean }

/** Arquivos de conversa e de subagente modificados desde `sinceMs`. Só caminho, tamanho e data. */
export async function listHistory($: EngineInterface, projectsDir: string, sinceMs: number): Promise<HistoryFile[]> {
  const out: HistoryFile[] = [];
  const projects = await listDir($, projectsDir);
  for (const p of projects) {
    if (p.kind !== 'dir') continue;
    const pdir = `${projectsDir}/${p.name}`;
    for (const entry of await listDir($, pdir)) {
      const full = `${pdir}/${entry.name}`;
      if (entry.kind === 'file' && entry.name.endsWith('.jsonl') && !entry.name.includes('.orphaned-') && !entry.name.includes('.superseded-')) {
        if (entry.mtimeMs >= sinceMs) out.push({ path: full, size: entry.size, mtimeMs: entry.mtimeMs, isSubagent: false });
      } else if (entry.kind === 'dir') {
        await collectSubagents($, `${full}/subagents`, sinceMs, out);
      }
    }
  }
  out.sort((a, b) => (a.path < b.path ? -1 : 1));
  return out;
}

export async function collectSubagents($: EngineInterface, dir: string, sinceMs: number, out: HistoryFile[]): Promise<void> {
  if (!(await $.fs.exists(dir))) return;
  for (const entry of await listDir($, dir)) {
    const full = `${dir}/${entry.name}`;
    if (entry.kind === 'dir') await collectSubagents($, full, sinceMs, out);
    else if (entry.kind === 'file' && entry.name.endsWith('.jsonl') && entry.mtimeMs >= sinceMs) {
      out.push({ path: full, size: entry.size, mtimeMs: entry.mtimeMs, isSubagent: true });
    }
  }
}
