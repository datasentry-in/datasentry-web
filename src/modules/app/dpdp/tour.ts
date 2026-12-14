import type { TourChapter } from '@/modules/app/ui/tour/Tour';
import { demoPath } from './routes';

/**
 * The guided tour: the pitch, end to end — how a firm goes from first
 * interview to a compliance file, one chapter per part of the programme, on
 * Northstar's data (and Meridian's, for discovery). Each card opens with what
 * it does for the client, then how; the narrator reads the card as written.
 * Steps with an `act` do the thing through the page's own handlers
 * (`useDemoAction`), so the tour leaves the demo exactly as a person would.
 * Targets are `data-tour` attributes on the pages.
 */
const ORG = 'northstar';
const CONSENT = demoPath(ORG, 'consent');
const SHEET = 'aside[role="dialog"]';

export const TOUR: TourChapter[] = [
  {
    id: 'briefing',
    icon: 'obligations',
    title: 'What the Act asks',
    summary: 'The pitch, before there is a client: who the Act applies to, what it asks, what it costs to miss, and the road to compliant.',
    steps: [
      {
        route: demoPath('obligations'),
        before: { action: 'briefing:step', arg: '1' },
        title: 'A lean DPDP programme, end to end',
        body: 'This tour follows how DataSentry takes an organisation from a first briefing on the Act to a compliance file it can put in front of the Data Protection Board. It starts before there is a client, with the briefing a prospect’s leadership sees.',
      },
      {
        target: '[data-tour="briefing-roles"]',
        title: 'Start with what the law asks',
        body: 'One screen at a time, and no client data. Two roles carry the Act’s duties: a Data Fiduciary decides why and how personal data is used, as every organisation does for its own people; a Data Processor works on someone else’s data, on their instructions.',
      },
      {
        target: '[data-tour="briefing-detail"]',
        before: { action: 'briefing:pick', arg: 'security' },
        title: 'Ten obligations, in plain words',
        body: 'Ten obligations in four groups. Each says what the Act asks, gives an example, and sets what is enough to be compliant beside what full compliance looks like.',
      },
      {
        target: '[data-tour="briefing-penalties"]',
        before: { action: 'briefing:step', arg: '3' },
        title: 'What it costs to miss',
        body: 'Up to ₹250 crore for failing to keep data safe, and up to ₹200 crore for not reporting a breach. The Board weighs how serious it was, how long it went on, and what was done to put it right.',
        spoken: 'Up to 250 crore rupees for failing to keep data safe, and up to 200 crore rupees for not reporting a breach. The Board weighs how serious it was, how long it went on, and what was done to put it right.',
      },
      {
        target: '[data-tour="briefing-ladder"]',
        before: { action: 'briefing:step', arg: '4' },
        title: 'The road to compliant',
        body: 'The Act has no percentages, so this is a guide: each rung shows what is in place and what is still exposed, and every rung below the minimum is red. Once a client signs, its overview is built on these same ten obligations.',
      },
      {
        target: '[data-tour="briefing-path"]',
        before: { action: 'briefing:step', arg: '5' },
        title: 'Then, the way there',
        body: 'The dates the Rules set, and the order the work runs in: a discovery questionnaire, joint walkthroughs with the people who run each process, a recurring internal audit, then the register and the compliance file.',
      },
    ],
  },
  {
    id: 'overview',
    icon: 'overview',
    title: 'Where a client stands',
    summary: 'The client’s overview: the one next step, the readiness score on the road to compliant, and where it stands on each of the ten obligations.',
    steps: [
      {
        route: demoPath(ORG),
        title: 'Where a client stands on the Act',
        body: 'Meet Northstar BPO: 240 people in Pune and Bengaluru, months from the DPDP deadline. Its overview answers one question — where it stands on the Act — and leaves the detail to each module.',
      },
      {
        target: '[data-tour="overview-next"]',
        title: 'One next step, named for the action',
        body: 'The overview opens on the single most urgent thing to do — here, a breach that must be reported to the Data Protection Board within 72 hours — not a dashboard to interpret.',
      },
      {
        target: '[data-tour="overview-standing"]',
        title: 'Readiness you can show',
        body: 'The readiness score at each review — Northstar has gone from 31 to 42 since August — and where that puts it on the road to compliant: past the first rung, working towards notices and contracts.',
      },
      {
        target: '[data-tour="overview-obligations"]',
        title: 'The same ten obligations, met or not',
        body: 'Then the ten obligations from the briefing, each with how far it has got: findings open, being fixed, the minimum met, or full, with nothing open at the internal audit either. Nothing is entered by hand: every finding counts against the obligation it cites.',
      },
    ],
  },
  {
    id: 'discovery',
    icon: 'discovery',
    title: 'Discovery, captured live',
    summary: 'A new client’s HR questionnaire, answered live: the register drafts itself, the rule engine concludes, and the draft goes to the register for review.',
    steps: [
      {
        route: demoPath('meridian', 'discovery'),
        target: '[data-tour="interview-s1"]',
        title: 'Plain questions, not a spreadsheet',
        body: 'Meridian, a 410-person helpdesk, has just started. The consultant runs the interview live with its HR head: fifteen plain questions on role, scope, the offshore exemption, children’s data, transfers, vendors and breach readiness.',
        before: { action: 'interview:type', arg: 'what' },
      },
      {
        target: '[data-tour="q-systems"]',
        title: 'Each answer opens or closes a branch',
        body: 'Every system ticked pulls its activities from the ITES domain pack; every one left out removes a whole branch of questions.',
        before: { action: 'interview:type', arg: 'systems' },
      },
      {
        target: '[data-tour="interview-draft"]',
        title: 'The register drafts itself as you go',
        body: 'Rows appear as the answers come in, from the domain pack and from Meridian’s own description — each marked AI-suggested until a consultant reviews it.',
        before: { action: 'interview:fill' },
      },
      {
        target: '[data-tour="q-role"]',
        title: 'Processor or Fiduciary, per process',
        body: 'For an ITES firm this is the central question: does the client decide why its customers’ data is processed, or does the firm? The answer is recorded per process, not per company.',
      },
      {
        target: '[data-tour="q-offshore_principals"]',
        title: 'The exemption needs both conditions',
        body: 'The offshore exemption applies only when the contract is with someone outside India and the people are outside India. Even then, accountability and security safeguards still apply, and the firm’s own staff are never exempt.',
      },
      {
        target: '[data-tour="q-location"]',
        before: { action: 'interview:route', arg: 'location:walkthrough' },
        title: 'Don’t know is an answer',
        body: 'Meridian doesn’t know where its helpdesk tool keeps data. That is recorded as a gap, never quietly treated as a No, and sent to the walkthrough with the IT manager, where it can be seen on screen.',
        act: { label: 'Generate the next section', action: 'interview:generate', settle: 4800 },
      },
      {
        target: '[data-tour="interview-rules"]',
        title: 'The rule engine draws the conclusions',
        body: 'The model chooses and phrases the questions; a versioned rule set decides what follows, each line citing its provision — the exemption, the gaps, and findings like a breach procedure that exists only informally.',
      },
      {
        target: '[data-tour="q-candidate_retention"]',
        title: 'The next section depends on the last',
        body: 'Section 2 was chosen from Meridian’s answers: the talent pool, background checks, call recordings, dependants. Meridian has never deleted a CV.',
        before: { action: 'interview:answer2' },
        act: { label: 'Generate section 3', action: 'interview:generate', settle: 3800 },
      },
      {
        target: '[data-tour="interview-s3"]',
        title: 'Follow-ups aimed at one answer',
        before: { action: 'interview:answer3' },
        body: 'Because no CV has ever been deleted, the engine asks how many there are and offers to look on the next walkthrough. Nothing is uploaded or exported.',
        act: { label: 'Close the interview', action: 'interview:close', settle: 900 },
      },
      {
        target: '[data-tour="interview-done"]',
        title: 'Into the register',
        body: 'The interview produced a draft register, an exemption candidate and its first findings. One click sends the draft to Meridian’s register for review.',
        act: { label: 'Send it to the register', action: 'interview:send', settle: 900 },
      },
      {
        route: demoPath('meridian', 'ropa'),
        target: '[data-tour="ropa-register"]',
        title: 'A draft, waiting for review',
        body: 'Meridian’s register now holds the drafted activities, each AI-suggested. The consultant reviews each row, the client confirms it, and the rule engine raises what’s missing — such as consent with no notice yet.',
      },
    ],
  },
  {
    id: 'register',
    icon: 'ropa',
    title: 'One register behind everything',
    summary: 'The Record of Processing Activities: what is processed, on what basis, for how long, and which vendors touch it.',
    steps: [
      {
        route: demoPath(ORG, 'ropa'),
        target: '[data-tour="ropa-facts"]',
        title: 'The register',
        body: 'Northstar’s Record of Processing Activities: 19 activities and 203 data items, each with its purpose, lawful basis, retention, systems and vendors. Every other module reads from it.',
      },
      {
        target: '[data-tour="ropa-basis"]',
        title: 'Most employee data needs no consent',
        body: 'Thirteen of the 19 activities run on the employment exemption or a legal obligation. Knowing that keeps the programme lean: no consent forms for payroll, attendance or statutory filings.',
      },
      {
        target: '[data-tour="ropa-processors"]',
        title: 'Every vendor needs a contract',
        body: 'Ten vendors handle Northstar’s data. Each needs a data processing agreement under s.8(2); two have none, and the gap report says so.',
      },
    ],
  },
  {
    id: 'flows',
    icon: 'flows',
    title: 'Where personal data goes',
    summary: 'The data flow map, generated from the register, with cross-border transfers and missing contracts flagged.',
    steps: [
      {
        route: demoPath(ORG, 'flows'),
        target: '[data-tour="flows-map"]',
        title: 'A map drawn from the register',
        body: 'Generated from the register, never hand-drawn: Northstar’s own systems, vendors in India, and recipients outside India, with every flow labelled by what it carries and why.',
      },
      {
        target: '[data-tour="flows-map"]',
        title: 'Red means a rule has fired',
        body: 'A dashed red flow goes to a vendor with no data processing agreement. Change the register — a contract, a hosting country — and the map redraws itself.',
        act: { label: 'Open AuthBridge', action: 'map:select', arg: 'authbridge', settle: 900 },
      },
      {
        target: SHEET,
        placement: 'left',
        title: 'Each vendor explains itself',
        body: 'AuthBridge receives candidates’ identity and criminal-record data under a purchase order only — finding G-02. The panel shows what it receives, why, and what would fix it.',
        act: { label: 'Close it', action: 'map:close', settle: 500 },
      },
    ],
  },
  {
    id: 'gaps',
    icon: 'gaps',
    title: 'Findings with owners',
    summary: 'The gap report as a worklist: every finding with a provision, an owner, a date and its evidence.',
    steps: [
      {
        route: demoPath(ORG, 'gaps'),
        target: '[data-tour="gaps-list"]',
        title: 'The gap report is a worklist',
        body: 'Fourteen findings, each with a severity, an owner, a due date and the provision it rests on — filtered, grouped and worked like a backlog.',
        act: { label: 'Open G-01', action: 'gaps:open', arg: 'G-01', settle: 900 },
      },
      {
        target: SHEET,
        placement: 'left',
        title: 'Evidence, not assertions',
        body: 'G-01: 4,812 candidate records kept long past the 180-day period. It was seen on a screen-share and says so — nothing is shown as verified when it was only declared.',
        act: { label: 'Close it', action: 'gaps:close', settle: 500 },
      },
    ],
  },
  {
    id: 'consent',
    icon: 'consent',
    title: 'Consent, end to end',
    summary: 'A candidate consents on the client’s page, it lands in a hash-chained ledger, they withdraw, and erasure work follows.',
    steps: [
      {
        route: CONSENT,
        target: '[data-tour="consent-facts"]',
        title: 'Consent, kept narrow',
        body: 'Most employee data needs no consent: payroll, attendance and the rest run on the employment exemption, s.7(i). Consent covers job candidates and a few optional programmes, and these figures are Northstar’s whole ledger.',
      },
      {
        target: '[data-tour="consent-notices"]',
        title: 'Notices, item by item',
        body: 'Each notice lists every data item with its purpose, and makes each consent a separate choice. A published version never changes, and every consent is pinned to the version it was given under.',
      },
      {
        route: demoPath('p', ORG, 'apply'),
        target: '[data-tour="public-language"]',
        title: 'The candidate’s page',
        body: 'This is the page Northstar’s careers site links to before the application form. DataSentry hosts it in Northstar’s colours, and the applicant reads it in English or an Indian language of their choice.',
        act: { label: 'Show it in Hindi', action: 'lang', arg: 'hi', settle: 700 },
      },
      {
        target: '[data-tour="notice-choices"]',
        title: 'One box per purpose',
        body: 'Screening is needed to apply. The talent pool, client staffing and background verification are each optional, and none is ticked in advance.',
        act: { label: 'Fill in a sample applicant', action: 'apply:fill', settle: 800 },
      },
      {
        target: '[data-tour="apply-submit"]',
        title: 'Consent, on the record',
        body: 'Giving consent writes a ledger record: who, which purposes, which notice version and language, when, and from which device.',
        act: { label: 'Give consent', action: 'apply:submit', settle: 1200 },
      },
      {
        target: '[data-tour="apply-receipt"]',
        title: 'A receipt they can use',
        body: 'The applicant gets a reference and a one-click way back out. Withdrawing has to be as easy as consenting, s.6(4).',
      },
      {
        route: CONSENT,
        target: '[data-tour="consent-ledger"]',
        title: 'Straight into the ledger',
        body: 'The new record is already at the top of Northstar’s ledger — it arrives live, even in a console open in another tab.',
        act: { label: 'Open the record', action: 'ledger:open', settle: 900 },
      },
      {
        target: '[data-tour="record-evidence"]',
        title: 'Evidence a regulator can check',
        body: 'Every record keeps the fingerprint of the exact notice text shown, and the hash of the record before it. Change or delete one and the chain breaks.',
        act: { label: 'Close it', action: 'ledger:close', settle: 500 },
      },
      {
        target: '[data-tour="consent-verify"]',
        title: 'Check the whole chain',
        body: 'One click recomputes every link, back to the sealed records before them. That is what makes the ledger evidence in a Board enquiry.',
        act: { label: 'Verify the chain', action: 'ledger:verify', settle: 1400 },
      },
      {
        route: `${demoPath('p', ORG, 'withdraw')}?who=aarav.kulkarni@example.com`,
        target: '[data-tour="withdraw-choices"]',
        title: 'Withdrawing is just as easy',
        body: 'Back on Northstar’s privacy centre, the applicant finds their consents by email or reference and unticks what they no longer agree to — here, the talent pool.',
        act: { label: 'Untick the talent pool', action: 'withdraw:pick', settle: 700 },
      },
      {
        target: '[data-tour="withdraw-submit"]',
        title: 'A new record, never an edit',
        body: 'The withdrawal is written as a new ledger record. The original consent stays as it was, so the history stays whole.',
        act: { label: 'Withdraw it', action: 'withdraw:submit', settle: 1200 },
      },
      {
        target: '[data-tour="withdraw-done"]',
        title: 'Withdrawal does something',
        body: 'Most tools stop at recording it. Here the person is told where their data will be erased, because the register says where talent-pool data lives.',
      },
      {
        route: CONSENT,
        target: '[data-tour="consent-work"]',
        title: 'Erasure, one task per system',
        body: 'The withdrawal raised an erasure task for each system, with an owner and a due date. The owner does it and attests it, and the next walkthrough checks it on screen.',
      },
    ],
  },
  {
    id: 'loophole',
    icon: 'gaps',
    title: 'Closing a loophole',
    summary: 'Calling an activity consent doesn’t make it lawful: the rule engine raises a finding until a published notice asks for it.',
    steps: [
      {
        route: demoPath(ORG, 'ropa'),
        target: '[data-tour="basis-PA-12"]',
        title: 'An activity with no lawful basis',
        body: 'Alumni mailing, PA-12, has no lawful basis on record — that is finding G-06. The quick fix would be to call it consent.',
        act: { label: 'Set PA-12 to Consent', action: 'ropa:basis', arg: 'PA-12:Consent', settle: 1200 },
      },
      {
        route: CONSENT,
        target: '[data-tour="consent-uncovered"]',
        title: 'The rule engine catches it',
        body: 'Consent only counts if a notice comes first. No published notice asks for alumni mail, so the rule engine raises a new high-severity finding instead of letting the change through.',
      },
      {
        route: `${demoPath(ORG, 'consent', 'notices', 'N-02')}?add=PA-12`,
        target: '[data-tour="notice-add-purpose"]',
        title: 'Fix it where it belongs',
        body: 'The notice editor drafts a separate choice for PA-12, with the data items the register says it sends to Mailchimp.',
        act: { label: 'Draft it into v3', action: 'notice:add', settle: 900 },
      },
      {
        target: '[data-tour="notice-preview"]',
        before: { action: 'notice:lang', arg: 'hi' },
        placement: 'left',
        title: 'Nothing slips through untranslated',
        body: 'In Hindi, the new lines show in English with a dotted underline until a native reader translates them, and the page counts what is left to do.',
      },
      {
        target: '[data-tour="notice-actions"]',
        title: 'Publish, and the finding clears',
        body: 'Publishing pins every new consent to v3. The rule engine re-reads the register: PA-12 now has a notice, so the new finding clears.',
        act: { label: 'Publish v3', action: 'notice:publish', settle: 1400 },
      },
      {
        route: demoPath(ORG, 'gaps'),
        target: '[data-row-id="G-06"]',
        title: 'One register behind every view',
        body: 'The gap report agrees: G-06’s rule no longer fires, and it closes once Northstar confirms. The register, the gap report and the data flow map all read the same data.',
      },
    ],
  },
  {
    id: 'rights',
    icon: 'dsr',
    title: 'Rights requests, on the clock',
    summary: 'The privacy centre, the request desk with its response windows, erasure with the law’s exceptions, and tasks per system.',
    steps: [
      {
        route: demoPath('p', ORG),
        target: '[data-tour="privacy-rights"]',
        title: 'One place to exercise rights',
        body: 'Northstar’s privacy centre, hosted in its colours: access, correction, erasure, withdrawal, grievance and nomination, each a click away. It doubles as the grievance route s.13 requires.',
      },
      {
        route: demoPath(ORG, 'dsr'),
        target: '[data-tour="dsr-list"]',
        title: 'Every request on a clock',
        body: 'Requests from the privacy centre or the forwarding inbox land here with their response window running, and late ones are flagged before they are late.',
      },
      {
        target: '[data-tour="dsr-focus"]',
        title: 'Erasure, with the law’s exceptions',
        body: 'An ex-employee asked for erasure. Provident fund, tax and POSH records must be kept by law, so the response erases what it can and cites the statute for what it keeps.',
      },
      {
        route: demoPath(ORG, 'tasks'),
        target: '[data-tour="tasks-board"]',
        title: 'One task per system',
        body: 'Each erasure becomes a task in every system that holds the data. Owners do the work in their own tools and attest it here; nothing is claimed as machine-verified.',
      },
    ],
  },
  {
    id: 'breach',
    icon: 'breach',
    title: 'A breach, inside 72 hours',
    summary: 'Staff report an incident, the 72-hour clock runs, and the Board intimation drafts itself for sign-off.',
    steps: [
      {
        route: demoPath('p', ORG, 'report'),
        target: '[data-tour="report-form"]',
        title: 'Anyone can raise the alarm',
        body: 'Staff report a suspected incident on a plain form, without having to decide whether it counts. The clock starts when Northstar becomes aware.',
      },
      {
        route: demoPath(ORG, 'breach'),
        target: '[data-tour="breach-open"]',
        title: 'Seventy-two hours, counting down',
        body: 'Rule 7 gives 72 hours to inform the Data Protection Board. The open incident shows exactly how long is left, and who has to act.',
      },
      {
        route: demoPath(ORG, 'breach', 'intimation'),
        target: '[data-tour="intimation-doc"]',
        title: 'The intimation drafts itself',
        body: 'Drafted from the incident record and the register, each section saying where it came from. The consultant reviews it, the CISO signs it off, and only then is it sent.',
      },
    ],
  },
  {
    id: 'audit',
    icon: 'audit',
    title: 'Internal audit, on repeat',
    summary: 'A recurring audit of how departments really handle personal data: each finding with a department head accountable and a date to close it by.',
    steps: [
      {
        route: demoPath(ORG, 'internal-audit'),
        target: '[data-tour="audit-list"]',
        title: 'Finding misuse, not just gaps',
        body: 'Every quarter the consultant checks how each department really handles personal data: CVs forwarded on WhatsApp, a payroll sheet sent to a personal inbox. Each finding sits under its department, with the head accountable for closing it.',
        act: { label: 'Open IA-05', action: 'audit:open', arg: 'IA-05', settle: 900 },
      },
      {
        target: SHEET,
        placement: 'left',
        title: 'Who, what, and by when',
        body: 'Each finding names the people involved, seen only by the department head and the DPO, says what closes it, and sets a date by severity: fifteen days for high. Past that date, it goes to Legal and Compliance.',
        act: { label: 'Close it', action: 'audit:close', settle: 500 },
      },
      {
        target: '[data-tour="audit-cycles"]',
        title: 'And it comes round again',
        body: 'The audit repeats every quarter, and each round checks that the last round’s fixes held. A head’s word closes a finding; only the next audit marks it verified.',
      },
    ],
  },
  {
    id: 'proof',
    icon: 'evidence',
    title: 'Proof, without integrations',
    summary: 'How every fact is sourced, kept current and assembled into one compliance file — and what the whole programme covers.',
    steps: [
      {
        route: demoPath(ORG, 'intake'),
        target: '[data-tour="intake-created"]',
        title: 'No connectors, no file uploads',
        body: 'Nothing is imported from Northstar’s systems. Every fact is declared in an interview, observed on a screen-share, or attested by its owner — and labelled which.',
      },
      {
        route: demoPath('meridian', 'walkthrough'),
        target: '[data-tour="walkthrough-plan"]',
        before: { action: 'walkthrough:open', arg: 'WT-M1' },
        title: 'Walkthroughs, one per process',
        body: 'What people can’t tell in an interview, they can show. The consultant sits with whoever runs each process, HR first, and looks at their systems and their paper: here, the SharePoint site where candidate CVs and interview feedback are kept.',
      },
      {
        route: demoPath(ORG, 'walkthrough'),
        target: '[data-tour="walkthrough-observed"]',
        title: 'Seen, not taken on trust',
        body: 'What was seen is recorded against what was declared, and each difference becomes a finding.',
      },
      {
        route: demoPath(ORG, 'check-in'),
        target: '[data-tour="checkin-form"]',
        title: 'Kept current every quarter',
        body: 'Six short questions each quarter catch new tools, new purposes and new vendors, so the register doesn’t go stale once the engagement ends.',
      },
      {
        route: demoPath(ORG, 'evidence'),
        target: '[data-tour="evidence-artefacts"]',
        title: 'One compliance file',
        body: 'The register, the role memo, the data map, notices, the consent ledger, the request log, the breach register, policies and the gap report — generated from Northstar’s own data.',
      },
      {
        target: '[data-tour="evidence-audit"]',
        title: 'Every change on the record',
        body: 'Every edit lands in an append-only, hash-chained audit trail, old value to new. That is the evidence that the programme is real, not just written down.',
      },
    ],
  },
  {
    id: 'firm',
    icon: 'inbox',
    title: 'How DataSentry runs it',
    summary: 'The consultant’s side, across clients: every engagement side by side, what changed, and their own work — then what the programme covers.',
    steps: [
      {
        route: demoPath(),
        target: '[data-tour="portfolio"]',
        title: 'Every client, side by side',
        body: 'DataSentry runs each client’s programme from one console: readiness, open requests and breach clocks for every engagement, the most urgent first.',
      },
      {
        route: demoPath('inbox'),
        target: '[data-tour="inbox"]',
        title: 'What changed while you were away',
        body: 'The inbox gathers what client owners changed and said across every client — attestations, comments, edits — so the consultant starts the day knowing what moved.',
      },
      {
        route: demoPath('assigned'),
        target: '[data-tour="assigned"]',
        title: 'Your own work, across clients',
        body: 'Assigned to me is the consultant’s side: requests to answer, intimations to draft, reviews and check-ins, each with its client and its date.',
      },
      {
        title: 'What this covers',
        body: 'Notice and consent, legitimate uses, vendor contracts, security safeguards, breach reporting, retention and erasure, children’s data, rights and grievances, cross-border transfers — the evidence to prove each, and an internal audit that keeps it true. For a 240-person firm, with no integrations and nothing for its staff to install.',
      },
    ],
  },
];
