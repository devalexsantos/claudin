// Tabelas de classificação (docs/04, seção 6). Cada linha tem teste em dev/test/unit/classify/.
import type { Activity } from '../model/types';

/** Ordem de prioridade das atividades: a primeira que casar vence (docs/04, G7). */
export const ACTIVITY_ORDER: readonly Activity[] = [
  'publish', 'remote', 'web', 'test-build', 'wait', 'browser', 'docs', 'code', 'agent', 'mcp', 'script', 'conversation', 'other',
];

export function activityRank(a: Activity): number {
  const i = ACTIVITY_ORDER.indexOf(a);
  return i < 0 ? ACTIVITY_ORDER.length : i;
}

/** Ferramentas de arquivo: atividade depende da extensão. */
export const FILE_TOOLS = new Set(['Read', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'Grep', 'Glob', 'LSP', 'NotebookRead']);

/** Ferramentas que editam arquivo (docs/03, seção 1.4, regra 11). */
export const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit']);

export const SHELL_TOOLS = new Set(['Bash', 'bash', 'PowerShell']);

/** Nome fixo → atividade. As que vieram da sondagem de 14/12/2026 estão marcadas. */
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
  SubagentHandback: 'agent', // sondagem
  ListAgents: 'agent', // sondagem
  EnterWorktree: 'agent',
  ExitWorktree: 'agent',
  BashOutput: 'wait',
  TaskOutput: 'wait',
  KillShell: 'wait',
  Monitor: 'wait',
  TaskStop: 'wait', // sondagem: encerra tarefa em segundo plano, como KillShell
  Artifact: 'docs', // sondagem: cria ou atualiza uma página de documento
};

export const DOC_EXTENSIONS = new Set(['.md', '.mdx', '.txt', '.rst', '.pdf', '.docx', '.rtf']);

export const BROWSER_MCP_HINTS = ['playwright', 'chrome', 'puppeteer', 'browser', 'devtools'];

export function extensionOf(path: string): string {
  const base = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
}
