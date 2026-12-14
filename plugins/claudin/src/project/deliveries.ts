// P7 (docs/04): entregas e retrabalho pelo `git log`. Pura.
// O assunto do commit e os nomes de arquivo são lidos só para as contas e descartados: o que sai
// daqui são instantes, contagens e um sinal de "é correção".

export interface Commit {
  at: number;
  /** O assunto casa com o padrão de correção. O assunto em si não é guardado. */
  isFix: boolean;
  files: string[];
}

export interface Delivery {
  at: number;
  isFix: boolean;
  files: Set<string>;
}

/** Até 30 minutos entre commits seguidos: mesma entrega. */
export const DELIVERY_GAP_MS = 30 * 60_000;
/** Correção até 48 horas depois de outra entrega com arquivo em comum: retrabalho. */
export const REWORK_WINDOW_MS = 48 * 3_600_000;
/** Mínimo de entregas para mostrar retrabalho e custo por entrega. */
export const MIN_DELIVERIES = 5;

const FIX = /^(fix|hotfix|revert)\b|corrig|consert|rollback/i;

export function isFixSubject(subject: string): boolean {
  return FIX.test(subject.trim());
}

/**
 * Saída de `git log --format=%H%x09%ct%x09%s --name-only`: um cabeçalho por commit
 * (hash, instante em segundos, assunto) e os arquivos em seguida, separados por linha vazia.
 */
export function parseGitLog(out: string): Commit[] {
  const commits: Commit[] = [];
  let cur: Commit | null = null;
  for (const line of out.split('\n')) {
    const m = /^([0-9a-f]{40,64})\t(\d+)\t([\s\S]*)/.exec(line);
    if (m) {
      cur = { at: Number(m[2]) * 1000, isFix: isFixSubject(m[3] ?? ''), files: [] };
      commits.push(cur);
      continue;
    }
    if (cur && line.trim().length > 0) cur.files.push(line);
  }
  return commits;
}

/** Agrupa commits em entregas (ordem do tempo). */
export function groupDeliveries(commits: readonly Commit[]): Delivery[] {
  const sorted = [...commits].sort((a, b) => a.at - b.at);
  const out: Delivery[] = [];
  let last: Delivery | null = null;
  let lastAt = -Infinity;
  for (const c of sorted) {
    if (last && c.at - lastAt <= DELIVERY_GAP_MS) {
      last.at = c.at;
      last.isFix = last.isFix || c.isFix;
      for (const f of c.files) last.files.add(f);
    } else {
      last = { at: c.at, isFix: c.isFix, files: new Set(c.files) };
      out.push(last);
    }
    lastAt = c.at;
  }
  return out;
}

export interface DeliveryStats {
  deliveries: number;
  rework: number;
  reworkPct: number | null;
}

/** Entregas dentro de [from, to) e quantas foram retrabalho. As de antes (até 2 dias) só servem de referência. */
export function deliveryStats(all: readonly Delivery[], from: number, to: number): DeliveryStats {
  let deliveries = 0;
  let rework = 0;
  for (let i = 0; i < all.length; i++) {
    const d = all[i] as Delivery;
    if (d.at < from || d.at >= to) continue;
    deliveries += 1;
    if (!d.isFix) continue;
    for (let j = i - 1; j >= 0; j--) {
      const prev = all[j] as Delivery;
      if (d.at - prev.at > REWORK_WINDOW_MS) break;
      if ([...prev.files].some((f) => d.files.has(f))) { rework += 1; break; }
    }
  }
  return { deliveries, rework, reworkPct: deliveries >= MIN_DELIVERIES ? Math.round((1000 * rework) / deliveries) / 10 : null };
}
