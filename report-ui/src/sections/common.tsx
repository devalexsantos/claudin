// Pieces shared by the part 2 sections (Token use, Pace, Safety): header, pillar rating, insight sentence and the notice
// for blocks that exist only for all projects (docs/09, section 4.10).
import type { ComponentChildren } from 'preact';
import { useTexts } from '../context';
import type { PeriodReport, ReportBundle } from '../data';
import type { Route } from '../route';
import { routeHash } from '../route';
import { Banner, Block } from '../components/basics';
import { RatingCard } from '../components/cards';
import type { Headline, Pillar } from '../../../plugins/claudin/src/scale/ratings';
import { actionTitle } from '../../../plugins/claudin/src/report/text';

export type Project = PeriodReport['projects'][number];

export function projectOf(period: PeriodReport, route: Route): Project | null {
  return route.project ? period.projects.find((x) => x.id === route.project) ?? null : null;
}

export function SectionHead(p: { b: ReportBundle; project: Project | null; title: string; lead: string }) {
  const T = useTexts();
  return (
    <header class="section-head">
      <p class="eyebrow">{p.project ? T.t('ui.scope.project', { name: p.project.name }) : p.b.scope.kind === 'project' ? T.t('ui.scope.project', { name: p.b.scope.name }) : T.M['ui.scope.global']}</p>
      <h1>{p.title}</h1>
      <p class="lede">{p.lead}</p>
    </header>
  );
}

/** Pillar rating card and its actions, with a link to each. */
export function PillarSummary(p: { b: ReportBundle; period: PeriodReport; route: Route; pillar: Pillar; project: Project | null }) {
  const T = useTexts();
  const result = p.project ? p.project.ratings?.[p.pillar] ?? null : p.period.ratings[p.pillar];
  const actions = p.project ? [] : p.period.actions.filter((a) => a.pillar === p.pillar && !a.following);
  return (
    <div class="pillar-summary">
      <RatingCard pillar={p.pillar} result={result}>
        {actions.length > 0 ? (
          <ul class="plain-list">{actions.map((a) => (
            <li key={a.id}><span>{actionTitle(T.M, a.id)}</span><a href={routeHash({ ...p.route, section: 'actions', anchor: a.id }, p.b.defaultPeriod)}>{T.M['ui.seeAction']}</a></li>
          ))}</ul>
        ) : null}
      </RatingCard>
    </div>
  );
}

/** Insight sentence; without data, "not enough data". */
export function Line(p: { h: Headline | null; lead?: boolean }) {
  const T = useTexts();
  return <p class={p.lead === false ? undefined : 'block-lead'}>{p.h ? capitalize(T.headline(p.h)) : <span class="muted">{T.M['insight.missing']}</span>}</p>;
}

/** With a project selected, a block that exists only for all projects shows its title and the notice. */
export function Scoped(p: { project: Project | null; perProject: boolean; id: string; title: string; children: ComponentChildren }) {
  const T = useTexts();
  if (p.project && !p.perProject) return <Block id={p.id} title={p.title}><p class="muted">{T.M['ui.allProjects']}</p></Block>;
  return <>{p.children}</>;
}

/** A sentence that starts with a day name ("sábado, manhã…") starts with a capital letter. */
export function capitalize(s: string): string {
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
}

export function ExperimentalBanner(p: { text: string }) {
  return <Banner>{p.text}</Banner>;
}
