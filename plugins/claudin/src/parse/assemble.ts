// Registros de todos os arquivos → chamadas únicas e conversas (docs/03, seção 1.4).
// A deduplicação vale para o conjunto inteiro, depois de juntar todos os arquivos.
import type { FileRecords, ModelCall, SecretSeen, Session, TimelineEvent } from '../model/types';
import type { TimeWindow } from '../model/window';
import { inWindow } from '../model/window';
import { mergeCall } from './merge';

export interface SessionInfo {
  id: string;
  projectPath: string;
  startedAt: number;
  timeline: TimelineEvent[];
  permissionModes: Record<string, number>;
  compactions: number;
  /** true quando existe o arquivo principal da conversa (e não só agentes auxiliares). */
  hasMainFile: boolean;
  secrets: SecretSeen[];
}

export interface Assembled {
  /** Cada chamada uma vez, em ordem de instante. */
  calls: ModelCall[];
  sessions: Map<string, SessionInfo>;
  /** Linhas do mesmo message.id vistas em mais de um arquivo. */
  crossFileDuplicates: number;
}

function addCounts(into: Record<string, number>, from: Record<string, number>): void {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v;
}

/** Pasta predominante; caminho com caractere de substituição (corte de leitura) não conta. */
function predominantPath(counts: Record<string, number>): string {
  let best = '';
  let bestN = 0;
  for (const [path, n] of Object.entries(counts)) {
    if (path.includes('\uFFFD')) continue;
    if (n > bestN || (n === bestN && path < best)) {
      best = path;
      bestN = n;
    }
  }
  return best;
}

export function assemble(records: readonly FileRecords[]): Assembled {
  // Arquivo principal antes de agente auxiliar; depois pelo primeiro instante. Assim a primeira
  // ocorrência de uma chamada repetida define a conversa dela.
  const ordered = [...records].sort((a, b) => {
    if (a.isSubagentFile !== b.isSubagentFile) return a.isSubagentFile ? 1 : -1;
    const fa = a.calls[0]?.at ?? a.timeline[0]?.at ?? Number.MAX_SAFE_INTEGER;
    const fb = b.calls[0]?.at ?? b.timeline[0]?.at ?? Number.MAX_SAFE_INTEGER;
    if (fa !== fb) return fa - fb;
    return a.sessionId < b.sessionId ? -1 : a.sessionId > b.sessionId ? 1 : 0;
  });
  const byId = new Map<string, ModelCall>();
  let crossFileDuplicates = 0;
  const cwd = new Map<string, Record<string, number>>();
  const sessions = new Map<string, SessionInfo>();
  const seenEvents = new Set<string>();
  for (const r of ordered) {
    let s = sessions.get(r.sessionId);
    if (!s) {
      s = { id: r.sessionId, projectPath: '', startedAt: Number.MAX_SAFE_INTEGER, timeline: [], permissionModes: {}, compactions: 0, hasMainFile: false, secrets: [] };
      sessions.set(r.sessionId, s);
      cwd.set(r.sessionId, {});
    }
    if (!r.isSubagentFile) s.hasMainFile = true;
    if (!r.isSubagentFile) {
      // Conversa retomada repete eventos antigos em arquivo novo: cada evento conta uma vez, na primeira conversa que o trouxe.
      for (const ev of r.timeline) {
        const key = `${ev.kind}:${ev.at}`;
        if (seenEvents.has(key)) continue;
        seenEvents.add(key);
        s.timeline.push(ev);
      }
    }
    addCounts(s.permissionModes, r.permissionModes);
    s.secrets.push(...(r.secretsSeen ?? []));
    addCounts(cwd.get(r.sessionId) ?? {}, r.cwdCounts);
    for (const c of r.calls) {
      const prev = byId.get(c.callId);
      if (prev) {
        crossFileDuplicates += 1;
        byId.set(c.callId, mergeCall(prev, c));
      } else {
        byId.set(c.callId, { ...c, sessionId: r.sessionId });
      }
      if (c.side === undefined && c.at < s.startedAt) s.startedAt = c.at;
    }
    const firstEvent = r.timeline[0];
    if (firstEvent && firstEvent.at < s.startedAt) s.startedAt = firstEvent.at;
  }
  for (const s of sessions.values()) {
    s.projectPath = predominantPath(cwd.get(s.id) ?? {});
    s.timeline.sort((a, b) => a.at - b.at);
    s.compactions = s.timeline.filter((e) => e.kind === 'compaction').length;
  }
  const calls = [...byId.values()].sort((a, b) => a.at - b.at || (a.callId < b.callId ? -1 : 1));
  return { calls, sessions, crossFileDuplicates };
}

/** Chamadas de fora da conversa no período (D35), com a pasta da conversa de onde saíram, para o escopo. */
export function sideCallsIn(a: Assembled, w: TimeWindow, excludeSession: string | null = null): { call: ModelCall; projectPath: string }[] {
  return a.calls
    .filter((c) => c.side !== undefined && inWindow(c.at, w) && c.sessionId !== excludeSession)
    .map((call) => ({ call, projectPath: a.sessions.get(call.sessionId)?.projectPath ?? '' }));
}

/** As conversas do período: as que têm ao menos uma chamada nele, com só as chamadas dele. */
export function sessionsIn(a: Assembled, w: TimeWindow, excludeSession: string | null = null, dayOf: (at: number) => string = (at) => new Date(at).toISOString().slice(0, 10)): Session[] {
  const bySession = new Map<string, ModelCall[]>();
  const firstMain = new Map<string, string>();
  const priorMain = new Map<string, number>();
  const days = new Map<string, Set<string>>();
  for (const c of a.calls) {
    if (c.side !== undefined) continue; // fora da conversa: só no gasto (sideCallsIn)
    if (!c.isSubagent) {
      if (!firstMain.has(c.sessionId)) firstMain.set(c.sessionId, c.callId);
      if (c.at < w.from) priorMain.set(c.sessionId, c.at);
    }
    let d = days.get(c.sessionId);
    if (!d) days.set(c.sessionId, (d = new Set()));
    d.add(dayOf(c.at));
    if (!inWindow(c.at, w) || c.sessionId === excludeSession) continue;
    const list = bySession.get(c.sessionId);
    if (list) list.push(c);
    else bySession.set(c.sessionId, [c]);
  }
  const out: Session[] = [];
  for (const [id, calls] of bySession) {
    const info = a.sessions.get(id);
    out.push({
      id,
      projectPath: info?.projectPath ?? '',
      startedAt: info?.startedAt ?? calls[0]?.at ?? w.from,
      startedInWindow: inWindow(info?.startedAt ?? calls[0]?.at ?? w.from, w),
      calls,
      timeline: (info?.timeline ?? []).filter((e) => inWindow(e.at, w)),
      permissionModes: info?.permissionModes ?? {},
      compactions: (info?.timeline ?? []).filter((e) => e.kind === 'compaction' && inWindow(e.at, w)).length,
      firstMainCallId: firstMain.get(id) ?? null,
      priorMainCallAt: priorMain.get(id) ?? null,
      compactionTimes: (info?.timeline ?? []).filter((e) => e.kind === 'compaction').map((e) => e.at),
      daysWithCalls: days.get(id)?.size ?? 0,
      secrets: (info?.secrets ?? []).filter((x) => inWindow(x.at, w)),
    });
  }
  out.sort((x, y) => x.startedAt - y.startedAt || (x.id < y.id ? -1 : 1));
  return out;
}
