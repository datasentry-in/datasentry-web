/**
 * The adaptive discovery question engine, as a mock.
 *
 * The scope document draws a hard line (docs/dpdp-mvp-scope.md, M1): the model
 * selects and phrases questions and normalises free-text into register fields;
 * a deterministic, versioned rule set draws every legal conclusion. This file
 * keeps that separation visible — `buildSection` is the "model" side (which
 * questions to ask, which activities to propose) and `fireRules` is the rule
 * engine (what follows, with a provision cited).
 *
 * Nothing here calls an API. The branching is real, though: the questions a
 * viewer sees genuinely depend on what they answered in section 1.
 */

import type { Activity, Basis, Role } from '../types';

export type Answers = Record<string, string | string[]>;

export type Choice = { value: string; label: string; hint?: string };

export type Question = {
  id: string;
  text: string;
  why: string;
  kind: 'text' | 'single' | 'multi' | 'number';
  options?: Choice[];
  placeholder?: string;
  provision?: string;
  /** Where the question came from — the honest version of "AI generated". */
  source: 'pack' | 'proposed' | 'followup';
  /** The answer that caused this question to be asked. */
  because?: string;
  /** The RoPA field it fills. */
  populates?: string;
  /** What still holds whatever the answer — shown beside the question (e.g. what an exemption leaves in force). */
  note?: { title: string; text: string };
};

export type SkippedQuestion = { text: string; reason: string };

export type DerivedRow = {
  id: string;
  name: string;
  principals: string;
  note: string;
  source: 'pack' | 'proposed';
};

export type RuleHit = {
  rule: string;
  /** A `gap` is something the client answered "Don't know" to: open, never read as a No. */
  kind: 'finding' | 'exemption' | 'note' | 'gap';
  title: string;
  detail: string;
  provision: string;
};

export type Section = {
  n: number;
  name: string;
  questions: Question[];
  skipped: SkippedQuestion[];
  /** The visible reasoning trace, revealed line by line. */
  trace: string[];
};

const has = (a: Answers, key: string, value: string) => {
  const v = a[key];
  return Array.isArray(v) ? v.includes(value) : v === value;
};
const list = (a: Answers, key: string) => (Array.isArray(a[key]) ? (a[key] as string[]) : []);
const text = (a: Answers, key: string) => (typeof a[key] === 'string' ? (a[key] as string) : '');

/* ------------------------------------------------------------- section one */

/**
 * Every multi-select offers "Don't know": a gap gets recorded as a gap — an
 * open item for the walkthrough — never as a "No". Picking it clears the other
 * options, and picking another option clears it.
 */
export const DONT_KNOW: Choice = { value: 'unknown', label: 'Don’t know', hint: 'Recorded as a gap to close, not as a No' };

export const SYSTEM_CHOICES: Choice[] = [
  { value: 'ats', label: 'Applicant tracking / recruitment', hint: 'Zoho Recruit, Naukri RMS, Keka Hire' },
  { value: 'hrms', label: 'HRMS / employee records', hint: 'Keka, Darwinbox, greytHR' },
  { value: 'payroll', label: 'Payroll & statutory filings', hint: 'Zoho Payroll, RazorpayX, in-house' },
  { value: 'biometric', label: 'Biometric attendance or access control' },
  { value: 'cctv', label: 'CCTV / visitor register' },
  { value: 'insurance', label: 'Group mediclaim or benefits portal' },
  { value: 'marketing', label: 'Email marketing or CRM', hint: 'Mailchimp, HubSpot, Zoho CRM' },
  { value: 'ticketing', label: 'Client ticketing / helpdesk platform' },
  { value: 'calls', label: 'Call or voice recording & QA tools', hint: 'Dialler recordings, speech analytics, QA scoring' },
  { value: 'workspace', label: 'Microsoft 365 / Google Workspace', hint: 'Mail, drives, shared folders' },
  { value: 'web', label: 'Website forms, cookies & analytics' },
  { value: 'bgv_vendor', label: 'Background verification vendors' },
  { value: 'chat', label: 'Chat or WhatsApp with candidates or customers' },
  { value: 'monitoring', label: 'IT monitoring, DLP or endpoint agents' },
  { value: 'other', label: 'Other' },
  DONT_KNOW,
];

/**
 * The seed questions. Their answers choose everything asked after them — and
 * scope: role, the offshore exemption (two conditions, asked separately),
 * children's data, Significant Data Fiduciary risk, transfers, processors,
 * breach readiness and the controls already in place.
 */
export const SECTION_1: Question[] = [
  {
    id: 'what',
    text: 'In your own words, what does the company actually do for its clients?',
    why: 'Free text is where activities that are not in the ITES domain pack surface. The question engine reads this before it chooses anything else to ask.',
    kind: 'text',
    placeholder:
      'e.g. We run a 24x7 technical helpdesk for two US software firms and one Indian telco. Agents take calls and chats, raise tickets, and sometimes screen-share into a customer’s machine.',
    source: 'pack',
    populates: 'Activity candidates',
  },
  {
    id: 'entity',
    text: 'Which legal entity is this assessment for, and is it part of a group?',
    why: 'The Data Fiduciary is a legal entity, not a brand. Where a group shares systems, each entity’s role has to be settled before anything else is.',
    kind: 'single',
    options: [
      { value: 'standalone', label: 'A standalone Indian company' },
      { value: 'subsidiary', label: 'The Indian subsidiary of a foreign group' },
      { value: 'parent', label: 'An Indian parent with subsidiaries or branches' },
      { value: 'shared', label: 'Several entities that share systems' },
      DONT_KNOW,
    ],
    provision: 's.2(i)',
    source: 'pack',
    populates: 'Scope — the fiduciary entity',
  },
  {
    id: 'headcount',
    text: 'How many people are on the payroll today, including contractors on site?',
    why: 'Headcount sets the size of the employee register. It also decides whether the POSH Act requires an Internal Committee — whose records carry their own retention.',
    kind: 'number',
    placeholder: '410',
    source: 'pack',
    populates: 'Employee register size · POSH Internal Committee threshold',
  },
  {
    id: 'states',
    text: 'Where do you have offices — in which states, and anywhere outside India?',
    why: 'Shops and Establishments registers, professional tax and labour-record retention are state law, and they are what makes an erasure request lawfully refusable in part. An office abroad bears on territorial scope.',
    kind: 'multi',
    options: [
      { value: 'tn', label: 'Tamil Nadu' },
      { value: 'ka', label: 'Karnataka' },
      { value: 'mh', label: 'Maharashtra' },
      { value: 'tg', label: 'Telangana' },
      { value: 'dl', label: 'Delhi NCR' },
      { value: 'other', label: 'Elsewhere in India' },
      { value: 'overseas', label: 'An office outside India', hint: 'Bears on territorial applicability (s.3)' },
      DONT_KNOW,
    ],
    provision: 's.3',
    source: 'pack',
    populates: 'Scope — jurisdictions and territorial applicability',
  },
  {
    id: 'systems',
    text: 'Which of these hold personal data today?',
    why: 'Each system selected pulls its canonical activities out of the ITES pack, and each one left unselected removes a whole branch of questions.',
    kind: 'multi',
    options: SYSTEM_CHOICES,
    source: 'pack',
    populates: 'Systems register',
  },
  {
    id: 'role',
    text: 'For the work you do for clients, who decides why and how their customers’ data is processed?',
    why: 'This is the central question for an ITES firm. Where the client sets the purpose and the means, you process on its instructions; where you decide, you are the Fiduciary for that work. It is settled per process, not per company.',
    kind: 'single',
    options: [
      { value: 'client', label: 'The client decides — we follow its instructions' },
      { value: 'us', label: 'We decide how it is used' },
      { value: 'mixed', label: 'It varies by process' },
      DONT_KNOW,
    ],
    provision: 's.2(i), s.2(k)',
    source: 'pack',
    populates: 'Role determination — per activity',
  },
  {
    id: 'offshore_contract',
    text: 'For your client work, who is the contract with?',
    why: 'The s.17(1)(d) exemption needs two things together: the contract is with a person outside India, and the people whose data it is are outside India. This is the first of the two.',
    kind: 'single',
    options: [
      { value: 'foreign', label: 'Companies outside India' },
      { value: 'indian', label: 'Indian companies, or a client’s Indian subsidiary' },
      { value: 'both', label: 'Both, depending on the client' },
      { value: 'none', label: 'We have no client delivery work' },
      DONT_KNOW,
    ],
    provision: 's.17(1)(d)',
    source: 'pack',
    populates: 'Role — offshore delivery, condition 1',
  },
  {
    id: 'offshore_principals',
    text: 'And whose personal data is it — where are those people?',
    why: 'The second condition. A US client whose end users include Indian residents does not qualify for those users: their data stays in full scope.',
    kind: 'single',
    options: [
      { value: 'outside', label: 'Outside India' },
      { value: 'india', label: 'In India' },
      { value: 'both', label: 'Both' },
      { value: 'na', label: 'We don’t handle clients’ customers’ data' },
      DONT_KNOW,
    ],
    provision: 's.17(1)(d)',
    source: 'pack',
    populates: 'Role — offshore delivery, condition 2',
    note: {
      title: 'Still applies, even where the exemption does',
      text: 'The exemption lifts Chapter II except s.8(1) and s.8(5), Chapter III and s.16. Accountability for compliance (s.8(1)) and reasonable security safeguards (s.8(5)) remain. Your own employees’, candidates’ and vendors’ data is never exempt.',
    },
  },
  {
    id: 'children',
    text: 'Do you hold data about anyone under 18, or about persons with disabilities acting through a guardian?',
    why: 'Children’s data, and that of persons with disabilities acting through a lawful guardian, needs verifiable guardian consent and rules out tracking and targeted advertising (s.9).',
    kind: 'multi',
    options: [
      { value: 'dependants', label: 'Employees’ dependants', hint: 'e.g. in the group mediclaim' },
      { value: 'client_minors', label: 'Client end users who may be under 18' },
      { value: 'interns', label: 'Interns or trainees under 18' },
      { value: 'pwd', label: 'Persons with disabilities, through a guardian' },
      { value: 'none', label: 'None of these' },
      DONT_KNOW,
    ],
    provision: 's.9',
    source: 'pack',
    populates: 'Children and guardians — activities affected',
  },
  {
    id: 'volume',
    text: 'How much client end-user data do you handle, and how sensitive is it?',
    why: 'Volume and sensitivity of the data — not payroll headcount — are what the Government weighs in notifying a Significant Data Fiduciary (s.10), with a DPO in India, independent audits and impact assessments.',
    kind: 'multi',
    options: [
      { value: 'volume_high', label: 'Records of more than 10 lakh people' },
      { value: 'financial', label: 'Financial or payment data' },
      { value: 'health', label: 'Health or insurance data' },
      { value: 'ids', label: 'Government ID numbers', hint: 'Aadhaar, PAN, SSN' },
      { value: 'none', label: 'None — small volumes, routine data' },
      DONT_KNOW,
    ],
    provision: 's.10',
    source: 'pack',
    populates: 'Significant Data Fiduciary risk',
  },
  {
    id: 'location',
    text: 'Where is the personal data hosted, and do any vendors work on it from outside India?',
    why: 'Every destination goes on the register. Transfers are recorded now and assessed once the s.16 restricted-country list is notified.',
    kind: 'multi',
    options: [
      { value: 'india', label: 'Hosted in India' },
      { value: 'us', label: 'United States' },
      { value: 'eu', label: 'EU or UK' },
      { value: 'sg', label: 'Singapore' },
      { value: 'offshore_sub', label: 'Vendors or sub-processors work on it from abroad' },
      DONT_KNOW,
    ],
    provision: 's.16',
    source: 'pack',
    populates: 'Cross-border transfers',
  },
  {
    id: 'processors',
    text: 'Which outside vendors handle personal data for you?',
    why: 'Each one is a Data Processor, and s.8(2) requires a valid contract before personal data reaches it.',
    kind: 'multi',
    options: [
      { value: 'bgv', label: 'Background verification agencies' },
      { value: 'payroll', label: 'A payroll outsourcer' },
      { value: 'cloud', label: 'Cloud and SaaS providers' },
      { value: 'insurer', label: 'An insurer or insurance broker' },
      { value: 'recruiters', label: 'Recruitment agencies' },
      { value: 'facilities', label: 'Security or facilities vendors', hint: 'CCTV, access control' },
      { value: 'none', label: 'None' },
      DONT_KNOW,
    ],
    provision: 's.8(2)',
    source: 'pack',
    populates: 'Processor register',
  },
  {
    id: 'breach',
    text: 'Have you had a data incident in the last two years, and how would you handle one today?',
    why: 'A breach must be intimated to the Board within 72 hours of becoming aware (Rule 7). Past incidents seed the breach register; the answer here decides whether the response procedure is drafted from scratch.',
    kind: 'multi',
    options: [
      { value: 'incident_yes', label: 'We have had an incident' },
      { value: 'process_written', label: 'There is a written incident procedure' },
      { value: 'process_informal', label: 'We handle them informally' },
      { value: 'none', label: 'No incidents, no procedure' },
      DONT_KNOW,
    ],
    provision: 'Rule 7 read with s.8(6)',
    source: 'pack',
    populates: 'Breach register and response procedure',
  },
  {
    id: 'baselines',
    text: 'Which security or privacy frameworks are you already certified or assessed against?',
    why: 'Controls already evidenced for ISO 27001, SOC 2 or a GDPR programme are reused, not asked about again.',
    kind: 'multi',
    options: [
      { value: 'iso27001', label: 'ISO 27001' },
      { value: 'soc2', label: 'SOC 2' },
      { value: 'gdpr', label: 'GDPR programme', hint: 'for EU or UK clients' },
      { value: 'iso27701', label: 'ISO 27701' },
      { value: 'pci', label: 'PCI DSS' },
      { value: 'none', label: 'None yet' },
      DONT_KNOW,
    ],
    source: 'pack',
    populates: 'Controls to reuse',
  },
  {
    id: 'departments',
    text: 'Which departments should be in scope for this assessment?',
    why: 'Role is decided per processing activity, never per department — but departments tell the engine who it will need to interview next.',
    kind: 'multi',
    options: [
      { value: 'hr', label: 'Human Resources' },
      { value: 'fin', label: 'Finance' },
      { value: 'ops', label: 'Delivery / Operations' },
      { value: 'it', label: 'IT & Security' },
      { value: 'admin', label: 'Admin & Facilities' },
      { value: 'sales', label: 'Sales & Marketing' },
      { value: 'legal', label: 'Legal & Compliance' },
      { value: 'leadership', label: 'Leadership' },
      DONT_KNOW,
    ],
    source: 'pack',
    populates: 'Scope — departments',
  },
];

/** The offshore exemption's two conditions, and what follows from them. */
export const contractAbroad = (a: Answers) => has(a, 'offshore_contract', 'foreign') || has(a, 'offshore_contract', 'both');
export const peopleAbroad = (a: Answers) => has(a, 'offshore_principals', 'outside') || has(a, 'offshore_principals', 'both');
/** Both conditions hold for at least some client work — those activities are exemption candidates. */
export const exemptionCandidate = (a: Answers) => contractAbroad(a) && peopleAbroad(a);

/** The questions answered "Don't know" — open gaps for the walkthrough. */
export function unknowns(a: Answers, questions: Question[]): Question[] {
  return questions.filter((q) => has(a, q.id, 'unknown'));
}

/** A sample answer set — a 410-seat helpdesk with US and Indian clients — for the tour and for a quick demo. */
export const SAMPLE_ANSWERS: Answers = {
  what: 'We run a 24x7 technical helpdesk for two US software firms and one Indian telco. Agents take calls and chats, raise tickets, and sometimes screen-share into a customer’s machine.',
  entity: 'standalone',
  headcount: '410',
  states: ['tn'],
  systems: ['ats', 'hrms', 'payroll', 'biometric', 'cctv', 'insurance', 'ticketing', 'calls', 'workspace', 'monitoring'],
  role: 'mixed',
  offshore_contract: 'both',
  offshore_principals: 'both',
  children: ['dependants'],
  volume: ['volume_high', 'ids'],
  location: ['unknown'],
  processors: ['bgv', 'cloud', 'insurer'],
  breach: ['process_informal'],
  baselines: ['iso27001'],
  departments: ['hr', 'ops', 'it', 'legal'],
};

/* ------------------------------------------------------- section two engine */

type Conditional = { when: (a: Answers) => boolean; q: Question; skipReason: string };

const SECTION_2_POOL: Conditional[] = [
  {
    when: contractAbroad,
    skipReason: 'no client contract is with a person outside India',
    q: {
      id: 'offshore_evidence',
      text: 'Can you produce the MSA or SOW clause that names the contracting entity and the territory?',
      why: 'An exemption claimed without contract evidence on file is a finding, not a saving. The memo in the evidence pack cites this clause.',
      kind: 'single',
      options: [
        { value: 'yes', label: 'Yes, legal can pull it' },
        { value: 'partly', label: 'For some clients only' },
        { value: 'no', label: 'Not easily' },
      ],
      provision: 's.17(1)(d)',
      source: 'followup',
      because: 'some client contracts are with companies outside India',
      populates: 'Evidence — s.17(1)(d) memo',
    },
  },
  {
    when: (a) => has(a, 'systems', 'ats'),
    skipReason: 'no applicant tracking system was selected',
    q: {
      id: 'candidate_retention',
      text: 'How long do you keep a CV from someone you did not hire?',
      why: 'The indefinitely retained resume database is the most common high-severity finding in ITES. Once the purpose is served, s.8(7) requires erasure.',
      kind: 'single',
      options: [
        { value: 'never', label: 'We have never deleted any of them' },
        { value: 'unsure', label: 'Nobody has decided' },
        { value: '180', label: 'Around 180 days' },
        { value: '1y', label: 'About a year' },
      ],
      provision: 's.8(7)',
      source: 'pack',
      because: 'you said candidate data sits in an ATS',
      populates: 'Retention — PA Recruitment',
    },
  },
  {
    when: (a) => has(a, 'systems', 'ats') || has(a, 'processors', 'bgv') || has(a, 'systems', 'bgv_vendor'),
    skipReason: 'no recruitment activity and no verification vendor in scope',
    q: {
      id: 'bgv',
      text: 'Who runs background verification on an offered candidate, and is there a signed data processing agreement with them?',
      why: 'A BGV vendor is a Processor. s.8(2) requires a written contract before personal data reaches them, and candidate screening is one of the few places consent is genuinely the right basis.',
      kind: 'single',
      options: [
        { value: 'vendor_no_dpa', label: 'An external vendor, no DPA that I know of' },
        { value: 'vendor_dpa', label: 'An external vendor, DPA signed' },
        { value: 'inhouse', label: 'We do it in-house' },
        { value: 'none', label: 'We do not run BGV' },
      ],
      provision: 's.8(2)',
      source: 'pack',
      because: 'recruitment is in scope',
      populates: 'Processor register',
    },
  },
  {
    when: (a) => has(a, 'systems', 'biometric'),
    skipReason: 'no biometric attendance or access control was selected',
    q: {
      id: 'biometric_purpose',
      text: 'What is the biometric data used for, and does the template leave the device?',
      why: 'Attendance and premises access sit under the employment and safeguarding legitimate use. Anything beyond that — productivity scoring, for instance — needs its own basis.',
      kind: 'multi',
      options: [
        { value: 'attendance', label: 'Attendance and payroll input' },
        { value: 'access', label: 'Door and floor access' },
        { value: 'client_floor', label: 'Client-mandated secure floor access' },
        { value: 'exported', label: 'Templates sync to a vendor cloud' },
        DONT_KNOW,
      ],
      provision: 's.7(i)',
      source: 'pack',
      because: 'you selected biometric attendance',
      populates: 'Basis — PA Attendance',
    },
  },
  {
    when: (a) => has(a, 'systems', 'cctv'),
    skipReason: 'no CCTV or visitor register was selected',
    q: {
      id: 'cctv_retention',
      text: 'How long is CCTV footage kept, and is there a notice at the entrance saying so?',
      why: 'Surveillance runs on the safeguarding limb of s.7(i), but the footage still needs a stated retention period and visitors still need notice.',
      kind: 'single',
      options: [
        { value: '30', label: '30 days, overwritten automatically' },
        { value: '90', label: '90 days or more' },
        { value: 'client', label: 'Whatever the client contract demands' },
        { value: 'unsure', label: 'Until the disk fills up' },
      ],
      provision: 's.7(i) safeguarding',
      source: 'pack',
      because: 'you selected CCTV and visitor records',
      populates: 'Retention — PA Surveillance',
    },
  },
  {
    when: (a) => has(a, 'systems', 'insurance') || has(a, 'children', 'dependants'),
    skipReason: 'no benefits portal was selected and no dependants were mentioned',
    q: {
      id: 'dependants',
      text: 'Does the group policy cover dependants, and are any of them under eighteen?',
      why: 'Children’s data carries its own regime under s.9 — guardian consent, and no tracking or behavioural advertising directed at them.',
      kind: 'single',
      options: [
        { value: 'yes_minors', label: 'Yes, including children' },
        { value: 'yes_adults', label: 'Yes, adults only' },
        { value: 'no', label: 'Employee only' },
      ],
      provision: 's.9',
      source: 'pack',
      because: 'you selected a group mediclaim portal',
      populates: 'Activity — Dependant enrolment',
    },
  },
  {
    when: (a) => has(a, 'systems', 'marketing'),
    skipReason: 'no marketing or CRM system was selected',
    q: {
      id: 'alumni',
      text: 'Does anyone market to ex-employees or to people who only ever enquired on the website?',
      why: 'The employment legitimate use does not obviously survive the end of employment, so post-exit communication needs a basis of its own — usually consent.',
      kind: 'multi',
      options: [
        { value: 'alumni', label: 'Alumni mailers to ex-employees' },
        { value: 'enquiries', label: 'Website enquiry follow-ups' },
        { value: 'referral', label: 'Referral campaigns to past candidates' },
        { value: 'none', label: 'None of these' },
        DONT_KNOW,
      ],
      provision: 's.6 read with s.7(i)',
      source: 'proposed',
      because: 'your free-text answer and your CRM selection both point at post-exit contact',
      populates: 'Basis — PA Alumni communications',
    },
  },
  {
    when: (a) => has(a, 'systems', 'monitoring') || has(a, 'departments', 'it'),
    skipReason: 'no monitoring tooling and no IT function in scope',
    q: {
      id: 'monitoring_scope',
      text: 'What do the endpoint and DLP agents capture?',
      why: 'Monitoring to protect the employer from loss or liability is a legitimate use. Monitoring for performance management is a different purpose and needs to be recorded as one.',
      kind: 'multi',
      options: [
        { value: 'dlp', label: 'File movement and data loss prevention' },
        { value: 'web', label: 'Web and application usage' },
        { value: 'screenshots', label: 'Periodic screenshots or keystrokes' },
        { value: 'calls', label: 'Call and screen recording on client work' },
        DONT_KNOW,
      ],
      provision: 's.7(i) safeguarding',
      source: 'pack',
      because: 'you put IT & Security in scope',
      populates: 'Basis — PA IT monitoring',
    },
  },
  {
    when: (a) => has(a, 'systems', 'ticketing') || has(a, 'departments', 'ops'),
    skipReason: 'no delivery platform and no operations function in scope',
    q: {
      id: 'client_data',
      text: 'When an agent handles a ticket, whose personal data do they see?',
      why: 'This decides whether the company is a Fiduciary or a Processor for the delivery work — and it is decided per activity, not per client.',
      kind: 'multi',
      options: [
        { value: 'client_customers', label: 'The client’s own end customers' },
        { value: 'client_staff', label: 'The client’s staff' },
        { value: 'payment', label: 'Payment or financial identifiers' },
        { value: 'health', label: 'Health or insurance details' },
        DONT_KNOW,
      ],
      provision: 's.2(i), s.8',
      source: 'pack',
      because: 'delivery work is in scope',
      populates: 'Role — PA Client delivery',
    },
  },
  {
    when: (a) => has(a, 'systems', 'calls'),
    skipReason: 'no call recording or QA tooling was selected',
    q: {
      id: 'call_recordings',
      text: 'How long are call recordings kept, and who can listen to them?',
      why: 'For a support BPO, recordings are often the largest store of personal data. They need a stated retention period, access limited to those who need it, and — where the client mandates them — the client contract behind them.',
      kind: 'multi',
      options: [
        { value: 'client_policy', label: 'Kept as each client’s contract says' },
        { value: 'fixed', label: 'A fixed period, then deleted' },
        { value: 'forever', label: 'Kept indefinitely' },
        { value: 'qa_access', label: 'QA and team leads can listen' },
        { value: 'anyone', label: 'Anyone on the floor can listen' },
        DONT_KNOW,
      ],
      provision: 's.8(5), s.8(7)',
      source: 'pack',
      because: 'you selected call or voice recording tools',
      populates: 'Retention and access — PA Call recording',
    },
  },
  {
    when: (a) => has(a, 'systems', 'web'),
    skipReason: 'no website forms or analytics were selected',
    q: {
      id: 'cookies',
      text: 'Does the website set analytics or advertising cookies before a visitor agrees?',
      why: 'Non-essential cookies collect personal data on the visitor’s consent. Set before the visitor has chosen, there is no consent to rely on.',
      kind: 'single',
      options: [
        { value: 'before', label: 'Yes, as soon as the page loads' },
        { value: 'banner', label: 'Only after the visitor accepts' },
        { value: 'none', label: 'No analytics or ad cookies' },
        DONT_KNOW,
      ],
      provision: 's.6',
      source: 'pack',
      because: 'you selected website forms, cookies and analytics',
      populates: 'Basis — PA Website',
    },
  },
  {
    when: (a) => Number(text(a, 'headcount') || '0') >= 10,
    skipReason: 'below the headcount at which an Internal Committee is mandatory',
    q: {
      id: 'posh',
      text: 'Does the Internal Committee under the POSH Act keep its case records, and where?',
      why: 'POSH records carry a statutory retention that overrides an erasure request. This is the row that makes a part-refusal letter defensible later.',
      kind: 'single',
      options: [
        { value: 'hr_drive', label: 'In a shared HR drive folder' },
        { value: 'locked', label: 'Physical file, locked cabinet' },
        { value: 'none', label: 'No cases so far' },
      ],
      provision: 'POSH Act 2013, s.21',
      source: 'pack',
      because: 'your headcount makes an Internal Committee mandatory',
      populates: 'Retention — PA Grievance records',
    },
  },
  {
    when: (a) => list(a, 'states').length > 0,
    skipReason: 'no state of operation recorded yet',
    q: {
      id: 'labour_records',
      text: 'Who holds the Shops and Establishments register and the muster roll?',
      why: 'These are state-law retention grounds. They are the most common reason an ex-employee erasure request can only be partly honoured.',
      kind: 'single',
      options: [
        { value: 'inhouse', label: 'HR keeps them in-house' },
        { value: 'consultant', label: 'A labour-law consultant holds them' },
        { value: 'unsure', label: 'Not sure who holds them' },
      ],
      provision: 'State Shops & Establishments Acts',
      source: 'followup',
      because: 'of the states you selected',
      populates: 'Retention matrix input',
    },
  },
];

/** Rule-engine output. Deterministic, versioned, each hit citing a provision. */
export function fireRules(a: Answers): RuleHit[] {
  const hits: RuleHit[] = [];

  // Role, per process: who sets the purpose and the means of the client work.
  if (has(a, 'role', 'client')) {
    hits.push({
      rule: 'R-02',
      kind: 'note',
      title: 'Client delivery is processed on the clients’ instructions',
      detail:
        'Where the client sets purpose and means, the firm acts as its Data Processor for that work: obligations run through the client contract. The firm stays the Fiduciary for its own employees, candidates and vendors.',
      provision: 's.2(i), s.2(k)',
    });
  } else if (has(a, 'role', 'mixed')) {
    hits.push({
      rule: 'R-02',
      kind: 'note',
      title: 'Role differs by process — the delivery activity is split',
      detail:
        'Processes run on the client’s instructions are Processor-side; anything the firm decides for itself (analytics, reuse, its own QA programme) makes it the Fiduciary for that activity. The register records each separately.',
      provision: 's.2(i), s.2(k)',
    });
  }

  // The offshore exemption: both conditions, and what it leaves in force.
  if (exemptionCandidate(a)) {
    hits.push({
      rule: 'R-04',
      kind: 'exemption',
      title: 'Offshore delivery activities are candidates for the s.17(1)(d) exemption',
      detail:
        'Where the people are outside India and the contract is with a person outside India, Chapter II (except s.8(1) and s.8(5)), Chapter III and s.16 do not apply. Accountability (s.8(1)) and reasonable security safeguards (s.8(5)) still do.',
      provision: 's.17(1)(d)',
    });
  }
  if (contractAbroad(a) || peopleAbroad(a)) {
    hits.push({
      rule: 'R-03',
      kind: 'note',
      title: 'Your own people are never exempt',
      detail:
        'The exemption can only cover client delivery. Employee, candidate, dependant and vendor data stays in full scope whatever the client contracts say, so the HR and vendor questions stay open.',
      provision: 's.17(1)(d)',
    });
  }
  if ((has(a, 'offshore_contract', 'indian') || has(a, 'offshore_contract', 'both')) && peopleAbroad(a)) {
    hits.push({
      rule: 'R-05',
      kind: 'note',
      title: 'Contracts with an Indian entity break the exemption',
      detail:
        'Where the contracting party is an Indian company or a client’s Indian subsidiary, s.17(1)(d) does not apply even though the end customers are abroad. Those activities stay in full scope and are separated in the register.',
      provision: 's.17(1)(d)',
    });
  }
  if (has(a, 'offshore_principals', 'india') || has(a, 'offshore_principals', 'both')) {
    hits.push({
      rule: 'R-06',
      kind: 'note',
      title: 'End users in India cannot ride the exemption',
      detail:
        'Their data stays in full scope, even under a foreign contract. Split the delivery activity by where the people are — mixing them in one register row is how an exemption claim fails under scrutiny.',
      provision: 's.17(1)(d)',
    });
  }
  if (has(a, 'offshore_evidence', 'no') || has(a, 'offshore_evidence', 'partly')) {
    hits.push({
      rule: 'R-07',
      kind: 'finding',
      title: 'Exemption claimed without contract evidence on file',
      detail:
        'The applicability memo cannot be generated until the MSA or SOW clause naming the contracting entity and territory is attached per client.',
      provision: 's.17(1)(d)',
    });
  }
  if (has(a, 'states', 'overseas')) {
    hits.push({
      rule: 'R-01',
      kind: 'note',
      title: 'An office abroad — territorial scope to settle',
      detail:
        'The Act reaches processing in India, and processing outside India connected with offering goods or services to people in India. What the overseas office does decides whether its processing is in scope.',
      provision: 's.3',
    });
  }

  // Children, and persons with disabilities acting through a guardian.
  const minors = ['dependants', 'client_minors', 'interns'].filter((v) => has(a, 'children', v)).length;
  if (minors || has(a, 'dependants', 'yes_minors')) {
    hits.push({
      rule: 'R-09',
      kind: 'finding',
      title: 'Children’s data processed without a recorded guardian consent',
      detail:
        'Data about under-18s needs verifiable guardian consent and carries a prohibition on tracking, behavioural monitoring and targeted advertising.',
      provision: 's.9',
    });
  }
  if (has(a, 'children', 'pwd')) {
    hits.push({
      rule: 'R-10',
      kind: 'note',
      title: 'Persons with disabilities acting through a guardian',
      detail: 'Consent comes from the lawful guardian, and the guardian’s standing is recorded with it.',
      provision: 's.9(1)',
    });
  }

  // Significant Data Fiduciary risk: volume and sensitivity of end-user data, not headcount.
  const sensitive = ['financial', 'health', 'ids'].filter((v) => has(a, 'volume', v)).length;
  if (has(a, 'volume', 'volume_high') || sensitive >= 2) {
    hits.push({
      rule: 'R-11',
      kind: 'note',
      title: 'Significant Data Fiduciary risk — watch for notification',
      detail:
        'The volume and sensitivity of the client end-user data are what the Government weighs when notifying a Significant Data Fiduciary: a Data Protection Officer in India, independent audits and periodic impact assessments. Nothing is notified yet; the register records the basis for the call.',
      provision: 's.10',
    });
  }

  // Where data goes, and who handles it.
  if (['us', 'eu', 'sg', 'offshore_sub'].some((v) => has(a, 'location', v))) {
    hits.push({
      rule: 'R-16',
      kind: 'note',
      title: 'Cross-border transfers to record',
      detail:
        'Each destination and offshore sub-processor goes on the register. The s.16 restricted-country list has not been notified, so transfers are recorded now and assessed once it is.',
      provision: 's.16',
    });
  }
  const processors = list(a, 'processors').filter((v) => v !== 'none' && v !== 'unknown');
  if (processors.length) {
    hits.push({
      rule: 'R-13',
      kind: 'note',
      title: `${processors.length} kind${processors.length === 1 ? '' : 's'} of processor go on the processor register`,
      detail: 'Each needs a valid contract before personal data reaches it. The DPA status of each is asked next and checked on the walkthrough.',
      provision: 's.8(2)',
    });
  }

  // Breach readiness and the controls already in place.
  if (has(a, 'breach', 'process_informal') || has(a, 'breach', 'none')) {
    hits.push({
      rule: 'R-26',
      kind: 'finding',
      title: 'No written breach response procedure',
      detail:
        'A breach must be intimated to the Board within 72 hours of becoming aware, and to affected people without delay. Without a written procedure, nobody knows who starts the clock.',
      provision: 'Rule 7 read with s.8(6)',
    });
  }
  if (has(a, 'breach', 'incident_yes')) {
    hits.push({
      rule: 'R-25',
      kind: 'note',
      title: 'Past incidents go on the breach register',
      detail: 'Each is recorded with when it became known, what was affected and what was done — the register is itself evidence that a mechanism exists.',
      provision: 'Rule 7',
    });
  }
  const frameworks = ['iso27001', 'soc2', 'gdpr', 'iso27701', 'pci'].filter((v) => has(a, 'baselines', v));
  if (frameworks.length) {
    const names: Record<string, string> = { iso27001: 'ISO 27001', soc2: 'SOC 2', gdpr: 'GDPR', iso27701: 'ISO 27701', pci: 'PCI DSS' };
    hits.push({
      rule: 'R-30',
      kind: 'note',
      title: `Controls reused from ${frameworks.map((f) => names[f]).join(', ')}`,
      detail: 'Security, access and incident controls already evidenced there are mapped to s.8(5) and not asked about again.',
      provision: 's.8(5)',
    });
  }

  if (has(a, 'candidate_retention', 'never') || has(a, 'candidate_retention', 'unsure')) {
    hits.push({
      rule: 'R-08',
      kind: 'finding',
      title: 'Talent pool has no erasure trigger',
      detail:
        'CVs retained after the purpose is served, with no stated period and no purge ever run. Expect this to be the largest single volume of personal data in the organisation.',
      provision: 's.8(7)',
    });
  }
  if (has(a, 'bgv', 'vendor_no_dpa')) {
    hits.push({
      rule: 'R-12',
      kind: 'finding',
      title: 'Background verification vendor engaged without a data processing agreement',
      detail:
        'Identity, education, employment and criminal-record data reaches a Processor with no written contract in place.',
      provision: 's.8(2)',
    });
  }
  if (has(a, 'alumni', 'alumni') || has(a, 'alumni', 'referral')) {
    hits.push({
      rule: 'R-24',
      kind: 'finding',
      title: 'Post-exit communication has no determined basis',
      detail:
        'Commentary is divided on whether the employment legitimate use survives the end of employment, so alumni and past-candidate campaigns need consent or a statutory ground recorded against them.',
      provision: 's.6 read with s.7(i)',
    });
  }
  if (has(a, 'monitoring_scope', 'screenshots')) {
    hits.push({
      rule: 'R-18',
      kind: 'finding',
      title: 'Monitoring extends beyond the safeguarding purpose',
      detail:
        'Periodic screenshots and keystroke capture go past protecting the employer from loss or liability. Record the purpose separately and tell employees it happens.',
      provision: 's.7(i) safeguarding',
    });
  }
  if (has(a, 'biometric_purpose', 'exported')) {
    hits.push({
      rule: 'R-21',
      kind: 'finding',
      title: 'Biometric templates leave the device for a vendor cloud',
      detail:
        'The device vendor becomes a Processor and needs a DPA, and the template store needs its own retention and deletion trigger.',
      provision: 's.8(2)',
    });
  }
  if (has(a, 'cctv_retention', 'unsure')) {
    hits.push({
      rule: 'R-22',
      kind: 'finding',
      title: 'Surveillance footage has no stated retention period',
      detail: 'Footage kept until storage is reclaimed is retention by accident, which no notice can describe accurately.',
      provision: 's.7(i) safeguarding',
    });
  }
  if (has(a, 'client_data', 'client_customers')) {
    hits.push({
      rule: 'R-14',
      kind: 'note',
      title: 'Delivery work is Processor-side, not Fiduciary-side',
      detail:
        'Purpose and means are set by the client, so the obligations here run through the client contract. The register still records it, and the security safeguards still apply.',
      provision: 's.8',
    });
  }
  if (has(a, 'labour_records', 'unsure')) {
    hits.push({
      rule: 'R-31',
      kind: 'finding',
      title: 'Statutory labour records are unlocated',
      detail:
        'Until the holder of the Shops and Establishments register is identified, an ex-employee erasure request cannot be answered without guessing.',
      provision: 'State Shops & Establishments Acts',
    });
  }

  // Every "Don't know" stays open: one gap per question, never read as a No.
  for (const q of [...SECTION_1, ...SECTION_2_POOL.map((c) => c.q)].filter((x) => has(a, x.id, 'unknown'))) {
    hits.push({
      rule: `GAP-${q.id}`,
      kind: 'gap',
      title: `Not known yet — ${q.populates ?? q.text}`,
      detail: 'Recorded as an open gap and put on the walkthrough agenda, not treated as a No. The branches it would open stay open until it is answered.',
      provision: q.provision ?? 'Walkthrough',
    });
  }

  return hits;
}

/** Register rows the model proposes from section 1 alone. */
export function proposeActivities(a: Answers): DerivedRow[] {
  const rows: DerivedRow[] = [];
  const push = (id: string, name: string, principals: string, note: string, source: 'pack' | 'proposed' = 'pack') =>
    rows.push({ id, name, principals, note, source });

  if (has(a, 'systems', 'ats')) {
    push('PA-01', 'Recruitment & applicant tracking', 'Candidate', 'Consent is the right basis here, not s.7(i)');
    push('PA-02', 'Pre-employment background verification', 'Candidate', 'Vendor is a Processor — needs a DPA');
  }
  if (has(a, 'systems', 'hrms')) {
    push('PA-03', 'Employee records & lifecycle', 'Employee', 'Legitimate use under s.7(i)');
  }
  if (has(a, 'systems', 'payroll')) {
    push('PA-04', 'Payroll processing', 'Employee', 'Legitimate use under s.7(i)');
    push('PA-05', 'PF, ESIC, PT and TDS filings', 'Employee', 'Legal obligation — statutory retention applies');
  }
  if (has(a, 'systems', 'biometric')) {
    push('PA-06', 'Attendance & premises access', 'Employee, visitor', 'Safeguarding limb of s.7(i)');
  }
  if (has(a, 'systems', 'cctv')) {
    push('PA-07', 'CCTV & visitor register', 'Employee, visitor', 'Needs a stated retention period');
  }
  if (has(a, 'systems', 'insurance')) {
    push('PA-08', 'Group mediclaim & dependant enrolment', 'Employee, dependant', 'Dependant data may bring s.9 into play');
  }
  if (has(a, 'systems', 'marketing')) {
    push('PA-09', 'Marketing & website enquiries', 'Prospect, ex-employee', 'Consent territory — basis to be determined');
  }
  if (has(a, 'systems', 'monitoring')) {
    push('PA-10', 'IT monitoring & data loss prevention', 'Employee', 'Safeguarding limb of s.7(i)');
  }
  if (has(a, 'systems', 'ticketing')) {
    push('PA-11', 'Client delivery — ticket handling', 'Client end-user', 'Role decided by who sets purpose and means');
  }
  if (exemptionCandidate(a)) {
    push('PA-12', 'Offshore delivery — foreign clients, end users abroad', 'Client end-user (outside India)', 'Candidate for the s.17(1)(d) exemption; s.8(1) and s.8(5) still apply', 'proposed');
  }
  if (has(a, 'offshore_contract', 'indian') || has(a, 'offshore_contract', 'both') || has(a, 'offshore_principals', 'india') || has(a, 'offshore_principals', 'both')) {
    push('PA-14', 'Client delivery — Indian clients or end users in India', 'Client end-user (India)', 'Full scope: no exemption for these', 'proposed');
  }
  if (has(a, 'systems', 'calls')) {
    push('PA-15', 'Call recording & quality assurance', 'Client end-user, employee', 'Retention and access to be stated');
  }
  if (has(a, 'systems', 'workspace')) {
    push('PA-16', 'Email, drives & collaboration', 'Employee, everyone emailed', 'Security safeguards (s.8(5)) — sharing and access');
  }
  if (has(a, 'systems', 'web')) {
    push('PA-17', 'Website forms, cookies & analytics', 'Visitor, prospect', 'Consent for non-essential cookies');
  }
  if (has(a, 'systems', 'chat')) {
    push('PA-18', 'Chat & WhatsApp with candidates or customers', 'Candidate, client end-user', 'Where it is kept and for how long');
  }
  if (has(a, 'departments', 'fin')) {
    push('PA-13', 'Vendor & contractor management', 'Vendor contact', 'Fiduciary regardless of department', 'proposed');
  }
  return rows;
}

/** Section 2 answers for the sample helpdesk — enough to open section 3's follow-ups. */
export const SAMPLE_SECTION2: Answers = {
  offshore_evidence: 'partly',
  candidate_retention: 'never',
  bgv: 'vendor_no_dpa',
  biometric_purpose: ['attendance', 'access'],
  cctv_retention: '30',
  dependants: 'yes_minors',
  monitoring_scope: ['dlp', 'calls'],
  client_data: ['client_customers'],
  call_recordings: ['client_policy', 'qa_access'],
  posh: 'locked',
  labour_records: 'unsure',
};

/** Section 3 answers for the sample helpdesk — whichever follow-ups section 2 opened. */
export const SAMPLE_SECTION3: Answers = {
  s3_ats_volume: 'export',
  s3_bgv_name: 'AuthBridge — PAN, Aadhaar, education certificates and past employers',
  s3_alumni_source: 'exit',
  s3_guardian: 'email',
  s3_msa: 'Head of Legal — the MSAs sit in a restricted SharePoint folder',
  s3_labour_owner: 'The Admin manager, through our labour-law consultant in Chennai',
  s3_clean: 'Nothing else that we know of',
};

/** What the ITES domain pack knows about each proposed row: department, purpose, its usual basis and where it runs. */
const PACK: Record<string, { department: string; purpose: string; basis: Basis; systems: string[]; items: number }> = {
  'PA-01': { department: 'Human Resources', purpose: 'Evaluate applicants against open roles', basis: 'Consent', systems: ['Applicant tracking system'], items: 12 },
  'PA-02': { department: 'Human Resources', purpose: 'Verify identity, education and employment before joining', basis: 'Consent', systems: ['Verification vendor portal'], items: 10 },
  'PA-03': { department: 'Human Resources', purpose: 'Keep the personnel file through employment', basis: 's.7(i) employment', systems: ['HRMS'], items: 20 },
  'PA-04': { department: 'Finance', purpose: 'Compute and pay salaries, reimbursements and deductions', basis: 's.7(i) employment', systems: ['Payroll'], items: 16 },
  'PA-05': { department: 'Finance', purpose: 'Discharge PF, ESIC, professional tax and TDS obligations', basis: 'Legal obligation', systems: ['EPFO and ESIC portals', 'TRACES'], items: 11 },
  'PA-06': { department: 'Administration', purpose: 'Record attendance and control access to the floor', basis: 's.7(i) employment', systems: ['Biometric terminals'], items: 6 },
  'PA-07': { department: 'Administration', purpose: 'Secure the premises and record visitors', basis: 's.7(i) safeguarding', systems: ['CCTV', 'Visitor register'], items: 5 },
  'PA-08': { department: 'Human Resources', purpose: 'Enrol employees and their dependants in the group policy', basis: 'Consent', systems: ['Insurer portal'], items: 12 },
  'PA-09': { department: 'Marketing', purpose: 'Answer enquiries and stay in touch with past contacts', basis: 'Not determined', systems: ['CRM'], items: 5 },
  'PA-10': { department: 'Information Technology', purpose: 'Detect loss of client data from managed endpoints', basis: 's.7(i) safeguarding', systems: ['Endpoint and DLP agents'], items: 8 },
  'PA-11': { department: 'Operations', purpose: 'Resolve client end users’ support tickets', basis: 'Not determined', systems: ['Helpdesk platform'], items: 9 },
  'PA-12': { department: 'Operations', purpose: 'Support foreign clients’ end users outside India', basis: 's.17(1)(d) exempt', systems: ['Client environments'], items: 9 },
  'PA-13': { department: 'Finance', purpose: 'Onboard, contract with and pay vendors', basis: 'Legal obligation', systems: ['Accounting system'], items: 10 },
  'PA-14': { department: 'Operations', purpose: 'Support Indian clients and end users in India', basis: 'Not determined', systems: ['Helpdesk platform'], items: 9 },
  'PA-15': { department: 'Operations', purpose: 'Record calls for quality and client audit', basis: 'Not determined', systems: ['Call recording and QA'], items: 4 },
  'PA-16': { department: 'Information Technology', purpose: 'Run email, drives and shared folders', basis: 's.7(i) employment', systems: ['Microsoft 365 / Google Workspace'], items: 6 },
  'PA-17': { department: 'Marketing', purpose: 'Take enquiries and measure use of the website', basis: 'Consent', systems: ['Website'], items: 5 },
  'PA-18': { department: 'Operations', purpose: 'Talk to candidates and customers by chat', basis: 'Not determined', systems: ['Chat and WhatsApp'], items: 4 },
};

/**
 * The draft register the interview produces: each proposed row with the pack's
 * department, purpose, usual basis and systems — all AI-suggested until a
 * consultant reviews them. Role follows the rule engine (R-02, R-04); retention
 * is never guessed, so every row starts "Not stated".
 */
export function draftRegister(a: Answers): Activity[] {
  const processorSide = has(a, 'role', 'client');
  return proposeActivities(a).map((r) => {
    const p = PACK[r.id];
    const role: Role = r.id === 'PA-12' ? 'Exempt' : (r.id === 'PA-11' || r.id === 'PA-14') && processorSide ? 'Processor' : 'Fiduciary';
    return {
      id: r.id, name: r.name, department: p?.department ?? 'To confirm', purpose: p?.purpose ?? r.note,
      principals: r.principals, items: p?.items ?? 0, systems: p?.systems ?? [], role,
      basis: p?.basis ?? 'Not determined', retention: 'Not stated',
      processors: r.id === 'PA-02' && has(a, 'processors', 'bgv') ? ['Verification agency (to be named)'] : r.id === 'PA-08' && has(a, 'processors', 'insurer') ? ['Insurer (to be named)'] : [],
      crossBorder: r.id === 'PA-12' ? 'Data stays with the clients abroad (to confirm)' : null,
      provenance: 'ai_suggested',
    };
  });
}

/* ------------------------------------------------------------ the sections */

export function buildSection2(a: Answers): Section {
  const asked = SECTION_2_POOL.filter((c) => c.when(a)).map((c) => c.q);
  const skipped = SECTION_2_POOL.filter((c) => !c.when(a)).map((c) => ({
    text: c.q.text,
    reason: c.skipReason,
  }));

  const systems = list(a, 'systems').length;
  const states = list(a, 'states')
    .map((s) => ({ tn: 'Tamil Nadu', ka: 'Karnataka', mh: 'Maharashtra', tg: 'Telangana', dl: 'Delhi NCR', other: 'other states' }[s] ?? s))
    .join(', ');
  const free = text(a, 'what').trim();
  const proposed = proposeActivities(a);

  const trace = [
    `Reading the free-text answer (${free.split(/\s+/).filter(Boolean).length} words) and normalising it into activity candidates.`,
    `Matching ${systems} selected system${systems === 1 ? '' : 's'} against the ITES domain pack — ${proposed.filter((r) => r.source === 'pack').length} canonical activities matched.`,
    (() => {
      const n = proposed.filter((r) => r.source === 'proposed').length;
      if (n === 0) return 'No activities outside the domain pack were detected in your description.';
      return n === 1
        ? 'Proposing 1 activity that is not in the pack, read out of your own description.'
        : `Proposing ${n} activities that are not in the pack, read out of your own description.`;
    })(),
    states ? `Loading state-law retention grounds for ${states}.` : 'No state selected — labour-record retention questions held back.',
    exemptionCandidate(a)
      ? 'Both exemption conditions hold for some client work — opening the s.17(1)(d) branch for those activities only. HR, recruitment and vendor branches stay open: your own people are never exempt.'
      : contractAbroad(a) || peopleAbroad(a)
        ? 'Only one of the two s.17(1)(d) conditions holds — no exemption; delivery stays in full scope.'
        : 'No foreign contracts with end users abroad — the s.17(1)(d) branch stays closed.',
    (() => {
      const n = unknowns(a, SECTION_1).length;
      return n ? `${n} answer${n === 1 ? '' : 's'} recorded as “Don’t know” — kept open as gaps, not read as No.` : 'Every seed question answered — no gaps carried forward.';
    })(),
    `Selected ${asked.length} follow-up questions and skipped ${skipped.length} that your answers made irrelevant.`,
  ];

  return { n: 2, name: 'Processing detail', questions: asked, skipped, trace };
}

export function buildSection3(a: Answers): Section {
  const qs: Question[] = [];

  if (has(a, 'candidate_retention', 'never') || has(a, 'candidate_retention', 'unsure')) {
    qs.push({
      id: 's3_ats_volume',
      text: 'Roughly how many CVs are sitting in the system, and how old is the oldest?',
      why: 'You don’t need to send anything. Read the count off the screen now, or show it on the next walkthrough — the age of the oldest records is usually the single biggest finding in the report.',
      kind: 'single',
      options: [
        { value: 'export', label: 'We can show it on the next walkthrough' },
        { value: 'admin', label: 'Only the vendor admin can' },
        { value: 'unknown', label: 'No idea how many there are' },
      ],
      source: 'followup',
      because: 'you said the talent pool has never been purged',
      populates: 'Walkthrough agenda — ATS',
    });
  }
  if (has(a, 'bgv', 'vendor_no_dpa')) {
    qs.push({
      id: 's3_bgv_name',
      text: 'Which vendor is it, and what do you send them?',
      why: 'The processor register needs the vendor named and the data categories listed before a DPA can be drafted against it.',
      kind: 'text',
      placeholder: 'e.g. AuthBridge — PAN, Aadhaar, education certificates, past employer details',
      provision: 's.8(2)',
      source: 'followup',
      because: 'you said there is no DPA with the BGV vendor',
      populates: 'Processor register',
    });
  }
  if (has(a, 'alumni', 'alumni') || has(a, 'alumni', 'referral')) {
    qs.push({
      id: 's3_alumni_source',
      text: 'Where does the alumni mailing list come from?',
      why: 'If it is drawn from exit records, the basis question attaches to the exit activity rather than to the mailing itself.',
      kind: 'single',
      options: [
        { value: 'exit', label: 'Exported from exit records' },
        { value: 'optin', label: 'People opted in before leaving' },
        { value: 'personal', label: 'Someone’s personal contact list' },
      ],
      source: 'followup',
      because: 'you said ex-employees get marketing mail',
      populates: 'Basis — PA Alumni communications',
    });
  }
  if (has(a, 'dependants', 'yes_minors')) {
    qs.push({
      id: 's3_guardian',
      text: 'Is anything recorded to show the parent or guardian agreed to the child’s enrolment?',
      why: 'An attestation at enrolment is enough to evidence guardian consent. Verifiable parental verification is explicitly out of scope for the first release.',
      kind: 'single',
      options: [
        { value: 'form', label: 'A signed enrolment form' },
        { value: 'email', label: 'An email from the employee only' },
        { value: 'nothing', label: 'Nothing specific' },
      ],
      provision: 's.9',
      source: 'followup',
      because: 'you said dependants include children',
      populates: 'Evidence — guardian attestation',
    });
  }
  if (has(a, 'offshore_evidence', 'no') || has(a, 'offshore_evidence', 'partly')) {
    qs.push({
      id: 's3_msa',
      text: 'Who in the business can get the signed MSAs out of the contract folder?',
      why: 'The exemption memo is blocked until the clause is attached, so this becomes a remediation task with an owner rather than an open question.',
      kind: 'text',
      placeholder: 'e.g. Head of Legal — contracts sit in SharePoint, restricted folder',
      source: 'followup',
      because: 'the contract evidence is not readily available',
      populates: 'Remediation task owner',
    });
  }
  if (has(a, 'labour_records', 'unsure')) {
    qs.push({
      id: 's3_labour_owner',
      text: 'Who would know where the muster roll and the Shops and Establishments register are kept?',
      why: 'Finding the holder is a five-minute task that unblocks the entire retention matrix for ex-employee requests.',
      kind: 'text',
      placeholder: 'e.g. the labour-law consultant in Chennai, through the Admin manager',
      source: 'followup',
      because: 'nobody could place the statutory labour records',
      populates: 'Retention matrix input',
    });
  }

  if (qs.length === 0) {
    qs.push({
      id: 's3_clean',
      text: 'Nothing in your answers raised a follow-up. Is there anything you know of that we have not asked about?',
      why: 'The engine only knows what the pack and your answers contain. A free-text escape hatch is how a genuinely unusual activity gets into the register.',
      kind: 'text',
      placeholder: 'e.g. we run a weekend coaching programme for a local college and hold student records',
      source: 'followup',
      populates: 'Activity candidates',
    });
  }

  const trace = [
    'Re-reading section 2 against the rule set (v1.4) before choosing what to ask next.',
    `${fireRules(a).length} rule${fireRules(a).length === 1 ? '' : 's'} fired on your answers — each one cites a provision and becomes a report line.`,
    `Generating ${qs.length} targeted follow-up${qs.length === 1 ? '' : 's'}; the remaining pack questions are already answered or do not apply.`,
    'Nothing here concludes anything legal — the questions fill fields, the rule engine draws the conclusions.',
  ];

  return { n: 3, name: 'Targeted follow-ups', questions: qs, skipped: [], trace };
}

/** Illustrative model-call accounting, shown to make the cost story concrete. */
export const CALL_META = {
  model: 'claude-opus-5-5',
  effort: 'high',
  cachedPrefix: '18.2k tokens — Act ss.5–9, 11–14, 16–17; Rules 3–7; ITES pack',
};
