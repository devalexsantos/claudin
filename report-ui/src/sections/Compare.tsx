// Compare (D40; docs/09, section 4.13): the same scope in two periods. The numbers come ready from the core
// (report/compare.ts, from the daily record, like Over time); here only the choice of comparison and the drawing.
// Never two different projects: the project selector picks one scope for both sides.
import { useState } from 'preact/hooks';
import { useTexts } from '../context';
import type { ReportBundle } from '../data';
import { localDay } from '../data';
import type { MessageId, Texts } from '../i18n';
import type { Route } from '../route';
import { Banner, Block } from '../components/basics';
import { comparePeriods, readyRanges } from '../../../plugins/claudin/src/report/compare';
import type { CompareGroup, CompareId, CompareRow, CompareSide, DayRange, PeriodComparison } from '../../../plugins/claudin/src/report/compare';
import { MANY_PCT, rangeText, tokensChangeText } from '../../../plugins/claudin/src/report/compare-text';
import { actionTitle } from '../../../plugins/claudin/src/report/text';
import { formatDecimal } from '../../../plugins/claudin/src/util/format';

const GROUPS: CompareGroup[] = ['savings', 'pace', 'safety'];

export function Compare(p: { b: ReportBundle; route: Route }) {
  const T = useTexts();
  const { b } = p;
  const today = localDay(b, b.generatedAt);
  const custom = b.compare?.custom ?? null;
  const choices: { id: CompareId; a: DayRange; b: DayRange }[] = [...(custom ? [{ id: 'custom' as const, ...custom }] : []), ...readyRanges(today)];
  const [chosen, setChosen] = useState<CompareId>(custom ? 'custom' : '7d');
  const pick = choices.find((c) => c.id === chosen) ?? choices[0]!;
  const project = p.route.project;
  const c = comparePeriods({ id: pick.id, days: b.days, a: pick.a, b: pick.b, projectId: project, today, marks: b.actionsLog });
  const name = project ? b.periods.flatMap((x) => x.projects).find((x) => x.id === project)?.name ?? null : null;
  const label = (x: (typeof choices)[number]) => (x.id === 'custom' ? `${rangeText(T.M, x.a, b.locale)} × ${rangeText(T.M, x.b, b.locale)}` : T.M[`ui.compare.choice.${x.id}`]);
  const prev = pick.id === 'custom' ? T.t('ui.compare.prev.custom', { range: rangeText(T.M, pick.a, b.locale) }) : T.M[`ui.compare.prev.${pick.id}`];

  return (
    <div class="section enter">
      <header class="section-head">
        <p class="eyebrow">{name ? T.t('ui.scope.project', { name }) : b.scope.kind === 'project' ? T.t('ui.scope.project', { name: b.scope.name }) : T.M['ui.scope.global']}</p>
        <h1>{T.M['ui.compare.title']}</h1>
        <p class="lede">{T.M['ui.compare.lead']}</p>
        <div class="segmented wrap" role="group" aria-label={T.M['ui.compare.choose']}>
          {choices.map((x) => <button key={x.id} type="button" aria-pressed={pick.id === x.id} onClick={() => setChosen(x.id)}>{label(x)}</button>)}
        </div>
      </header>

      <div class="block compare-hero">
        <p class="compare-headline">{c.headline.direction === null ? T.M['ui.compare.headline.none'] : T.t('ui.compare.headline', { change: tokensChangeText(T.M, c.headline, b.locale), prev })}</p>
        <div class="compare-sides">
          <Side T={T} title={T.M['ui.compare.before']} side={c.a} locale={b.locale} />
          <Side T={T} title={T.M['ui.compare.after']} side={c.b} locale={b.locale} />
        </div>
        {c.actionsDone.length > 0 ? (
          <ul class="plain-list compare-actions">{c.actionsDone.map((x) => <li key={x.id}>{T.t('ui.compare.actionDone', { title: actionTitle(T.M, x.id), date: T.shortDay(x.markedDoneOn) })}</li>)}</ul>
        ) : null}
      </div>

      {GROUPS.map((g) => <Group key={g} T={T} c={c} group={g} locale={b.locale} />)}
      <p class="muted small">{T.M['ui.compare.counts']}</p>
    </div>
  );
}

function Side(p: { T: Texts; title: string; side: CompareSide; locale: ReportBundle['locale'] }) {
  const { T, side } = p;
  return (
    <div class="compare-side">
      <p class="compare-side-title">{p.title}</p>
      <p class="compare-side-range">{rangeText(T.M, { from: side.from, to: side.to }, p.locale)}</p>
      <p class="muted small">{T.t('ui.compare.workDays', { count: side.workDays, days: side.days })}</p>
      {side.noUse ? <Banner>{T.M['ui.compare.noUse']}</Banner> : null}
      {side.few ? <Banner kind="warn">{T.M['ui.compare.few']}</Banner> : null}
      {side.includesToday ? <p class="muted small">{T.M['ui.compare.today']}</p> : null}
      {side.unknownDays > 0 ? <p class="muted small">{T.t('ui.compare.unknown', { count: side.unknownDays, days: side.days })}</p> : null}
    </div>
  );
}

function Group(p: { T: Texts; c: PeriodComparison; group: CompareGroup; locale: ReportBundle['locale'] }) {
  const { T, c } = p;
  const rows = c.rows.filter((r) => r.group === p.group);
  const title = T.M[`ui.compare.group.${p.group}`];
  return (
    <Block id={`compare-${p.group}`} title={title}>
      <div class="table-scroll">
      <table class="chart-table compare-table">
        <caption class="sr-only">{title}</caption>
        <thead><tr><th scope="col">{T.M['ui.compare.col.what']}</th><th scope="col" class="n">{T.M['ui.compare.before']}</th><th scope="col" class="n">{T.M['ui.compare.after']}</th><th scope="col" class="n">{T.M['ui.compare.col.change']}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-id={r.id}>
              <th scope="row">{T.M[`ui.compare.row.${r.id}` as MessageId]}</th>
              <td class="n">{c.a.noUse ? <span class="muted">{T.M['ui.compare.noUseCell']}</span> : valueText(T, r, r.a, p.locale)}</td>
              <td class="n">{c.b.noUse ? <span class="muted">{T.M['ui.compare.noUseCell']}</span> : valueText(T, r, r.b, p.locale)}</td>
              <td class="n compare-change" data-dir={r.direction ?? 'none'}>{changeText(T, r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </Block>
  );
}

function valueText(T: Texts, r: CompareRow, v: number | null, locale: ReportBundle['locale']): string {
  if (v === null) return T.M['ui.compare.change.none'];
  switch (r.unit) {
    case 'tokens': return T.tokens(v);
    case 'share': return T.pct(v);
    case 'minutes': return T.t('ui.compare.minutes', { n: T.int(v) });
    case 'number': return formatDecimal(v, 1, locale);
    default: return T.int(v);
  }
}

/** The direction in words, with an arrow beside it: never color alone, and no row is called good or bad. */
function changeText(T: Texts, r: CompareRow): string {
  if (r.direction === null) return T.M['ui.compare.change.none'];
  if (r.direction === 'same') return T.M['ui.compare.change.same'];
  const arrow = r.direction === 'down' ? '↓' : '↑';
  const relative = r.unit === 'tokens' || r.unit === 'minutes' || r.unit === 'number';
  const words = relative && r.change !== null && r.change > MANY_PCT
    ? T.M['ui.compare.change.upMany']
    : relative && r.change !== null
    ? T.t(r.direction === 'down' ? 'ui.compare.change.down' : 'ui.compare.change.up', { pct: `${T.int(Math.abs(r.change))}%` })
    : T.M[r.direction === 'down' ? 'ui.compare.change.downPlain' : 'ui.compare.change.upPlain'];
  return `${arrow} ${words}`;
}
