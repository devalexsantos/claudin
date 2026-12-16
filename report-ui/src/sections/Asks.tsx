// Your requests (docs/09, section 4.12): AI analyses only. Without consent, explains in two lines and shows the command.
import { useTexts } from '../context';
import type { PeriodReport, ReportBundle } from '../data';
import { Banner, EmptyState, Paste } from '../components/basics';
import type { AiCtx } from '../components/ai-blocks';
import { analysisOf, HowToAsk, Rules } from '../components/ai-blocks';

export function Asks(p: { b: ReportBundle; period: PeriodReport; ai: { running: boolean; stalled: boolean } }) {
  const T = useTexts();
  const { b } = p;
  const c: AiCtx = { b, periodId: p.period.id, running: p.ai.running, stalled: p.ai.stalled };
  const on = !b.anonymous && b.ai.consent === 'granted';
  const ready = (id: 'i7' | 'i8') => analysisOf(b, id, p.period.id)?.state === 'ready';
  return (
    <div class="section enter">
      <header class="section-head"><h1>{T.M['ui.asks.title']}</h1><p class="lede">{T.M['ui.asks.lead']}</p></header>
      {b.anonymous ? <p class="muted">{T.M['ui.asks.anon']}</p> : !on ? (
        <div class="block"><p>{T.M['ui.asks.off']}</p><Paste text="/claudin ai on" /></div>
      ) : (
        <>
          <Banner>{T.M['ui.asks.banner']}</Banner>
          <HowToAsk c={c} />
          <Rules c={c} />
          {!p.ai.running && !ready('i7') && !ready('i8') ? <EmptyState>{T.M['ui.asks.none']}</EmptyState> : null}
        </>
      )}
    </div>
  );
}
