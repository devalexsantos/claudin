// Address (docs/09, section 3): section, period and project live in the `#`, nothing in the browser.
// `#inicio?p=30d&proj=ab12`. An unknown value falls back to the default, without error.
export const SECTIONS = ['home', 'spend', 'performance', 'safety', 'asks', 'evolution', 'compare', 'actions', 'claude', 'glossary', 'about'] as const;
export type SectionId = (typeof SECTIONS)[number];

export interface Route {
  section: SectionId;
  period: string;
  project: string | null;
  /** Block to scroll to, when the link points to one. */
  anchor: string | null;
}

const SAFE = /^[a-z0-9-]{1,40}$/;

export function parseRoute(hash: string, defaults: { period: string; periods: readonly string[]; projects: readonly string[] }): Route {
  const raw = hash.replace(/^#/, '');
  const [path = '', query = ''] = raw.split('?');
  const [sec = '', anchor = ''] = path.split('/');
  const params = new URLSearchParams(query);
  const p = params.get('p') ?? '';
  const proj = params.get('proj') ?? '';
  return {
    section: (SECTIONS as readonly string[]).includes(sec) ? (sec as SectionId) : 'home',
    period: defaults.periods.includes(p) ? p : defaults.period,
    project: defaults.projects.includes(proj) ? proj : null,
    anchor: SAFE.test(anchor) ? anchor : null,
  };
}

export function routeHash(r: Route, defaultPeriod: string): string {
  const q = new URLSearchParams();
  if (r.period !== defaultPeriod) q.set('p', r.period);
  if (r.project) q.set('proj', r.project);
  const s = q.toString();
  return `#${r.section}${r.anchor ? `/${r.anchor}` : ''}${s ? `?${s}` : ''}`;
}
