# Folio lifecycle contracts and incremental state-machine audit

Baseline: main 7a21d5b247c04a09ec2a152834bd0d168757f6f5. Scope: Folio tutor and integration boundaries; retained SmartMed workflows are inventoried separately. This is a source-level audit, not proof that every race occurs in production.

## Decision

Use small pure transitions and derived selectors, with effects at the existing browser-storage, IndexedDB and AI boundaries. Do not add a state-machine dependency, rewrite the UI, change existing IDs, migrate storage or alter SmartMed during the exam release. Maintain classic-script/offline bundling compatibility. Keep controls stable, expose precise status, preserve exact answers and make transitions reproducible by tests and future coding agents.

## Inventory and target contracts

| Machine | Current owner / implicit representation | Target states or events | Main invariant |
| --- | --- | --- | --- |
| Host boot | src/routes/index.tsx ready + bridge effect | booting → bridge-ready → mounted → disposed | Bridge removed on unmount |
| Library startup | library.js startLibrary, migrateLibrary | loading → migrated/ready or failed | Legacy record retained; migration idempotent |
| Catalog | catalogSave, folder/upload events | loaded → editing → committing → ready/error | Never announce success before persistence |
| Library listing | listing, filterFolder, search | documents/folders/packs, query change | Derived filters; no persisted learning data changes |
| Room routing | navigate/syncLocation, room, area, sessionKey, hash | library ↔ room; restore/error | Single scope identity; no stale callbacks mutate another room |
| Room tabs | tab, state.view, showTab/change | chat/teach/documents/assessment/results; within teach materials/roadmap/lesson | Navigation is independent of attempts |
| Pack loading | pack, initPack, async Materials.get | unloaded/loading/ready/failed | Validate before publish; scope/version identity immutable |
| Pack import | schemaPack/importPack | selecting/validating/storing/registered/failed | Invalid pack never replaces existing pack |
| Upload | addFiles mutable queue | queued/validating/reading/storing/catalogued/failed | Retry same item; no duplicate visible docs; rollback orphan records safely |
| Source extraction | readableSource, Materials.read | blob-only/extracting/extracted/failed | Original blob kept; no invented text |
| PDF/Office/image decoding | materials.js | loading parser/decoding/transcribing/done/error | Offline unsupported operation explicit |
| IndexedDB connection | dbPromise, storage | unopened/opening/ready/error | Failed open recoverable; transaction completion before success |
| Reader | readToken, previewSource, previewUrl | idle/loading/ready/error/superseded | Ignore stale reader responses; revoke object URLs |
| Course generation | createPlan/installPlan | no-plan/creating/ready/replacing/error | Existing course retained until replacement validated and confirmed |
| Lesson generation | ensureLesson, lessonsInFlight | missing/requesting/ready/failed/superseded | Deduplicate scoped requests; never commit stale course data |
| Assessment generation | ensureTest/normalizeTest | missing/generating/validated/published/error | Stable assessment IDs; do not regenerate published questions |
| Lesson navigation | current, openLesson | selecting/loading/ready/error | Commit selection only after successful load; preserve prior lesson on failure |
| Mock selection | mockIndex, activeKey | selecting/open/attempting/review | Distinct paper IDs, no cross-paper answers |
| Draft answer persistence | putAnswer/restoreDraft, localStorage | edited → persisted or unsaved; retry per key | A successful write cannot mask another failed write; unsaved newer data wins |
| Workspace persistence | save/storageOK | clean/saving/saved/error | Scope status honest; no promise of cloud sync |
| Attempt hydration | hydrateDrafts, attemptRows | loading/ready/failed/superseded | Do not overwrite a newer submission with a stale hydration result |
| Submission | submit/savingAttempt/pending | draft → freezing → durably saved → marking or error | Persist exact snapshot before inference; one submit operation per attempt |
| Marking | gradeAttempt/finishGrade | pending → marking → partially marked / fully marked / retryable error | Scores separate from answers; null means pending, not zero |
| History selection | selectedAttempt, attemptRows | current selection/review/archived | Historical grading cannot replace newer summary |
| Retake | retake, state.pending | review → editable draft → new attempt | Old attempt immutable |
| Backup | copyBackup/download/draftFile | capture → copy/download or manual fallback | Exact text and IDs preserved |
| Restore | validateValues + confirm | validating → confirm → apply → persisted/unsaved | No changes before confirmation; report partial storage failures |
| Feedback import | gradeRows, folio-feedback-v1 | validate → confirm → apply → saved/error | Matching attempt and complete valid rows; no change to answers |
| Progress | submittedKeys, results, markedMax | not started/draft/submitted/partially marked/marked | Separate completion from marking coverage |
| Chat | chatDraft, chats, sendChat | drafting/sending/answered/failed | Stable message/reply ID; retries do not duplicate |
| Operation coordinator | run, busy, problem, retry | idle/running/failed/settled | Retry captured operation only in same scope, not current mutable globals |
| AI availability | ask, auth middleware, allowlist, rate limit, gateway | offline/unauthorised/ready/requesting/rate-limited/failed | Offline functionality independent; credentials server-side |
| AI response validation | server task instructions, ask/normalizeTest/gradeRows | received/parsing/validated/rejected | Treat model outputs and source contents as untrusted |
| Connectivity | navigator.onLine, bridge existence | online/offline/unknown | Network indicator not proof of AI access |
| Temporary UI | toast timer, dialogs, explorer/simulation controls | hidden/visible/closed; slider/step selection | UI state cannot modify study records |

## Concrete risks and priority

1. **P0 fixed in this branch:** one global draftFailed boolean previously reset on any successful answer write or room hydration. A previously failed write could be silently masked; old stored text could replace the newer in-memory value after a room switch. Track failures per existing scoped key, retain failed values in memory, report backup restoration failures. Memory recovery does not survive refresh/closure; download backups.
2. **P0 next:** attempt hydration is asynchronous and guarded only by scope equality; same-room stale hydration may replace the attempt list. Use a request generation token and merge by immutable attempt ID. Test rapid room switches, submit during hydration, refresh after pending attempt.
3. **P0 next:** a single state.pending slot describes only one pending attempt. finishGrade clears it and writes state.results[a.k] even for historical imported feedback. Model per-attempt status derived from stored snapshot/grade and select latest by submission timestamp. Test historical feedback after a newer retake, two pending assessments, retry failures.
4. **P1:** openLesson assigns current before asynchronous lesson loading; on failure selection and view may disagree. run retry closures can reference mutable globals. Capture scope, course, lesson and request identity, validate on completion. Separate operation status from navigation.
5. **P1:** library startup can clear restoration error after assigning problem; corrupt local state should be visible with explicit recovery, never silently reset. Upload catalog and blob writes span two stores, so test failed catalog persistence and retry. Review recovery for rejected IndexedDB open.
6. **P1:** progress calls submitted lessons completed even when subjective work is pending. Separate submitted and fully graded metrics; preserve ability to continue.
7. **P1:** live AI returns partially validated JSON; define per-task schemas and stable error codes, no arbitrary model actions or HTML. Do not expose answer keys as student-facing data. Local packs are inspectable by design.
8. **P2:** URL/view consistency, reader loading indicators, accessible error announcements and operation-specific cancellation. Keep independent read-only interactions responsive; only lock actions that conflict.
9. **P2:** multi-tab/cross-device conflict handling requires a separately designed storage migration, not an exam-week refactor.

## Retained SmartMed boundary (not modified)

- Auth chooser, facility login (facility kind/selection/demo/submit), patient login/sign-up, password recovery, authenticated route guard, Supabase session/role checks and sign-out: keep authentication distinct from form status.
- SmartMed demo useStored/useSession, fullscreen, visit notes and stock search/filter: local load/edit/save and view selection.
- Authenticated dashboard tab/query refresh, stock filter and adjustment form, notes editing, clinic schedule/stops, staff/location/medicine creation and profile save: input/edit/mutation/persist/error. TanStack Query already provides request lifecycle; do not duplicate it.
- Transfer request: pending → completed or rejected. Patient request: pending → fulfilled or declined. Inventory: quantity-derived in/low/out, alert generation, ledger updates. Server transitions in dashboard.functions.ts must be authorised and atomic; review transaction/idempotency in a separate SmartMed audit.
- Patient portal search mutation: idle → pending → success/error. Keep patient results scoped and avoid storing sensitive details in tutor traces.
- Generic Radix controls and React Query lifecycles already have component/library-managed states; do not replace them.

## UX / DX / AX contract

- UX: accurate saved/pending/error status, exact backups, recoverable errors, no lost drafts, no duplicate attempt on retry.
- DX: one owner per machine, named events and guards, pure reducers/selectors when extracting logic, effects only after a valid transition, test each edge and invalid event.
- AX: document state ownership, stable IDs, allowed events and error codes. Agents may propose teaching content or feedback only, never mutate answers, bypass auth or dispatch privileged events. For diagnostics use redacted scope/operation IDs and state names, not student answer text or source content.

## Release gates

Run dependency-free unit tests, existing app tests, production build, offline generator and Chromium acceptance suite. Add regression tests before each extraction; compare existing saved data and versioned v1/v2 rooms. Do not merge a failed workflow. Keep main and previous offline artifacts intact. No framework, database or storage-key changes in this branch.
