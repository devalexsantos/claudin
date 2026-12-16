// Requested tool → activity, terminal commands and kind of sensitive file (docs/04, section 6.1).
// Reads the tool input and discards it: returns only the classification.
import type { Activity, ShellCommand, SensitiveFileKind } from '../model/types';
import { BROWSER_MCP_HINTS, DOC_EXTENSIONS, EDIT_TOOLS, FILE_TOOLS, SHELL_TOOLS, TOOL_ACTIVITY, extensionOf } from './tables';
import { classifyShellLine, lineActivity } from './shell';
import { sensitiveFileKind } from './sensitive-files';

export interface ToolClass {
  activity: Activity;
  shell: ShellCommand[] | null;
  sensitiveFile: SensitiveFileKind | null;
  /** Name that is in no table: goes to diagnostics.unknownTools. */
  isUnknown: boolean;
}

type Obj = Record<string, unknown>;
const str = (o: Obj | null, k: string): string | null => (o && typeof o[k] === 'string' ? (o[k] as string) : null);

function filePathOf(input: Obj | null): string | null {
  return str(input, 'file_path') ?? str(input, 'notebook_path') ?? str(input, 'path');
}

export function classifyTool(name: string, input: unknown): ToolClass {
  const inp = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Obj) : null;
  if (SHELL_TOOLS.has(name)) {
    const line = str(inp, 'command');
    const shell = line ? classifyShellLine(line) : [];
    return { activity: lineActivity(shell), shell, sensitiveFile: null, isUnknown: false };
  }
  if (FILE_TOOLS.has(name)) {
    const path = filePathOf(inp);
    const glob = str(inp, 'glob') ?? str(inp, 'pattern');
    const target = path ?? (name === 'Glob' ? glob : null);
    const isDoc = target !== null && DOC_EXTENSIONS.has(extensionOf(target.replace(/[*?]+$/, '')));
    const sensitiveFile = EDIT_TOOLS.has(name) && path ? sensitiveFileKind(path) : null;
    return { activity: isDoc ? 'docs' : 'code', shell: null, sensitiveFile, isUnknown: false };
  }
  const fixed = TOOL_ACTIVITY[name];
  if (fixed) return { activity: fixed, shell: null, sensitiveFile: null, isUnknown: false };
  if (name.startsWith('mcp__')) {
    const server = (name.split('__')[1] ?? '').toLowerCase();
    return { activity: BROWSER_MCP_HINTS.some((h) => server.includes(h)) ? 'browser' : 'mcp', shell: null, sensitiveFile: null, isUnknown: false };
  }
  return { activity: 'other', shell: null, sensitiveFile: null, isUnknown: true };
}

/** Unknown tool name that may go to diagnostics: identifier shape only; not an extension server. */
export function diagnosticToolName(name: string): string {
  return /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name) ? name : '(nome fora do padrão)';
}
