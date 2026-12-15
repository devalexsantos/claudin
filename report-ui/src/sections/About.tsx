// Sobre (docs/09, seção 4.9): versão, medição, preços, forma de pagar, estado e gasto das análises, e onde o arquivo ficou.
import { useTexts } from '../context';
import type { PeriodReport, ReportBundle } from '../data';
import { localDay } from '../data';
import { Block, Details, Paste } from '../components/basics';
import type { MessageId } from '../i18n';

export function About(p: { b: ReportBundle; period: PeriodReport }) {
  const T = useTexts();
  const { b } = p;
  const plan = b.billing?.kind === 'plan';
  const at = new Date(Date.parse(b.generatedAt) + b.utcOffsetMinutes * 60_000).toISOString();
  const billing: MessageId = !b.billing || b.billing.kind === 'usage' ? 'ui.about.billing.usage' : b.billing.source === 'now' ? 'ui.about.billing.plan.now' : 'ui.about.billing.plan.days';
  const granted = b.ai.consent === 'granted' && !b.anonymous;
  const u = b.ai.usage.thisMonth;
  const d = b.diagnostics;
  return (
    <div class="section enter">
      <header class="section-head"><h1>{T.M['ui.about.title']}</h1></header>
      <Block id="about-facts" title={T.M['ui.about.facts']}>
        <dl class="facts">
          <dt>{T.M['ui.about.version']}</dt><dd class="num">{b.tool.version}</dd>
          <dt>{T.M['ui.about.generated']}</dt><dd class="num">{T.day(localDay(b, b.generatedAt))} {at.slice(11, 16)}</dd>
          <dt>{T.M['ui.about.billing']}</dt><dd>{T.M[billing]}</dd>
          <dt>{T.M['ui.about.prices']}</dt><dd class="num">{T.day(b.prices.verifiedAt)}</dd>
        </dl>
        <p class="muted">{T.M[plan ? 'ui.about.cost.plan' : 'ui.about.cost.usage']}</p>
      </Block>
      <Block id="about-local" title={T.M['ui.about.privacy']}>
        <p>{T.M['ui.about.local']}{granted ? ` ${T.M['ui.about.localAi']}` : ''}</p>
        <p class="muted">{T.M['ui.about.share']}</p>
        <Paste text="/claudin anon" />
        <p class="muted">{T.M['ui.about.pdf']}</p>
      </Block>
      <SideCalls period={p.period} plan={plan} />
      <Block id="about-ai" title={T.M['ui.about.ai']}>
        <p>{T.t('ui.about.aiState', { state: T.M[`ai.state.${b.ai.consent === 'granted' ? b.ai.state : 'off'}` as MessageId], labeled: b.ai.coverage.labeled, pending: b.ai.coverage.pending })}</p>
        {granted ? <p class="muted">{plan ? T.t('config.aiMonth.plan', { tokens: u.inputTokens + u.outputTokens, calls: u.calls }) : T.t('config.aiMonth', { usd: u.costUsd ?? 0, calls: u.calls })}</p> : null}
        <p class="muted">{T.M['ui.about.aiConfig']}</p>
        <Paste text="/claudin config" />
      </Block>
      <Details summary={T.M['ui.about.diagnostics']}>
        <dl class="facts">
          <dt>{T.M['debug.filesRead']}</dt><dd class="num">{T.int(d.filesRead)}</dd>
          <dt>{T.M['debug.filesFromCache']}</dt><dd class="num">{T.int(d.filesFromCache)}</dd>
          <dt>{T.M['debug.invalidLines']}</dt><dd class="num">{T.int(d.invalidLines)}</dd>
          <dt>{T.M['debug.unpriced']}</dt><dd class="num">{T.int(d.unpricedCalls)}</dd>
        </dl>
      </Details>
    </div>
  );
}

/** Do uso do período, o que foi feito fora das conversas (D35): números do núcleo, só escolhidos aqui. */
function SideCalls(p: { period: PeriodReport; plan: boolean }) {
  const T = useTexts();
  const s = p.period.spend.sideCalls;
  const rows = (['claudin', 'compaction', 'plugin'] as const).filter((k) => s[k].calls > 0);
  if (rows.length === 0) return null;
  const amount = (k: (typeof rows)[number]) => {
    const usd = s[k].costUsd;
    return p.plan || usd === null ? T.tokens(s[k].tokens) : T.usd(usd);
  };
  return (
    <Block id="about-side" title={T.M['ui.about.side']}>
      <p class="muted">{T.M['ui.about.side.lead']}</p>
      <dl class="facts">
        {rows.map((k) => [<dt key={`${k}-t`}>{T.M[`ui.about.side.${k}` as MessageId]}</dt>, <dd key={`${k}-d`} class="num">{amount(k)}</dd>])}
      </dl>
    </Block>
  );
}
