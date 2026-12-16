// Rating card and action card (docs/09, section 4.1; docs/05, section 5.5). The rating is always written; color only reinforces it.
import type { ComponentChildren } from 'preact';
import { Icon } from './Icon';
import { CopyButton, Paste } from './basics';
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import type { Pillar, RatingResult } from '../../../plugins/claudin/src/scale/ratings';
import type { SelectedAction } from '../../../plugins/claudin/src/scale/actions/select';
import type { Comparison } from '../../../plugins/claudin/src/store/days';
import { actionTitle, formatValues } from '../../../plugins/claudin/src/report/text';
import { fill } from '../../../plugins/claudin/src/util/format';

export function RatingWord({ rating }: { rating: RatingResult['rating'] }) {
  const T = useTexts();
  return <span class="rating"><Icon name={rating} />{T.M[`rating.${rating}`]}</span>;
}

export function RatingCard(p: { pillar: Pillar; result: RatingResult | null; children?: ComponentChildren }) {
  const T = useTexts();
  const r = p.result;
  const rating = r?.rating ?? 'unrated';
  const [first, second] = r?.headlines ?? [];
  return (
    <article class="rating-card" data-rating={rating} aria-label={`${T.M[`pillar.${p.pillar}`]}: ${T.M[`rating.${rating}`]}`}>
      <div class="pillar">{T.M[`pillar.${p.pillar}`]}</div>
      <RatingWord rating={rating} />
      {first ? <p class="first">{T.headline(first)}</p> : <p class="first">{T.M['ui.project.fewCalls']}</p>}
      {second ? <p class="second">{T.headline(second)}</p> : null}
      {p.children}
    </article>
  );
}

function gainText(a: SelectedAction, T: ReturnType<typeof useTexts>): string {
  return a.gain ? fill(T.M[`action.gain.${a.gain.kind}` as MessageId], formatValues({ pct: a.gain.pct }, T.L)) : T.M['action.gain.none'];
}

export function comparisonText(c: Comparison, T: ReturnType<typeof useTexts>): string {
  if (c.state === 'early') return T.t('evolution.early', { n: c.daysLeft });
  if (c.direction === 'unknown' || c.before === null || c.after === null) return T.M['evolution.unknown'];
  const line = T.t(`evolution.${c.direction}`, { before: c.before, after: c.after });
  return c.thresholdsChanged ? `${line} ${T.M['evolution.thresholdsChanged']}` : line;
}

/** A collapsed action shows number, title, risk and gain; expanded, the five blocks and the command to mark it as done. */
export function ActionCard(p: { action: SelectedAction; open?: boolean; markedOn?: string | null; comparison?: Comparison | null }) {
  const T = useTexts();
  const a = p.action;
  const key = (part: string) => T.M[`action.${a.id}.${part}` as MessageId];
  const v = formatValues(a.values, T.L);
  const found = fill(typeof a.values['variant'] === 'string' ? key(`found.${a.values['variant']}`) : key('found'), v);
  const done = `/claudin done ${a.n}`;
  return (
    <details class="action" open={p.open} id={`action-${a.id}`}>
      <summary>
        <span class="n" aria-hidden="true">{a.following ? <Icon name="check" /> : a.n}</span>
        <span><span class="title">{actionTitle(T.M, a.id)}</span><br /><span class="meta">{T.M[`action.risk.${a.risk}`]} · {gainText(a, T)}</span></span>
        <span class="open">{T.M['ui.open']}</span>
      </summary>
      <div class="action-body">
        <div class="action-part"><h4>{T.M['action.block.found']}</h4><p>{found}</p></div>
        <div class="action-part"><h4>{T.M['action.block.why']}</h4><p>{key('why')}</p></div>
        <div class="action-part"><h4>{T.M['action.block.steps']}</h4><p>{key('steps')}</p>{pastes(key('steps')).map((t) => <Paste key={t} text={t} />)}</div>
        <div class="action-part"><h4>{T.M['action.block.undo']}</h4><p>{key('undo')}</p></div>
        <div class="action-part">
          <h4>{T.M['action.block.check']}</h4>
          <p>{key('check')}</p>
          {a.following
            ? <p class="muted">{p.markedOn ? T.t('action.markDoneFollowing', { date: T.day(p.markedOn) }) : null} {p.comparison ? comparisonText(p.comparison, T) : null}</p>
            : <div class="copy-row"><span class="muted small">{T.M['ui.action.markDone']}</span><CopyButton text={done} label={done} /></div>}
        </div>
      </div>
    </details>
  );
}

/** Ready-to-paste sentences that the catalog itself carries in quotes after "cole:" / "paste:". */
export function pastes(steps: string): string[] {
  const out: string[] = [];
  for (const m of steps.matchAll(/(?:cole|paste)[^"“\n]*["“]([^"”]{4,400})["”]/gi)) out.push(m[1]!.trim());
  for (const m of steps.matchAll(/(?:digite|type) (\/[a-z][a-z-]*(?: \d+k?)?)/gi)) out.push(m[1]!);
  return [...new Set(out)];
}
