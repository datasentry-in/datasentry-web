# CLAUDE.md

DataSentry's website (datasentry.in) and the DPDP Console mock, in one Next.js 16
App Router codebase. No backend, no database, no tests. Product scope lives in
`docs/dpdp-mvp-scope.md`.

## Commands

```bash
./scripts/dev.sh start               # staged start on :4000 (after firma.bz's scripts/dev.sh)
./scripts/dev.sh start --port=4100   # another port; --prod for a clean build + next start
./scripts/dev.sh stop --port=4100    # stop the app on that port and this folder's dev server
npm run dev          # dev server
npm run build        # production build — run before every commit
npx tsc --noEmit     # type-check
npx eslint <paths>   # lint the files you changed
```

`src/modules/web/components/CookieConsent.tsx` has two pre-existing lint errors,
so `npx eslint src` fails on files you did not touch. Lint changed paths instead.

## Tour narration — Claude regenerates it after every demo change

The guided tour's narration is recorded audio, not live speech. A card whose words have changed plays
**silently** (its clip no longer matches its text) until the narration is regenerated. The user does not run
this: Claude does, every time the demo changes, as part of that change.

- **When:** after any change that touches the tour — a card's `title`, `body` or `spoken` in
  `src/modules/app/dpdp/tour.ts`; steps added, removed or reordered; `speakable`, `NARRATION_VOICE`,
  `NARRATION_PAUSES` or `PRONOUNCE` in `src/modules/app/dpdp/tourNarration.ts`. And after any demo change that
  alters what a card describes (a figure, a name, a flow): rewrite the card first, then regenerate. When a page the
  tour visits changes, also check its steps still find their `data-tour` targets.
- **How:** from the repo root —

  ```bash
  ../../firma-one/firm-bz/frontend/scripts/tour-narration/.venv/bin/python scripts/tour-narration/generate.py
  ```

  It remakes only the clips whose text changed (`--force` remakes every one), removes clips no step uses, and
  rewrites `src/modules/app/dpdp/tourNarration.manifest.json`. It runs on firma.bz's Python setup on this Mac
  (Kokoro 0.9.4; espeak-ng and ffmpeg from Homebrew). If that is missing, create the local venv the script's
  docstring describes (`scripts/tour-narration/.venv`, gitignored) and run it with that Python instead.
- **Then:** commit the changed clips in `public/dpdp-tour/narration/` and the manifest with the demo change. The
  script ends with "N made, M unchanged, K removed"; "0 made" after a wording change means the change did not
  reach the card text.

## Structure: two modules, one codebase

```
src/app/                 routes only — keep page files thin
  layout.tsx             shared <html>: fonts, Google Analytics
  globals.css            Tailwind + marketing theme
  (web)/                 datasentry.in/*      route group, no URL segment; cookie banner
  app/                   datasentry.in/app/*  product layout: console.css, noindex
    dpdp-demo/           the clickable DPDP mock
      (console)/         consultant console — sign-in gate + DemoShell; inbox, assigned, obligations (the pre-sales
                         briefing), [org]/<module>
      (public)/p/[org]/  client-branded public pages: privacy centre, request, incident report, apply (candidate
                         consent), staff (employee consents), withdraw
src/modules/web/         marketing components
src/modules/app/ui/      console design system: ui.tsx, Brand.tsx, Icons.tsx, console.css; sessionStore (per-session
                         state, synced across tabs), demoActions (named page steps), tour/ (guided tour engine)
src/modules/app/dpdp/    the DPDP product
  components/            shell, sign-in, data map, countdowns, discovery interview, command palette
  types.ts               every domain type, incl. ClientData (the shape a live data layer returns)
  statute.ts             statutory dates and the data principal's rights — real, reused by a live app
  obligations.ts         the Act explained, for the pre-sales briefing and as the skeleton of every client's overview —
                         roles (s.2(i)/(k)), scope, ten obligations in four groups (each: what it asks, an example,
                         enough vs full, as a processor, the most it costs), the penalty Schedule and s.33(2) factors,
                         the illustrative ladder, the engagement path; `obligationOf` files a finding under one by its
                         first provision. Real content, not mock: a live app reuses it
  standing.ts            where a client stands on each obligation: its stage (not assessed / gaps open / being fixed /
                         minimum met / full), derived from the gap report (live, with register edits) and the internal
                         audit's open findings — never stored; the overview reads it
  internalAudit.ts       the recurring internal audit's logic: open / late (live from the clock), cycles, fieldwork dates
  discoveryOpen.ts       every "Don't know" in the questionnaire and where it was sent (a person or a walkthrough);
                         the interview writes it, the walkthroughs page reads it
  routeData.ts           loadClient(params) — resolves a route's client or 404s; orgParams for static params
  sla.ts                 responseWindow / lateRequests — the one live calculation of request deadlines
  score.ts               readiness score bands (colour, verdict)
  nav.ts                 modules and intake pages — the sidebar, ⌘K palette and shortcuts all read it
  attention.ts           what needs attention, derived from register/clocks/tasks — bell, palette
  workStatus.ts          finding/task/request statuses and severities → WorkRow glyphs (with hover labels)
  inbox.ts               the inbox: others' changes and comments across clients; unread state per viewer
  assigned.ts            the consultant's work across clients (requests, intimations, reviews, check-ins…)
  flowGraph.ts           the rule engine on the register + the data flow map: zones from hosting, basis from the
                         RoPA activity; rules on activities (no basis; consent with no published notice) and
                         flows (no DPA); `liveGaps` = the gap report with this session's edits evaluated
  registerEdits.ts       this session's register edits (activities, parties, notice versions) — the RoPA and the
                         notice pages write, the map / gap report / consent pages read
  consent.ts             the consent ledger's logic: hash chain + verify, notice coverage, what a principal still
                         consents to, the erasure tasks a withdrawal raises (per system in the register)
  consentLedger.ts       consents given/withdrawn this session on the public pages, chained onto the recorded ledger
  tasksLive.ts           fulfilment tasks as they stand: recorded + raised by this session's withdrawals + attestations
  demoState.ts           resetDemo() — every session change back to the data as recorded (the tour starts here)
  i18n.ts                the public consent pages' own words in hi/mr/kn/te; `translator` falls back to English
  tour.ts                the guided tour: 13 chapters, the pitch end to end (what the Act asks → overview → discovery,
                         live → register → map → gaps → consent → loophole → rights → breach → internal audit → proof →
                         how DataSentry runs it), covering every sidebar item; copy + targets + actions
  tourNarration.ts       the tour's recorded narration: voice (Kokoro af_heart, American), pauses, pinned words,
                         what each card says aloud, clip lookup (silent when a card's words changed since)
  routes.ts              DEMO_BASE + demoPath()
  time.ts                IST formatting; parseDisplayDate/relativeTo for "due in 3 days"
  useNow.ts              the real clock (shared per tick rate), null while hydrating
  mock/                  illustrative data; the only part a live app replaces
    clients.ts           the facade: ORGS (with counts computed from data), findOrg/getOrg, clientData,
                         clientTheme, currentUser, TEAM, auditFor, personFor, publicCentre
    quadrant.ts, meridian.ts  per-client datasets; Northstar's lives in data.ts
    noticeText.ts        the clients' notice text in other languages, keyed by the English
```

- **Web and app don't import each other.** Shared needs go through the root layout.
- **The live app** goes at `src/app/app/dpdp/` (→ `/app/dpdp`), beside `dpdp-demo/`, reusing
  `@/modules/app` and swapping `dpdp/mock` for a real data layer.
- **Only `mock/clients.ts` imports `mock/data.ts`.** Everything else goes through the facade, and
  types come from `types.ts`. Client pages start `const { org, d } = await loadClient(params);` —
  static params live once in `[org]/layout.tsx` with `dynamicParams = false`, so an unknown client
  is a 404, never Northstar. Counts on `Org` are computed from the client's data (one source of
  truth); request lateness is never stored — it is live from `sla.ts` (`RequestsLive.tsx`). Components that
  show records take an `org` prop. A client still in discovery has `registerBuilt: false`: modules
  built from the register render `ModulePending`, never another client's data.
- **Links inside the mock use `demoPath(...)`**, never a hard-coded `/app/dpdp-demo`. Public pages are
  `demoPath('p', org, ...)`; they sit outside the sign-in gate and are white-labelled by overriding the
  `--ds-accent*` tokens with the client's colour (`CLIENT_THEME`).
- `/demo` 308-redirects to `/app/dpdp-demo` (`next.config.ts`).

## Console design system (`src/modules/app/ui`)

- **Tokens** are CSS variables on `.demo-root` in `console.css` (`--ds-*`). Use them, not
  raw hex, in components.
- **Type roles**: one typeface. `ds-display` (tight Inter headlines), `ds-figure` (Inter with
  tabular figures — every headline number), `ds-id` (DM Mono — record IDs like PA-01, G-06, and
  nothing else). `ds-label` is sentence case inside table heads; its mono uppercase voice survives
  only on the sign-in screen (`.ds-signin`), which keeps its signed-off look. Tailwind's
  `font-mono` does **not** work inside `.demo-root` — a font reset outranks it.
- **Pages read like documents (Notion).** A `Panel` that holds an object you work in (table, row
  list, map) is `flush` and framed; any other `Panel` is a heading over content with no frame.
  Sections are `space-y-8` apart; prose stops at ~46rem (`p.leading-relaxed`).
- **Stat strips only on the portfolio** (the overview carries the score alone). Module pages carry their figures as one row
  of properties under the title (`Facts`/`Fact`; notes on hover).
- **White canvas, hairlines, no shadows.** Grey is for hover, the active nav item, table heads
  and disabled inputs — never a surface. `PageHeader` is one title plus one line:
  no eyebrow, no second greyed-out headline. There is no breadcrumb: the header's client switcher
  and the highlighted sidebar item say where you are.
- **Type scale**: 11 / 12 / 13 / 14px for UI, 15px for document body, 17px section headings, 20px
  worklist titles, 30px page titles. Prose paragraphs are 14px. No half-pixel sizes.
- **Nav icons** live in `Icons.tsx` (inline SVG, 16px, `currentColor`).
- **Flag things with the accent bar, never a tinted box.** `.ds-bar` / `.ds-bar-<tone>` in
  `console.css` is a plain hairline card (the same frame as a plain `Card`) with a 2px coloured bar
  inset on the left. `Callout` (bar + title + action), `Card tone=…` and `DemoNote` all use it, so the
  frame is never added by hand — don't wrap a `.ds-bar` in `Box` or another border. No pink/amber/blue
  panels, no coloured borders on cards.
- **Labels inside a page body** use `ds-meta` (sentence case). `ds-label` (mono uppercase) is for
  table column heads and the brand only.
- **People and dates**: `Person`/`Avatar` (neutral grey initials) for owners; `When` for due dates
  and event times — exact date in the prerendered HTML, relative after mount, red only when overdue.
  One date per row: the relative form, with the exact date on hover (detail panels may show both).
- **The sidebar speaks the statute.** Modules and intake pages map one-to-one to DPDP compliance
  vocabulary (RoPA, notice & consent, data principal requests, breach register, evidence pack…). Never
  merge, hide or rename them into generic product terms. Cross-cutting views (Inbox, Assigned to me) sit in their
  own section above "Modules" and name every item in the same vocabulary.
- **Across clients comes first.** Inbox (`g i`), Assigned to me (`g m`) and Obligations (`g l`, the pre-sales briefing)
  sit at the console root, above the modules in the sidebar, which is on every page and never drops the modules. Inbox =
  what *others* changed or said (audit trail + comments); running clocks stay in the bell. Assigned to me = the
  consultant's side; owners' work is Tasks.
  The sidebar counts unread inbox items and late work only. Read state is per viewer (`ui/storedSet.ts`).
- **New pages or alerts** go in `nav.ts` / `attention.ts`; the sidebar, bell, ⌘K
  palette and `g`-then-key shortcuts (`Shortcuts.tsx`, `?` lists them) pick them up.
- **Overlays** use `Dialog` / `Sheet`, both on `useOverlay`: portal into `.demo-root` (the header's
  backdrop blur traps `position: fixed`), focus in, Tab trapped, focus restored, Escape ignored when an
  inner control already handled it (`preventDefault`). Menus use `useClosable` (Escape, focus return).
  Confirmations use `useToast()`.
- **Layering**: `ui/` is generic and never imports `dpdp/`. Domain chips (`SeverityTag`,
  `ProvenanceTag`, `BasisTag`) live in `dpdp/components/Tags.tsx`; `ScoreBlock` in `dpdp/components`.
- **No dead buttons**: `Button` is a link (`as="link"`) or a real `<button>`. An action the mock
  shows but does not perform is a `MockButton`, which says so when clicked.
- **Zero is never flagged**: `Stat`/`Fact` drop the tone dot for a value of 0.
- **Owners**: `personFor(owners, role)` gives `Person` props; never re-implement `owners[r] ?? r`.
- **Histories** render through `ui/Timeline` (`AuditTimeline` for audit entries).
- **One shape for a work item** (`ui/WorkRow.tsx`): findings, tasks, requests and the overview worklist
  are all `WorkRow`s — priority · ID · status · title · labels · due · owner. Status and severity are
  glyphs (`StatusIcon`, `PriorityIcon`), not pills; owners are an `OwnerAvatar` with name and role on
  hover (`ds-tip`); titles stay on one line; due is one relative date. `WorkList` is a size container:
  rows lay out by the list's width (two lines on a phone). Group with `WorkGroup`. Registers with many
  columns (RoPA) stay tables.
- **Row actions** (e.g. `RemindButton`) appear on hover: `ds-row` on the row, `ds-row-link` on its
  main link (it stretches over the row), `ds-row-actions` on the buttons. Always visible on touch. In a
  `WorkRow` they float in over the end of the labels, so they take no width until shown.
- **Empty lists** render `EmptyState` with what it means, never a blank panel.
- **Records open beside their list** in a `Sheet` (`ui/Sheet.tsx`), laid out as an issue view (after
  Jira): `meta` is the key line (ID · client · module), then the title, then `actions` — a `StatusButton`
  first (with a menu where the status can change here), then the record's actions. The body is a
  `SheetDetails` box of `SheetField` label/value rows, `SheetSection`s (Description, Evidence…; linked
  records in a `SheetList`), and `SheetActivity` last with `SheetTab`s (Comments, History). RoPA, the gap
  report, tasks (with the attest form), requests and the data flow map all use it.
- **Two page types (70/30).** *Worklists* (gap report, tasks, DSR desk, RoPA) are Linear-style: a
  compact `ListHeader` (title, what the list is behind an info button, one line of context), then the
  list — no paragraph of explanation, no `NextStep`, no properties row that repeats the view counts.
  *Documents* (the overview, notices, the Board intimation) are Notion-style with `PageHeader`.
  Pages a client's staff use are guided.
- **Lists are worklists**: `useTableView` (`ui/useTableView.ts`) keeps saved views with counts, search,
  field filters, order and grouping; `FilterBar` (`ui/FilterBar.tsx`) draws them in one bar — views on
  the left; + Filter (field, then value; active filters as removable chips), search and `DisplayMenu`
  (grouping, ordering) on the right. Anything narrower than a saved view — one owner, one status — is a
  filter, not a view. Register tables (RoPA) keep `SortHead` chevrons.
- **Lists answer the keyboard** (`ui/useListKeys.ts`): `j`/`k` (↓/↑ inside the list) move focus row
  to row, Enter opens, `x` selects (the gutter checkbox does too) and `BulkBar` floats in with the bulk
  actions, `s` changes status (a `Menu` under the row; for tasks it opens the attest sheet), Escape clears.
  Right-click opens the row's `Menu` (`ui/Menu.tsx`: `useMenu().openAt` / `openBelow`). `Shortcuts` listens
  in the capture phase and claims the `g` sequence keys, so a list never acts on "g s"; lists ignore
  `defaultPrevented` keys, typing, and anything pressed while a dialog, sheet or menu is open. Pass the
  `WorkList` a `ref` and give rows a `rowId` (WorkRow defaults it to `id`).
- **Edits happen in place** (RoPA lawful basis and retention): the row turns consultant-reviewed, an
  audit entry records old → new (`Change`), and a toast says what the rule engine does with it.
- **`NextStep` lives on the overview only**, in yellow, with a button named for the action ("Draft the
  Board intimation", not "Open breach register"). A module's own action sits where its object is (the
  Board intimation button is in the breach clock card).
- **Show change, not just status**: `TrendChart` for the score at each review (time-scaled, month labels, values on hover), `SlaBar` for a request's
  response window, the draining bar in `Countdown`. Values the browser fills in show a `Skeleton`
  until mounted.
- **Presenter mode** (account menu; `ui/prefs.ts`, `PRESENTER`, read through `usePresenter()`) shows or hides every
  `DemoNote` and presenter-only detail (e.g. the model behind the question engine). **Off by default**: design notes
  are for walkthroughs; a visitor or client sees the product without them.
- **Comments** (`Discussion.tsx`, `COMMENTS`/`PEOPLE` in mock) sit on records — side panels and
  documents — with @mentions and a per-comment *Internal* / *Shared with client* switch.
- **Documents are pages** (`DocumentPage.tsx`): properties, sections with provenance (editing an
  AI-drafted section marks it reviewed), comments and versions beside the text, and a sign-off flow
  (draft → approver signs off → sent; locked once sent). The Board intimation is the first:
  `[org]/breach/intimation`.
- **Plain language first, citation second**: say what is wrong in words, then the provision —
  "no one named to handle complaints (s.13)", never "s.13 breach". `CiteLink` is quiet grey text on a
  hairline underline, blue only on hover: blue belongs to the primary action.
- **The data flow map** (`DataFlowElk.tsx`, generated from `PARTIES`/`TRANSFERS` by `flowGraph`) draws three trust
  boundaries (own systems · third parties in India · outside India) with the India border; every node
  carries its kind, region and safeguard (DPA / no DPA / terms only / statutory / exempt), every flow
  its data and lawful basis. Name data categories as they are — the DPDP Act has no "sensitive
  personal data" class, so never label anything sensitive.
- **Data flow maps — the standard (decided 13 Oct 2026).** A map is a *graph derived from the register*
  (discovery → RoPA → nodes and flows, with the rule engine's findings attached), laid out by ELK and drawn
  with React Flow — never hand-placed, never authored as diagram text. Edits by prompt are typed operations on
  the register (add/update/remove a system or flow), previewed with the rule engine's consequences, audited
  old → new; the map re-lays itself out. Mermaid/D2 only ever come *out* of the graph as generated exports
  (post-MVP). It is the `[org]/flows` page (`DataFlowElk.tsx`). Division of labour, after several failed
  routes: **ELK places the systems, we draw the flows.** ELK (`elkjs`, layered, flat graph, no labels) only
  orders each column and sets each system's height: own systems are pinned `FIRST`, outside-India `LAST`, and a
  chain of invisible anchors (one per gap, hidden links to every system of the next zone) forces each zone
  into its own column — flows alone don't (nothing runs India → abroad). We set the column x (gap = widest
  label + margin), draw S-curves with the label on the flow in the gap after the source, run straight through
  the slot ELK reserved in any column a flow skips, spread several flows along a system's edge, and nudge
  labels apart. Don't hand ELK the labels (it routes every flow through a label slot: jogs and spikes), nest
  the zones (they become obstacles flows route around), or use its splines (wiggles). React Flow renders
  (`@xyflow/react`); zoom is on the + / − buttons only. `FlowSections.tsx` holds the facts row and the flagged
  / cross-border sections both map pages share. The earlier hand-placed map (`DataFlowMap.tsx`) is hidden at
  `[org]/flows/hand-placed` — unlinked, kept for reference, to be deleted later (its colours, icons, legend,
  `graphFor` and `FlowSheet` are shared and stay); `[org]/flows/elk` redirects to `flows`. **The register is the
  source**: `parties` (systems and recipients, with hosting country and contract — no stored zone) and
  `transfers` (each recorded against a RoPA activity — no stored basis) in ClientData; `flowGraph(d, edits)`
  derives zones, bases and rule findings (no DPA → s.8(2) High; basis Not determined → s.6/s.4 Medium; reusing
  the gap report's finding when it records the same, else a `New · PA-xx` one). Edits made in the RoPA (lawful
  basis, retention, a recipient's hosting or contract — the activity sheet's "Recipients and transfers"), on
  the map's side panel or on a notice go into `registerEdits`; the map, its facts and flagged flows, the gap
  report (raised findings marked "Raised this session", recorded ones whose rule stopped firing "Rule no longer
  fires") and the RoPA's figures follow, with "N register edits · Reset" on the map. Gaps: ELK should run in a web worker; elkjs is EPL-2.0 — check before shipping.
- **Notice & consent** (`[org]/consent`, `ConsentDesk.tsx`) is a worklist page: facts, the notices (each a
  document page at `[org]/consent/notices/[id]`, `NoticeEditor.tsx`: versions, a preview per language, the draft
  edited in place, publish behind a confirm), the ledger (FilterBar + WorkRows; a record opens in a Sheet with its
  evidence — IP, device, notice fingerprint, its hash and the one it chains to) and "Withdrawal does something"
  (erasure work per withdrawal/expiry). Notices are `Notice` → `NoticeVersion` (published never changes; a draft
  is a new version) → `NoticePurpose` (one per separately acceptable choice, recorded against a RoPA activity —
  that is what withdrawal erases from — never pre-ticked). Records are `ConsentRecord`s: append-only, hash-chained
  (`consent.ts` — a fast in-browser stand-in; the live ledger is SHA-256 on the server), withdrawal and expiry are
  new records, never edits. Consent with no published notice covering the activity is a rule finding
  (s.5(1) read with s.6(1)) — never let a basis edit to Consent clear a finding silently. Not a registered Consent
  Manager (Rule 4) and no cookie CMP — scope doc.
- **The client's public consent pages** (`p/[org]/apply`, `/staff`, `/withdraw`) render the notice through
  `NoticeView` — the same component as the console preview, so what is reviewed is what is published. Language is
  the visitor's choice (`PublicLanguage.tsx`, remembered); a line with no translation shows in English (marked in
  the console preview, counted on the notice page). Withdrawal is as easy as consent (s.6(4)): find by email,
  employee ID or reference (`?who=`), untick, done — and the page says where the data will be erased. Dependants
  under 18 take a guardian *attestation* (s.9), recorded as attested, never as verified.
- **Session state is shared across tabs.** Register edits, consents and attestations live in `ui/sessionStore`
  (sessionStorage + BroadcastChannel): a public page opened beside the console shows the same data, and each
  write appears in both. **The tour's place is not** (`shared: false`): shared, every open tab would run the tour
  and play its narration at once. A new browser session starts from the data as recorded; "Reset demo data" (account menu)
  and starting the tour call `resetDemo()`.
- **The guided tour** (`ui/tour/`, chapters in `dpdp/tour.ts`; designed after firma.bz's) is the pitch: thirteen
  chapters walking a firm from the pre-sales briefing on the Act to compliance file and the consultant's cross-client
  view, opening on a scene-setting card at the briefing and closing on what the programme covers. Every sidebar item is in it — keep it that
  way when the sidebar changes. Each step is a card pointed at a `data-tour` target (`Panel` takes `tour=`) with an
  SVG-dimmed spotlight (22% — light, so the page stays the subject), narrated by a clip recorded with Kokoro (`narration.ts` plays it; words fade
  in as spoken via `readAlong.ts`; a Play button when the browser blocks sound; silent, on a reading timer, when a
  step has no clip; one clip plays at a time, page-wide). Two modes, Autopilot (plays itself) and Guided (you click
  Next); the start panel opens on Autopilot every time. **One panel in the
  bottom-right corner, frosted** (`TourPanel.tsx`): before a run the start (small: an Autopilot / Guided switch and
  Read aloud, Resume, and every chapter — icon, length, seen-ring — folded behind "Or pick a chapter"; no blur on the
  page), during a run the outline (starts folded to its head — the page is the subject: the chapter, then
  "n of N · ~X min left" counted over the whole run, the same line opened; opened: mode pill +
  Pause, run progress, chapters with the current one open to its steps; rings fill on the step clock, ticks once
  seen; folds itself when the target would sit under it; hidden below 1024px), after a run the ending (Replay / Done / Talk to DataSentry,
  or on to the next chapter). The step card (firma's layout, 288px, 13/12px type): a time bar in Autopilot, the chapter above the title,
  read-aloud and close, "n of m · Skip tour", Back and the step's action or Next. State and the step clock live in
  `state.ts` (session store, `ds-tour-v3`). A step's `act` runs through the page's own
  handlers (`useDemoAction` in `ui/demoActions.ts`), so the tour does what a person would — never DOM-poke a page
  from the tour. It crosses the console and the public layouts: state in the session store, a `DemoTour` mounted
  **in place** (not portalled — a portal lands in the outgoing page's root on navigation) in each layout's
  `.demo-root`. Entry: the header's Tour button, the account menu, the consent page, `?tour=<chapter>` — and a
  browser's first visit to the console opens the start panel by itself, on Autopilot with Read aloud on (once per
  browser: localStorage `ds-console-tour-welcomed`; the public pages never open it unasked). Narration
  copy: benefit first, then how; plain words; `spoken` only where the written form reads badly aloud. New pages a
  chapter visits need `data-tour` targets and demo actions for anything the tour does there.
- **Narration clips** are made, not live — regenerate them after every demo change (see "Tour narration" under
  Commands). The generator reads the cards through `export-text.mjs`, so the voice always says what the card
  says. Voice: `af_heart`, American English (Kokoro's Indian voices mispronounced too much). Pinned
  pronunciations in `PRONOUNCE`: `live` as in "live TV", `lives` as in "lives in town", `read` present tense,
  `close` the verb — each one Kokoro got wrong on a card. A pin applies to the word on every card, so write around a
  word used the other way; a clip's fingerprint counts only the pins its text uses, so a new pin remakes just the
  clips that say it. When a card changes, check the heteronyms (read, record, lead, close, live, use, separate):
  Kokoro's G2P (`KPipeline(lang_code='a', model=False)`) shows each word's phonemes without synthesising, and
  `speakable` must leave no brackets in the spoken text (`s.17(1)(d)` → "section 17, sub-section 1, clause d").
  **Clips start at once**: encoded faststart (index first), addressed by hash (`?v=`) and served
  `immutable`, and the tour fetches each step's clip while its page gets ready, plus the next one
  (`preloadClip`) — a clip the CDN edge hasn't cached (any, after a deploy) otherwise costs most of a second.
- **The tour answers the interview itself.** The discovery chapter fills Meridian's sample answers
  (`SAMPLE_ANSWERS`, `SAMPLE_SECTION2`, `SAMPLE_SECTION3` in `mock/interview.ts`) as each card comes up — typed,
  ticked, then one answer at a time so the draft builds while the card is read. A visitor never types; the card's
  buttons are only the consultant's own clicks (generate a section, close, send to the register).
- **Motion** (tokens and keyframes at the end of `console.css`): quick, subtle, transform/opacity only,
  ease-out in and faster out, all off under reduced motion. Every page eases in (`ds-page-in`: title,
  then body 40ms behind, a 4px rise over `--ds-dur-page` 200ms — keep it that short). Headline numbers
  pop in (`ds-num-in`) and live values fade in over their skeleton (`ds-fade-in`) on the first page of
  a visit only; after that the page is `ds-settled` (`ui/useSettled.ts`). Overlays and menus
  exit before unmounting (`data-state="closing"`; `useClosable` for menus, Dialog/Sheet handle their own),
  menus grow from their corner (`ds-origin-tr/tl`), `ViewTabs` slides one pill, accordions use
  `ds-collapse`. Never `transition: all`.
- **The audit trail** (`AUDIT` in mock data) records field changes as old → new, never "record updated".
- **Known debt**: dates in the mock are display strings ("15 Nov 2026") re-parsed with
  `parseDisplayDate`; a live data layer should store ISO dates and format at render.
- **The DataSentry wordmark links to datasentry.in** (`BrandLink`); "DPDP Console" links home.
- **Shell layout**: header = "DPDP Console" (a cell as wide as the sidebar; the pipe after it sits on the
  sidebar's border line) + `ClientSwitcher` (`ClientMark`, client name, phase,
  details and the other clients) + search, alerts, account. `Sidebar` is the left rail on every page,
  always the same shape: "Across clients", then a client's modules and intake pages — the client in view, or
  outside one (portfolio, Inbox, Assigned to me) the last client opened (`LAST_CLIENT`), named in the "Modules"
  heading; it is sticky, and the footer sits inside the content column (not under the whole row) so on
  a page shorter than the sidebar it never slides up under the header; collapsible to icons (`[`,
  state in localStorage via `ui/prefs.ts`), "Powered by DataSentry" at its foot.
- **The overview is built on the obligations** (decided 14 Dec 2026, after Dharita Gada: the old one was too dense).
  Three things only: the next step → where the client stands (the readiness score at each review, marked on the
  briefing's 25 / 50 / 75 / minimum / 100 ladder, `Ladder.tsx`) → the Act's ten obligations in the briefing's four
  groups, each with its stage from `standing.ts` (a four-step meter, one line on what is open) and leading to the module
  where its work is done. Nothing else: work waiting on people is in the bell and Assigned to me, what changed is in
  the Inbox, figures and roles are in each module. Action before status.
- **Colour carries meaning only, and stays calm**: red = overdue/unlawful, amber = needs attention,
  green = settled, blue = the one primary action. A stat or property that is bad gets a *dot*, not
  red text; aim for one red thing per page. The header carries no alert chip — the bell holds it.
- **Radius**: the marketing `globals.css` forces `border-radius: 0 !important` on every
  element. `console.css` restores the Tailwind `rounded-*` scale inside `.demo-root`; add
  any new radius class there or it renders square.
- **Brand colours** are blue `#009FE3` and yellow `#FFED00`. Yellow is never text (it vanishes on
  white): it is a highlight — the rule under "Console" and "Sentry", the design-note bar.
- **Brand**: one two-colour type lockup (`TwoTone` in `Brand.tsx`) for both names — first word in
  brand blue, second in ink with the yellow rule beneath. `ProductLockup` sets "DPDP Console"; `Wordmark`
  / `BrandLink` set "Data Sentry" (title case, two words) and link to datasentry.in. There is no square
  "DS" mark and no image logo inside the console.
- **No frozen dates.** Pages are prerendered, so anything time-dependent (countdowns,
  "last sign-in") renders client-side after mount — `setTimeout`/`setInterval` or
  `useSyncExternalStore` — to avoid hydration mismatches. Read the real clock.
- **`react-hooks/set-state-in-effect` is enforced.** Don't call `setState` synchronously
  in an effect body; set it from a timer callback or use `useSyncExternalStore`.
- **Respect reduced motion.** Animated visuals render their settled state when
  `prefers-reduced-motion: reduce` is set.
- **No integrations and no file imports in MVP** (`docs/dpdp-mvp-scope.md`, "Data intake without
  integrations"). Don't add upload, export or connector flows to the mock. Every fact is *declared*
  (interview, check-in), *observed* (consultant walkthrough) or *attested* (owner, on a task) — label it
  with `BasisTag`, and never present an attestation as verified.
- **Timestamps from user actions** use `time.ts` inside event handlers, never during render.
- **The discovery interview** (`mock/interview.ts`, `DiscoveryInterview.tsx`) — the HR discovery questionnaire,
  HR first, then the other departments; its guardrails sit behind the info button by the title — asks 15 seed questions — entity,
  headcount, offices (incl. abroad, s.3), systems, role (client's instructions or ours, per process), the offshore
  exemption as **two** questions (contract with a person outside India; people outside India — both must hold),
  children and guardians (s.9), volume and sensitivity (SDF risk, s.10), hosting and transfers (s.16), processors
  (s.8(2)), breach history and procedure, existing frameworks, departments. Rules: the exemption note always says
  what still applies (s.8(1) accountability, s.8(5) security safeguards); the firm's own employees, candidates and
  vendors are never exempt, so an exemption answer never prunes HR branches; every multi-select has "Don't know",
  which is recorded as a **gap** (its own rule kind), never as a No. Security safeguards are s.8(5), not s.8(4).
  **Each question reads like a form**: the question and its answer, nothing else in the way. Why it is asked, the
  register field it fills, its provision and its source sit behind a "Why?" toggle; what changes the answer's meaning
  stays in view (the answer that raised it, an exemption's limits). "Don't know" has a dashed edge (it is not one of
  the answers) and says what it records once picked. Section counts live on the rail, not again on each section.
  A sticky, carousel-style section rail tracks the interview (one segment per section, filling as answers come
  in, the section in view highlighted, click or arrows to move; pages mark such bars `data-tour-sticky` so the tour
  scrolls clear of them). The register draft builds live as answers come in; "Send the draft to the register" (`draftRegister` → the
  register edits' `added`) puts it in the client's RoPA, every row AI-suggested, bases as the ITES pack suggests,
  retention "Not stated", roles from the rules — so a client in discovery (Meridian) gets a draft register
  (`DraftRegister.tsx`) that the rule engine already reads. Its other modules stay "Starts after discovery".
- **The engagement runs in this order** (Dharita Gada, DPDP consultant and product owner): a briefing on the Act for
  a prospect's leadership (pre-sales) → the HR discovery questionnaire → joint walkthroughs with each process's
  people → a recurring internal audit → the register, fixes and the evidence pack. `PATH` in `obligations.ts` is that
  order. Her standing rule: **very easy to operate, simple information architecture, no screen overloaded** — one
  step, one list or one record at a time.
- **Obligations** (`obligations` at the console root, `ObligationsBriefing.tsx`) is the briefing — a pitch deck shown
  to a prospect's leadership before there is a client, so it is not a client module and holds no client's data.
  Examples are generic (any organisation, any sector — never one client's departments). Five steps, one on screen at
  a time (a step rail, Back/Next, ←/→): who it applies to (Data Fiduciary and Data Processor — the statute's terms;
  "controller" only as the GDPR gloss), what it asks (a list of the ten obligations beside the picked one's detail),
  what it costs (the Schedule), the road to compliant, getting there (the Rules' dates and the path). **The Act has
  no percentages**: the ladder (25 / 50 / 75 / minimum / 100) is a guide the page says is one, and everything below
  the minimum is red. Once a client is onboarded, its overview marks its score on the same ladder and shows the same
  ten obligations. Penalty amounts are spoken via `spoken` ("250 crore rupees").
- **Walkthroughs are joint, per process.** Before the first one runs, a client has a `walkthroughPlan`: one session
  per process, HR first, with the people who run it, what will be looked at — on screen or on paper — and the
  questionnaire questions it settles. A "Don't know" in the questionnaire asks "Who would know?" (the person, or
  the walkthrough that settles it); routed ones show on that session as "sent here". After sessions run, the page
  shows observations against the register (Northstar).
- **Internal audit** (`[org]/internal-audit`, `AuditFindings.tsx`, `AuditSchedule.tsx`) is a worklist: findings
  of misuse and of practice that differs from the register, grouped by department with the head accountable, a
  close-by date set by severity (`windows`), escalation to a named role when late (live — never stored as
  "overdue"), the people involved (internal: the head and the DPO only), what closes it, and history. A head's
  attestation closes a finding; only the next cycle marks it Verified. Cycles repeat on a cadence (`every`); a
  client with no audit yet shows "Starts after the walkthroughs". Late findings reach the bell, the overview and
  Assigned to me.
- **Model fills fields; the rule engine draws conclusions.** Copy and UI in the mock keep
  that line: AI-suggested content carries provenance; findings cite a provision.
- **Statutory citations need Gazette verification** before any generated document is
  relied on (see the scope doc).

## Gotchas

- **Stale CSS in dev.** Turbopack sometimes keeps serving an old CSS chunk after an
  in-place edit to `globals.css`/`console.css`. Check the served chunk
  (`curl` the `_next/static/...css` and grep for your change); restart `npm run dev` if
  it is stale. Don't trust the browser alone.
- **Hidden tabs throttle `requestAnimationFrame`** to ~1 fps, so canvas animations look
  frozen in a background preview pane. That's the browser, not the code.
- After moving routes, delete `.next/types` before `tsc` — stale generated types
  reference the old paths.

## Shipping

- `main` deploys to production (datasentry.in) via Vercel. Merging a PR puts it live.
- Commit to a branch and open a PR to `main`; run `npm run build` first.
- A demo change ships with its narration: regenerate the tour's clips (see "Tour narration") before committing.
