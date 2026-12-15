// Ritmo (docs/09, seção 4.3). Experimental: faixa fixa no topo. Com um projeto escolhido, só entregas e retrabalho.
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import type { PeriodReport, ReportBundle } from '../data';
import type { Route } from '../route';
import { Banner, Block, Details, EmptyState } from '../components/basics';
import { DayCalendar, HBars, SplitBar, Stats, Table, Trend } from '../charts/charts';
import type { AiCtx } from '../components/ai-blocks';
import { NotThat, Repeated, Unfinished } from '../components/ai-blocks';
import { Line, PillarSummary, projectOf, Scoped, SectionHead } from './common';
import { insightLines } from '../../../plugins/claudin/src/report/insight-lines';

export function Performance(p: { b: ReportBundle; period: PeriodReport; route: Route; ai: { running: boolean; stalled: boolean } }) {
  const T = useTexts();
  const { b, period } = p;
  const plan = b.billing?.kind === 'plan';
  const project = projectOf(period, p.route);
  const L = insightLines(T.M, period, plan);
  const m = period.performance;
  const i = period.insights;
  const c: AiCtx = { b, periodId: period.id, running: p.ai.running, stalled: p.ai.stalled };
  const git = project ? project.git : null;
  const deliveries = git ? git.deliveries : m.deliveries;
  const reworkPct = git ? git.reworkPct : m.reworkPct;
  const promptsPerDelivery = project ? project.promptsPerDelivery : null;

  return (
    <div class="section enter">
      <SectionHead b={b} project={project} title={T.M['ui.perf.title']} lead={T.M['ui.perf.lead']} />
      <Banner>{T.M['ui.perf.experimental']}</Banner>
      <PillarSummary b={b} period={period} route={p.route} pillar="performance" project={project} />

      <Scoped project={project} perProject={false} id="perf-rhythm" title={T.M['ui.perf.rhythm.title']}>
        <Block id="perf-rhythm" title={T.M['ui.perf.rhythm.title']}>
          <Line h={L.a5} />
          {L.n16 ? <p class="muted">{T.headline(L.n16)}</p> : null}
          <DayCalendar title={T.M['ui.perf.calendar']} head={[T.M['ui.table.day'], T.M['ui.table.value']]} weekdays={[0, 1, 2, 3, 4, 5, 6].map((d) => T.M[`ui.weekday.${d}` as MessageId].charAt(0).toLocaleUpperCase())}
            days={period.spend.byDay.map((d) => ({ label: T.day(d.day), weekday: new Date(`${d.day}T00:00:00Z`).getUTCDay(), active: d.calls > 0, shown: T.M[d.calls > 0 ? 'ui.perf.calendar.on' : 'ui.perf.calendar.off'] }))} />
        </Block>
      </Scoped>

      <Scoped project={project} perProject={false} id="perf-time" title={T.M['ui.perf.time.title']}>
        <Block id="perf-time" title={T.M['ui.perf.time.title']} lead={m.activeMinutes !== null ? T.t('ui.perf.time.total', { min: Math.round(m.activeMinutes) }) : undefined}>
          {m.split ? (
            <SplitBar title={T.M['ui.perf.time.title']} head={[T.M['ui.table.name'], T.M['ui.table.minutes']]} parts={[
              { label: T.M['ui.perf.time.model'], value: m.split.modelMinutes, shown: `${T.int(Math.round(m.split.modelMinutes))} min` },
              { label: T.M['ui.perf.time.tool'], value: m.split.toolMinutes, shown: `${T.int(Math.round(m.split.toolMinutes))} min` },
              { label: T.M['ui.perf.time.user'], value: m.split.userMinutes, shown: `${T.int(Math.round(m.split.userMinutes))} min` },
            ]} />
          ) : <EmptyState>{T.M['insight.missing']}</EmptyState>}
        </Block>
      </Scoped>

      <Scoped project={project} perProject={false} id="perf-waiting" title={T.M['ui.perf.waiting.title']}>
        <Block id="perf-waiting" title={T.M['ui.perf.waiting.title']}>
          <Line h={L.n10} />
          {i.waiting && i.waiting.byActivity.length > 0 ? (
            <HBars title={T.M['ui.perf.waiting.title']} head={[T.M['ui.table.name'], T.M['ui.table.minutes']]}
              points={i.waiting.byActivity.map((x) => ({ label: T.M[`ui.activity.${x.activity}` as MessageId], value: x.minutes, shown: `${T.int(Math.round(x.minutes))} min` }))} />
          ) : i.waiting ? <p class="muted">{T.M['ui.perf.waiting.none']}</p> : null}
        </Block>
      </Scoped>

      <Scoped project={project} perProject={false} id="perf-slow" title={T.M['ui.perf.slow.title']}>
        <Block id="perf-slow" title={T.M['ui.perf.slow.title']}>
          {m.modelSecondsByBand.filter((x) => x.calls > 0).length > 1 ? (
            <Trend title={T.M['ui.perf.slow.chart']} head={[T.M['ui.table.name'], T.M['ui.table.seconds']]}
              points={m.modelSecondsByBand.filter((x) => x.calls > 0).map((x) => ({ label: T.M[`ui.band.${x.band}` as MessageId] ?? x.band, value: x.medianSeconds, shown: T.t('ui.perf.seconds', { n: Math.round(x.medianSeconds) }) }))} />
          ) : <EmptyState>{T.M['insight.missing']}</EmptyState>}
        </Block>
      </Scoped>

      <Block id="perf-deliveries" title={T.M['ui.perf.deliveries.title']}>
        <p class="block-lead">{reworkPct !== null ? T.t('ui.perf.deliveries.line', { count: deliveries, pct: reworkPct }) : T.t('ui.perf.deliveries.count', { count: deliveries })}</p>
        {project && !project.git.available ? <p class="muted">{T.M['state.noGit']}</p> : null}
        {promptsPerDelivery !== null ? <p class="muted">{T.t('insight.n5.back-and-forth', { n: promptsPerDelivery })}</p> : null}
      </Block>

      {project ? null : <><Repeated c={c} /><NotThat c={c} /><Unfinished c={c} /></>}

      <Scoped project={project} perProject={false} id="perf-publish" title={T.M['ui.perf.publish.title']}>
        <Block id="perf-publish" title={T.M['ui.perf.publish.title']}>
          <p class="block-lead">{i.publishes.events === 0 || m.publishesWithoutCheckPct === null ? T.M['ui.perf.publish.none'] : T.t('ui.perf.publish.line', { count: i.publishes.events, pct: m.publishesWithoutCheckPct })}</p>
        </Block>
      </Scoped>

      <Scoped project={project} perProject={false} id="perf-small" title={T.M['ui.perf.failures.title']}>
        <div class="grid-3">
          <Block id="perf-failures" title={T.M['ui.perf.failures.title']}><Line h={L.n9} lead={false} /></Block>
          <Block id="perf-alone" title={T.M['ui.perf.alone.title']}><Line h={L.n6} lead={false} /></Block>
          <Block id="perf-parallel" title={T.M['ui.perf.parallel.title']}><Line h={L.n13} lead={false} /></Block>
        </div>
      </Scoped>

      {project ? null : (
        <section class="block" id="perf-details">
          <Details>
            {m.slowestPrograms.length > 0 ? (
              <Table caption={T.M['ui.perf.details.programs']} head={[T.M['ui.table.program'], T.M['ui.table.runs'], T.M['ui.table.minutes']]}
                rows={m.slowestPrograms.map((x) => [x.program, T.int(x.runs), T.int(Math.round(x.totalMinutes))])} />
            ) : null}
            <Stats items={[
              { value: T.int(m.multiDaySessions), label: T.M['ui.perf.details.multiDay'] },
              { value: T.int(m.longPauses), label: T.M['ui.perf.details.longPauses'] },
              { value: T.int(m.compactions), label: T.M['ui.perf.details.compactions'] },
            ]} />
          </Details>
        </section>
      )}
    </div>
  );
}

