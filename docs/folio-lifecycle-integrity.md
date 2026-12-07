# Folio lifecycle integrity

Current scope: Folio only. No former application routes or data access are reintroduced.

## State ownership and recovery

| Machine | Owner | States / transition contract |
| --- | --- | --- |
| Host and account | React routes, Supabase middleware | booting → ready/error; signed out → authenticated → recovered/signed out; paid inference requires verified allowlisted account |
| Library and catalog | library.js | loading → ready/error; create/rename/move → persisted or rollback |
| Workspace and tabs | library.js | library → subject visit → tab; identity is stable across rename |
| Pack loading and archive | library.js, attempts.js | validating → stored → opened; old versions remain readable |
| Document queue | library.js | queued → read → stored → catalogued; errors are recoverable |
| Extraction and reader | materials.js, library.js | unloaded → extracting → ready/error; ignore stale preview tokens |
| Preferences and memo links | library.js | edit → persist; retain subject scope |
| Roadmap | app.js | none → generating → validated → published; replacement resets only active progress |
| Lesson | app.js | missing → requesting → cached/error; scope/course guard |
| Assessment | app.js, attempts.js | missing → generated → validated → published; never replace a live draft |
| Draft | attempts.js | edited → saved/unsaved per key; exact value retained on failure |
| Submission | attempts.js | draft → frozen → stored → marking; retry same immutable snapshot ID |
| Marking | attempts.js | pending → partial/full/error; grade separate from answers |
| History hydration | attempts.js | reading → merged or superseded; visit generation and immutable IDs prevent stale overwrites |
| Feedback import | attempts.js | validate → confirm → persist; active version only contributes to current totals |
| Retake | attempts.js | review → new draft; archive remains exportable |
| Progress | app.js, attempts.js | submitted and marked coverage derived from current course only |
| Mock and revision | library.js | selected → practice → review; recommendations use actual results |
| Chat | library.js | draft → sending → answered/error; scoped context |
| AI operation | app.js, server function | idle → running → validated/error; retries cannot escape workspace |
| IndexedDB | materials.js | unopened → opening → ready/error; rejected opens retry; version change closes |
| Backup | actions.js, attempts.js | capture → copy/download or fallback; validate and confirm restoration |
| Offline and connectivity | bridge, browser | saved content available; live inference unavailable without authorised network |
| UI | render, dialogs, explorers | view and temporary controls independent of student record authority |

## Invariants implemented here

History hydration merges by attempt ID instead of replacing the list. Earlier visits cannot mutate a returning workspace. Archived grades remain accessible but cannot affect an unrelated assessment with the same lesson index. Submission freezes answers before async work and retains its ID for retry. Roadmap replacement clears active progress pointers only. The browser acceptance suite uses the current Assessments tab ID without removing checks.

## Remaining work (separate tested changes)

Per-assessment pending-attempt ownership (including explicit retakes and partial-grade retries), course-specific retry tokens, stale imported-pack responses, restoration error recovery, upload transaction/orphan cleanup, lesson-selection rollback, scoped operation queues and cancellation, structured AI response validation and redacted diagnostics, multi-tab conflicts. Generic UI library lifecycles do not need replacement.

UX: truthful progress, recoverable storage, reliable answers and history.
DX: explicit owners, transition guards, named helpers, regression tests.
AX: stable identifiers, clear constraints, safe scoped effects. AI cannot own student data or bypass auth.

No new dependencies, storage key changes, cloud data mutations or framework migration. Run unit tests, production build and Chromium offline browser acceptance before merging.
