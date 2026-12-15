// Segurança (docs/09, seção 4.4). Nunca diz que algo está seguro: o rodapé fixo diz o contrário. Valor de chave nunca
// aparece; só o tipo, o arquivo e a linha. Com um projeto escolhido, ficam as senhas e chaves dele.
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import type { PeriodReport, ReportBundle } from '../data';
import type { Route } from '../route';
import { Block, EmptyState } from '../components/basics';
import { HBars, Stats } from '../charts/charts';
import type { AiCtx } from '../components/ai-blocks';
import { Risky } from '../components/ai-blocks';
import { Line, PillarSummary, projectOf, Scoped, SectionHead } from './common';
import type { Project } from './common';
import { insightLines } from '../../../plugins/claudin/src/report/insight-lines';

export function Safety(p: { b: ReportBundle; period: PeriodReport; route: Route; ai: { running: boolean; stalled: boolean } }) {
  const T = useTexts();
  const { b, period } = p;
  const project = projectOf(period, p.route);
  const L = insightLines(T.M, period, b.billing?.kind === 'plan');
  const s = period.safety;
  const i = period.insights;
  const c: AiCtx = { b, periodId: period.id, running: p.ai.running, stalled: p.ai.stalled };
  const hi = i.highImpact.byKind.filter((k) => k.count > 0);
  const sf = i.sensitiveFiles.byKind.filter((k) => k.edits > 0);
  const ext = s.thirdPartyExtensions.names;

  return (
    <div class="section enter">
      <SectionHead b={b} project={project} title={T.M['ui.safety.title']} lead={T.M['ui.safety.lead']} />
      <PillarSummary b={b} period={period} route={p.route} pillar="safety" project={project} />

      <Scoped project={project} perProject={false} id="safety-free" title={T.M['ui.safety.free.title']}>
        <Block id="safety-free" title={T.M['ui.safety.free.title']}>
          <Stats items={[
            { value: T.pct(s.unattendedSessionsPct ?? 0), label: T.M['ui.safety.n.unattended'] },
            { value: T.int(s.rules.broadRules), label: T.M['ui.safety.n.broad'] },
            { value: T.int(s.guards), label: T.M['ui.safety.n.guards'] },
          ]} />
        </Block>
      </Scoped>

      <Scoped project={project} perProject={false} id="safety-high" title={T.M['ui.safety.high.title']}>
        <Block id="safety-high" title={T.M['ui.safety.high.title']}>
          {hi.length === 0 ? <EmptyState>{T.M['ui.safety.high.none']}</EmptyState> : (
            <>
              <Line h={L.n11} />
              <ul class="plain-list">{hi.map((k) => (
                <li key={k.kind}><span>{T.M[`ui.hi.${k.kind}` as MessageId]}</span><span class="num"><b>{T.int(k.count)}</b>{k.inUnattendedMode > 0 ? <span class="muted"> · {T.t('ui.safety.high.unattended', { count: k.inUnattendedMode })}</span> : null}</span></li>
              ))}</ul>
            </>
          )}
        </Block>
      </Scoped>

      <Scoped project={project} perProject={false} id="safety-files" title={T.M['ui.safety.files.title']}>
        <Block id="safety-files" title={T.M['ui.safety.files.title']}>
          {sf.length === 0 ? <EmptyState>{T.M['ui.safety.files.none']}</EmptyState> : (
            <ul class="plain-list">{sf.map((k) => <li key={k.kind}><span>{T.M[`ui.sf.${k.kind}` as MessageId]}</span><span class="num">{T.t('ui.safety.files.line', { edits: k.edits, sessions: k.sessions })}</span></li>)}</ul>
          )}
        </Block>
      </Scoped>

      {project ? null : <Risky c={c} />}

      <Scoped project={project} perProject={false} id="safety-ext" title={T.M['ui.safety.ext.title']}>
        <Block id="safety-ext" title={T.M['ui.safety.ext.title']} lead={ext.length > 0 ? T.M['ui.safety.ext.question'] : undefined}>
          {ext.length === 0 ? <EmptyState>{T.M['ui.safety.ext.none']}</EmptyState> : (
            <ul class="plain-list">{ext.map((e, n) => (
              <li key={n}><span>{e.inline || !e.name ? T.M['ui.safety.ext.inline'] : e.name} <span class="muted small">· {T.M[`ui.ext.${e.kind}` as MessageId]}</span></span>{e.seesToolData ? <span class="tag">{T.M['ui.safety.ext.sees']}</span> : null}</li>
            ))}</ul>
          )}
        </Block>
      </Scoped>

      <Secrets period={period} project={project} />

      <Scoped project={project} perProject={false} id="safety-out" title={T.M['ui.safety.out.title']}>
        <Block id="safety-out" title={T.M['ui.safety.out.title']}>
          <Stats items={[
            { value: T.int(s.remote.change), label: T.M['ui.safety.n.remote'] },
            { value: T.int(s.dataSendingRequests), label: T.M['ui.safety.n.data'] },
            { value: T.int(s.webRequests), label: T.M['ui.safety.n.web'] },
          ]} />
        </Block>
      </Scoped>

      <Block id="safety-not-verified" title={T.M['ui.home.notVerified']} lead={T.M['ui.home.notVerifiedLead']}>
        <ul class="plain-list">{b.notVerified.map((id) => <li key={id}>{T.M[`notVerified.${id}` as 'notVerified.plan-limits'] ?? id}</li>)}</ul>
      </Block>

      <p class="footnote">{T.M['ui.safety.footer']}</p>
    </div>
  );
}

/** S8 e S9: tipo, arquivo e linha; nunca o valor. Por projeto, com as chaves vistas em conversa no fim. */
function Secrets(p: { period: PeriodReport; project: Project | null }) {
  const T = useTexts();
  const list = (p.project ? [p.project] : p.period.projects).filter((x) => (x.secrets?.likely ?? 0) > 0 || x.envFiles.tracked.length > 0);
  const history = p.project ? p.project.historySecrets : p.period.safety.historySecrets;
  const typeName = (t: string) => T.M[`ui.secret.${t}` as MessageId] ?? T.M['ui.secret.other'];
  const historyRows = Object.entries(history.byType).filter(([, n]) => n > 0);
  const empty = list.length === 0 && historyRows.length === 0;
  return (
    <Block id="safety-secrets" title={T.M['ui.safety.secrets.title']} lead={empty ? undefined : T.M['ui.safety.secrets.never']}>
      {empty ? <EmptyState>{T.M['ui.safety.secrets.none']}</EmptyState> : null}
      {list.map((x) => (
        <div key={x.id}>
          {p.project ? null : <h3 class="small">{x.name}</h3>}
          {x.secrets && x.secrets.likely > 0 ? <p>{T.t(x.secrets.likely === 1 ? 'safety.secret-in-repo.one' : 'safety.secret-in-repo', { count: x.secrets.likely })}</p> : null}
          {x.secrets && x.secrets.locations.length > 0 ? (
            <ul class="plain-list">{x.secrets.locations.map((l, n) => <li key={n}><code>{l.path}</code><span class="muted">{T.t('ui.safety.secrets.where', { type: typeName(l.type), line: l.line })}</span></li>)}</ul>
          ) : null}
          {x.envFiles.tracked.length > 0 ? <p class="muted">{T.t('ui.safety.secrets.env', { count: x.envFiles.tracked.length })}</p> : null}
        </div>
      ))}
      {historyRows.length > 0 ? (
        <><h3 class="small">{T.M['ui.safety.secrets.history']}</h3><HBars title={T.M['ui.safety.secrets.history']} head={[T.M['ui.table.name'], T.M['ui.table.count']]}
          points={historyRows.map(([t, n]) => ({ label: typeName(t), value: n, shown: T.int(n) }))} /></>
      ) : null}
    </Block>
  );
}
