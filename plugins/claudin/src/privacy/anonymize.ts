// Version for sharing (`/claudin anon`, docs/09, section 10). Pure: replaces what identifies the person or the projects.
import type { ReportBundle } from '../report/bundle';
import type { Messages } from '../report/messages/index';
import { fill } from '../util/format';
import { emptyAiBundle } from '../ai/types';

export function anonymize(b: ReportBundle, M: Messages): ReportBundle {
  // Projects: "projeto 1", "projeto 2", by cost order in the longest period; the same number in every period.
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
      // A2: the same number as the extension that shows up in Safety, by type and name.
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
    // Nothing written by the AI goes into the sharing version (docs/12, section 9).
    ai: emptyAiBundle(b.ai.consent, b.ai.tier),
    scope: b.scope.kind === 'project' ? { ...b.scope, name: projectName(b.scope.id) } : b.scope,
    periods,
    claudeOwn: b.claudeOwn ? { ...b.claudeOwn, insights: b.claudeOwn.insights ? { ...b.claudeOwn.insights, reportPath: null } : null } : null,
  };
}
