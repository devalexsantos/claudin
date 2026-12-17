// Home (docs/09, section 4.1): how am I doing, why, what do I do. Three ratings, Week reading, three actions,
// those being followed and what was not checked.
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

      {project ? null : <SavingsHero b={b} period={period} route={p.route} />}

      <div class="grid-3">
        {PILLARS.map((pillar) => (
          <RatingCard key={pillar} pillar={pillar} result={ratings ? ratings[pillar] : null}>
            {pillar === 'spend' && !project ? <SpendExtras b={b} period={period} plan={plan} /> : null}
          </RatingCard>
        ))}
      </div>
      {project ? <p class="muted small">{T.M['ui.project.generalNote']}</p> : null}

      {aiLine ? <Banner>{T.t(aiLine, { done: b.ai.coverage.labeled, pending: b.ai.coverage.pending, total: b.ai.coverage.labeled + b.ai.coverage.pending })}</Banner> : null}
      <WeekReading b={b} ai={p.ai} />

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

/**
 * Token savings (D36): the highlight of Home. The possible savings come from the action that saves the most; the achieved
 * savings, from usage per working day before and after the first usage action marked as done. Numbers from the core (report/savings.ts).
 */
function SavingsHero(p: { b: ReportBundle; period: PeriodReport; route: Route }) {
  const T = useTexts();
  const s = p.period.savings;
  if (!s) return null;
  const a = s.achieved;
  return (
    <section class="savings-hero" id="savings" aria-labelledby="savings-title">
      <p class="eyebrow" id="savings-title">{T.M['ui.save.title']}</p>
      {s.possible ? (
        <>
          <p class="savings-big">
            <CountUp id={`save-${p.period.id}`} value={s.possible.pct} render={(v) => T.t(`ui.save.possible.${s.possible!.kind}`, { pct: v })} />
          </p>
          <p class="savings-from">
            {T.t('ui.save.from', { title: actionTitle(T.M, s.possible.actionId) })}{' '}
            <a href={routeHash({ ...p.route, section: 'actions', anchor: s.possible.actionId }, p.b.defaultPeriod)}>{T.M['ui.seeAction']}</a>
          </p>
        </>
      ) : <p class="savings-from">{T.M['ui.save.none']}</p>}
      {a ? (
        <p class={`savings-achieved${a.state === 'compared' && a.pct > 0 ? ' good' : ''}`}>
          {a.state === 'early' ? T.M['ui.save.early']
            : T.t(a.pct > 0 ? 'ui.save.achieved' : 'ui.save.notYet', { pct: a.pct, beforeTokens: a.beforeTokens, afterTokens: a.afterTokens })}
        </p>
      ) : null}
    </section>
  );
}

/** Token use card: plan limit (plan users, limit read now, all-projects report) and the per-day mini chart. */
function SpendExtras(p: { b: ReportBundle; period: PeriodReport; plan: boolean }) {
  const T = useTexts();
  const week = p.plan && p.b.scope.kind === 'global' ? weekWindow(p.b.claudeOwn?.planLimits ?? null) : null;
  const points: Point[] = p.period.spend.byDay.map((d) => ({ label: T.shortDay(d.day), value: d.tokens, shown: T.tokens(d.tokens) }));
  const level = p.period.ratings.spend.rating === 'red' ? 'red' : p.period.ratings.spend.rating === 'yellow' && p.period.ratings.spend.findings.includes('plan-pace') ? 'yellow' : 'normal';
  return (
    <>
      {week ? (
        <Progress title={T.M['ui.plan.title']} usedPct={week.usedPct} projectedPct={week.projectedPct} level={level}
          left={<CountUp id={`plan-used-${p.period.id}`} value={Math.round(week.usedPct)} render={(v) => T.t('ui.plan.used', { pct: v })} />}
          right={week.projectedPct !== null && week.projectedPct > week.usedPct ? T.t('ui.plan.pace', { pct: week.projectedPct }) : week.resetsAt ? T.t('ui.plan.resets', { when: formatWhen(localHourStamp(week.resetsAt, p.b.utcOffsetMinutes), T.L) }) : ''} />
      ) : null}
      <div class="spark">
        <Spark title={T.M['ui.spark.spend']} head={[T.M['ui.table.day'], T.M['ui.table.value']]} points={points} />
      </div>
    </>
  );
}

/** Week reading (I1): AI block, only with consent; skeleton while the analyses run. */
function WeekReading(p: { b: ReportBundle; ai: { running: boolean; stalled: boolean } }) {
  const T = useTexts();
  const { b } = p;
  if (b.anonymous || b.ai.consent !== 'granted') return null;
  const i1 = b.ai.analyses.find((a) => a.id === 'i1');
  const running = p.ai.running && (!i1 || i1.state === 'pending');
  if (!running && (!i1 || i1.state !== 'ready')) return null;
  const u = b.ai.usage;
  const usage = T.t('ai.usage', { tokens: u.thisRun.inputTokens + u.thisRun.outputTokens, monthTokens: u.thisMonth.inputTokens + u.thisMonth.outputTokens });
  return (
    <AiBlock id="week" title={T.M['ai.i1.title']} period={T.M['ai.period.7d']} analysis="i1" running={running} stalled={p.ai.stalled}
      footer={usage ? <p class="ai-usage">{usage}</p> : null}>
      {i1?.headline ? <p class="ai-highlight">{i1.headline}</p> : null}
      {i1?.body ? <p class="ai-text">{i1.body}</p> : null}
    </AiBlock>
  );
}
