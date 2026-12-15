// Início (docs/09, seção 4.1): como estou, por que, o que eu faço. Três notas, Leitura da semana, três ações,
// em acompanhamento e o que não foi verificado.
import { useTexts } from '../context';
import type { Texts } from '../i18n';
import type { PeriodReport, ReportBundle } from '../data';
import { localDay } from '../data';
import type { Route } from '../route';
import { routeHash } from '../route';
import { Banner, Block } from '../components/basics';
import { ActionCard, RatingCard, comparisonText } from '../components/cards';
import { AiBlock, aiStateLine } from '../components/ai';
import { CountUp } from '../components/CountUp';
import { Progress, Spark } from '../charts/charts';
import type { Point } from '../charts/charts';
import { PILLARS } from '../../../plugins/claudin/src/scale/ratings';
import { weekWindow, localHourStamp } from '../../../plugins/claudin/src/metrics/billing';
import { formatWhen } from '../../../plugins/claudin/src/util/format';
import { actionTitle } from '../../../plugins/claudin/src/report/text';
import { readingStates } from '../../../plugins/claudin/src/report/states';

export function Home(p: { b: ReportBundle; period: PeriodReport; route: Route; ai: { running: boolean; stalled: boolean } }) {
  const T = useTexts();
  const { b, period } = p;
  const project = p.route.project ? period.projects.find((x) => x.id === p.route.project) ?? null : null;
  const ratings = project ? project.ratings : period.ratings;
  const plan = b.billing?.kind === 'plan';
  const first = period.actions.filter((a) => !a.following).slice(0, 3);
  const following = period.actions.filter((a) => a.following);
  const aiLine = aiStateLine(b);
  return (
    <div class="section enter">
      <header class="section-head">
        <p class="eyebrow">{b.scope.kind === 'project' ? T.t('ui.scope.project', { name: b.scope.name }) : T.M['ui.scope.global']}</p>
        <h1>{T.M['ui.home.title']}</h1>
        <p class="lede num">{windowLine(b, period, T)}</p>
      </header>
      {b.anonymous ? <Banner>{T.M['ui.anon']}</Banner> : null}
      {b.diagnostics.syncIncomplete ? <Banner kind="warn">{T.M['state.syncIncomplete']}</Banner> : null}
      {readingStates(b).map((h) => <Banner key={h.id} kind="warn">{T.headline(h)}</Banner>)}
      {period.calls < 20 && period.calls > 0 ? <Banner>{T.M['state.fewCalls']}</Banner> : null}

      <div class="grid-3">
        {PILLARS.map((pillar) => (
          <RatingCard key={pillar} pillar={pillar} result={ratings ? ratings[pillar] : null}>
            {pillar === 'spend' && !project ? <SpendExtras b={b} period={period} plan={plan} /> : null}
          </RatingCard>
        ))}
      </div>
      {project ? <p class="muted small">{T.M['ui.project.generalNote']}</p> : null}

      {aiLine ? <Banner>{T.t(aiLine, { done: b.ai.coverage.labeled, total: b.ai.coverage.labeled + b.ai.coverage.pending })}</Banner> : null}
      <WeekReading b={b} ai={p.ai} plan={plan} />

      <Block id="do-first" title={T.M['ui.home.doFirst']} lead={first.length > 0 ? T.M['ui.home.doFirstLead'] : T.M['ui.actions.none']}
        aside={first.length > 0 ? <a href={routeHash({ ...p.route, section: 'actions', anchor: null }, b.defaultPeriod)}>{T.M['ui.home.allActions']}</a> : null}>
        {first.length > 0 ? <div class="action-list">{first.map((a) => <ActionCard key={a.id} action={a} />)}</div> : null}
      </Block>

      {following.length > 0 ? (
        <Block id="following" title={T.M['ui.home.following']}>
          <ul class="chips">{following.map((a) => {
            const log = b.actionsLog.find((x) => x.id === a.id);
            return <li key={a.id}>{actionTitle(T.M, a.id)}{log ? ` · ${comparisonText(log.comparison, T)}` : ''}</li>;
          })}</ul>
        </Block>
      ) : null}

      <Block id="not-verified" title={T.M['ui.home.notVerified']} lead={T.M['ui.home.notVerifiedLead']}>
        <ul class="chips">{b.notVerified.map((id) => <li key={id}>{T.M[`notVerified.${id}` as 'notVerified.plan-limits'] ?? id}</li>)}</ul>
      </Block>
    </div>
  );
}

function windowLine(b: ReportBundle, period: PeriodReport, T: Texts): string {
  const from = localDay(b, period.window.from);
  const to = localDay(b, new Date(Date.parse(period.window.to) - 1).toISOString());
  return T.t('ui.home.window', { from: T.shortDay(from), to: T.shortDay(to), active: period.window.activeDays });
}

/** Cartão de Gasto: limite do plano (quem tem plano, limite lido agora, relatório de tudo) e o mini-gráfico por dia. */
function SpendExtras(p: { b: ReportBundle; period: PeriodReport; plan: boolean }) {
  const T = useTexts();
  const week = p.plan && p.b.scope.kind === 'global' ? weekWindow(p.b.claudeOwn?.planLimits ?? null) : null;
  const points: Point[] = p.period.spend.byDay.map((d) => {
    const value = p.plan ? d.tokens : d.costUsd ?? 0;
    return { label: T.shortDay(d.day), value, shown: p.plan ? T.tokens(d.tokens) : d.costUsd === null ? '-' : T.usd(d.costUsd) };
  });
  const level = p.period.ratings.spend.rating === 'red' ? 'red' : p.period.ratings.spend.rating === 'yellow' && p.period.ratings.spend.findings.includes('plan-pace') ? 'yellow' : 'normal';
  return (
    <>
      {week ? (
        <Progress title={T.M['ui.plan.title']} usedPct={week.usedPct} projectedPct={week.projectedPct} level={level}
          left={<CountUp id={`plan-used-${p.period.id}`} value={Math.round(week.usedPct)} render={(v) => T.t('ui.plan.used', { pct: v })} />}
          right={week.projectedPct !== null && week.projectedPct > week.usedPct ? T.t('ui.plan.pace', { pct: week.projectedPct }) : week.resetsAt ? T.t('ui.plan.resets', { when: formatWhen(localHourStamp(week.resetsAt, p.b.utcOffsetMinutes), T.L) }) : ''} />
      ) : null}
      <div class="spark">
        <Spark title={T.M[p.plan ? 'ui.spark.spend.plan' : 'ui.spark.spend']} head={[T.M['ui.table.day'], T.M['ui.table.value']]} points={points} />
      </div>
    </>
  );
}

/** Leitura da semana (I1): bloco de IA, só com consentimento; esqueleto enquanto as análises rodam. */
function WeekReading(p: { b: ReportBundle; ai: { running: boolean; stalled: boolean }; plan: boolean }) {
  const T = useTexts();
  const { b } = p;
  if (b.anonymous || b.ai.consent !== 'granted') return null;
  const i1 = b.ai.analyses.find((a) => a.id === 'i1');
  const running = p.ai.running && (!i1 || i1.state === 'pending');
  if (!running && (!i1 || i1.state !== 'ready')) return null;
  const u = b.ai.usage;
  const usage = p.plan
    ? T.t('ai.usage.plan', { tokens: u.thisRun.inputTokens + u.thisRun.outputTokens, monthTokens: u.thisMonth.inputTokens + u.thisMonth.outputTokens })
    : u.thisRun.costUsd !== null && u.thisMonth.costUsd !== null ? T.t('ai.usage', { usd: u.thisRun.costUsd, usdMonth: u.thisMonth.costUsd }) : null;
  return (
    <AiBlock id="week" title={T.M['ai.i1.title']} period={T.M['ai.period.7d']} analysis="i1" running={running} stalled={p.ai.stalled}
      footer={usage ? <p class="ai-usage">{usage}</p> : null}>
      {i1?.headline ? <p class="ai-highlight">{i1.headline}</p> : null}
      {i1?.body ? <p class="ai-text">{i1.body}</p> : null}
    </AiBlock>
  );
}
