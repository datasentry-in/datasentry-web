import type {
  Activity, ClientData, FlowEdge, FlowNode, Gap, Notice, NoticeVersion, Party, Region,
} from './types';
import { coveredActivities } from './consent';

/**
 * The data flow map, generated from the register — never authored. Systems and
 * recipients (`parties`) become boxes, the RoPA's transfers become flows, and:
 *
 *  - a box's trust zone follows from where it is hosted and what it is;
 *  - a flow's lawful basis is its RoPA activity's, read live;
 *  - findings come from rules evaluated here — on an activity (no lawful
 *    basis; consent with no published notice) and on a flow (no DPA) — reusing
 *    the gap report's finding when it already records the same thing.
 *
 * Register edits (`RegisterEdits`, kept per session by registerEdits.ts) are
 * applied first, so changing a basis, a hosting country, a contract or a
 * notice changes the map and the findings. A live app keeps these functions
 * and swaps the edits for its data layer.
 */

export type RegisterEdits = {
  activities: Record<string, Partial<Pick<Activity, 'basis' | 'retention' | 'provenance'>>>;
  parties: Record<string, Partial<Pick<Party, 'region' | 'safeguard'>>>;
  /** A notice's versions as edited this session (a draft changed, a version published). */
  notices: Record<string, NoticeVersion[]>;
  /** Activities drafted into the register this session — from the discovery interview, AI-suggested until reviewed. */
  added?: Activity[];
};
export const NO_EDITS: RegisterEdits = { activities: {}, parties: {}, notices: {}, added: [] };

export const REGIONS: Region[] = ['IN', 'SG', 'US', 'UK', 'IE', 'DE'];
export const REGION_NAME: Record<Region, string> = {
  IN: 'India', SG: 'Singapore', US: 'United States', UK: 'United Kingdom', IE: 'Ireland', DE: 'Germany',
};
export const CONTRACTS: Party['safeguard'][] = ['DPA in place', 'Terms only', 'No DPA'];

/** A party's trust zone: anything hosted outside India is a cross-border recipient. */
export const zoneFor = (p: Pick<Party, 'kind' | 'region'>): FlowNode['zone'] =>
  p.region !== 'IN' ? 'abroad' : p.kind === 'system' ? 'internal' : 'india';

type Register = Pick<ClientData, 'activities' | 'parties' | 'transfers' | 'gaps' | 'consent'>;

/** The register with this session's edits applied. */
export function applyEdits(d: Pick<ClientData, 'activities' | 'parties' | 'consent'>, edits: RegisterEdits = NO_EDITS) {
  return {
    activities: [...d.activities, ...(edits.added ?? [])].map((a) => (edits.activities[a.id] ? { ...a, ...edits.activities[a.id] } : a)),
    parties: d.parties.map((p) => (edits.parties[p.id] ? { ...p, ...edits.parties[p.id] } : p)),
    notices: (d.consent?.notices ?? []).map((n): Notice => (edits.notices[n.id] ? { ...n, versions: edits.notices[n.id] } : n)),
  };
}

type Rule<A extends unknown[]> = {
  fires: (...args: A) => boolean;
  severity: Gap['severity'];
  provision: string;
  /** A gap-report finding that already records this, if any. */
  same: (g: Gap) => boolean;
  title: (...args: A) => string;
  detail: (...args: A) => string;
};

/** Rules on an activity, in order. */
const ACTIVITY_RULES: Rule<[Activity, { covered: Set<string> }]>[] = [
  {
    fires: (a) => a.basis === 'Not determined',
    severity: 'Medium',
    provision: 's.6 read with s.4',
    same: (g) => /s\.[46]\b/.test(g.provision),
    title: (a) => `No lawful basis on record for ${a.name.toLowerCase()}`,
    detail: (a) => `${a.id}'s lawful basis is recorded as Not determined, so nothing it processes has a basis on record.`,
  },
  {
    fires: (a, { covered }) => a.basis === 'Consent' && !covered.has(a.id),
    severity: 'High',
    provision: 's.5(1) read with s.6(1) and Rule 3',
    same: (g) => g.provision.startsWith('s.5(1) read with s.6(1)'),
    title: (a) => `${a.name} relies on consent, but no published notice asks for it`,
    detail: (a) =>
      `${a.id}'s lawful basis is Consent. Consent counts only when a notice comes first (s.5(1)), and no published notice lists a purpose recorded against ${a.id} — so none of the consent it relies on can be shown.`,
  },
];

/** Rules on a flow to a recipient, in order; checked before the activity's own. */
const FLOW_RULES: Rule<[Activity, Party]>[] = [
  {
    fires: (_a, to) => to.safeguard === 'No DPA',
    severity: 'High',
    provision: 's.8(2)',
    same: (g) => g.provision.includes('s.8(2)'),
    title: (_a, to) => `${to.label} receives personal data without a data processing agreement`,
    detail: (a, to) => `${a.id} sends personal data to ${to.label}, and the register records no data processing agreement with it.`,
  },
];

/**
 * Every rule evaluated on the register: the gap report's findings plus any a
 * rule raises that the report does not record (`New · PA-xx`), the findings on
 * each activity and flow, and which recorded findings a rule currently backs.
 */
export function evaluate(d: Register, edits: RegisterEdits = NO_EDITS) {
  const { activities, parties, notices } = applyEdits(d, edits);
  const covered = coveredActivities(notices);
  const party = new Map(parties.map((p) => [p.id, p]));
  const raised: Gap[] = [];
  const backed = new Set<string>();

  const raise = (rule: Pick<Rule<never[]>, 'same' | 'severity' | 'provision'>, a: Activity, title: string, detail: string): string => {
    const known = d.gaps.find((g) => g.activity.startsWith(a.id) && rule.same(g));
    if (known) {
      backed.add(known.id);
      return known.id;
    }
    const existing = raised.find((g) => g.title === title);
    if (existing) return existing.id;
    const base = `New · ${a.id}`;
    const id = raised.some((g) => g.id === base) ? `${base} · ${raised.filter((g) => g.id.startsWith(base)).length + 1}` : base;
    raised.push({
      id, severity: rule.severity, status: 'Open', title, detail, provision: rule.provision,
      activity: `${a.id} ${a.name}`, owner: 'Legal & Compliance', due: '—', evidence: null, live: true,
    });
    return id;
  };

  const byActivity = new Map<string, string[]>();
  for (const a of activities) {
    const ctx = { covered };
    const ids = ACTIVITY_RULES.filter((r) => r.fires(a, ctx)).map((r) => raise(r, a, r.title(a, ctx), r.detail(a, ctx)));
    if (ids.length) byActivity.set(a.id, ids);
  }

  const edges: FlowEdge[] = d.transfers.map((t) => {
    const a = activities.find((x) => x.id === t.activity)!;
    const to = party.get(t.to)!;
    const flow = FLOW_RULES.find((r) => r.fires(a, to));
    const finding = flow ? raise(flow, a, flow.title(a, to), flow.detail(a, to)) : byActivity.get(a.id)?.[0] ?? t.finding;
    return {
      id: t.id, from: t.from, to: t.to, activity: `${a.id} ${a.name}`, label: t.label,
      categories: t.categories, principals: t.principals, basis: a.basis, finding,
    };
  });

  // A recipient carries the finding on what it receives; a party's own recorded finding comes first.
  const nodes: FlowNode[] = parties.map((p) => ({
    ...p,
    zone: zoneFor(p),
    finding: p.finding ?? edges.find((e) => e.to === p.id && e.finding)?.finding,
  }));

  return { nodes, edges, gaps: [...d.gaps, ...raised], raised, byActivity, backed, activities, parties, notices };
}

/** The map's graph: boxes, flows, and the findings they point at. */
export function flowGraph(d: Register, edits: RegisterEdits = NO_EDITS) {
  const { nodes, edges, gaps } = evaluate(d, edits);
  return { nodes, edges, gaps };
}

/**
 * The gap report as it stands with this session's edits: the recorded
 * findings — marked `cleared` where the rule that backed them no longer fires
 * — and the ones a rule has raised since (`live`).
 */
export function liveGaps(d: Register, edits: RegisterEdits = NO_EDITS): Gap[] {
  const before = evaluate(d, NO_EDITS).backed;
  const now = evaluate(d, edits);
  return [
    ...d.gaps.map((g) => (before.has(g.id) && !now.backed.has(g.id) ? { ...g, cleared: true } : g)),
    ...now.raised,
  ];
}

/** The findings a rule raises on one activity now — recorded or new. */
export const findingsOn = (d: Register, edits: RegisterEdits, activity: string) => {
  const e = evaluate(d, edits);
  return (e.byActivity.get(activity) ?? []).map((id) => e.gaps.find((g) => g.id === id)!);
};

/** How many register edits are in play — for "showing N edits" and a reset. */
export const editCount = (e: RegisterEdits) =>
  Object.keys(e.activities).length + Object.keys(e.parties).length + Object.keys(e.notices ?? {}).length + (e.added?.length ?? 0);
