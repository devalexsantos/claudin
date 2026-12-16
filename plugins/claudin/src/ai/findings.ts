// "Do not generate again" (docs/12, section 8): stable key of each finding, hidden findings and the return
// after 30 days (only I8 and I9). The key comes from structured data.
import { shortHash } from '../util/hash';
import { topicKey } from './topics';

export const RETURN_AFTER_DAYS = 30;
export const MAX_HIDDEN = 500;

export interface HiddenEntry { key: string; hiddenAt: number }
export interface HiddenFile { schemaVersion: 1; hidden: HiddenEntry[] }

const KEY = /^i(?:4|6|7|8|9):[A-Za-z0-9_:-]{1,200}(?![\s\S])/;

export function isFindingKey(v: unknown): v is string {
  return typeof v === 'string' && KEY.test(v);
}

export function parseHidden(raw: unknown): HiddenFile {
  const out: HiddenFile = { schemaVersion: 1, hidden: [] };
  const list = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>)['hidden'] : null;
  if (!Array.isArray(list)) return out;
  for (const x of list) {
    const o = x as Record<string, unknown>;
    if (isFindingKey(o?.['key']) && typeof o['hiddenAt'] === 'number') out.hidden.push({ key: o['key'], hiddenAt: o['hiddenAt'] });
  }
  out.hidden = out.hidden.slice(-MAX_HIDDEN);
  return out;
}

export function hide(f: HiddenFile, key: string, now: number): HiddenFile {
  return { schemaVersion: 1, hidden: [...f.hidden.filter((h) => h.key !== key), { key, hiddenAt: now }].slice(-MAX_HIDDEN) };
}

/** I8: the meaningful words of the group's text, without accents and in alphabetical order, hashed. */
export function rulesGroupKey(text: string): string {
  const words = [...new Set(topicKey(text).split(/[^a-z0-9]+/).filter((w) => w.length >= 4))].sort();
  return `i8:${shortHash(words.join(' '))}`;
}

/**
 * Hiding: 'hidden' disappears; 'returned' comes back marked. Only I8 and I9 come back, and only with evidence of a conversation
 * started more than 30 days after it was hidden.
 */
export function visibility(key: string, evidenceAt: number, hidden: readonly HiddenEntry[]): 'show' | 'hidden' | 'returned' {
  const h = hidden.find((x) => x.key === key);
  if (!h) return 'show';
  const canReturn = key.startsWith('i8:') || key.startsWith('i9:');
  return canReturn && evidenceAt > h.hiddenAt + RETURN_AFTER_DAYS * 86_400_000 ? 'returned' : 'hidden';
}
