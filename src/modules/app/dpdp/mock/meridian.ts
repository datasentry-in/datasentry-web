/**
 * Meridian Support Solutions — in discovery, phase 1 of 3. The interview has
 * not started, so there is no register: no activities, findings, flows or
 * evidence yet. What does exist from day one is the request desk — Meridian
 * publishes only an email address, so requests arrive by email, forwarded into
 * the platform — and two of them are already past their response window.
 */
import type { ClientData } from '../types';

const EVIDENCE_NAMES = [
  'Record of Processing Activities', 'Role determination memo', 'Data flow map', 'Gap report with remediation plan',
  'Employee privacy notice', 'Candidate privacy notice', 'Retention & erasure policy', 'Data principal request SOP',
  'Breach response SOP', 'Processor / DPA register', 'Consent ledger extract', 'Grievance & DPO designation note',
  's.17(1)(d) applicability memo', 'Internal audit report',
];

export const MERIDIAN: ClientData = {
  registerBuilt: false,
  owners: {
    'HR Head': 'Lakshmi Narayanan',
    'IT Manager': 'Senthil Kumar',
    'Legal & Compliance': 'Aarthi Raman',
    'Talent Acquisition Lead': 'Priya Venkatesh',
    'HR Operations Executive': 'Revathi Krishnan',
    'Payroll & Benefits Lead': 'Ganesh Iyer',
    'Admin Manager': 'Murali Dharan',
    'Operations Head': 'Vijay Anand',
  },
  people: [
    { name: 'Lakshmi Narayanan', role: 'HR Head' },
    { name: 'Senthil Kumar', role: 'IT Manager' },
    { name: 'Aarthi Raman', role: 'Legal & Compliance' },
    { name: 'Priya Venkatesh', role: 'Talent Acquisition Lead' },
    { name: 'Revathi Krishnan', role: 'HR Operations Executive' },
    { name: 'Ganesh Iyer', role: 'Payroll & Benefits Lead' },
    { name: 'Murali Dharan', role: 'Admin Manager' },
    { name: 'Vijay Anand', role: 'Operations Head' },
  ],

  activities: [],
  gaps: [],
  dsrs: [
    { id: 'DSR-2026-0014', type: 'Access', principal: 'Karthik Subramanian', relationship: 'Ex-employee — exited 30 Jun 2026', received: '02 Sep 2026', channel: 'Email', status: 'In progress' },
    { id: 'DSR-2026-0015', type: 'Erasure', principal: 'Divya Ramesh', relationship: 'Candidate — applied May 2026', received: '08 Sep 2026', channel: 'Email', status: 'Awaiting client' },
    { id: 'DSR-2026-0016', type: 'Correction', principal: 'Prakash Velu', relationship: 'Current employee', received: '22 Sep 2026', channel: 'Email', status: 'In progress' },
    { id: 'DSR-2026-0017', type: 'Grievance', principal: 'Anonymous (customer of a client)', relationship: 'Client end-user', received: '01 Oct 2026', channel: 'Email', status: 'New' },
    { id: 'DSR-2026-0018', type: 'Access', principal: 'Meena Sundaram', relationship: 'Current employee', received: '09 Oct 2026', channel: 'Email', status: 'New' },
  ],
  incidents: [],
  tasks: [],
  evidence: EVIDENCE_NAMES.map((name) => ({ name, status: 'Not started' as const, detail: 'Generated from the register once discovery is done', ts: '—' })),
  questionnaire: null,
  parties: [],
  transfers: [],
  // Meridian publishes an email address only — no hosted privacy centre yet.
  privacyCentre: null,
  briefing: { held: '14 Oct 2026', with: ['HR Head', 'IT Manager', 'Legal & Compliance', 'Operations Head'] },
  walkthrough: null,
  walkthroughAgenda: [],
  // One joint walkthrough per process, HR first, with the people who run it. Each settles the
  // questionnaire's "Don't know" answers on its subject.
  walkthroughPlan: [
    {
      id: 'WT-M1', process: 'Recruitment & candidates', department: 'Human Resources', experts: ['Talent Acquisition Lead', 'HR Head'], date: '06 Jan 2027',
      look: [
        { what: 'SharePoint “Candidates” site — CVs and interview feedback', medium: 'screen' },
        { what: 'Naukri RMS — candidate records, and how old they are', medium: 'screen' },
        { what: 'The careers@ mailbox — CVs that arrive by email', medium: 'screen' },
        { what: 'Printed interview evaluation forms in the HR cabinet', medium: 'paper' },
      ],
      settles: ['systems', 'processors'],
    },
    {
      id: 'WT-M2', process: 'Onboarding & employee records', department: 'Human Resources', experts: ['HR Operations Executive'], date: '07 Jan 2027',
      look: [
        { what: 'greytHR employee master', medium: 'screen' },
        { what: 'Aadhaar and PAN copies on the shared drive — who can open them', medium: 'screen' },
        { what: 'Group mediclaim enrolment — dependants under 18', medium: 'screen' },
        { what: 'Personnel files in the HR room', medium: 'paper' },
      ],
      settles: ['entity', 'headcount', 'children', 'volume'],
    },
    {
      id: 'WT-M3', process: 'Payroll & statutory filings', department: 'Human Resources', experts: ['Payroll & Benefits Lead'], date: '08 Jan 2027',
      look: [
        { what: 'Payroll register and the monthly bank file', medium: 'screen' },
        { what: 'PF and ESIC uploads', medium: 'screen' },
        { what: 'Signed salary registers', medium: 'paper' },
      ],
      settles: ['states'],
    },
    {
      id: 'WT-M4', process: 'Attendance, CCTV & IT monitoring', department: 'Admin & IT', experts: ['IT Manager', 'Admin Manager'], date: null,
      look: [
        { what: 'Biometric terminals — where the templates are stored', medium: 'screen' },
        { what: 'CCTV recorder — how long footage is kept', medium: 'screen' },
        { what: 'Endpoint monitoring console', medium: 'screen' },
        { what: 'Visitor register at reception', medium: 'paper' },
      ],
      settles: ['location', 'breach', 'baselines'],
    },
    {
      id: 'WT-M5', process: 'Client delivery', department: 'Operations', experts: ['Operations Head'], date: null,
      look: [
        { what: 'Client ticketing platform — what agents can see and export', medium: 'screen' },
        { what: 'Call recordings and QA scoring', medium: 'screen' },
      ],
      settles: ['what', 'role', 'offshore_contract', 'offshore_principals', 'departments'],
    },
  ],
  internalAudit: null,
  checkIn: null,
  audit: [
    { at: '10 Oct 2026, 09:30', who: 'Rohan Mehta', ref: 'DSR-2026-0018', what: 'Request forwarded from privacy@meridiansupport.in and logged', change: { field: 'Status', from: '—', to: 'New' } },
    { at: '09 Oct 2026, 15:00', who: 'Dharita Gada', ref: 'Engagement', what: 'Intake call held with the HR Head and IT Manager — baseline score recorded', change: { field: 'Readiness score', from: '—', to: '19' } },
    { at: '07 Oct 2026, 11:20', who: 'Senthil Kumar', ref: 'Inbox', what: 'Forwarding set up from privacy@meridiansupport.in to the request inbox' },
    { at: '06 Oct 2026, 10:00', who: 'Dharita Gada', ref: 'Engagement', what: 'Engagement opened', change: { field: 'Phase', from: '—', to: 'Discovery — 1 of 3' } },
  ],
  comments: [],
  scoreHistory: [{ on: '09 Oct 2026', score: 19 }],
  boardIntimation: null,
  consent: null,
  basisBreakdown: [],
  processors: [],
  dsrFocus: null,
  crossBorder: [],
};
