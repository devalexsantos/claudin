// Glossary (docs/09, section 4.8): the terms from docs/05, section 7, with simple text search.
import { useState } from 'preact/hooks';
import { useTexts } from '../context';
import type { MessageId } from '../i18n';
import { EmptyState } from '../components/basics';

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function glossaryIds(M: Record<string, string>): string[] {
  return Object.keys(M).filter((k) => k.startsWith('glossary.') && k.endsWith('.term')).map((k) => k.slice('glossary.'.length, -'.term'.length));
}

export function Glossary() {
  const T = useTexts();
  const [q, setQ] = useState('');
  const terms = glossaryIds(T.M).map((id) => ({ id, term: T.M[`glossary.${id}.term` as MessageId], text: T.M[`glossary.${id}.text` as MessageId] }));
  const shown = q.trim() === '' ? terms : terms.filter((x) => plain(`${x.term} ${x.text}`).includes(plain(q.trim())));
  return (
    <div class="section enter">
      <header class="section-head"><h1>{T.M['ui.glossary.title']}</h1><p class="lede">{T.M['ui.glossary.lead']}</p></header>
      <label><span class="sr-only">{T.M['ui.glossary.search']}</span>
        <input class="search" type="search" placeholder={T.M['ui.glossary.search']} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </label>
      {shown.length === 0 ? <EmptyState>{T.M['ui.glossary.none']}</EmptyState> : (
        <dl class="glossary">{shown.map((x) => <div key={x.id} id={`term-${x.id}`}><dt>{x.term}</dt><dd>{x.text}</dd></div>)}</dl>
      )}
    </div>
  );
}
