// Os blocos de cada análise com IA (docs/09, seções 4.2 a 4.12). Todos passam por AiBlock, com o selo. O texto que a IA
// escreveu (assunto, pedido, regra) aparece como texto comum; números, percentuais e contagens vêm do programa.
import type { ComponentChildren } from 'preact';
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import type { ReportBundle } from '../data';
import type { AiAnalysis, AiAnalysisId, AiItem } from '../../../plugins/claudin/src/ai/types';
import { AiBlock } from './ai';
import { CopyButton } from './basics';
import { HBars, SplitBar } from '../charts/charts';

export interface AiCtx { b: ReportBundle; periodId: string; running: boolean; stalled: boolean }

/** Período de cada análise (docs/12, seção 6): as somas de rótulos seguem a barra; as demais têm período próprio. */
const OWN_PERIOD: Partial<Record<AiAnalysisId, AiAnalysis['period']>> = { i1: '7d', i6: '14d', i8: '30d', i10: null };

export function analysisOf(b: ReportBundle, id: AiAnalysisId, periodId: string): AiAnalysis | null {
  const own = id in OWN_PERIOD;
  return b.ai.analyses.find((a) => a.id === id && (own || a.period === periodId)) ?? null;
}

/** Bloco só com consentimento, fora do modo anônimo; esqueleto enquanto roda; nada sem achado. */
function useAi(c: AiCtx, id: AiAnalysisId): { a: AiAnalysis | null; running: boolean } | null {
  const { b } = c;
  if (b.anonymous || b.ai.consent !== 'granted') return null;
  const a = analysisOf(b, id, c.periodId);
  const running = c.running && (!a || a.state === 'pending');
  if (!running && (!a || a.state !== 'ready' || (a.items.length === 0 && !a.body))) return null;
  return { a, running };
}

function periodName(T: ReturnType<typeof useTexts>, a: AiAnalysis | null): string | null {
  return a?.period ? T.M[`ai.period.${a.period}` as MessageId] ?? null : null;
}

/** Item com o menu do achado: "voltou a acontecer" e "não mostrar mais" (copia `/claudin hide <código>`). */
export function AiItemRow(p: { item: AiItem; children: ComponentChildren }) {
  const T = useTexts();
  return (
    <li class="ai-item">
      <div class="ai-item-head">
        <div>{p.item.returned ? <><span class="tag">{T.M['ai.returned']}</span>{' '}</> : null}{p.children}</div>
        {p.item.code ? <CopyButton text={`/claudin hide ${p.item.code}`} label={T.M['ai.hide']} /> : null}
      </div>
    </li>
  );
}

function Shell(p: { c: AiCtx; id: AiAnalysisId; title: MessageId; children: (a: AiAnalysis) => ComponentChildren }) {
  const T = useTexts();
  const s = useAi(p.c, p.id);
  if (!s) return null;
  return (
    <AiBlock id={`ai-${p.id}`} title={T.M[p.title]} period={periodName(T, s.a)} analysis={p.id} running={s.running} stalled={p.c.stalled}>
      {s.a ? p.children(s.a) : null}
    </AiBlock>
  );
}

const plan = (c: AiCtx) => c.b.billing?.kind === 'plan';

/** I2: o nome do assunto vem da IA, a parte do gasto vem do programa. */
export function TopicCost(p: { c: AiCtx }) {
  const T = useTexts();
  const pl = plan(p.c);
  return (
    <Shell c={p.c} id="i2" title={pl ? 'ai.i2.title.plan' : 'ai.i2.title'}>
      {(a) => (
        <HBars title={T.M[pl ? 'ai.i2.title.plan' : 'ai.i2.title']} head={[T.M['ui.table.topic'], T.M['ui.table.share']]}
          points={a.items.map((i) => ({ label: i.label, value: Number(i.values['pct']) || 0, shown: pl ? `${T.pct(Number(i.values['pct']) || 0)}` : `${T.usd(Number(i.values['usd']) || 0)} · ${T.pct(Number(i.values['pct']) || 0)}` }))} />
      )}
    </Shell>
  );
}

/** I3: uma barra dividida por tipo de trabalho (rótulos do catálogo). */
export function WorkTypes(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i3" title="ai.i3.title">
      {(a) => <SplitBar title={T.M['ai.i3.title']} head={[T.M['ui.table.name'], T.M['ui.table.share']]} parts={a.items.slice(0, 4).map((i) => ({ label: i.label, value: Number(i.values['pct']) || 0, shown: `${T.pct(Number(i.values['pct']) || 0)}` }))} />}
    </Shell>
  );
}

export function Repeated(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i4" title="ai.i4.title">
      {(a) => <ul class="ai-items">{a.items.map((i, n) => <AiItemRow key={n} item={i}>{T.t('ai.i4.line', { gist: i.label, times: i.values['times'] ?? 0, topic: i.detail ?? '' })}</AiItemRow>)}</ul>}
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
          <HBars title={T.M['ai.i5.title']} head={[T.M['ui.table.topic'], T.M['ui.table.count']]}
            points={a.items.map((i) => ({ label: i.label, value: Number(i.values['count']) || 0, shown: T.int(Number(i.values['count']) || 0) }))} />
        </>
      )}
    </Shell>
  );
}

export function Unfinished(p: { c: AiCtx }) {
  return (
    <Shell c={p.c} id="i6" title="ai.i6.title">
      {(a) => <ul class="ai-items">{a.items.map((i, n) => <AiItemRow key={n} item={i}>{i.label}{i.detail ? <span class="muted small"> · {i.detail}</span> : null}</AiItemRow>)}</ul>}
    </Shell>
  );
}

/** I7: cada exemplo em duas colunas, com o porquê e o botão de copiar o jeito sugerido. */
export function HowToAsk(p: { c: AiCtx }) {
  const T = useTexts();
  return (
    <Shell c={p.c} id="i7" title="ai.i7.title">
      {(a) => (
        <>
          <p class="block-lead">{T.t('ai.i7.line', { pct: a.values['vaguePct'] ?? 0 })}</p>
          <ul class="ai-items">{a.items.map((i, n) => (
            <AiItemRow key={n} item={i}>
              <div class="two-col">
                <div><span class="eyebrow">{T.M['ai.i7.original']}</span><span>{i.label}</span></div>
                <div><span class="eyebrow">{T.M['ai.i7.better']}</span><span>{i.detail}</span>{i.detail ? <CopyButton text={i.detail} /> : null}</div>
              </div>
              {typeof i.values['why'] === 'string' ? <p class="muted small">{T.M['ai.i7.why']}: {i.values['why']}</p> : null}
            </AiItemRow>
          ))}</ul>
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
          <ul class="ai-items">{a.items.map((i, n) => <AiItemRow key={n} item={i}>{T.t('ai.i8.line', { rule: i.label, sessions: i.values['sessions'] ?? 0 })}</AiItemRow>)}</ul>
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
      {(a) => <ul class="ai-items">{a.items.map((i, n) => <AiItemRow key={n} item={i}>{T.t('ai.i9.line', { count: i.values['count'] ?? 0, type: i.label })}</AiItemRow>)}</ul>}
    </Shell>
  );
}

export function Translations(p: { c: AiCtx }) {
  return (
    <Shell c={p.c} id="i10" title="ai.i10.title">
      {(a) => <ul class="ai-items">{a.items.map((i, n) => <AiItemRow key={n} item={i}>{i.label}</AiItemRow>)}</ul>}
    </Shell>
  );
}
