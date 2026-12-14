// Entrada da I1 (docs/12, seção 6.1): JSON montado pelo programa, sem nenhum texto de conversa.
// As frases dos achados já vêm resolvidas pelo catálogo; os assuntos vêm dos rótulos, com o custo.
export interface WeekInput {
  periodo: string;
  custo_usd: number | null;
  custo_por_dia_usd: number | null;
  dias_de_trabalho: number;
  notas: { gasto: string; ritmo: string; seguranca: string };
  achados: string[];
  assuntos: { assunto: string; custo_usd: number }[];
  pedidos_repetidos: number;
  nao_era_isso: number;
  periodo_anterior_custo_usd: number | null;
  acoes: string[];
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
