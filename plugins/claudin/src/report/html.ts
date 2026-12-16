// Builds report.html (docs/09, section 9.2): the interface template with the ReportBundle embedded, escaped.
// No bundle text can close the data block or open a tag, and the JSON stays valid.
import type { ReportBundle } from './bundle';
import { TEMPLATE } from './template.generated';

const DATA_MARK = '<!--CLAUDIN_DATA-->';

/** Safe JSON inside `<script type="application/json">`. */
export function embedJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function reportHtml(bundle: ReportBundle, template: string = TEMPLATE): string {
  const at = template.indexOf(DATA_MARK);
  if (at < 0 || template.indexOf(DATA_MARK, at + 1) >= 0) throw new Error('report template without the data marker');
  const lang = bundle.locale === 'en' ? 'en' : 'pt-BR';
  return template.slice(0, at).replace('<html lang="pt-BR">', () => `<html lang="${lang}">`) + embedJson(bundle) + template.slice(at + DATA_MARK.length);
}
