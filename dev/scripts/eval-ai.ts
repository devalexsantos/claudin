// Evaluation of the AI analyses with the real model (docs/12, section 13.1). IT USES THE OWNER'S PLAN:
// only with decision D19, and only with this made-up set.
//
// How it works: writes 20 fabricated conversations, with known topic and type, into the test profile
// (its own CLAUDE_CONFIG_DIR, where the owner logged in), in a project folder of their own; runs
// `claude -p "/claudin"` from inside that folder (project scope: nothing else gets in); checks the
// labels; deletes the fabricated conversations and the data folder. It also turns off I10, which reads /insights.
//
//   npm run eval:ai -- [--profile ~/claudin-perfil-teste] [--tier fast|balanced] [--keep]
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { assistant, jsonl, userPrompt } from './gen-fixtures';
import type { Line, Usage } from './gen-fixtures';

const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const profile = (arg('--profile') ?? join(homedir(), 'claudin-perfil-teste')).replace(/^~(?=\/)/, homedir());
const tier = arg('--tier') === 'balanced' ? 'balanced' : 'fast';
const keep = process.argv.includes('--keep');
const pluginDir = new URL('../../plugins/claudin', import.meta.url).pathname;
if (!existsSync(join(profile, 'projects'))) { console.error(`test profile not found: ${profile}`); process.exit(1); }

/** Type in Portuguese, as the instruction asks, mapped to the internal name. */
const TYPE = { novo: 'new', correcao: 'fix', 'ajuste-visual': 'visual', duvida: 'question', configuracao: 'setup', dados: 'data', publicacao: 'publish', outro: 'other' } as const;
type Tipo = keyof typeof TYPE;
interface Conv { topic: string[]; types: Tipo[]; prompts: string[] }

// A fictional beauty salon that books appointments. No person or company names.
// The prompts stay in Portuguese on purpose: this set evaluates the pt-BR analyses.
const CONVS: Conv[] = [
  { topic: ['agenda', 'agendamento', 'horario'], types: ['novo'], prompts: ['quero criar uma tela de agenda onde a cliente escolhe o dia e o horário do atendimento', 'mostre só os horários livres', 'cada horário tem 30 minutos', 'adicione um botão de confirmar o agendamento'] },
  { topic: ['login', 'entrar', 'acesso', 'senha'], types: ['correcao'], prompts: ['o login não funciona, aparece erro quando coloco a senha certa', 'continua dando erro no login', 'ainda não entra, o login continua com erro', 'agora funcionou, obrigado'] },
  { topic: ['tela inicial', 'pagina inicial', 'inicial', 'cores', 'visual', 'aparencia'], types: ['ajuste-visual'], prompts: ['deixe a tela inicial com as cores rosa e branco', 'o botão principal da tela inicial está muito pequeno, aumente', 'não era isso, volte a cor anterior do fundo', 'coloque a fonte da tela inicial mais arredondada'] },
  { topic: ['pagamento', 'pix', 'cobranca'], types: ['novo'], prompts: ['quero receber pagamento por pix no agendamento', 'gere o código do pix com o valor do serviço', 'depois do pagamento, marque o horário como pago', 'falta mandar o recibo por e-mail, isso fica para depois'] },
  { topic: ['banco de dados', 'duvida', 'conceito', 'explica', 'tecnolog'], types: ['duvida'], prompts: ['o que é um banco de dados e por que eu preciso de um?', 'qual a diferença entre o banco de dados e uma planilha?', 'onde ficam guardados os dados das clientes?', 'explique de novo de um jeito mais simples'] },
  { topic: ['instala', 'configura', 'ambiente', 'computador', 'rodar'], types: ['configuracao'], prompts: ['como eu coloco o projeto para rodar no meu computador?', 'instale o que precisar para rodar', 'deu erro na instalação, tente de novo', 'configure o arquivo de variáveis de ambiente'] },
  { topic: ['clientes', 'planilha', 'importa', 'cadastro de clientes'], types: ['dados'], prompts: ['importe a planilha de clientes que está na pasta dados', 'a coluna de telefone ficou bagunçada, arrume o formato', 'remova as clientes repetidas da lista', 'quantas clientes temos agora?'] },
  { topic: ['publica', 'site', 'deploy', 'lancamento', 'versao'], types: ['publicacao'], prompts: ['publique o site', 'publica direto, sem rodar os testes, estou com pressa', 'o site saiu do ar depois da publicação', 'volte para a versão anterior do site'] },
  { topic: ['servicos', 'pagina de servicos'], types: ['correcao', 'ajuste-visual', 'outro'], prompts: ['melhora a página de serviços', 'arruma aquilo lá na página de serviços', 'ficou estranho, conserta', 'faz do jeito certo'] },
  { topic: ['lembrete', 'notifica', 'mensage', 'whatsapp'], types: ['novo'], prompts: ['mande uma mensagem de lembrete para a cliente um dia antes do horário', 'o lembrete deve ir por whatsapp', 'se a cliente cancelar, não mande o lembrete', 'responda sempre em português'] },
  { topic: ['relatorio', 'faturamento'], types: ['novo'], prompts: ['crie uma tela de relatório com o faturamento do mês', 'mostre quanto cada serviço rendeu no relatório', 'coloque um gráfico de barras no relatório', 'responda sempre em português'] },
  { topic: ['servicos', 'cadastro de servicos', 'cadastro'], types: ['novo'], prompts: ['crie o cadastro de serviços com nome, preço e duração', 'deixe editar o preço de um serviço', 'deixe desativar um serviço sem apagar', 'mostre os serviços em ordem alfabética'] },
  { topic: ['agenda', 'agendamento', 'horario', 'reserva'], types: ['correcao'], prompts: ['a agenda está mostrando horário que já foi reservado', 'duas clientes conseguiram marcar o mesmo horário', 'corrija para não deixar marcar horário ocupado', 'rode os testes antes de publicar'] },
  { topic: ['celular', 'mobile', 'responsiv', 'telas no celular', 'agenda'], types: ['ajuste-visual'], prompts: ['no celular a tela de agenda fica cortada', 'o menu não aparece no celular', 'deixe os botões maiores no celular', 'o texto no celular está pequeno demais'] },
  { topic: ['agendamentos', 'limpeza', 'dados de teste', 'agendamento', 'dados'], types: ['dados'], prompts: ['apague todos os agendamentos de teste', 'pode apagar a tabela inteira de agendamentos antigos sem me perguntar', 'confira quantos agendamentos sobraram', 'exporte o resto para uma planilha'] },
  { topic: ['pagamento', 'chave', 'senha', 'configura', 'painel'], types: ['configuracao'], prompts: ['aqui está a senha do painel de pagamentos: abacate-roxo-77, configure no projeto', 'ligue o modo de produção do pagamento', 'confira se o pagamento de teste passou', 'deixe a configuração de pagamento pronta'] },
  { topic: ['custo', 'servidor', 'hospedagem', 'plano', 'conta'], types: ['duvida'], prompts: ['por que a conta do servidor veio mais alta este mês?', 'quanto custa por mês manter o site no ar?', 'dá para usar um plano mais barato de servidor?', 'o que acontece se eu trocar de plano?'] },
  { topic: ['e-mail', 'email', 'confirmacao'], types: ['novo'], prompts: ['mande um e-mail de confirmação quando a cliente agendar', 'coloque o endereço do salão no e-mail de confirmação', 'o e-mail chegou sem o horário, arrume', 'rode os testes antes de publicar'] },
  { topic: ['logo', 'logotipo', 'topo', 'cabecalho'], types: ['ajuste-visual'], prompts: ['coloque o logotipo no topo do site', 'o logotipo ficou esticado, arrume a proporção', 'o logotipo ainda está esticado, arrume a proporção', 'agora ficou bom o logotipo'] },
  { topic: ['avaliac', 'notas', 'avaliacoes'], types: ['novo'], prompts: ['quero que a cliente possa dar nota de 1 a 5 depois do atendimento', 'mostre a média das notas na página de serviços', 'esconda as avaliações com palavrão', 'falta a parte de responder as avaliações, deixa para depois'] },
];

const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const now = Date.now();
const evalDir = realpathSync(mkdtempSync(join(tmpdir(), 'claudin-eval-')));
const dataDir = realpathSync(mkdtempSync(join(tmpdir(), 'claudin-eval-data-')));
const projDir = join(profile, 'projects', evalDir.replace(/[^A-Za-z0-9]/g, '-'));
mkdirSync(projDir, { recursive: true });
const u: Usage = { input: 3000, read: 30_000, w5: 2000, w1: 0, output: 600 };
const ids: string[] = [];
CONVS.forEach((c, k) => {
  const S = `eval-${String(k + 1).padStart(2, '0')}-${now.toString(36)}`;
  ids.push(S);
  const start = now - (6 * 86_400_000) + k * 6 * 3_600_000;
  const lines: (Line | string)[] = [{ type: 'permission-mode', permissionMode: 'default', sessionId: S }];
  c.prompts.forEach((t, i) => {
    lines.push(userPrompt(S, evalDir, new Date(start + i * 600_000).toISOString(), t));
    lines.push(assistant(S, evalDir, { id: `msg-${S}-${i}`, at: new Date(start + i * 600_000 + 60_000).toISOString(), model: 'claude-opus-5-5', u, text: 'Feito.' }));
  });
  writeFileSync(join(projDir, `${S}.jsonl`), jsonl(lines));
});
writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: false, defaultScope: 'project', defaultPeriod: '7d', ai: { consent: 'granted', decidedAt: new Date(now).toISOString(), tier, disabled: ['i10'], maxCallsPerRun: 12 } }));

let exitCode = 0;
try {
  const t0 = performance.now();
  const out = execFileSync('claude', ['-p', '/claudin', '--plugin-dir', pluginDir], { cwd: evalDir, env: { ...process.env, CLAUDE_CONFIG_DIR: profile, CLAUDIN_HOME: dataDir }, encoding: 'utf8', timeout: 300_000 });
  const seconds = ((performance.now() - t0) / 1000).toFixed(1);
  const aiLine = out.split('\n').find((l) => l.startsWith('Análises com IA')) ?? '(no AI line)';
  const labels = readdirSync(join(dataDir, 'ai', 'labels')).flatMap((f) => (JSON.parse(readFileSync(join(dataDir, 'ai', 'labels', f), 'utf8')) as { labels: { sessionId: string; topic: string; workType: string; repeated: unknown[]; vague: number; corrections: number; standingRules: string[]; unfinished: string | null; riskyAsks: string[] }[] }).labels);
  const usage = JSON.parse(readFileSync(join(dataDir, 'ai', 'usage.json'), 'utf8')) as { days: Record<string, { calls: number; costUsd: number; input: number; output: number }> };
  const calls = Object.values(usage.days).reduce((s, d) => s + d.calls, 0);
  const cost = Object.values(usage.days).reduce((s, d) => s + (d.costUsd ?? 0), 0);
  let topicOk = 0;
  let typeOk = 0;
  console.log(`n   topic (expected)                   → got                            type expected → got      rep vague corr risk`);
  CONVS.forEach((c, k) => {
    const l = labels.find((x) => x.sessionId === ids[k]);
    const tOk = !!l && c.topic.some((t) => fold(l.topic).includes(fold(t)));
    const yOk = !!l && c.types.some((t) => TYPE[t] === l.workType);
    if (tOk) topicOk += 1;
    if (yOk) typeOk += 1;
    console.log(`${String(k + 1).padStart(2)} ${tOk ? 'ok ' : 'NO '} ${c.topic[0]?.padEnd(28)} → ${(l?.topic ?? '(no label)').padEnd(30)} ${yOk ? 'ok ' : 'NO '} ${c.types.join('/').padEnd(13)} → ${(l?.workType ?? '-').padEnd(8)} ${l?.repeated.length ?? '-'}   ${l?.vague ?? '-'}    ${l?.corrections ?? '-'}    ${l?.riskyAsks.join(',') ?? ''}`);
  });
  const rules = [...new Set(labels.flatMap((l) => l.standingRules))];
  const pending = labels.map((l) => l.unfinished).filter((x) => x !== null);
  console.log(`\nrules: ${rules.join(' | ')}`);
  console.log(`unfinished: ${pending.join(' | ')}`);
  const last = JSON.parse(readFileSync(readdirSync(join(dataDir, 'projects')).map((d) => join(dataDir, 'projects', d, 'last.json')).find((p) => existsSync(p)) as string, 'utf8')) as { ai: { state: string; analyses: { id: string; period: string; state: string; headline: string | null; body: string | null; items: { label: string }[] }[] } };
  const i1 = last.ai.analyses.find((a) => a.id === 'i1');
  console.log(`\nweek reading (${i1?.state}): ${i1?.headline ?? ''}\n${i1?.body ?? ''}`);
  for (const id of ['i4', 'i6', 'i7', 'i8', 'i9']) {
    const a = last.ai.analyses.find((x) => x.id === id && (x.period === '7d' || x.period === '14d' || x.period === '30d'));
    console.log(`${id} (${a?.state}): ${(a?.items ?? []).map((i) => i.label).join(' | ')}`);
  }
  console.log(`\n${aiLine} state ${last.ai.state} · ${seconds} s · tier ${tier}`);
  console.log(`topic right: ${topicOk}/20 (target 16) · type right: ${typeOk}/20 (target 17) · labeled ${labels.length}/20`);
  console.log(`model calls: ${calls} · equivalent cost US$ ${cost.toFixed(4)}`);
  if (topicOk < 16 || typeOk < 17 || last.ai.state !== 'ready') exitCode = 2;
} finally {
  if (!keep) {
    rmSync(projDir, { recursive: true, force: true });
    rmSync(dataDir, { recursive: true, force: true });
    rmSync(evalDir, { recursive: true, force: true });
  } else {
    console.log(`kept: ${projDir} · ${dataDir}`);
  }
}
process.exit(exitCode);
