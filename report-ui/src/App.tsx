// Bar, menu and address-based router (docs/09, section 3). State only in memory and in the address.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { TextsContext } from './context';
import { textsFor } from './i18n';
import type { MessageId } from './i18n';
import type { ReportBundle } from './data';
import { periodOf } from './data';
import { parseRoute, routeHash, SECTIONS } from './route';
import type { Route, SectionId } from './route';
import { BRAND, LoadingPage } from './components/ai';
import { Icon } from './components/Icon';

import { Home } from './sections/Home';
import { Actions } from './sections/Actions';
import { Glossary } from './sections/Glossary';
import { About } from './sections/About';
import { Spend } from './sections/Spend';
import type { Pillar, RatingResult } from '../../plugins/claudin/src/scale/ratings';
import { Performance } from './sections/Performance';
import { Safety } from './sections/Safety';
import { Asks } from './sections/Asks';
import { Evolution } from './sections/Evolution';
import { Compare } from './sections/Compare';
import { ClaudeSays } from './sections/ClaudeSays';
import { useTexts as useContextTexts } from './context';
import { Banner } from './components/basics';
import { readingStates } from '../../plugins/claudin/src/report/states';
import type { PeriodReport } from './data';

const NAV: Record<SectionId, MessageId> = {
  home: 'ui.nav.home', spend: 'ui.nav.spend', performance: 'ui.nav.performance', safety: 'ui.nav.safety', asks: 'ui.nav.asks',
  evolution: 'ui.nav.evolution', compare: 'ui.nav.compare', actions: 'ui.nav.actions', claude: 'ui.nav.claude', glossary: 'ui.nav.glossary', about: 'ui.nav.about',
};
const PILLAR_OF: Partial<Record<SectionId, Pillar>> = { spend: 'spend', performance: 'performance', safety: 'safety' };

export function App({ b }: { b: ReportBundle }) {
  const T = useMemo(() => textsFor(b.locale), [b.locale]);
  const periods = b.periods.map((p) => p.id);
  const projects = (periodOf(b, b.defaultPeriod)?.projects ?? []).map((p) => p.id);
  // D40: after /claudin compare the page opens on the comparison asked for.
  const read = () => {
    const r = parseRoute(location.hash, { period: b.defaultPeriod, periods, projects });
    return location.hash === '' && b.compare?.custom ? { ...r, section: 'compare' as const } : r;
  };
  const [route, setRoute] = useState<Route>(read);
  const [theme, setTheme] = useState<'light' | 'dark' | null>(null);
  const printing = usePrinting();

  useEffect(() => {
    const on = () => setRoute(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { document.documentElement.lang = b.locale; }, [b.locale]);
  useEffect(() => {
    if (theme) document.documentElement.setAttribute('data-theme', theme); else document.documentElement.removeAttribute('data-theme');
  }, [theme]);
  useEffect(() => {
    if (route.anchor) document.getElementById(`action-${route.anchor}`)?.scrollIntoView({ block: 'start' });
    else window.scrollTo({ top: 0 });
  }, [route.section, route.anchor]);

  const go = (r: Partial<Route>) => { location.hash = routeHash({ ...route, anchor: null, ...r }, b.defaultPeriod); };
  const period = periodOf(b, route.period);
  const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const open = period ? period.actions.filter((a) => !a.following).length : 0;
  const projectList = period?.projects ?? [];
  const chosen = route.project ? projectList.find((x) => x.id === route.project) ?? null : null;
  const ratings = chosen ? chosen.ratings : period?.ratings ?? null;

  // D38: while the AI reads, the page is only the progress; the plugin writes the report in its place at the end.
  if (b.ai.progress && !b.anonymous) return <TextsContext.Provider value={T}><LoadingPage b={b} /></TextsContext.Provider>;

  return (
    <TextsContext.Provider value={T}>
      <a class="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>{T.M['ui.skip']}</a>
      <header class="topbar">
        <div class="brand"><span class="brand-word">{BRAND[0]}<span class="brand-in">{BRAND[1]}</span><span class="brand-spark" aria-hidden="true">✦</span></span></div>
        <div class="segmented" role="group" aria-label={T.M['ui.period.label']}>
          {b.periods.map((p) => (
            <button key={p.id} type="button" aria-pressed={route.period === p.id} onClick={() => go({ period: p.id, section: route.section })}>{T.M[`ui.period.${p.id}` as MessageId]}</button>
          ))}
        </div>
        {b.scope.kind === 'global' && projectList.length > 1 ? (
          <label><span class="sr-only">{T.M['ui.project.label']}</span>
            <select class="select" value={route.project ?? ''} onChange={(e) => go({ project: (e.target as HTMLSelectElement).value || null, section: route.section })}>
              <option value="">{T.M['ui.scope.global']}</option>
              {projectList.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        ) : null}
        <button type="button" class="icon-btn" aria-label={T.M[dark ? 'ui.theme.toLight' : 'ui.theme.toDark']} title={T.M[dark ? 'ui.theme.toLight' : 'ui.theme.toDark']} onClick={() => setTheme(dark ? 'light' : 'dark')}>
          <Icon name={dark ? 'sun' : 'moon'} />
        </button>
      </header>
      <div class="layout">
        <nav class="nav" aria-label={T.M['ui.nav.label']}>
          {SECTIONS.map((s) => (
            <>
              {s === 'about' ? <span class="sep" aria-hidden="true" /> : null}
              <a key={s} href={routeHash({ ...route, section: s, anchor: null }, b.defaultPeriod)} aria-current={route.section === s ? 'page' : undefined}>
                {T.M[NAV[s]]}{s === 'actions' && open > 0 ? <span class="count" aria-label={T.t('ui.nav.openActions', { count: open })}>{open}</span> : null}
                {PILLAR_OF[s] && ratings ? <RatingDot rating={ratings[PILLAR_OF[s]!]?.rating ?? 'unrated'} /> : null}
              </a>
            </>
          ))}
        </nav>
        <main id="main" tabIndex={-1}>
          {!period ? <div class="section"><h1>{T.M['ui.home.title']}</h1>{readingStates(b).map((h) => <Banner key={h.id} kind="warn">{T.headline(h)}</Banner>)}<p class="empty">{T.M['state.noConversations']}</p></div>
            : printing
              ? SECTIONS.filter((s) => s !== 'glossary').map((s) => <Section key={`print-${s}`} b={b} period={period} route={{ ...route, section: s, anchor: null }} />)
              : <Section key={`${route.section}-${route.period}-${route.project}`} b={b} period={period} route={route} />}
        </main>
      </div>
    </TextsContext.Provider>
  );
}

function Section(p: { b: ReportBundle; period: PeriodReport; route: Route }) {
  switch (p.route.section) {
    case 'home': return <Home b={p.b} period={p.period} route={p.route} />;
    case 'spend': return <Spend b={p.b} period={p.period} route={p.route} />;
    case 'performance': return <Performance b={p.b} period={p.period} route={p.route} />;
    case 'safety': return <Safety b={p.b} period={p.period} route={p.route} />;
    case 'asks': return <Asks b={p.b} period={p.period} />;
    case 'evolution': return <Evolution b={p.b} route={p.route} />;
    case 'compare': return <Compare b={p.b} route={p.route} />;
    case 'actions': return <Actions b={p.b} period={p.period} anchor={p.route.anchor} />;
    case 'claude': return <ClaudeSays b={p.b} />;
    case 'glossary': return <Glossary />;
    default: return <About b={p.b} period={p.period} />;
  }
}

/** Colored dot and the rating word next to Token use, Pace and Safety: color is never alone. */
function RatingDot({ rating }: { rating: RatingResult['rating'] }) {
  const T = useContextTexts();
  return <><span class="rword">{T.M[`rating.${rating}`]}</span><span class="dot" data-r={rating} aria-hidden="true" /></>;
}

/** Printing (docs/09, section 11): sections come out in sequence, each on a new page. */
function usePrinting(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const mq = matchMedia('print');
    const sync = () => setOn(mq.matches);
    const before = () => setOn(true);
    const after = () => setOn(false);
    mq.addEventListener('change', sync);
    addEventListener('beforeprint', before);
    addEventListener('afterprint', after);
    return () => { mq.removeEventListener('change', sync); removeEventListener('beforeprint', before); removeEventListener('afterprint', after); };
  }, []);
  return on;
}
