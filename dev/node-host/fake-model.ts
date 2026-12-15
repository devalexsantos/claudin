// Modelo de mentira (docs/12, seção 13): responde de forma determinística a partir de marcas plantadas nos
// históricos sintéticos e guarda cada pedido, para os testes conferirem o que foi enviado.
// Marcas, dentro do que a pessoa "digitou": ASSUNTO=…; TIPO=…; REPETIDO=…; NAOERA; VAGO; REGRA=…; PENDENTE=…;
// ARRISCADO=…; FORMATO-RUIM (a primeira resposta vem fora do formato).
import type { HostModelRequest, HostModelResult } from '../../plugins/claudin/src/host/types';
import { LABELS_SYSTEM } from '../../plugins/claudin/src/ai/prompts/labels';
import { WEEK_SYSTEM } from '../../plugins/claudin/src/ai/prompts/week';
import { RULES_SYSTEM } from '../../plugins/claudin/src/ai/prompts/rules';
import { TRANSLATE_SYSTEM } from '../../plugins/claudin/src/ai/prompts/translate';

export interface FakeCall {
  model: string;
  system: string;
  /** Pedido inteiro (as partes juntas), para procurar marcadores. */
  prompt: string;
  /** Só a parte variável. */
  dynamic: string;
  maxTokens: number | undefined;
}

export interface FakeModelOptions {
  /** 'blocked': a chamada rejeita (organização bloqueia); 'api-error': responde sem resposta. */
  fail?: 'blocked' | 'api-error';
  /** Leitura da semana com um número que não foi enviado: 'once' na primeira, 'always' em todas. */
  inventNumber?: 'once' | 'always';
  /** D34: a leitura da semana fala em dólar para quem tem plano. */
  moneyOnPlan?: 'once' | 'always';
  /** Leitura da semana perto do limite de tamanho (entre 600 e 900 caracteres), como sai com muitos projetos. */
  longWeek?: boolean;
}

export interface FakeModel {
  calls: FakeCall[];
  complete(req: HostModelRequest): Promise<HostModelResult>;
}

const usage = (inText: string, outText: string) => ({ input_tokens: Math.ceil(inText.length / 4), output_tokens: Math.ceil(outText.length / 4), cache_read_input_tokens: 0, cache_creation_input_tokens: 0 });

function marker(text: string, name: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(new RegExp(`${name}=([^;\\n]+)`, 'g'))) out.push((m[1] ?? '').trim());
  return out;
}

function labelsAnswer(dynamic: string, state: { badOnce: boolean }): string {
  const parts = dynamic.split(/\nCONVERSA (\d+) \([^)]*\)\n/).slice(1);
  if (dynamic.includes('FORMATO-RUIM') && !state.badOnce) {
    state.badOnce = true;
    return 'Claro! Aqui estão as conversas: (sem JSON)';
  }
  const out: unknown[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const n = Number(parts[i]);
    const body = parts[i + 1] ?? '';
    const lines = body.split('\n').filter((l) => /^\[\d+\] /.test(l));
    const reps = new Map<string, number>();
    for (const r of marker(body, 'REPETIDO')) reps.set(r, (reps.get(r) ?? 0) + 1);
    const vagueAt = lines.findIndex((l) => l.includes('VAGO'));
    const vague = lines.filter((l) => l.includes('VAGO')).length;
    out.push({
      n,
      assunto: marker(body, 'ASSUNTO')[0] ?? 'outro',
      tipo: marker(body, 'TIPO')[0] ?? 'outro',
      repetidos: [...reps.entries()].filter(([, v]) => v >= 2).map(([pedido, vezes]) => ({ pedido, vezes })),
      correcoes: (body.match(/NAOERA/g) ?? []).length,
      vagos: vague,
      regras: [...new Set(marker(body, 'REGRA'))],
      pendente: marker(body, 'PENDENTE')[0] ?? null,
      arriscados: [...new Set(marker(body, 'ARRISCADO'))],
      exemplo: vague > 0 ? { i: vagueAt + 1, melhor: 'Diga o que mudar, em que tela, e como conferir se ficou certo.', porque: 'Assim a IA não precisa adivinhar.' } : null,
    });
  }
  return '```json\n' + JSON.stringify(out) + '\n```';
}

function weekAnswer(dynamic: string, opts: FakeModelOptions, state: { invented: number }): string {
  const json = dynamic.slice(0, dynamic.lastIndexOf('}') + 1);
  const input = JSON.parse(json) as { forma_de_pagar?: string; custo_usd?: number | null; tokens?: string; limite_semana?: { usado_pct: number }; dias_de_trabalho: number };
  const invent = opts.inventNumber === 'always' || (opts.inventNumber === 'once' && state.invented === 0);
  if (invent) state.invented += 1;
  // D34: quem tem plano não recebe dólar; `moneyOnPlan` simula a IA falando em dinheiro mesmo assim.
  const plan = input.forma_de_pagar === 'plano';
  const money = plan && (opts.moneyOnPlan === 'always' || (opts.moneyOnPlan === 'once' && state.invented === 0));
  if (money) state.invented += 1;
  const cost = plan
    ? `${input.limite_semana ? `Você usou ${input.limite_semana.usado_pct}% do limite da semana e ` : 'Você usou '}${input.tokens ?? ''}${money ? ', cerca de US$ 7' : ''}`
    : input.custo_usd == null ? '' : `O gasto foi de US$ ${input.custo_usd}`;
  const base = `${cost} em ${input.dias_de_trabalho} dias de trabalho.${invent ? ' Foram 987 pedidos.' : ''} RESPOSTA-SEMANA-MENTIRA`;
  const pad = ' Frase longa de enchimento, sem número nenhum, para chegar perto do limite.';
  let leitura = base;
  while (opts.longWeek && leitura.length + pad.length <= 880) leitura += pad;
  return JSON.stringify({
    leitura,
    destaque: `Semana com ${input.dias_de_trabalho} dias de trabalho.`,
  });
}

function rulesAnswer(dynamic: string): string {
  const groups = new Map<string, { texto: string; ids: number[] }>();
  for (const l of dynamic.split('\n')) {
    const m = /^(\d+)\. (.+)/.exec(l);
    if (!m) continue;
    const k = (m[2] ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const g = groups.get(k) ?? { texto: (m[2] ?? '').toLowerCase(), ids: [] };
    g.ids.push(Number(m[1]));
    groups.set(k, g);
  }
  return JSON.stringify({ grupos: [...groups.values()] });
}

function translateAnswer(dynamic: string): string {
  const out: { n: number; texto: string }[] = [];
  for (const l of dynamic.split('\n')) {
    const m = /^\[(\d+)\] (.+)/.exec(l);
    if (m) out.push({ n: Number(m[1]), texto: `Em português: ${(m[2] ?? '').slice(0, 80)}` });
  }
  return JSON.stringify(out);
}

export function createFakeModel(opts: FakeModelOptions = {}): FakeModel {
  const calls: FakeCall[] = [];
  const state = { badOnce: false, invented: 0 };
  return {
    calls,
    async complete(req) {
      const blocks = typeof req.prompt === 'string' ? [{ text: req.prompt }] : req.prompt;
      const dynamic = blocks[blocks.length - 1]?.text ?? '';
      const prompt = blocks.map((b) => b.text).join('\n');
      calls.push({ model: req.model, system: req.system ?? '', prompt, dynamic, maxTokens: req.maxTokens });
      if (opts.fail === 'blocked') throw new Error('fake: modelo bloqueado pela organização');
      if (opts.fail === 'api-error') return { isAnswered: false, reason: 'api-error', usage: usage(prompt, '') };
      const text = req.system === LABELS_SYSTEM ? labelsAnswer(dynamic, state)
        : req.system === WEEK_SYSTEM ? weekAnswer(dynamic, opts, state)
          : req.system === RULES_SYSTEM ? rulesAnswer(dynamic)
            : req.system === TRANSLATE_SYSTEM ? translateAnswer(dynamic) : '{}';
      return { isAnswered: true, text, usage: usage(prompt, text), model: req.model === 'sonnet' ? 'claude-sonnet-5-5' : 'claude-haiku-5-5' };
    },
  };
}
