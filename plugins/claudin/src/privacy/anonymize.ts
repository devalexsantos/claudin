// Versão para compartilhar (`/claudin anon`, docs/09, seção 10). Pura: troca o que identifica a pessoa ou os projetos.
import type { ReportBundle } from '../report/bundle';
import type { Messages } from '../report/messages/index';
import { fill } from '../util/format';
import { emptyAiBundle } from '../ai/types';

export function anonymize(b: ReportBundle, M: Messages): ReportBundle {
  // Projetos: "projeto 1", "projeto 2", por ordem de custo no período mais longo; o mesmo número em todos os períodos.
  const longest = [...b.periods].sort((x, y) => y.window.days - x.window.days)[0];
  const order = new Map<string, number>();
  const ranked = [...(longest?.projects ?? [])].sort((x, y) => (y.costUsd ?? 0) - (x.costUsd ?? 0) || (x.id < y.id ? -1 : 1));
  for (const p of ranked) order.set(p.id, order.size + 1);
  for (const per of b.periods) for (const p of per.projects) if (!order.has(p.id)) order.set(p.id, order.size + 1);
  if (b.scope.kind === 'project' && !order.has(b.scope.id)) order.set(b.scope.id, order.size + 1);
  const projectName = (id: string) => fill(M['anon.project'], { n: order.get(id) ?? 0 });

  const extNames = new Map<string, string>();
  const extName = (kind: string, name: string) => {
    const k = `${kind}:${name}`;
    if (!extNames.has(k)) extNames.set(k, fill(M['anon.extension'], { n: extNames.size + 1 }));
    return extNames.get(k) as string;
  };

  const periods = b.periods.map((per) => {
    const names = per.safety.thirdPartyExtensions.names.map((n) => ({ ...n, name: n.inline ? n.name : extName(n.kind, n.name) }));
    return {
      ...per,
      // A2: o mesmo número da extensão que aparece em Segurança, pelo tipo e nome.
      spend: { ...per.spend, extensions: per.spend.extensions.map((e) => ({ ...e, name: extName(e.kind, e.name) })) },
      safety: { ...per.safety, thirdPartyExtensions: { ...per.safety.thirdPartyExtensions, names } },
      projects: per.projects.map((p) => ({
        ...p,
        name: projectName(p.id),
        secrets: p.secrets ? { ...p.secrets, locations: [] } : null,
        envFiles: { ...p.envFiles, tracked: p.envFiles.tracked.map(() => '.env') },
      })),
      actions: per.actions.map((a) => (a.id === 'review-extensions'
        ? { ...a, values: { ...a.values, names: names.filter((n) => !n.inline).slice(0, 5).map((n) => n.name).join(', ') } }
        : a)),
    };
  });
  return {
    ...b,
    anonymous: true,
    // Nada escrito pela IA vai para a versão de compartilhar (docs/12, seção 9).
    ai: emptyAiBundle(b.ai.consent, b.ai.tier),
    scope: b.scope.kind === 'project' ? { ...b.scope, name: projectName(b.scope.id) } : b.scope,
    periods,
    claudeOwn: b.claudeOwn ? { ...b.claudeOwn, insights: b.claudeOwn.insights ? { ...b.claudeOwn.insights, reportPath: null } : null } : null,
  };
}
