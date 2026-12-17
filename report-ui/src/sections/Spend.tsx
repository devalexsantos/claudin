// Token use (docs/09, section 4.2). Everyone sees tokens and shares (D34, D36); dollars stay in "see details", as
// list price. Plan users also see the limit. With a project selected, only the blocks that exist per project (section 4.10).
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import type { PeriodReport, ReportBundle } from '../data';
import { localDay } from '../data';
import type { Route } from '../route';
import { Block, Details, EmptyState } from '../components/basics';
import { DayBars, HBars, Progress, SplitBar, Stats, Table, WeekGrid } from '../charts/charts';
import type { AiCtx } from '../components/ai-blocks';
import { TopicCost, WorkTypes } from '../components/ai-blocks';
import { capitalize, Line, PillarSummary, projectOf, Scoped, SectionHead } from './common';
import { insightLines, spendTotals } from '../../../plugins/claudin/src/report/insight-lines';
import { weekWindow, localHourStamp, localMinuteStamp } from '../../../plugins/claudin/src/metrics/billing';
import { formatWhen } from '../../../plugins/claudin/src/util/format';

const PARTS = ['dawn', 'morning', 'afternoon', 'evening'] as const;

export function Spend(p: { b: ReportBundle; period: PeriodReport; route: Route }) {
  const T = useTexts();
  const { b, period } = p;
  const plan = b.billing?.kind === 'plan';
  const project = projectOf(period, p.route);
  const L = insightLines(T.M, period);
  const tok = (n: number | null) => (n === null ? T.M['ui.notComputed'] : T.tokens(n));
  const totals = spendTotals(period);
  const c: AiCtx = { b, periodId: period.id };
  const today = localDay(b, b.generatedAt);

  const total = (
    <Block id="spend-total" title={T.M['ui.spend.total.title']}>
      {project ? (
        <Stats items={[{ value: T.tokens(project.tokens), label: T.M['ui.spend.total.period'] }]} />
      ) : (
        <>
          <Stats items={[
            { value: tok(totals.period), label: T.M['ui.spend.total.period'] },
            { value: tok(totals.perDay), label: T.M['ui.spend.total.perDay'] },
            { value: tok(totals.perHour), label: T.M['ui.spend.total.perHour'] },
          ]} />
          <DayBars title={T.M['ui.spark.spend']} head={[T.M['ui.table.day'], T.M['ui.table.value']]} todayLabel={T.shortDay(today)}
            points={period.spend.byDay.map((d) => ({ label: T.shortDay(d.day), value: d.tokens, shown: T.tokens(d.tokens) }))} />
        </>
      )}
    </Block>
  );

  return (
    <div class="section enter">
      <SectionHead b={b} project={project} title={T.M['ui.spend.title']} lead={T.M[plan ? 'ui.spend.lead.plan' : 'ui.spend.lead']} />
      <PillarSummary b={b} period={period} route={p.route} pillar="spend" project={project} />
      {plan ? <PlanLimit b={b} period={period} oneProject={b.scope.kind === 'project' || project !== null} /> : null}
      {total}

      <Scoped project={project} perProject={false} id="spend-where" title={T.M['ui.spend.where.title']}>
        <Block id="spend-where" title={T.M['ui.spend.where.title']}>
          <Line h={L.a1} />
          {period.spend.whereItWent ? (
            <SplitBar title={T.M['ui.spend.where.title']} head={[T.M['ui.table.name'], T.M['ui.table.share']]} parts={[
              { label: T.M['ui.spend.where.long'], value: period.spend.whereItWent.longConversationsPct, shown: T.pct(period.spend.whereItWent.longConversationsPct) },
              { label: T.M['ui.spend.where.pause'], value: period.spend.whereItWent.rereadAfterPausePct, shown: T.pct(period.spend.whereItWent.rereadAfterPausePct) },
              { label: T.M['ui.spend.where.helpers'], value: period.spend.whereItWent.helpersPct, shown: T.pct(period.spend.whereItWent.helpersPct) },
              { label: T.M['ui.spend.where.rest'], value: period.spend.whereItWent.restPct, shown: T.pct(period.spend.whereItWent.restPct) },
            ]} />
          ) : null}
        </Block>
      </Scoped>

      {project ? null : <><TopicCost c={c} /><WorkTypes c={c} /></>}

      <Scoped project={project} perProject={false} id="spend-new" title={T.M['ui.spend.new.title']}>
        <Block id="spend-new" title={T.M['ui.spend.new.title']}>
          <Line h={L.n3} />
          {period.insights.newVsReread ? (
            <SplitBar title={T.M['ui.spend.new.title']} head={[T.M['ui.table.name'], T.M['ui.table.share']]} parts={[
              { label: T.M['ui.spend.new.new'], value: period.insights.newVsReread.newWorkPct, shown: T.pct(period.insights.newVsReread.newWorkPct) },
              { label: T.M['ui.spend.new.reread'], value: period.insights.newVsReread.rereadPct, shown: T.pct(period.insights.newVsReread.rereadPct) },
              { label: T.M['ui.spend.new.rewrite'], value: period.insights.newVsReread.rewritePct, shown: T.pct(period.insights.newVsReread.rewritePct) },
            ]} />
          ) : null}
        </Block>
      </Scoped>

      <TopSessions b={b} period={period} project={project} line={project ? null : L.n2} />

      <Scoped project={project} perProject={false} id="spend-base" title={T.M['ui.spend.base.title']}>
        <Block id="spend-base" title={T.M['ui.spend.base.title']}>
          <Line h={L.n15} />
          {period.insights.startingWeight.trend ? <p class="muted">{T.M[`ui.spend.base.trend.${period.insights.startingWeight.trend}` as MessageId]}</p> : null}
        </Block>
      </Scoped>

      <Block id="spend-delivery" title={T.M['ui.spend.delivery.title']}>
        {project ? (
          project.tokensPerDelivery === null ? <EmptyState>{T.M['ui.spend.delivery.none']}</EmptyState>
            : <Stats items={[{ value: tok(project.tokensPerDelivery), label: T.M['ui.spend.delivery.title'] }]} />
        ) : (
          <>
            {L.n1 ? <Line h={L.n1} /> : <EmptyState>{T.M['ui.spend.delivery.none']}</EmptyState>}
            {period.projects.filter((x) => x.tokensPerDelivery !== null).length > 1 ? (
              <HBars title={T.M['ui.spend.delivery.byProject']} head={[T.M['ui.project.label'], T.M['ui.table.value']]}
                points={period.projects.filter((x) => x.tokensPerDelivery !== null).map((x) => {
                  const v = x.tokensPerDelivery as number;
                  return { label: x.name, value: v, shown: tok(v) };
                })} />
            ) : null}
          </>
        )}
      </Block>

      <Scoped project={project} perProject={false} id="spend-week" title={T.M['ui.spend.week.title']}>
        <Block id="spend-week" title={T.M['ui.spend.week.title']}>
          <Line h={L.n4} />
          {period.insights.weekMap ? (
            <WeekGrid title={L.n4 ? capitalize(T.headline(L.n4)) : T.M['ui.spend.week.title']} head={[T.M['ui.table.when'], T.M['ui.table.value']]}
              rows={[1, 2, 3, 4, 5, 6, 0].map((d) => T.M[`ui.weekday.${d}` as MessageId])} cols={PARTS.map((x) => T.M[`ui.part.${x}`])}
              cells={period.insights.weekMap.map((cell) => {
                const v = cell.tokens;
                const shown = T.tokens(cell.tokens);
                const where = `${T.M[`ui.weekday.${cell.weekday}` as MessageId]}, ${T.M[`ui.part.${cell.part}`]}`;
                return { row: (cell.weekday + 6) % 7, col: PARTS.indexOf(cell.part), value: v, shown, label: `${where}: ${shown}` };
              })} />
          ) : null}
        </Block>
      </Scoped>

      <Scoped project={project} perProject={false} id="spend-model" title={T.M['ui.spend.model.title']}>
        <Block id="spend-model" title={T.M['ui.spend.model.title']}>
          <Line h={L.n8} />
          {L.n8small ? <Line h={L.n8small} lead={false} /> : null}
          {period.insights.modelMix ? (
            <HBars title={T.M['ui.spend.model.title']} head={[T.M['ui.table.model'], T.M['ui.table.share']]}
              points={period.insights.modelMix.byTier.map((t) => ({ label: T.M[`ui.tier.${t.tier}` as MessageId] ?? t.tier, value: t.costPct, shown: T.pct(t.costPct) }))} />
          ) : null}
        </Block>
      </Scoped>

      {!project && period.spend.extensions.length > 0 ? (
        <Block id="spend-ext" title={T.M['ui.spend.ext.title']} lead={T.M['ui.spend.ext.note']}>
          <HBars title={T.M['ui.spend.ext.title']} head={[T.M['ui.table.name'], T.M['ui.table.share']]}
            points={period.spend.extensions.map((e) => ({ label: `${e.name} · ${T.M[`ui.ext.${e.kind}` as MessageId]}`, value: e.costPct ?? e.tokensPct, shown: T.pct(e.costPct ?? e.tokensPct) }))} />
        </Block>
      ) : null}

      <Scoped project={project} perProject={false} id="spend-activity" title={T.M['ui.spend.activity.title']}>
        <Block id="spend-activity" title={T.M['ui.spend.activity.title']}>
          <HBars title={T.M['ui.spend.activity.title']} head={[T.M['ui.table.name'], T.M['ui.table.share']]}
            points={period.spend.byActivity.map((a) => ({ label: T.M[`ui.activity.${a.activity}` as MessageId], value: a.tokensPct, shown: T.pct(a.tokensPct) }))} />
        </Block>
      </Scoped>

      {project ? null : <SpendDetails b={b} period={period} plan={plan} repriced={L.n8repriced} />}
    </div>
  );
}

/**
 * Plan limit, as Claude reported it when the report was made: the 5-hour session and the week, each with when it
 * resets (the week also with the pace). No history: the limit is only known on the days a report ran, so a line
 * between those days would draw a curve that did not happen. It is the account's limit, in any project.
 */
function PlanLimit(p: { b: ReportBundle; period: PeriodReport; oneProject: boolean }) {
  const T = useTexts();
  const limits = p.b.claudeOwn?.planLimits ?? null;
  const session = limits?.windows.find((w) => w.id === 'five_hour') ?? null;
  const week = weekWindow(limits);
  if (!limits || (!session && !week)) return null;
  const r = p.period.ratings.spend;
  const weekLevel = r.rating === 'red' ? 'red' : r.rating === 'yellow' && r.findings.includes('plan-pace') ? 'yellow' : 'normal';
  const resets = (w: { resetsAt: string | null }) => (w.resetsAt ? T.t('ui.plan.resets', { when: formatWhen(localHourStamp(w.resetsAt, p.b.utcOffsetMinutes), T.L) }) : '');
  return (
    <Block id="spend-plan" title={T.M['ui.spend.plan.title']}>
      {session ? (
        <div class="plan-window">
          <h3 class="plan-name">{T.M['ui.plan.session']}</h3>
          <Progress title={T.M['ui.plan.session']} usedPct={session.usedPct} projectedPct={null} level="normal"
            left={T.t('ui.plan.used', { pct: Math.round(session.usedPct) })} right={resets(session)} />
        </div>
      ) : null}
      {week ? (
        <div class="plan-window">
          <h3 class="plan-name">{T.M['ui.plan.week']}</h3>
          <Progress title={T.M['ui.plan.week']} usedPct={week.usedPct} projectedPct={week.projectedPct} level={weekLevel}
            left={T.t('ui.plan.used', { pct: Math.round(week.usedPct) })}
            right={[week.projectedPct !== null && week.projectedPct > week.usedPct ? T.t('ui.plan.pace', { pct: week.projectedPct }) : '', resets(week)].filter(Boolean).join(' · ')} />
        </div>
      ) : null}
      <p class="muted small">{T.t('ui.plan.readAt', { when: formatWhen(localMinuteStamp(limits.readAt, p.b.utcOffsetMinutes), T.L) })}{p.oneProject ? ` ${T.M['ui.plan.account']}` : ''}</p>
    </Block>
  );
}

function TopSessions(p: { b: ReportBundle; period: PeriodReport; project: { id: string } | null; line: ReturnType<typeof insightLines>['n2'] }) {
  const T = useTexts();
  const list = (p.period.insights.topSessions ?? []).filter((s) => !p.project || s.projectId === p.project.id);
  const title = T.M['ui.spend.top.title'];
  return (
    <Block id="spend-top" title={title}>
      {p.line ? <Line h={p.line} /> : null}
      {list.length === 0 ? <EmptyState>{T.M['insight.missing']}</EmptyState> : (
        <div class="top-cards">{list.map((s) => {
          const name = p.period.projects.find((x) => x.id === s.projectId)?.name ?? '';
          return (
            <article class="top-card" key={s.rank} aria-label={`${s.rank}. ${T.day(s.day)}`}>
              <span class="muted small">{T.day(s.day)}{name ? ` · ${name}` : ''}</span>
              <span class="big num">{T.tokens(s.tokens)}</span>
              <span class="small">{T.t('ui.spend.top.calls', { count: s.calls })}</span>
              {s.activeMinutes !== null ? <span class="small">{T.t('ui.spend.top.minutes', { min: Math.round(s.activeMinutes) })}</span> : null}
              <span class="small">{T.t('ui.spend.top.context', { contextTokens: s.maxContextTokens })}</span>
              <span class="small">{s.days === 1 ? T.M['ui.spend.top.days.one'] : T.t('ui.spend.top.days', { days: s.days })}</span>
            </article>
          );
        })}</div>
      )}
    </Block>
  );
}

/** See details: volume by kind, by model and by conversation size, and the list-price dollars (D36: only here and in About). */
function SpendDetails(p: { b: ReportBundle; period: PeriodReport; plan: boolean; repriced: ReturnType<typeof insightLines>['n8repriced'] }) {
  const T = useTexts();
  const s = p.period.spend;
  const usdHead = T.M[p.plan ? 'ui.spend.details.planUsd' : 'ui.table.cost'];
  const usd = (n: number | null) => (n === null ? T.M['ui.notComputed'] : T.usd(n));
  return (
    <section class="block" id="spend-details">
      <Details>
        <Table caption={T.M['ui.spend.details.volume']} head={[T.M['ui.table.name'], T.M['ui.table.volume']]} rows={[
          [T.M['ui.volume.input'], T.tokens(s.tokens.input)],
          [T.M['ui.volume.cacheWrite'], T.tokens(s.tokens.cacheWrite5m + s.tokens.cacheWrite1h)],
          [T.M['ui.volume.cacheRead'], T.tokens(s.tokens.cacheRead)],
          [T.M['ui.volume.output'], T.tokens(s.tokens.output)],
        ]} />
        <Table caption={T.M['ui.spend.details.byModel']} head={[T.M['ui.table.model'], T.M['ui.table.calls'], T.M['ui.table.volume'], usdHead]}
          rows={s.byModel.map((m) => [m.model, T.int(m.calls), T.tokens(m.tokens), usd(m.costUsd)])} />
        <Table caption={T.M['ui.spend.details.bands']} head={[T.M['ui.table.name'], T.M['ui.table.calls'], T.M['ui.table.volume'], usdHead]}
          rows={s.contextBands.filter((x) => x.calls > 0).map((x) => [T.M[`ui.band.${x.band}` as MessageId] ?? x.band, T.int(x.calls), T.tokens(x.tokens), usd(x.costUsd)])} />
        <p class="muted small">{T.M['ui.spend.details.usdTotal']}: {usd(s.costUsd.total)} · {usdHead}</p>
        {!p.plan && p.repriced ? <p class="muted small">{T.headline(p.repriced)}</p> : null}
        <p class="muted small">{T.M['ui.about.prices']} {T.day(p.b.prices.verifiedAt.slice(0, 10))}</p>
      </Details>
    </section>
  );
}
