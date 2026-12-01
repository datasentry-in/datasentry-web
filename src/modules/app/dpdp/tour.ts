import type { TourChapter } from '@/modules/app/ui/tour/Tour';
import { demoPath } from './routes';

/**
 * The guided tour's chapters, on Northstar's data. Each card opens with what
 * it does for the client, then how; the narrator reads the card as written.
 * Steps with an `act` do the thing through the page's own handlers
 * (`useDemoAction`), so the tour leaves the demo exactly as a person would.
 * Targets are `data-tour` attributes on the pages.
 */
const ORG = 'northstar';
const CONSENT = demoPath(ORG, 'consent');

export const TOUR: TourChapter[] = [
  {
    id: 'consent',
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
];
