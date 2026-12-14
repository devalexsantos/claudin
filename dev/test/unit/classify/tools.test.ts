import { describe, expect, test } from 'vitest';
import { classifyTool } from '../../../../plugins/claudin/src/classify/activity';
import { sensitiveFileKind } from '../../../../plugins/claudin/src/classify/sensitive-files';
import type { Activity, SensitiveFileKind } from '../../../../plugins/claudin/src/model/types';

describe('ferramenta → atividade (docs/04, seção 6.1)', () => {
  test.each([
    ['Bash', { command: 'git push' }, 'publish'], ['bash', { command: 'npm test' }, 'test-build'], ['PowerShell', { command: 'ls' }, 'code'], ['Bash', {}, 'code'],
    ['Read', { file_path: '/p/a.ts' }, 'code'], ['Read', { file_path: '/p/README.md' }, 'docs'], ['Edit', { file_path: '/p/a.MDX' }, 'docs'], ['Write', { file_path: '/p/a.txt' }, 'docs'],
    ['MultiEdit', { file_path: '/p/a.py' }, 'code'], ['NotebookEdit', { notebook_path: '/p/a.ipynb' }, 'code'], ['Grep', { pattern: 'x' }, 'code'], ['Glob', { pattern: '**/*.md' }, 'docs'],
    ['LSP', {}, 'code'], ['Read', { file_path: '/p/a.pdf' }, 'docs'], ['Read', { file_path: '/p/a.docx' }, 'docs'], ['Read', { file_path: '/p/a.rst' }, 'docs'], ['Read', { file_path: '/p/a.rtf' }, 'docs'],
    ['WebFetch', {}, 'web'], ['WebSearch', {}, 'web'],
    ['Agent', {}, 'agent'], ['Task', {}, 'agent'], ['Skill', {}, 'agent'], ['ToolSearch', {}, 'agent'], ['TodoWrite', {}, 'agent'], ['TaskCreate', {}, 'agent'], ['TaskUpdate', {}, 'agent'],
    ['TaskList', {}, 'agent'], ['TaskGet', {}, 'agent'], ['AskUserQuestion', {}, 'agent'], ['EnterPlanMode', {}, 'agent'], ['ExitPlanMode', {}, 'agent'], ['SendMessage', {}, 'agent'],
    ['SubagentHandback', {}, 'agent'], ['ListAgents', {}, 'agent'],
    ['BashOutput', {}, 'wait'], ['TaskOutput', {}, 'wait'], ['KillShell', {}, 'wait'], ['Monitor', {}, 'wait'], ['TaskStop', {}, 'wait'],
    ['Artifact', {}, 'docs'],
    ['mcp__playwright__browser_click', {}, 'browser'], ['mcp__claude-in-chrome__navigate', {}, 'browser'], ['mcp__puppeteer__x', {}, 'browser'], ['mcp__my-browser__x', {}, 'browser'],
    ['mcp__chrome-devtools__x', {}, 'browser'], ['mcp__context7__query-docs', {}, 'mcp'], ['mcp__claude_ai_Gmail__x', {}, 'mcp'],
    ['FerramentaNova', {}, 'other'],
  ] as [string, unknown, Activity][])('%s → %s', (name, input, want) => {
    expect(classifyTool(name, input).activity).toBe(want);
  });

  test('desconhecida é marcada para diagnóstico', () => {
    expect(classifyTool('FerramentaNova', {}).isUnknown).toBe(true);
    expect(classifyTool('Read', {}).isUnknown).toBe(false);
  });

  test('arquivo sensível só nas ferramentas de edição', () => {
    expect(classifyTool('Edit', { file_path: '/p/.env' }).sensitiveFile).toBe('env');
    expect(classifyTool('Read', { file_path: '/p/.env' }).sensitiveFile).toBeNull();
  });
});

describe('arquivos sensíveis (docs/04, seção 6.4)', () => {
  test.each([
    ['/p/.env', 'env'], ['/p/.env.local', 'env'], ['/p/.env.production', 'env'], ['/p/.env.example', null], ['/p/.env.sample', null], ['/p/.env.template', null],
    ['/p/.claude/settings.json', 'ai-permissions'], ['/p/.claude/settings.local.json', 'ai-permissions'], ['/p/.mcp.json', 'ai-permissions'],
    ['/p/.claude/hooks/pre.sh', 'ai-hooks'], ['/p/plugin/hooks/hooks.json', 'ai-hooks'], ['/p/.husky/pre-commit', 'ai-hooks'],
    ['/p/.github/workflows/ci.yml', 'ci-pipeline'], ['/p/.gitlab-ci.yml', 'ci-pipeline'], ['/p/azure-pipelines.yml', 'ci-pipeline'], ['/p/bitbucket-pipelines.yml', 'ci-pipeline'],
    ['/p/Dockerfile', 'deploy-script'], ['/p/docker-compose.prod.yml', 'deploy-script'], ['/p/vercel.json', 'deploy-script'], ['/p/netlify.toml', 'deploy-script'],
    ['/p/fly.toml', 'deploy-script'], ['/p/wrangler.toml', 'deploy-script'], ['/p/railway.json', 'deploy-script'], ['/p/scripts/deploy/run.sh', 'deploy-script'],
    ['/p/publicar/x.sh', 'deploy-script'], ['/p/release-tools/a.js', 'deploy-script'],
    ['/p/migrations/001.sql', 'database-migration'], ['/p/supabase/migrations/1.sql', 'database-migration'], ['/p/prisma/migrations/1/m.sql', 'database-migration'], ['/p/prisma/schema.prisma', 'database-migration'],
    ['C:\\p\\.env', 'env'], ['/p/src/app.ts', null],
  ] as [string, SensitiveFileKind | null][])('%s → %s', (path, want) => {
    expect(sensitiveFileKind(path)).toBe(want);
  });
});
