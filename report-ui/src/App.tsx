// Barra, menu e roteador por endereço (docs/09, seção 3). Estado só em memória e no endereço.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { TextsContext } from './context';
import { textsFor } from './i18n';
import type { MessageId } from './i18n';
import type { ReportBundle } from './data';
import { periodOf } from './data';
import { parseRoute, routeHash, SECTIONS } from './route';
import type { Route, SectionId } from './route';
import { Icon } from './components/Icon';
import { useAutoReload } from './components/ai';
import { Home } from './sections/Home';
import { Actions } from './sections/Actions';
import { Glossary } from './sections/Glossary';
import { About } from './sections/About';

const NAV: Record<SectionId, MessageId> = { home: 'ui.nav.home', actions: 'ui.nav.actions', glossary: 'ui.nav.glossary', about: 'ui.nav.about' };

export function App({ b }: { b: ReportBundle }) {
  const T = useMemo(() => textsFor(b.locale), [b.locale]);
  const periods = b.periods.map((p) => p.id);
  const projects = (periodOf(b, b.defaultPeriod)?.projects ?? []).map((p) => p.id);
  const read = () => parseRoute(location.hash, { period: b.defaultPeriod, periods, projects });
  const [route, setRoute] = useState<Route>(read);
  const [theme, setTheme] = useState<'light' | 'dark' | null>(null);
  const running = b.ai.state === 'running' && b.ai.consent === 'granted' && !b.anonymous;
  const ai = { running, ...useAutoReload(running) };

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

  return (
    <TextsContext.Provider value={T}>
      <a class="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>{T.M['ui.skip']}</a>
      <header class="topbar">
        <div class="brand"><span class="brand-mark"><Icon name="logo" /></span>ClaudIn</div>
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
              </a>
            </>
          ))}
        </nav>
        <main id="main" tabIndex={-1}>
          {!period ? <p class="empty">{T.M['state.noConversations']}</p>
            : route.section === 'home' ? <Home key={`${route.period}-${route.project}`} b={b} period={period} route={route} ai={ai} />
              : route.section === 'actions' ? <Actions b={b} period={period} anchor={route.anchor} />
                : route.section === 'glossary' ? <Glossary />
                  : <About b={b} period={period} />}
        </main>
      </div>
    </TextsContext.Provider>
  );
}
