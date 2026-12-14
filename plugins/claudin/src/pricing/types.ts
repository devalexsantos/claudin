// Forma da tabela de preços embutida (dólares por milhão de tokens).

export interface PriceSet {
  input: number;
  output: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheRead: number;
}

export interface PriceRow extends PriceSet {
  name: string;
  /** Expressão regular; a primeira linha que casar vale. */
  match: string;
  tier: 'strongest' | 'balanced' | 'fastest';
  fast?: { input: number; output: number };
  longContext?: PriceSet & { aboveContextTokens: number };
}

export interface PriceTable {
  verifiedAt: string;
  models: readonly PriceRow[];
}
