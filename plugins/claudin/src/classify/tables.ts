// Classification tables (docs/04, section 6). Each row has a test in dev/test/unit/classify/.
import type { Activity } from '../model/types';

/** Priority order of activities: the first one that matches wins (docs/04, G7). */
export const ACTIVITY_ORDER: readonly Activity[] = [
  'publish', 'remote', 'web', 'test-build', 'wait', 'browser', 'docs', 'code', 'agent', 'mcp', 'script', 'conversation', 'other',
];

export function activityRank(a: Activity): number {
  const i = ACTIVITY_ORDER.indexOf(a);
  return i < 0 ? ACTIVITY_ORDER.length : i;
}

/** File tools: the activity depends on the extension. */
export const FILE_TOOLS = new Set(['Read', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'Grep', 'Glob', 'LSP', 'NotebookRead']);

/** Tools that edit a file (docs/03, section 1.4, rule 11). */
export const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit']);

export const SHELL_TOOLS = new Set(['Bash', 'bash', 'PowerShell']);

/** Fixed name → activity. Those that came from the 14/12/2026 probe are marked. */
export const TOOL_ACTIVITY: Readonly<Record<string, Activity>> = {
  WebFetch: 'web',
  WebSearch: 'web',
  Agent: 'agent',
  Task: 'agent',
  Skill: 'agent',
  ToolSearch: 'agent',
  TodoWrite: 'agent',
  TaskCreate: 'agent',
  TaskUpdate: 'agent',
  TaskList: 'agent',
  TaskGet: 'agent',
  AskUserQuestion: 'agent',
  EnterPlanMode: 'agent',
  ExitPlanMode: 'agent',
  SendMessage: 'agent',
  SubagentHandback: 'agent', // probe
  ListAgents: 'agent', // probe
  EnterWorktree: 'agent',
  ExitWorktree: 'agent',
  BashOutput: 'wait',
  TaskOutput: 'wait',
  KillShell: 'wait',
  Monitor: 'wait',
  TaskStop: 'wait', // probe: ends a background task, like KillShell
  Artifact: 'docs', // probe: creates or updates a document page
};

export const DOC_EXTENSIONS = new Set(['.md', '.mdx', '.txt', '.rst', '.pdf', '.docx', '.rtf']);

export const BROWSER_MCP_HINTS = ['playwright', 'chrome', 'puppeteer', 'browser', 'devtools'];

export function extensionOf(path: string): string {
  const base = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
}
