// What Claude says (docs/09, section 4.7): the /insights report, with labels translated by table, and the translations
// by the user's AI (I10, AI block). Without data, it shows how to generate it. Does not follow the bar's period.
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import type { ReportBundle } from '../data';
import { Banner, Block, EmptyState } from '../components/basics';
import { HBars } from '../charts/charts';
import type { AiCtx } from '../components/ai-blocks';
import { Translations } from '../components/ai-blocks';

const GROUPS = [
  ['outcomes', 'own.outcome', 'ui.claude.outcomes'],
  ['helpfulness', 'own.helpfulness', 'ui.claude.helpfulness'],
  ['friction', 'own.friction', 'ui.claude.friction'],
  ['sessionTypes', 'own.sessionType', 'ui.claude.sessionTypes'],
  ['primarySuccess', 'own.primarySuccess', 'ui.claude.primarySuccess'],
  ['satisfaction', 'own.satisfaction', 'ui.claude.satisfaction'],
] as const;

export function ClaudeSays(p: { b: ReportBundle; ai: { running: boolean; stalled: boolean } }) {
  const T = useTexts();
  const { b } = p;
  const own = b.claudeOwn?.insights ?? null;
  const c: AiCtx = { b, periodId: b.defaultPeriod, running: p.ai.running, stalled: p.ai.stalled };
  return (
    <div class="section enter">
      <header class="section-head"><h1>{T.M['ui.claude.title']}</h1></header>
      <Banner>{T.M['ui.claude.banner']}</Banner>
      {!own ? <EmptyState>{T.M['insight.a6.none']}</EmptyState> : (
        <>
          <p class="lede">
            {own.reportDate ? T.t('ui.claude.date', { day: own.reportDate.slice(0, 10), count: own.sessionsAnalyzed }) : T.t('ui.claude.count', { count: own.sessionsAnalyzed })}
          </p>
          {own.reportPath && !b.anonymous ? <p><a href={fileUrl(own.reportPath)} rel="noreferrer">{T.M['ui.claude.open']}</a></p> : null}
          <div class="grid-2">
            {GROUPS.map(([key, prefix, title]) => {
              const rows = own[key];
              if (rows.length === 0) return null;
              return (
                <Block key={key} id={`claude-${key}`} title={T.M[title]}>
                  <HBars title={T.M[title]} head={[T.M['ui.table.name'], T.M['ui.table.count']]}
                    points={rows.map((r) => ({ label: T.M[`${prefix}.${r.id}` as MessageId] ?? T.M[`${prefix}.other` as MessageId], value: r.count, shown: T.int(r.count) }))} />
                </Block>
              );
            })}
          </div>
        </>
      )}
      <Translations c={c} />
    </div>
  );
}

/** Link to the local file of Claude's report; no network. */
function fileUrl(path: string): string {
  return path.startsWith('file:') ? path : `file://${path.split('/').map(encodeURIComponent).join('/')}`;
}
