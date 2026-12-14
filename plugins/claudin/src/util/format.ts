// Números e datas no padrão brasileiro, sem Intl.

function groupThousands(intPart: string): string {
  let out = '';
  for (let i = 0; i < intPart.length; i++) {
    const fromEnd = intPart.length - i;
    out += intPart[i];
    if (fromEnd > 1 && fromEnd % 3 === 1) out += '.';
  }
  return out;
}

/** 1234567 → '1.234.567'. */
export function formatInt(n: number): string {
  const sign = n < 0 ? '-' : '';
  return sign + groupThousands(String(Math.round(Math.abs(n))));
}

/** 1234.5 → '1.234,50'. */
export function formatDecimal(n: number, digits: number): string {
  const sign = n < 0 ? '-' : '';
  const fixed = Math.abs(n).toFixed(digits);
  const [i, d] = fixed.split('.');
  return sign + groupThousands(i ?? '0') + (digits > 0 ? ',' + (d ?? '') : '');
}

/** 12.3456 → 'US$ 12,35'. */
export function formatUsd(n: number): string {
  return 'US$ ' + formatDecimal(n, 2);
}

/** 70.14 → '70%'; com casas: '70,1%'. */
export function formatPct(n: number, digits = 0): string {
  return formatDecimal(n, digits) + '%';
}

/** Preenche {chave} com valores. Chave sem valor fica como está, para o teste pegar. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
