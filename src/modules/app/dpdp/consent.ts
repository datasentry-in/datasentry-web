import type {
  Activity, ConsentRecord, ConsentSummary, FulfilmentTask, Lang, Notice, NoticePurpose, NoticeVersion,
} from './types';
import { formatDate, parseDisplayDate } from './time';

/**
 * The consent ledger's logic, shared by the console and the client's public
 * pages: the hash chain, which notice covers which activity, what a principal
 * has consented to, and the erasure work a withdrawal raises. Pure — the data
 * comes from the register and the ledger; a live app keeps these functions.
 */

export const LANG_NAME: Record<Lang, string> = { en: 'English', hi: 'हिन्दी', mr: 'मराठी', kn: 'ಕನ್ನಡ', te: 'తెలుగు' };
export const LANG_ENGLISH_NAME: Record<Lang, string> = { en: 'English', hi: 'Hindi', mr: 'Marathi', kn: 'Kannada', te: 'Telugu' };

/**
 * A 256-bit fingerprint of a string. The live ledger uses SHA-256 on the
 * server; the mock needs something synchronous in the browser, so this is four
 * rounds of a fast 64-bit mix. It shows the mechanism, not the cryptography.
 */
export function fingerprint(s: string): string {
  const round = (seed: number) => {
    let h1 = 0xdeadbeef ^ seed;
    let h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  };
  return round(1) + round(2) + round(3) + round(4);
}

/** "9f3a1c…c21e" — a hash as the console shows it; the full value is on hover. */
export const shortHash = (h: string) => `${h.slice(0, 6)}…${h.slice(-4)}`;

type Unchained = Omit<ConsentRecord, 'prev' | 'hash'>;

/** A record's hash: its own fields plus the hash of the record before it. */
export function recordHash(r: Unchained, prev: string): string {
  const { id, at, principal, contact, type, notice, version, purposes, lang, action, channel, ip, agent, guardian, raised } = r;
  return fingerprint(JSON.stringify({ id, at, principal, contact, type, notice, version, purposes, lang, action, channel, ip, agent, guardian, raised, prev }));
}

/** Chain records listed newest first, the oldest linking back to `anchor`. */
export function chain(records: Unchained[], anchor: string): ConsentRecord[] {
  const out: ConsentRecord[] = [];
  let prev = anchor;
  for (const r of [...records].reverse()) {
    const hash = recordHash(r, prev);
    out.push({ ...r, prev, hash });
    prev = hash;
  }
  return out.reverse();
}

/** Recompute the chain from the anchor: the first record whose link or hash doesn't hold, if any. */
export function verifyChain(ledger: ConsentRecord[], anchor: string): { ok: boolean; checked: number; brokenAt?: string } {
  let prev = anchor;
  const oldestFirst = [...ledger].reverse();
  for (const r of oldestFirst) {
    if (r.prev !== prev || recordHash(r, r.prev) !== r.hash) return { ok: false, checked: oldestFirst.indexOf(r), brokenAt: r.id };
    prev = r.hash;
  }
  return { ok: true, checked: ledger.length };
}

/* ---------------------------------------------------------------- notices */

export const published = (n: Notice): NoticeVersion | undefined => n.versions.find((v) => v.status === 'Published');
export const draftOf = (n: Notice): NoticeVersion | undefined => n.versions.find((v) => v.status === 'Draft');
export const versionOf = (n: Notice, v: number) => n.versions.find((x) => x.v === v);

/** The fingerprint a version is published under — its text, as principals read it. */
export const noticeHash = (n: Notice, v: NoticeVersion) =>
  fingerprint(JSON.stringify({ id: n.id, v: v.v, items: v.items, purposes: v.purposes.map((p) => [p.id, p.label, p.clock, p.required]), languages: v.languages }));

/** Notices with each published or superseded version's fingerprint filled in. */
export const seal = (notices: Notice[]): Notice[] =>
  notices.map((n) => ({ ...n, versions: n.versions.map((v) => (v.status === 'Draft' || v.hash ? v : { ...v, hash: noticeHash(n, v) })) }));

/** Activities a published notice asks consent for — consent rests on a notice coming first (s.5(1)). */
export function coveredActivities(notices: Notice[]): Set<string> {
  const s = new Set<string>();
  for (const n of notices) for (const p of published(n)?.purposes ?? []) if (p.activity) s.add(p.activity);
  return s;
}

/** The published notices that cover an activity. */
export const noticesFor = (notices: Notice[], activity: string) =>
  notices.filter((n) => published(n)?.purposes.some((p) => p.activity === activity));

/** A purpose's label as read, its clock filled in. */
export const purposeText = (p: NoticePurpose, clock = p.clock) => p.label.replace('{clock}', clock ?? '');

export function purposeOf(notices: Notice[], notice: string, version: number, id: string): NoticePurpose | undefined {
  const n = notices.find((x) => x.id === notice);
  return (n && versionOf(n, version)?.purposes.find((p) => p.id === id)) ?? n?.versions.flatMap((v) => v.purposes).find((p) => p.id === id);
}

/** A purpose's short name, for one-line lists ("Talent pool 180 days"). */
export function purposeName(notices: Notice[], r: Pick<ConsentRecord, 'notice' | 'version'>, id: string) {
  const p = purposeOf(notices, r.notice, r.version, id);
  return p ? p.short.replace('{clock}', p.clock ?? '').trim() : id;
}

/* ------------------------------------------------- what a principal holds */

export type Standing = {
  notice: string;
  version: number;
  principal: string;
  contact: string;
  type: ConsentRecord['type'];
  lang: Lang;
  /** Purposes consented to and not withdrawn or expired. */
  active: string[];
  /** The record that granted them. */
  granted: ConsentRecord;
};

/** Each notice a principal has consented under, with what is still in force. `who` is an email, an employee ID or a record ID. */
export function standingFor(ledger: ConsentRecord[], who: string): Standing[] {
  const key = who.trim().toLowerCase();
  if (!key) return [];
  const byId = ledger.find((r) => r.id.toLowerCase() === key);
  const contact = (byId?.contact ?? key).toLowerCase();
  const mine = ledger.filter((r) => r.contact.toLowerCase() === contact).reverse(); // oldest first
  const out = new Map<string, Standing>();
  for (const r of mine) {
    const s = out.get(r.notice);
    if (r.action === 'Granted') {
      out.set(r.notice, { notice: r.notice, version: r.version, principal: r.principal, contact: r.contact, type: r.type, lang: r.lang, active: [...new Set([...(s?.active ?? []), ...r.purposes])], granted: r });
    } else if (s) {
      s.active = s.active.filter((p) => !r.purposes.includes(p));
    }
  }
  return [...out.values()];
}

/* --------------------------------------------- what a withdrawal sets off */

/**
 * The erasure work a withdrawal or an expiry raises — one task per system the
 * register lists for each purpose's activity, and one per processor (an
 * instruction to erase, confirmed in writing). The platform cannot erase
 * anything itself: an owner does it and attests it on the task.
 */
export function erasureTasks(
  r: ConsentRecord,
  ctx: {
    notices: Notice[];
    activities: Activity[];
    /** The processors an activity's data is sent to, from the register's transfers. */
    recipients: (activity: string) => string[];
    owners: Record<string, string>;
    firstId: number;
  },
): FulfilmentTask[] {
  if (r.action === 'Granted' || !r.raised) return [];
  const at = parseDisplayDate(r.at) ?? new Date();
  const due = formatDate(new Date(at.getTime() + 7 * 86_400_000));
  const legal = 'Legal & Compliance' in ctx.owners ? 'Legal & Compliance' : null;
  const source = {
    kind: r.action === 'Expired' ? 'Retention expiry' as const : 'Consent withdrawal' as const,
    ref: r.raised,
    label: `${r.principal}, ${r.type.toLowerCase()} — ${r.action === 'Expired' ? 'clock expired' : 'withdrawn'} ${r.at.slice(0, 6)}`,
  };
  const seen = new Set<string>();
  const out: FulfilmentTask[] = [];
  const add = (system: string, action: string, owner: string) => {
    if (seen.has(system)) return;
    seen.add(system);
    out.push({ id: `T-${ctx.firstId + out.length}`, source, system, action, owner, due, status: 'Open' });
  };
  for (const id of r.purposes) {
    const p = purposeOf(ctx.notices, r.notice, r.version, id);
    if (!p) continue;
    const a = p.activity ? ctx.activities.find((x) => x.id === p.activity) : undefined;
    for (const system of a?.systems ?? p.systems ?? []) add(system, `Erase the ${p.erase} — ${r.principal}`, p.owner);
    for (const proc of p.activity ? ctx.recipients(p.activity) : []) {
      add(`${proc} (processor)`, `Instruct ${proc} to erase the ${p.erase} and confirm in writing — ${r.principal}`, legal ?? p.owner);
    }
  }
  return out;
}

/**
 * The ledger's figures with this session's records counted in. A candidate
 * counts as active while any purpose they consented to is still in force, so a
 * partial withdrawal leaves the count alone.
 */
export function liveSummary(base: ConsentSummary, session: ConsentRecord[], recorded: ConsentRecord[], openTasks: number): ConsentSummary {
  const n = (f: (r: ConsentRecord) => boolean) => session.filter(f).length;
  const all = [...session, ...recorded];
  const active = (ledger: ConsentRecord[], who: string) => standingFor(ledger, who).some((s) => s.active.length > 0);
  const candidates = [...new Set(session.filter((r) => r.type === 'Candidate').map((r) => r.contact))];
  const delta = candidates.reduce((x, c) => x + (active(all, c) ? 1 : 0) - (active(recorded, c) ? 1 : 0), 0);
  return {
    records: base.records + session.length,
    activeCandidate: base.activeCandidate + delta,
    withdrawn: base.withdrawn + n((r) => r.action === 'Withdrawn'),
    expiredClock: base.expiredClock + n((r) => r.action === 'Expired'),
    pendingErasureTasks: base.pendingErasureTasks + openTasks,
    employeeExceptions: base.employeeExceptions + n((r) => r.type === 'Employee' && r.action === 'Granted'),
  };
}

/** When a talent-pool style consent runs out, from when it was given ("180 days", "12 months"). */
export function clockEnds(at: string, clock: string): string | null {
  const start = parseDisplayDate(at);
  const m = clock.match(/^(\d+)\s*(day|month)s?/);
  if (!start || !m) return null;
  const d = new Date(start);
  if (m[2] === 'day') d.setDate(d.getDate() + Number(m[1]));
  else d.setMonth(d.getMonth() + Number(m[1]));
  return formatDate(d);
}
