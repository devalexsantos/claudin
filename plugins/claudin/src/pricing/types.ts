// Shape of the embedded price table (dollars per million tokens).

export interface PriceSet {
  input: number;
  output: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheRead: number;
}

export interface PriceRow extends PriceSet {
  name: string;
  /** Regular expression; the first row that matches applies. */
  match: string;
  tier: 'strongest' | 'balanced' | 'fastest';
  fast?: { input: number; output: number };
  longContext?: PriceSet & { aboveContextTokens: number };
}

export interface PriceTable {
  verifiedAt: string;
  models: readonly PriceRow[];
}
