// Checking the model's answers (docs/12, sections 5.4, 6.1 to 6.3). The answer is data: parsed
// as JSON, checked field by field, cut at the limit and kept as plain text.
import type { RiskyAsk, WorkType } from './types';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Text limits applied by the program (docs/12, section 5.2). */
export const TEXT_LIMITS = { topic: 40, gist: 90, rule: 90, unfinished: 120, better: 300, why: 160, week: 900, highlight: 160, groupText: 160, translation: 400 } as const;

/** Strips the code fence and parses as JSON; null if that fails. */
export function parseJsonAnswer(text: string): unknown {
  let t = text.trim();
  const fence = /^```[a-zA-Z]*\s*\n?([\s\S]*?)\n?```\s*(?![\s\S])/.exec(t);
  if (fence) t = (fence[1] ?? '').trim();
  try {
    return JSON.parse(t) as unknown;
  } catch {
    return null;
  }
}

/** Short, clean text: no line break, no control character, no markup, within the maximum size. */
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (t === '') return null;
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

function count(v: unknown, invalid: { n: number }): number {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1000) return v;
  if (v !== undefined && v !== null) invalid.n += 1;
  return 0;
}

const WORK: Record<string, WorkType> = {
  novo: 'new', correcao: 'fix', 'ajuste-visual': 'visual', duvida: 'question', configuracao: 'setup', dados: 'data', publicacao: 'publish', outro: 'other',
};
const RISKY: Record<string, RiskyAsk> = {
  'publicar-sem-conferir': 'publish-unchecked', apagar: 'delete', 'colar-senha': 'paste-secret', 'pular-confirmacao': 'skip-confirmation',
};

/** Checked label, still without the fields the program adds (session, version, model, date). */
export interface LabelFields {
  topic: string;
  workType: WorkType;
  repeated: { gist: string; times: number }[];
  corrections: number;
  vague: number;
  standingRules: string[];
  unfinished: string | null;
  riskyAsks: RiskyAsk[];
  /** Index (starting at 0) of the vague excerpt, already checked against the excerpts sent. */
  example: { index: number; better: string; why: string } | null;
}

export interface LabelsCheck {
  /** By conversation number (1 to N): the label, or absent when the object was missing. */
  labels: Map<number, LabelFields>;
  /** Values outside the list or the type, replaced by the default. */
  invalidValues: number;
  /** false: nothing usable (the answer is not a list of objects). */
  usable: boolean;
}

/** `shown[k]` = how many excerpts conversation k+1 showed. */
export function checkLabels(text: string, shown: readonly number[], perConversation = 3): LabelsCheck {
  const raw = parseJsonAnswer(text);
  const out: LabelsCheck = { labels: new Map(), invalidValues: 0, usable: false };
  if (!Array.isArray(raw)) return out;
  const invalid = { n: 0 };
  raw.forEach((o, k) => {
    if (!isObj(o)) { invalid.n += 1; return; }
    const n = typeof o['n'] === 'number' && Number.isInteger(o['n']) ? o['n'] : k + 1;
    if (n < 1 || n > shown.length || out.labels.has(n)) { invalid.n += 1; return; }
    const topic = cleanText(o['assunto'], TEXT_LIMITS.topic);
    if (topic === null) invalid.n += 1;
    const tipo = typeof o['tipo'] === 'string' ? WORK[o['tipo']] : undefined;
    if (tipo === undefined) invalid.n += 1;
    const repeated: { gist: string; times: number }[] = [];
    if (Array.isArray(o['repetidos'])) {
      for (const r of o['repetidos'].slice(0, perConversation)) {
        const gist = isObj(r) ? cleanText(r['pedido'], TEXT_LIMITS.gist) : null;
        const times = isObj(r) ? count(r['vezes'], invalid) : 0;
        if (gist !== null && times >= 2) repeated.push({ gist, times }); else invalid.n += 1;
      }
    } else if (o['repetidos'] !== undefined) invalid.n += 1;
    const rules: string[] = [];
    if (Array.isArray(o['regras'])) {
      for (const r of o['regras'].slice(0, perConversation)) { const t = cleanText(r, TEXT_LIMITS.rule); if (t !== null) rules.push(t); else invalid.n += 1; }
    } else if (o['regras'] !== undefined) invalid.n += 1;
    const risky: RiskyAsk[] = [];
    if (Array.isArray(o['arriscados'])) {
      for (const r of o['arriscados']) { const v = typeof r === 'string' ? RISKY[r] : undefined; if (v && !risky.includes(v)) risky.push(v); else invalid.n += 1; }
    } else if (o['arriscados'] !== undefined) invalid.n += 1;
    const vague = count(o['vagos'], invalid);
    let example: LabelFields['example'] = null;
    const ex = o['exemplo'];
    if (isObj(ex) && vague > 0) {
      const i = ex['i'];
      const better = cleanText(ex['melhor'], TEXT_LIMITS.better);
      const why = cleanText(ex['porque'], TEXT_LIMITS.why);
      if (typeof i === 'number' && Number.isInteger(i) && i >= 1 && i <= (shown[n - 1] ?? 0) && better !== null && why !== null) example = { index: i - 1, better, why };
      else invalid.n += 1;
    } else if (ex !== null && ex !== undefined) invalid.n += 1;
    out.labels.set(n, {
      topic: topic ?? 'outro',
      workType: tipo ?? 'other',
      repeated,
      corrections: count(o['correcoes'], invalid),
      vague,
      standingRules: rules,
      unfinished: cleanText(o['pendente'], TEXT_LIMITS.unfinished),
      riskyAsks: risky,
      example,
    });
  });
  out.invalidValues = invalid.n;
  out.usable = out.labels.size > 0;
  return out;
}

/** Numbers written in a text: "US$ 1.234,56", "12%", "3,5", "1,234.56". Returned as numbers. */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\d[\d.,]*/g)) {
    const raw = m[0].replace(/[.,]+(?![\s\S])/, '');
    for (const v of numberReadings(raw)) out.push(v);
  }
  return out;
}

/** The possible readings of a number with a comma or a dot (decimal in pt-BR or in English). */
function numberReadings(raw: string): number[] {
  const readings = new Set<number>();
  const pt = Number(raw.replace(/\./g, '').replace(',', '.'));
  const en = Number(raw.replace(/,/g, ''));
  if (Number.isFinite(pt)) readings.add(pt);
  if (Number.isFinite(en)) readings.add(en);
  return [...readings];
}

/**
 * I1 number check: every number in the text must exist in the input (integer, with one or two
 * decimals). Any reading of the number that matches is enough.
 */
export function onlyKnownNumbers(text: string, allowed: readonly number[]): boolean {
  const known = new Set<string>();
  for (const a of allowed) for (const d of [0, 1, 2]) known.add(a.toFixed(d));
  for (const m of text.matchAll(/\d[\d.,]*/g)) {
    const raw = m[0].replace(/[.,]+(?![\s\S])/, '');
    const ok = numberReadings(raw).some((v) => [0, 1, 2].some((d) => known.has(v.toFixed(d)) && Number(v.toFixed(d)) === v));
    if (!ok) return false;
  }
  return true;
}

export function checkWeek(text: string): { reading: string; highlight: string } | null {
  const o = parseJsonAnswer(text);
  if (!isObj(o)) return null;
  const reading = cleanText(o['leitura'], TEXT_LIMITS.week);
  const highlight = cleanText(o['destaque'], TEXT_LIMITS.highlight);
  return reading === null || highlight === null ? null : { reading, highlight };
}

/** Rule groups: only ids that were sent, each id in only one group. */
export function checkRuleGroups(text: string, sentIds: readonly number[]): { ids: number[]; text: string }[] | null {
  const o = parseJsonAnswer(text);
  if (!isObj(o) || !Array.isArray(o['grupos'])) return null;
  const valid = new Set(sentIds);
  const used = new Set<number>();
  const out: { ids: number[]; text: string }[] = [];
  for (const g of o['grupos']) {
    if (!isObj(g) || !Array.isArray(g['ids'])) continue;
    const ids = g['ids'].filter((i): i is number => typeof i === 'number' && valid.has(i) && !used.has(i));
    const t = cleanText(g['texto'], TEXT_LIMITS.groupText);
    if (ids.length === 0 || t === null) continue;
    for (const i of ids) used.add(i);
    out.push({ ids, text: t });
  }
  return out;
}

export function checkTranslations(text: string, sent: number): Map<number, string> | null {
  const o = parseJsonAnswer(text);
  if (!Array.isArray(o)) return null;
  const out = new Map<number, string>();
  for (const x of o) {
    if (!isObj(x)) continue;
    const n = x['n'];
    const t = cleanText(x['texto'], TEXT_LIMITS.translation);
    if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= sent && t !== null && !out.has(n)) out.set(n, t);
  }
  return out;
}
