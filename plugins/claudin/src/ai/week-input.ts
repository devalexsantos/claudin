// Entrada da I1 (docs/12, seção 6.1): JSON montado pelo programa, sem nenhum texto de conversa.
// As frases dos achados já vêm resolvidas pelo catálogo; os assuntos vêm dos rótulos, com o custo.
export interface WeekInput {
  periodo: string;
  /** D34: "plano" não recebe dólar nenhum; "uso" recebe o custo equivalente. */
  forma_de_pagar: 'plano' | 'uso';
  /** Só para quem tem plano e só com o limite lido nesta execução. `volta_a_zero` já vem escrito. */
  limite_semana?: { usado_pct: number; projecao_pct: number | null; volta_a_zero: string | null };
  custo_usd?: number | null;
  custo_por_dia_usd?: number | null;
  /** Tokens já escritos com a unidade ("41 milhões de tokens"): a IA nunca recebe número sem unidade. */
  tokens?: string;
  tokens_por_dia?: string | null;
  dias_de_trabalho: number;
  notas: { gasto: string; ritmo: string; seguranca: string };
  achados: string[];
  assuntos: { assunto: string; custo_usd?: number; parte_do_gasto_pct: number }[];
  pedidos_repetidos: number;
  nao_era_isso: number;
  periodo_anterior_custo_usd?: number | null;
  periodo_anterior_tokens?: string | null;
  acoes: string[];
}

/** Para quem tem plano, a resposta não pode falar em dinheiro (D34). */
export function mentionsMoney(text: string): boolean {
  return /US\$|\$\s?\d|\bd[óo]lar(es)?\b|\bdollars?\b|\breais\b|R\$/i.test(text);
}

/** Os números que a resposta pode citar: os da entrada, escritos de qualquer jeito. */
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
