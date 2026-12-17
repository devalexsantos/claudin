// The blocks of each AI analysis (docs/09, sections 4.2 to 4.12). All go through AiBlock, with the badge. The text the AI
// wrote (topic, request, rule) appears as plain text; numbers, percentages and counts come from the program.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import type { ReportBundle } from '../data';
import type { AiAnalysis, AiAnalysisId, AiItem } from '../../../plugins/claudin/src/ai/types';
import { AiBlock, aiNote } from './ai';
import { CopyButton } from './basics';
import { HBars } from '../charts/charts';

export interface AiCtx { b: ReportBundle; periodId: string }

/** Period of each analysis (docs/12, section 6): label totals follow the bar; the others have their own period. */
const OWN_PERIOD: Partial<Record<AiAnalysisId, AiAnalysis['period']>> = { i1: '7d', i6: '14d', i8: '30d', i10: null };

export function analysisOf(b: ReportBundle, id: AiAnalysisId, periodId: string): AiAnalysis | null {
  const own = id in OWN_PERIOD;
  return b.ai.analyses.find((a) => a.id === id && (own || a.period === periodId)) ?? null;
}

/**
 * Block only outside anonymous mode: with a finding, or with the note saying why it is empty ("No, this time",
 * "Never"; D38).
 */
function useAi(c: AiCtx, id: AiAnalysisId): { a: AiAnalysis | null; note: MessageId | null } | null {
  const { b } = c;
  if (b.anonymous) return null;
  const note = aiNote(b);
  if (note) return { a: null, note };
  if (b.ai.consent !== 'granted') return null;
  const a = analysisOf(b, id, c.periodId);
  if (!a || a.state !== 'ready' || (a.items.length === 0 && !a.body)) return null;
  return { a, note: null };
}


function periodName(T: ReturnType<typeof useTexts>, a: AiAnalysis | null): string | null {
  return a?.period ? T.M[`ai.period.${a.period}` as MessageId] ?? null : null;
}

/** Item with the finding menu: "happened again" and "don't show again" (copies `/claudin hide <code>`). */
export function AiItemRow(p: { item: AiItem; children: ComponentChildren; extra?: boolean }) {
  const T = useTexts();
  return (
    <li class={p.extra ? 'ai-item more-extra' : 'ai-item'}>
      <div class="ai-item-head">
        <div>{p.item.returned ? <><span class="tag">{T.M['ai.returned']}</span>{' '}</> : null}{p.children}</div>
        {p.item.code ? <CopyButton text={`/claudin hide ${p.item.code}`} label={T.M['ai.hide']} /> : null}
      </div>
    </li>
  );
}

/**
 * How many findings each block shows before "see all" (D39). Nothing is cut: the rest is one click away, and the
 * block always says how many there are. Printing shows them all.
 */
export const FIRST_SHOWN: Partial<Record<AiAnalysisId, number>> = { i2: 8, i4: 5, i5: 8, i6: 5, i7: 3, i8: 8, i9: 8, i10: 10 };

/** The first findings, then "Showing 5 of 23." with the button to see all of them (D39). */
export function useShowAll<T>(id: AiAnalysisId, items: readonly T[]): { shown: readonly T[]; extra: (n: number) => boolean; bar: ComponentChildren } {
  const T = useTexts();
  const [all, setAll] = useState(false);
  const first = FIRST_SHOWN[id] ?? items.length;
  if (items.length <= first) return { shown: items, extra: () => false, bar: null };
  return {
    shown: all ? items : items.slice(0, first),
    extra: (n) => !all && n >= first,
    bar: (
      <div class="more-row">
        <span class="muted small">{T.t('ui.ai.showing', { shown: all ? items.length : first, total: items.length })}</span>
        <button type="button" class="btn" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? T.M['ui.ai.showLess'] : T.t('ui.ai.showAll', { total: items.length })}
        </button>
      </div>
    ),
  };
}

/** A list of findings: all of them in the page (so printing shows them), the ones past the first hidden until asked. */
function Findings(p: { id: AiAnalysisId; items: readonly AiItem[]; row: (i: AiItem, n: number) => ComponentChildren }) {
  const s = useShowAll(p.id, p.items);
  return (
    <>
      <ul class="ai-items">{p.items.map((i, n) => <AiItemRow key={n} item={i} extra={s.extra(n)}>{p.row(i, n)}</AiItemRow>)}</ul>
      {s.bar}
    </>
  );
}

/** Under repeated requests and rules: the per-conversation limit the person chose, and where to change it (D39). */
const PER_CONVERSATION_LINE: Partial<Record<AiAnalysisId, MessageId>> = { i4: 'ai.perConversation.i4', i8: 'ai.perConversation.i8' };

function Shell(p: { c: AiCtx; id: AiAnalysisId; title: MessageId; children: (a: AiAnalysis) => ComponentChildren }) {
  const T = useTexts();
  const s = useAi(p.c, p.id);
  if (!s) return null;
  const line = PER_CONVERSATION_LINE[p.id];
  const footer = line ? <p class="muted small">{T.t(line, { n: p.c.b.ai.perConversation })}</p> : null;
  return (
    <AiBlock id={`ai-${p.id}`} title={T.M[p.title]} period={periodName(T, s.a)} analysis={p.id} note={s.note} window={p.c.b.ai.window} footer={footer}>
      {s.a ? p.children(s.a) : null}
    </AiBlock>
  );
}

/** I2: the topic name comes from the AI, the usage share comes from the program. Shares only, no dollars (D36). */
export function TopicCost(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i2" title="ai.i2.title">
      {(a) => <TopicBars a={a} />}
    </Shell>
  );
}

function TopicBars({ a }: { a: AiAnalysis }) {
  const T = useTexts();
  const s = useShowAll('i2', a.items);
  return (
    <>
      <HBars title={T.M['ai.i2.title']} head={[T.M['ui.table.topic'], T.M['ui.table.share']]}
        points={s.shown.map((i) => ({ label: i.label, value: Number(i.values['pct']) || 0, shown: T.pct(Number(i.values['pct']) || 0) }))} />
      {s.bar}
    </>
  );
}

/**
 * I3: one bar per work type, every type with some usage (D39): the split bar has 4 colors and showed only the 4
 * largest, so the shares did not add up to 100%.
 */
export function WorkTypes(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i3" title="ai.i3.title">
      {(a) => <HBars title={T.M['ai.i3.title']} head={[T.M['ui.table.name'], T.M['ui.table.share']]} points={a.items.filter((i) => Number(i.values['pct']) > 0).map((i) => ({ label: i.label, value: Number(i.values['pct']) || 0, shown: T.pct(Number(i.values['pct']) || 0) }))} />}
    </Shell>
  );
}

export function Repeated(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i4" title="ai.i4.title">
      {(a) => <Findings id="i4" items={a.items} row={(i) => T.t('ai.i4.line', { gist: i.label, times: i.values['times'] ?? 0, topic: i.detail ?? '' })} />}
    </Shell>
  );
}

export function NotThat(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i5" title="ai.i5.title">
      {(a) => (
        <>
          <p class="block-lead">{T.t('ai.i5.line', { count: a.values['count'] ?? 0 })}</p>
          <NotThatBars a={a} />
        </>
      )}
    </Shell>
  );
}

function NotThatBars({ a }: { a: AiAnalysis }) {
  const T = useTexts();
  const s = useShowAll('i5', a.items);
  return (
    <>
      <HBars title={T.M['ai.i5.title']} head={[T.M['ui.table.topic'], T.M['ui.table.count']]}
        points={s.shown.map((i) => ({ label: i.label, value: Number(i.values['count']) || 0, shown: T.int(Number(i.values['count']) || 0) }))} />
      {s.bar}
    </>
  );
}

export function Unfinished(p: { c: AiCtx }) {
  return (
    <Shell c={p.c} id="i6" title="ai.i6.title">
      {(a) => <Findings id="i6" items={a.items} row={(i) => <>{i.label}{i.detail ? <span class="muted small"> · {i.detail}</span> : null}</>} />}
    </Shell>
  );
}

/** I7: each example in two columns, with the reason and the button to copy the suggested wording. */
export function HowToAsk(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i7" title="ai.i7.title">
      {(a) => (
        <>
          <p class="block-lead">{T.t('ai.i7.line', { pct: a.values['vaguePct'] ?? 0 })}</p>
          <Findings id="i7" items={a.items} row={(i) => (
            <>
              <div class="two-col">
                <div><span class="eyebrow">{T.M['ai.i7.original']}</span><span>{i.label}</span></div>
                <div><span class="eyebrow">{T.M['ai.i7.better']}</span><span>{i.detail}</span>{i.detail ? <CopyButton text={i.detail} /> : null}</div>
              </div>
              {typeof i.values['why'] === 'string' ? <p class="muted small">{T.M['ai.i7.why']}: {i.values['why']}</p> : null}
            </>
          )} />
        </>
      )}
    </Shell>
  );
}

export function Rules(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i8" title="ai.i8.title">
      {(a) => (
        <>
          <Findings id="i8" items={a.items} row={(i) => T.t('ai.i8.line', { rule: i.label, sessions: i.values['sessions'] ?? 0 })} />
          {a.copyText ? <div class="copy-row"><code class="paste">{a.copyText}</code><CopyButton text={a.copyText} /></div> : null}
        </>
      )}
    </Shell>
  );
}

export function Risky(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i9" title="ai.i9.title">
      {(a) => {
        // One line per kind and project: with more than one project, the project's name tells the lines apart.
        const names = new Map((p.c.b.periods.find((x) => x.id === p.c.periodId)?.projects ?? []).map((x) => [x.id, x.name]));
        const many = new Set(a.items.map((i) => String(i.values['project'] ?? ''))).size > 1;
        return <Findings id="i9" items={a.items} row={(i) => {
          const line = Number(i.values['count']) === 1 ? T.t('ai.i9.lineOne', { type: i.label }) : T.t('ai.i9.line', { count: i.values['count'] ?? 0, type: i.label });
          const name = many ? names.get(String(i.values['project'] ?? '')) : undefined;
          return name ? <>{line}<span class="muted small"> · {name}</span></> : line;
        }} />;
      }}
    </Shell>
  );
}

export function Translations(p: { c: AiCtx }) {
  return (
    <Shell c={p.c} id="i10" title="ai.i10.title">
      {(a) => <Findings id="i10" items={a.items} row={(i) => i.label} />}
    </Shell>
  );
}
