// Evolução (docs/09, seção 4.5): pelos dias guardados nesta máquina, com escala própria (3 meses, 6 meses, tudo).
// As séries vêm prontas do núcleo (report/evolution.ts); aqui só a escolha da escala e o desenho.
import { useState } from 'preact/hooks';
import { useTexts } from '../context';
import type { ReportBundle } from '../data';
import { localDay } from '../data';
import type { Route } from '../route';
import { Banner, Block, EmptyState } from '../components/basics';
import { AiBlock } from '../components/ai';
import { comparisonText } from '../components/cards';
import { DayBars, StackRows, Trend } from '../charts/charts';
import type { Point } from '../charts/charts';
import { evolutionSeries } from '../../../plugins/claudin/src/report/evolution';
import type { EvolutionRange, SeriesPoint } from '../../../plugins/claudin/src/report/evolution';
import { actionTitle } from '../../../plugins/claudin/src/report/text';

const RANGES: EvolutionRange[] = ['3m', '6m', 'all'];

export function Evolution(p: { b: ReportBundle; route: Route; ai: { running: boolean; stalled: boolean } }) {
  const T = useTexts();
  const { b } = p;
  const [range, setRange] = useState<EvolutionRange>('3m');
  const plan = b.billing?.kind === 'plan';
  const project = p.route.project;
  const s = evolutionSeries({ days: b.days, range, today: localDay(b, b.generatedAt), plan, projectId: project, marks: b.actionsLog, topicTrend: b.anonymous ? [] : b.ai.topicTrend });
  const week = (k: string) => T.shortDay(k);
  const pts = (xs: SeriesPoint[], shown: (v: number) => string, label = week): Point[] => xs.map((x) => ({ label: label(x.key), value: x.value, shown: shown(x.value) }));
  const money = (v: number) => (plan ? T.tokens(v) : T.usd(v));
  const marks = (xs: SeriesPoint[]) => s.marks.map((m) => ({ index: xs.findIndex((x) => x.key === m.key), label: T.t('ui.evo.mark', { title: actionTitle(T.M, m.id) }) }));
  const none = <EmptyState>{T.M['ui.evo.none']}</EmptyState>;
  const showTopics = !b.anonymous && b.ai.consent === 'granted' && s.topics.months.length > 0;

  return (
    <div class="section enter">
      <header class="section-head">
        <h1>{T.M['ui.evo.title']}</h1>
        <p class="lede">{T.M['ui.evo.lead']}</p>
        <div class="segmented" role="group" aria-label={T.M['ui.evo.range.label']}>
          {RANGES.map((r) => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{T.M[`ui.evo.range.${r}`]}</button>)}
        </div>
      </header>
      {s.measuredDays < 14 ? <Banner>{T.M['ui.evo.young']}</Banner> : null}

      <Block id="evo-cost" title={T.M[plan ? 'ui.evo.cost.title.plan' : 'ui.evo.cost.title']}>
        {s.perActiveDay.length > 1 ? <Trend title={T.M[plan ? 'ui.evo.cost.title.plan' : 'ui.evo.cost.title']} head={[T.M['ui.table.week'], T.M['ui.table.value']]} points={pts(s.perActiveDay, money)} marks={marks(s.perActiveDay)} /> : none}
      </Block>

      <Block id="evo-long" title={T.M['ui.evo.long.title']}>
        {s.longShare.length > 1 ? <Trend title={T.M['ui.evo.long.title']} head={[T.M['ui.table.week'], T.M['ui.table.share']]} points={pts(s.longShare, (v) => T.pct(v))} marks={marks(s.longShare)} max={100} /> : none}
      </Block>

      {project ? null : (
        <div class="grid-2">
          <Block id="evo-guards" title={T.M['ui.evo.guards.title']}>
            {s.guards.length > 1 ? <Trend step title={T.M['ui.evo.guards.title']} head={[T.M['ui.table.day'], T.M['ui.table.count']]} points={pts(s.guards, (v) => T.int(v))} /> : none}
          </Block>
          <Block id="evo-broad" title={T.M['ui.evo.broad.title']}>
            {s.broadRules.length > 1 ? <Trend step title={T.M['ui.evo.broad.title']} head={[T.M['ui.table.day'], T.M['ui.table.count']]} points={pts(s.broadRules, (v) => T.int(v))} /> : none}
          </Block>
        </div>
      )}

      <Block id="evo-deliveries" title={T.M['ui.evo.deliveries.title']}>
        {s.deliveries.length > 1 && s.deliveries.some((x) => x.value > 0) ? <DayBars title={T.M['ui.evo.deliveries.title']} head={[T.M['ui.table.week'], T.M['ui.table.count']]} points={pts(s.deliveries, (v) => T.int(v))} /> : none}
      </Block>

      {showTopics ? (
        <AiBlock id="evo-topics" title={T.M['ui.evo.topics.title']} analysis="i2" running={false} stalled={false}>
          <StackRows title={T.M['ui.evo.topics.title']} head={[T.M['ui.table.topic'], T.M['ui.table.share']]}
            names={[...s.topics.names, T.M['ui.other']]}
            rows={s.topics.months.map((m) => ({ label: m.month, parts: m.parts.map((x) => ({ value: x.pct, shown: plan ? T.pct(x.pct) : `${T.usd(x.value)} · ${T.pct(x.pct)}` })) }))} />
        </AiBlock>
      ) : null}

      {plan && !project && s.planWeek.length > 0 ? (
        <Block id="evo-plan" title={T.M['ui.evo.plan.title']}>
          {s.planWeek.length > 1 ? <Trend title={T.M['ui.evo.plan.title']} head={[T.M['ui.table.day'], T.M['ui.table.value']]} points={pts(s.planWeek, (v) => T.pct(v))} max={100} /> : none}
          <p class="muted small">{T.M['ui.spend.plan.historyNote']}</p>
        </Block>
      ) : null}

      {!project && s.before.length > 0 ? (
        <Block id="evo-before" title={T.M['ui.evo.before.title']}>
          <DayBars neutral title={T.M['ui.evo.before.chart']} head={[T.M['ui.table.week'], T.M['ui.table.count']]} points={pts(s.before, (v) => T.int(v))} />
          <p class="muted small">{T.M['ui.evo.before.chart']}</p>
        </Block>
      ) : null}

      {b.actionsLog.length > 0 ? (
        <Block id="evo-following" title={T.M['ui.evo.following.title']}>
          <ul class="plain-list">{b.actionsLog.map((a) => <li key={a.id}><span>{actionTitle(T.M, a.id)}</span><span class="muted">{comparisonText(a.comparison, T)}</span></li>)}</ul>
        </Block>
      ) : null}
    </div>
  );
}
