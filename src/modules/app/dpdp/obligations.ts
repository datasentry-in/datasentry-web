/**
 * What the DPDP Act 2023 and the DPDP Rules 2025 ask. Two uses: the briefing a
 * consultant shows a prospect's leadership before any engagement (a pitch, not
 * a client page): who the Act applies to, the ten obligations with examples, the
 * penalties in the Schedule, an illustrative road to compliant, and how the
 * engagement gets there; and, once a client is onboarded, the skeleton of its
 * overview: where it stands on each obligation (`obligationOf` files a finding
 * under one). Real content, not mock data: it lives outside mock/ and carries
 * over to the live app. Citations need Gazette verification before a document
 * generated from them is relied on.
 */

export type PenaltyId = 'security' | 'breach' | 'children' | 'sdf' | 'other' | 'undertaking' | 'principal';

/** The Schedule to the Act: the most the Board can impose for each kind of breach. */
export const PENALTIES: { id: PenaltyId; amount: string; crore: number | null; label: string; provision: string }[] = [
  { id: 'security', amount: '₹250 crore', crore: 250, label: 'Not taking reasonable security safeguards to prevent a breach', provision: 's.8(5)' },
  { id: 'breach', amount: '₹200 crore', crore: 200, label: 'Not telling the Board or the people affected about a breach', provision: 's.8(6)' },
  { id: 'children', amount: '₹200 crore', crore: 200, label: 'Not meeting the additional obligations for children', provision: 's.9' },
  { id: 'sdf', amount: '₹150 crore', crore: 150, label: 'A Significant Data Fiduciary not meeting its additional obligations', provision: 's.10' },
  { id: 'other', amount: '₹50 crore', crore: 50, label: 'Breaching any other provision of the Act or the Rules', provision: 'Schedule, item 7' },
  { id: 'undertaking', amount: 'Up to the original penalty', crore: null, label: 'Breaching a voluntary undertaking the Board has accepted', provision: 's.32' },
  { id: 'principal', amount: '₹10,000', crore: null, label: 'A person breaching their own duties, such as a false or frivolous complaint', provision: 's.15' },
];

export const penalty = (id: PenaltyId) => PENALTIES.find((p) => p.id === id)!;

/** What the Board weighs when it sets an amount (s.33(2)). */
export const PENALTY_FACTORS = [
  'How serious the breach was, and how long it went on',
  'What kind of personal data it touched',
  'Whether it happened before',
  'Whether anyone gained from it or avoided a loss',
  'What was done to limit the harm, and how quickly',
  'Whether the amount is proportionate and will work',
  'What the penalty will do to the one who pays it',
];

/** The Act's two roles. One organisation usually holds both: the role is decided per activity, not per organisation. */
export const ROLES = [
  {
    id: 'fiduciary',
    title: 'Data Fiduciary',
    provision: 's.2(i)',
    aka: 'a controller, in GDPR terms',
    what: 'Decides why and how personal data is processed. Every obligation in the Act falls on the Fiduciary.',
    example: 'Every organisation, for its own people: employees, candidates, customers, patients, students, visitors.',
    applies: 'All ten obligations on the next step.',
  },
  {
    id: 'processor',
    title: 'Data Processor',
    provision: 's.2(k)',
    aka: 'processes on someone else’s instructions',
    what: 'Processes personal data on a Fiduciary’s behalf. The Act puts no duty on it directly: the Fiduciary answers for it (s.8(1)) and binds it by contract (s.8(2)).',
    example: 'A payroll provider, a cloud host, a call centre or a software vendor, working on another organisation’s data on its instructions.',
    applies: 'What each customer’s contract passes down: security safeguards, breach notice, erasure on instruction.',
  },
] as const;

/** Lines under the roles: what decides scope beyond the two roles. */
export const SCOPE_NOTES = [
  { title: 'In scope', provision: 's.3', text: 'Digital personal data processed in India, paper records once they are digitised, and processing abroad that offers goods or services to people in India.' },
  { title: 'The offshore exemption', provision: 's.17(1)(d)', text: 'Work for a client outside India, on people outside India, is exempt from most of the Act — never from security safeguards (s.8(5)) or accountability (s.8(1)), and never for your own staff.' },
  { title: 'If notified as significant', provision: 's.10', text: 'A Significant Data Fiduciary also needs a DPO based in India, an independent data auditor, and a yearly impact assessment and audit (Rule 13).' },
];

export type ObligationGroupId = 'lawful' | 'safe' | 'person' | 'prove';

/** The obligations, grouped the way a firm meets them. */
export const GROUPS: { id: ObligationGroupId; title: string; line: string }[] = [
  { id: 'lawful', title: 'Collect it lawfully', line: 'A ground, a notice, and care with children' },
  { id: 'safe', title: 'Keep it safe', line: 'Safeguards, vendor contracts, transfers abroad' },
  { id: 'person', title: 'Respect the person', line: 'Rights, answers and erasure' },
  { id: 'prove', title: 'Report and prove it', line: 'Breaches reported, compliance shown' },
];

export type Obligation = {
  id: string;
  group: ObligationGroupId;
  title: string;
  /** What the Act asks, in plain words. */
  asks: string;
  provisions: string[];
  /** What it looks like at an ordinary employer. */
  example: string;
  /** Where the organisation is a Data Processor for someone else. */
  processor: string;
  /** Enough to be called compliant on this obligation. */
  minimum: string;
  /** What full compliance looks like. */
  full: string;
  penalty: PenaltyId;
};

export const OBLIGATIONS: Obligation[] = [
  {
    id: 'grounds',
    group: 'lawful',
    title: 'A lawful ground for every purpose',
    asks: 'Process personal data only for a lawful purpose: with the person’s consent, or for a legitimate use the Act names — employment is one.',
    provisions: ['s.4', 's.6', 's.7'],
    example: 'Payroll, attendance and the personnel file rest on employment, so they need no consent. A talent pool, an alumni mailing list or marketing photos do.',
    processor: 'You rely on the client’s ground and follow its instructions. Using the data for a purpose of your own makes you its Fiduciary.',
    minimum: 'A ground recorded for every purpose on the register, and consent wherever no legitimate use applies.',
    full: 'Consent taken purpose by purpose, never pre-ticked, as easy to withdraw as to give, and kept on a ledger.',
    penalty: 'other',
  },
  {
    id: 'notice',
    group: 'lawful',
    title: 'A notice that says what and why',
    asks: 'When you ask for consent, give a notice that stands on its own, in plain words: each item of data and its purpose, how to withdraw, how to use their rights, and how to complain to the Board.',
    provisions: ['s.5', 'Rule 3'],
    example: 'The careers page tells a candidate, item by item, what is collected and why — in English or any language of the Eighth Schedule they choose.',
    processor: 'The notice is the client’s to give. You may be asked to show it inside a process you run for them.',
    minimum: 'A notice for each group you ask for consent: candidates, employees for their dependants, prospects.',
    full: 'Notices kept in versions, in the languages your people read, with each consent tied to the version it was given under.',
    penalty: 'other',
  },
  {
    id: 'children',
    group: 'lawful',
    title: 'Children’s data, with a parent’s consent',
    asks: 'For anyone under 18, get the verifiable consent of a parent or lawful guardian. Never process in a way likely to harm a child, and no tracking, behavioural monitoring or targeted ads aimed at children.',
    provisions: ['s.9', 'Rule 10'],
    example: 'Employees’ children on the group health policy: the employee consents as their parent, and the insurer gets only what the cover needs.',
    processor: 'If a client’s service reaches children, its contract will ask you to support its checks. The duty stays with the client.',
    minimum: 'Children identified wherever they appear, with a parent’s consent recorded for each.',
    full: 'Checks that the parent is an identifiable adult, as Rule 10 sets out, and a register that shows which records are children’s.',
    penalty: 'children',
  },
  {
    id: 'security',
    group: 'safe',
    title: 'Reasonable security safeguards',
    asks: 'Protect the personal data you hold, and the data processed on your behalf, with reasonable safeguards against a breach.',
    provisions: ['s.8(5)', 'Rule 6'],
    example: 'Rule 6 sets the floor: encryption, masking or tokens; access control; logs of who accessed what, kept for a year; backups; and the same terms in every vendor contract.',
    processor: 'This one reaches you as a processor too, through the client’s contract, and it survives the offshore exemption.',
    minimum: 'Each Rule 6 measure in place for every system on the register, with a year of access logs.',
    full: 'Measures checked at every audit, leavers’ access removed the day they go, and vendors held to the same standard.',
    penalty: 'security',
  },
  {
    id: 'processors',
    group: 'safe',
    title: 'Vendors only under contract',
    asks: 'Engage a Data Processor only under a valid contract. You remain answerable for what it does with the data.',
    provisions: ['s.8(1)', 's.8(2)'],
    example: 'The background-verification agency, the payroll provider and the insurance broker each sign a data processing agreement before they receive anything.',
    processor: 'Expect these terms from every client: process only on instructions, protect the data, report a breach at once, erase on instruction, no sub-processor without approval.',
    minimum: 'A signed agreement with every vendor that receives personal data.',
    full: 'A vendor register with each contract, sub-processors approved, and erasure confirmed in writing when the work ends.',
    penalty: 'other',
  },
  {
    id: 'transfers',
    group: 'safe',
    title: 'Transfers outside India',
    asks: 'Personal data may go abroad, except to countries the Government restricts by notification, and on any conditions it sets.',
    provisions: ['s.16', 'Rule 15'],
    example: 'Email marketing on a US platform is allowed today. Because the register records every transfer, a new restriction can be checked against it the day it is notified.',
    processor: 'The client decides where its data may go. Exempt offshore delivery falls outside this section altogether.',
    minimum: 'Every transfer abroad on the register, with the country and the recipient.',
    full: 'Each transfer checked against restrictions as they are notified, and against any stricter sector rule.',
    penalty: 'other',
  },
  {
    id: 'rights',
    group: 'person',
    title: 'Rights, and someone to answer',
    asks: 'People can ask what you hold and who you shared it with, have it corrected or erased, nominate someone, and complain. Publish who answers, and resolve grievances before they reach the Board.',
    provisions: ['s.11–14', 's.8(9)', 's.8(10)', 'Rule 14'],
    example: 'An ex-employee asks for everything held on them: they get a summary and the list of vendors it went to. Grievances are answered within the period you publish — the Rules allow at most 90 days.',
    processor: 'Requests about a client’s customers go to the client. Your contract says how fast you help it answer.',
    minimum: 'A published contact for questions, a way to make each request, and a clock on every one.',
    full: 'A privacy centre in your people’s languages, every request answered on time, and erasure carried into each system.',
    penalty: 'other',
  },
  {
    id: 'retention',
    group: 'person',
    title: 'Keep it only as long as needed',
    asks: 'Erase personal data once its purpose is served or consent is withdrawn — unless a law requires keeping it — and have your vendors erase it too. Keep what you use accurate and complete.',
    provisions: ['s.8(3)', 's.8(7)', 'Rule 8'],
    example: 'Candidates who were not hired leave the talent pool when its period ends. Payroll registers stay as long as labour law requires, and the reason is recorded.',
    processor: 'Erase or return a client’s data when the contract ends or the client instructs — and confirm it.',
    minimum: 'A retention period for every activity, and erasure that actually happens in each system.',
    full: 'Expiries raised as tasks on their own, each erasure attested by its owner and checked at the next audit.',
    penalty: 'other',
  },
  {
    id: 'breach',
    group: 'prove',
    title: 'Report a breach without delay',
    asks: 'On a personal data breach, tell the Board and every person affected — the Board in full within 72 hours.',
    provisions: ['s.8(6)', 'Rule 7'],
    example: 'A laptop with the payroll sheet is stolen. Each employee hears what happened, what it means for them and what to do; the Board gets a first intimation at once and the full report inside 72 hours.',
    processor: 'Tell the client at once. Its own clock is short, so your contract will ask for hours, not days.',
    minimum: 'A written procedure, a named owner, and a way for anyone on staff to raise the alarm.',
    full: 'The procedure rehearsed, every incident on a register, and the intimation drafted from it in minutes.',
    penalty: 'breach',
  },
  {
    id: 'accountability',
    group: 'prove',
    title: 'Answer for all of it',
    asks: 'You are responsible for complying with the Act, including for processing done on your behalf, and must put the technical and organisational measures in place to make it work.',
    provisions: ['s.8(1)', 's.8(4)'],
    example: 'A register of processing, policies people follow, training, and audits that find what goes wrong — so compliance can be shown, not just claimed.',
    processor: 'Your client stays accountable, so it will audit you. Your own evidence answers its questions.',
    minimum: 'Records that show each obligation is met — the file you would hand the Board.',
    full: 'A recurring internal audit, department heads accountable for closing what it finds, and the evidence kept current.',
    penalty: 'other',
  },
];

/**
 * The road to compliant, for the briefing — illustrative. The Act has no
 * percentages: an obligation is met or it is not. The rungs show the distance
 * as the share of the obligations that apply, met and shown. A client's
 * readiness score marks where it stands.
 */
export type Rung = { id: string; mark: string; at: number; title: string; tone: 'bad' | 'good'; has: string[]; open: string[] };

export const LADDER: Rung[] = [
  {
    id: 'r25', mark: '25%', at: 25, title: 'Secure, but undocumented', tone: 'bad',
    has: ['Basic IT security: logins, antivirus, a firewall', 'A privacy policy on the website'],
    open: ['No record of what data is held, or on what ground', 'No notice that meets Rule 3', 'Vendors working without contracts', 'No breach procedure — up to ₹200 crore'],
  },
  {
    id: 'r50', mark: '50%', at: 50, title: 'Notices and contracts', tone: 'bad',
    has: ['A register of processing, with a ground for each purpose', 'Notices for candidates and dependants', 'Consent taken, and withdrawable', 'A contract with every vendor'],
    open: ['No 72-hour breach procedure', 'Requests not answered on a clock', 'Data kept after its purpose ends'],
  },
  {
    id: 'r75', mark: '75%', at: 75, title: 'Rights and breach ready', tone: 'bad',
    has: ['A breach procedure that meets 72 hours', 'A published contact for rights and grievances', 'Requests answered on time'],
    open: ['Retention not enforced in the systems', 'Children’s data without a parent’s consent — up to ₹200 crore', 'Safeguards in place but not shown, with no year of logs'],
  },
  {
    id: 'min', mark: 'Minimum', at: 90, title: 'Compliant', tone: 'good',
    has: ['Every obligation that applies is met', 'Each one can be shown: register, notices, consent ledger, contracts, logs, breach procedure, request desk, erasure records'],
    open: ['Nothing checks that it stays that way'],
  },
  {
    id: 'full', mark: '100%', at: 100, title: 'Compliant, and kept that way', tone: 'good',
    has: ['The minimum, plus an internal audit every quarter', 'Department heads accountable for closing findings by a date', 'Staff trained; the register re-confirmed each quarter', 'An impact assessment before new processing — required only of a Significant Data Fiduciary'],
    open: [],
  },
];

/** The rung a readiness score has reached, and the one it is working towards. */
export function rungFor(score: number) {
  const next = LADDER.findIndex((r) => score < r.at);
  return { reached: next === -1 ? LADDER.length - 1 : next - 1, next: next === -1 ? LADDER.length - 1 : next };
}

/** How an engagement gets there — the order Dharita Gada runs it in. */
export const PATH = [
  { id: 'briefing', title: 'Briefing', line: 'What the Act asks, for the leadership — this briefing' },
  { id: 'questionnaire', title: 'Questionnaire', line: 'Department by department, starting where most personal data is held' },
  { id: 'walkthroughs', title: 'Walkthroughs', line: 'With the people who run each process — systems and paper' },
  { id: 'audit', title: 'Internal audit', line: 'Misuse and discrepancies, each closed by its department head — then every quarter' },
  { id: 'register', title: 'Register and fixes', line: 'The register, the gap report, notices and contracts' },
  { id: 'evidence', title: 'Evidence pack', line: 'One file to put in front of the Board' },
] as const;

/**
 * The obligation a finding belongs to, from the first provision it cites
 * ("Rule 3 read with s.5 and s.6" is a notice finding). Anything the ten do
 * not name more closely — s.8(1), s.8(4), the s.17 exemptions, s.10 — is
 * accountability.
 */
export function obligationOf(provision: string): Obligation['id'] {
  const m = provision.match(/\bs\.\s?(\d+)(?:\((\d+)\))?|\bRule\s?(\d+)/);
  if (!m) return 'accountability';
  const [, sec, sub, rule] = m;
  if (rule) {
    const byRule: Record<string, string> = { '3': 'notice', '6': 'security', '7': 'breach', '8': 'retention', '10': 'children', '14': 'rights', '15': 'transfers' };
    return byRule[rule] ?? 'accountability';
  }
  const n = Number(sec);
  if (n === 4 || n === 6 || n === 7) return 'grounds';
  if (n === 5) return 'notice';
  if (n === 9) return 'children';
  if (n === 16) return 'transfers';
  if (n >= 11 && n <= 14) return 'rights';
  if (n === 8) {
    const bySub: Record<string, string> = { '2': 'processors', '3': 'retention', '5': 'security', '6': 'breach', '7': 'retention', '9': 'rights', '10': 'rights' };
    return (sub && bySub[sub]) || 'accountability';
  }
  return 'accountability';
}
