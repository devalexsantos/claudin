import type { EngineInterface } from 'claude-code';
import { spikeDir, writeJson } from '../io/json-file';
import { usageProof } from './usage-proof';

// Decisão D19: só texto inventado aqui mesmo. Marcador para procurar no histórico (Q33).
const MARKER = 'CLDPROVA7731';
const COLORS = ['amarelo', 'azul', 'verde', 'roxo', 'laranja'];

function inventedStatic(): string {
  const parts: string[] = [`Texto de prova ${MARKER}. Tudo abaixo é inventado.`];
  for (let i = 1; i <= 600; i++) {
    parts.push(`Na escola número ${i}, o girassol ${COLORS[i % 5]} cresceu ${i % 7} centímetros na semana ${i % 52}.`);
  }
  return parts.join('\n');
}

interface CallRecord {
  label: string;
  ms: number;
  isAnswered: boolean | null;
  reason: string | null;
  status: number | null;
  error: string | null;
  model: string | null;
  textChars: number;
  textOk: boolean | null;
  usage: unknown;
  isSchemaApplied: boolean | null;
  rejected: string | null;
}

type Answer = Awaited<ReturnType<EngineInterface['model']['complete']>>;

/** Mede e resume uma chamada. Recebe a promessa já criada com um objeto literal. */
export async function oneCall($: EngineInterface, label: string, call: () => Promise<Answer>, expect: RegExp | null): Promise<CallRecord> {
  const t0 = await $.clock.now();
  try {
    const r = await call();
    const ms = (await $.clock.now()) - t0;
    if (r.isAnswered) {
      return {
        label, ms, isAnswered: true, reason: null, status: null, error: null,
        model: r.model ?? null, textChars: r.text.length,
        textOk: expect === null ? null : expect.test(r.text),
        usage: r.usage, isSchemaApplied: r.isSchemaApplied ?? null, rejected: null,
      };
    }
    const f = r as unknown as { reason: string; status?: number | null; error?: string; usage?: unknown };
    return {
      label, ms, isAnswered: false, reason: f.reason, status: f.status ?? null, error: f.error ?? null,
      model: null, textChars: 0, textOk: null, usage: f.usage ?? null, isSchemaApplied: null, rejected: null,
    };
  } catch (err) {
    return {
      label, ms: (await $.clock.now()) - t0, isAnswered: null, reason: null, status: null, error: null,
      model: null, textChars: 0, textOk: null, usage: null, isSchemaApplied: null, rejected: String(err).slice(0, 200),
    };
  }
}

/** Q31 e Q32. Cinco chamadas curtas, texto inventado. */
export async function modelProof($: EngineInterface): Promise<Record<string, unknown>> {
  const before = await usageProof($);
  const STATIC = inventedStatic();
  const question = `Pergunta de prova ${MARKER}: quantas cores diferentes de girassol aparecem no texto? Responda só o número.`;
  const calls: CallRecord[] = [];
  calls.push(await oneCall($, 'haiku-texto', () => $.model.complete({ model: 'haiku', prompt: `Prova ${MARKER}. Responda apenas com a palavra abacaxi.`, maxTokens: 20, timeoutMs: 45000 }), /abacaxi/i));
  calls.push(await oneCall($, 'haiku-blocos-cache-1', () => $.model.complete({ model: 'haiku', prompt: [{ text: STATIC, cache: true }, { text: question }], maxTokens: 20, timeoutMs: 45000 }), /5|cinco/i));
  calls.push(await oneCall($, 'haiku-blocos-cache-2', () => $.model.complete({ model: 'haiku', prompt: [{ text: STATIC, cache: true }, { text: question }], maxTokens: 20, timeoutMs: 45000 }), /5|cinco/i));
  calls.push(await oneCall($, 'sonnet-texto', () => $.model.complete({ model: 'sonnet', prompt: `Prova ${MARKER}. Responda apenas com a palavra abacaxi.`, maxTokens: 20, timeoutMs: 45000 }), /abacaxi/i));
  calls.push(await oneCall($, 'haiku-schema-effort', () => $.model.complete({
    model: 'haiku',
    prompt: `Prova ${MARKER}. Qual fruta é amarela e tem coroa? Responda em JSON {"fruta": "..."}.`,
    maxTokens: 60, timeoutMs: 45000, effort: 'low',
    schema: { type: 'object', properties: { fruta: { type: 'string' } }, required: ['fruta'], additionalProperties: false },
  }), /abacaxi/i));
  const after = await usageProof($);
  const result = { marker: MARKER, staticChars: STATIC.length, callsMade: calls.length, calls, before, after };
  await writeJson($, `${await spikeDir($)}/model-proof.json`, result);
  return result;
}
