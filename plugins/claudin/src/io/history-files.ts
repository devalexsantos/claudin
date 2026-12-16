// Conversation files to read (docs/03, section 1.2). Only lists; opens nothing.
import type { Host } from '../host/types';
import { joinPath } from './paths';

export interface HistoryFile {
  path: string;
  size: number;
  mtimeMs: number;
  /** Conversation: name of the main file, or the folder above subagents/. */
  sessionId: string;
  isSubagentFile: boolean;
  /** `subagents/model-calls/*.jsonl.record`: calls made outside the conversation (Q33; D35). */
  isModelCallsFile?: boolean;
}

/** Folders that are never opened: no token count and they hold content. */
const SKIP_DIRS = new Set(['tool-results', 'file-history', 'paste-cache', 'memory']);

function isConversationFile(name: string): boolean {
  return name.endsWith('.jsonl') && !name.includes('.orphaned-') && !name.includes('.superseded-');
}

export async function listHistory($: Host, projectsPath: string): Promise<HistoryFile[]> {
  const out: HistoryFile[] = [];
  if (!(await $.fs.exists(projectsPath))) return out;
  const projects = await $.fs.list(projectsPath);
  for (const proj of projects) {
    if (proj.kind !== 'dir') continue;
    const projPath = joinPath(projectsPath, proj.name);
    const entries = await $.fs.list(projPath);
    for (const e of entries) {
      if (e.kind === 'file' && isConversationFile(e.name)) {
        out.push({ path: joinPath(projPath, e.name), size: e.size, mtimeMs: e.mtimeMs, sessionId: e.name.slice(0, -'.jsonl'.length), isSubagentFile: false });
      } else if (e.kind === 'dir' && !SKIP_DIRS.has(e.name)) {
        const subPath = joinPath(projPath, e.name, 'subagents');
        if (await $.fs.exists(subPath)) await collectSubagents($, subPath, e.name, out, 0);
      }
    }
  }
  out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return out;
}

/** subagents/**\/*.jsonl, up to 4 levels. */
export async function collectSubagents($: Host, dir: string, sessionId: string, out: HistoryFile[], depth: number): Promise<void> {
  if (depth > 4) return;
  const entries = await $.fs.list(dir);
  for (const e of entries) {
    const p = joinPath(dir, e.name);
    if (e.kind === 'file' && isConversationFile(e.name)) {
      out.push({ path: p, size: e.size, mtimeMs: e.mtimeMs, sessionId, isSubagentFile: true });
    } else if (e.kind === 'file' && e.name.endsWith('.jsonl.record') && /(^|\/)model-calls$/.test(dir)) {
      out.push({ path: p, size: e.size, mtimeMs: e.mtimeMs, sessionId, isSubagentFile: true, isModelCallsFile: true });
    } else if (e.kind === 'dir' && !SKIP_DIRS.has(e.name)) {
      await collectSubagents($, p, sessionId, out, depth + 1);
    }
  }
}
