// Actions marked as done (`~/.claudin/actions.json`, docs/05, section 6). Pure: read, append, summarize.

export interface ActionMark { id: string; markedDoneOn: string }
export interface ActionsLog { schemaVersion: 1; done: ActionMark[] }

const ID = /^[a-z][a-z0-9-]{1,60}(?![\s\S])/;
const DAY = /^\d{4}-\d{2}-\d{2}(?![\s\S])/;

export function emptyActionsLog(): ActionsLog {
  return { schemaVersion: 1, done: [] };
}

/** An unreadable file or one with another shape counts as empty; an odd entry is discarded. */
export function parseActionsLog(raw: unknown): ActionsLog {
  if (typeof raw !== 'object' || raw === null) return emptyActionsLog();
  const done = (raw as { done?: unknown }).done;
  if (!Array.isArray(done)) return emptyActionsLog();
  const out: ActionMark[] = [];
  for (const d of done) {
    if (typeof d !== 'object' || d === null) continue;
    const { id, markedDoneOn } = d as Record<string, unknown>;
    if (typeof id === 'string' && ID.test(id) && typeof markedDoneOn === 'string' && DAY.test(markedDoneOn)) out.push({ id, markedDoneOn });
  }
  return { schemaVersion: 1, done: out };
}

/** Marking again on the same day does not duplicate. Up to 500 marks, the most recent. */
export function markDone(log: ActionsLog, id: string, day: string): ActionsLog {
  if (log.done.some((d) => d.id === id && d.markedDoneOn === day)) return log;
  return { schemaVersion: 1, done: [...log.done, { id, markedDoneOn: day }].slice(-500) };
}

/** id → last day marked. */
export function lastDoneOn(log: ActionsLog): Map<string, string> {
  const m = new Map<string, string>();
  for (const d of log.done) if ((m.get(d.id) ?? '') < d.markedDoneOn) m.set(d.id, d.markedDoneOn);
  return m;
}
