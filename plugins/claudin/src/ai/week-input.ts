// I1 input (docs/12, section 6.1): JSON built by the program, with no conversation text at all.
// The finding sentences come already resolved by the catalog; the topics come from the labels, with the cost.
export interface WeekInput {
  periodo: string;
  /** D34 and D36: nobody gets dollars; "plano" may get the week limit. */
  forma_de_pagar: 'plano' | 'uso';
  /** Only for people on a plan and only with the limit read in this run. `volta_a_zero` comes already written. */
  limite_semana?: { usado_pct: number; projecao_pct: number | null; volta_a_zero: string | null };
  /** Tokens already written with the unit ("41 milhões de tokens"): the AI never gets a number without a unit. */
  tokens?: string;
  tokens_por_dia?: string | null;
  dias_de_trabalho: number;
  notas: { gasto: string; ritmo: string; seguranca: string };
  achados: string[];
  assuntos: { assunto: string; parte_do_gasto_pct: number }[];
  pedidos_repetidos: number;
  nao_era_isso: number;
  periodo_anterior_tokens?: string | null;
  acoes: string[];
}

/** The answer cannot talk about money (D34 for people on a plan; D36 for everyone). */
export function mentionsMoney(text: string): boolean {
  return /US\$|\$\s?\d|\bd[óo]lar(es)?\b|\bdollars?\b|\breais\b|R\$/i.test(text);
}

/** The numbers the answer may cite: those of the input, written in any way. */
export function allowedNumbers(input: WeekInput): number[] {
  const out: number[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === 'number') out.push(v);
    else if (typeof v === 'string') for (const m of v.matchAll(/\d+(?:[.,]\d+)?/g)) out.push(Number(m[0].replace(',', '.')));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === 'object' && v !== null) Object.values(v).forEach(walk);
  };
  walk(input);
  return out;
}
