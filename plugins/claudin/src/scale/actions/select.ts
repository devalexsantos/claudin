// Escolha das três primeiras ações (docs/05, seção 5.4). Determinística: mesma medição, mesma ordem.
import type { Pillar, Rating, Values } from '../ratings';
import type { ActionContext, ActionDefinition, ActionGain, ActionRisk } from './catalog';
import { CATALOG } from './catalog';
import { THRESHOLDS } from '../thresholds';

export interface SelectedAction {
  /** Número mostrado; 0 para as que estão "em acompanhamento". */
  n: number;
  id: string;
  pillar: Pillar;
  scope: 'claude-code' | 'project';
  risk: ActionRisk;
  gain: ActionGain | null;
  values: Values;
  /** Marcada como feita há menos de 14 dias: fica "em acompanhamento", fora das três primeiras. */
  following: boolean;
}

const SEVERITY: Record<Rating, number> = { red: 0, yellow: 1, green: 2, unrated: 3 };

/** `doneOn`: id da ação → último dia (AAAA-MM-DD) em que foi marcada como feita. `today`: dia local. */
export function selectActions(c: ActionContext, doneOn: ReadonlyMap<string, string>, today: string, catalog: readonly ActionDefinition[] = CATALOG): SelectedAction[] {
  const fired = catalog.flatMap((def, order) => {
    const values = def.trigger(c);
    if (values === null) return [];
    return [{ def, order, values, gain: def.gain(c), red: def.redFindings.some((f) => c.findings.has(f)) }];
  });
  fired.sort((a, b) =>
    Number(b.red) - Number(a.red)
    || SEVERITY[c.ratings[a.def.pillar]] - SEVERITY[c.ratings[b.def.pillar]]
    || (b.gain?.pct ?? -1) - (a.gain?.pct ?? -1)
    || a.order - b.order);

  const recent = (id: string) => {
    const d = doneOn.get(id);
    return d !== undefined && daysBetween(d, today) < THRESHOLDS.actions.followDays;
  };
  const following = fired.filter((f) => recent(f.def.id));
  const open = fired.filter((f) => !recent(f.def.id));

  const top: typeof open = [];
  const fits = (f: (typeof open)[number], list: typeof open) =>
    !list.some((x) => x.def.group === f.def.group) && !(f.def.risk === 'assisted' && list.some((x) => x.def.risk === 'assisted'));
  for (const f of open) if (top.length < 3 && fits(f, top)) top.push(f);
  const safetyBad = c.ratings.safety === 'red' || c.ratings.safety === 'yellow';
  if (safetyBad && top.length > 0 && !top.some((f) => f.def.pillar === 'safety')) {
    const best = open.find((f) => f.def.pillar === 'safety' && !top.includes(f));
    if (best) {
      // Troca a última que não é de segurança, se a de segurança couber no lugar.
      const rest = top.slice(0, top.length < 3 ? top.length : 2);
      if (fits(best, rest)) { top.length = 0; top.push(...rest, best); }
    }
  }
  const others = open.filter((f) => !top.includes(f));
  const out: SelectedAction[] = [];
  let n = 0;
  for (const f of [...top, ...others]) out.push({ n: ++n, id: f.def.id, pillar: f.def.pillar, scope: f.def.scope, risk: f.def.risk, gain: f.gain, values: f.values, following: false });
  for (const f of following) out.push({ n: 0, id: f.def.id, pillar: f.def.pillar, scope: f.def.scope, risk: f.def.risk, gain: f.gain, values: f.values, following: true });
  return out;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
