// Descreve a forma de um valor sem mostrar nenhum texto: só chaves, tipos e tamanhos.

export type Shape = string | { [key: string]: Shape } | Shape[];

export function shapeOf(value: unknown, depth = 0): Shape {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    if (value.length === 0) return 'array(0)';
    if (depth >= 4) return `array(${value.length})`;
    return [`array(${value.length})`, shapeOf(value[0], depth + 1)];
  }
  if (typeof value === 'object') {
    if (depth >= 4) return 'object';
    const out: { [key: string]: Shape } = {};
    for (const key of Object.keys(value as object).sort()) {
      out[key] = shapeOf((value as Record<string, unknown>)[key], depth + 1);
    }
    return out;
  }
  if (typeof value === 'string') return `string(${sizeBand(value.length)})`;
  return typeof value;
}

export function sizeBand(n: number): string {
  if (n === 0) return '0';
  if (n <= 10) return '1-10';
  if (n <= 100) return '11-100';
  if (n <= 1000) return '101-1000';
  return '>1000';
}
