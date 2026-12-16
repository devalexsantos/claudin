// Actions (docs/09, section 4.6): the first three, the others and the ones being followed. Each states its risk and how to undo it.
import { useTexts } from '../context';
import type { PeriodReport, ReportBundle } from '../data';
import { ActionCard } from '../components/cards';
import { EmptyState } from '../components/basics';

export function Actions(p: { b: ReportBundle; period: PeriodReport; anchor: string | null }) {
  const T = useTexts();
  const open = p.period.actions.filter((a) => !a.following);
  const following = p.period.actions.filter((a) => a.following);
  const isOpen = (id: string, i: number) => (p.anchor ? p.anchor === id : i === 0);
  return (
    <div class="section enter">
      <header class="section-head"><h1>{T.M['ui.actions.title']}</h1><p class="lede">{T.M['ui.actions.lead']}</p></header>
      {open.length === 0 ? <EmptyState>{T.M['ui.actions.none']}</EmptyState> : null}
      {open.length > 0 ? <div class="action-list">{open.slice(0, 3).map((a, i) => <ActionCard key={a.id} action={a} open={isOpen(a.id, i)} />)}</div> : null}
      {open.length > 3 ? (
        <section class="section-head" aria-labelledby="more-t">
          <h2 id="more-t">{T.M['ui.actions.more']}</h2>
          <div class="action-list">{open.slice(3).map((a) => <ActionCard key={a.id} action={a} open={p.anchor === a.id} />)}</div>
        </section>
      ) : null}
      {following.length > 0 ? (
        <section class="section-head" aria-labelledby="following-t">
          <h2 id="following-t">{T.M['ui.home.following']}</h2>
          <div class="action-list">{following.map((a) => {
            const log = p.b.actionsLog.find((x) => x.id === a.id);
            return <ActionCard key={a.id} action={a} open={p.anchor === a.id} markedOn={log?.markedDoneOn ?? null} comparison={log?.comparison ?? null} />;
          })}</div>
        </section>
      ) : null}
    </div>
  );
}
