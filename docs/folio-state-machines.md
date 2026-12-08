# Folio lifecycle contracts and incremental state-machine audit

Baseline: main 7a21d5b247c04a09ec2a152834bd0d168757f6f5. Scope: Folio tutor and integration boundaries. This is a source-level audit, not proof that every race occurs in production.

## Decision

Use small pure transitions and derived selectors, with effects at the existing browser-storage, IndexedDB and AI boundaries. Do not add a state-machine dependency, rewrite the UI, change existing IDs, or migrate storage. Maintain classic-script/offline bundling compatibility. Keep controls stable, expose precise status, preserve exact answers and make transitions reproducible by tests and future coding agents.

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

## UX / DX / AX contract

- UX: accurate saved/pending/error status, exact backups, recoverable errors, no lost drafts, no duplicate attempt on retry.
- DX: one owner per machine, named events and guards, pure reducers/selectors when extracting logic, effects only after a valid transition, test each edge and invalid event.
- AX: document state ownership, stable IDs, allowed events and error codes. Agents may propose teaching content or feedback only, never mutate answers, bypass auth or dispatch privileged events. For diagnostics use redacted scope/operation IDs and state names, not student answer text or source content.

## Release gates

Run dependency-free unit tests, existing app tests, production build, offline generator and Chromium acceptance suite. Add regression tests before each extraction; compare existing saved data and versioned v1/v2 rooms. Do not merge a failed workflow. Keep main and previous offline artifacts intact. No framework, database or storage-key changes in this branch.

## Drift audit — 2026-12-08

Audited main: f2a267d44ec1aee339f5e93fa481dcf2f5f20215.
PRs #9 and #10 are merged. PR #10 workflow 47935344136 completed successfully (READ, GitHub workflow metadata); this is not a fresh fault-injection run.
READ denotes inspected source or tests. GUESSED denotes an inferred, unreproduced failure scenario.
References to classic scripts below are relative to public/exam-tutor/ at the audited commit.

### Baseline P0/P1 reconciliation

| Baseline risk | Status | Source evidence and remaining work |
| --- | --- | --- |
| Per-key draft persistence | READ FIXED | attempts.js:10-24,133-148; app.js:66-72. Unit tests 54-85 cover independent failures and recovery. Unsaved memory does not survive browser closure. |
| Hydration generation and merge | READ FIXED | attempts.js:57-69,102-130 (PR #9). Scope, workspace and generation guards; merge by attempt ID. Unit tests 122-135. Submit-during-hydration and pending-refresh integration tests remain. Do not duplicate Section 2a implementation. |
| Single pending slot | READ PARTLY FIXED | attempts.js:73-97,115-130,375-395 (PR #10). pendingByTest and retake decisions isolate assessments; legacy fallback remains. Hydration rejection is swallowed before submission. GUESSED: failed history recovery with missing pending metadata may permit a duplicate. |
| Historical marking | READ PARTLY FIXED | attempts.js:118-124,334-347,532-546. Assessment-version and timestamp checks exist; equal timestamps have no consistent tie-breaker. Imported feedback can replace already awarded objective marks; automatic retries preserve awarded rows. Test older feedback after a newer retake. |
| Lesson navigation | READ STILL PRESENT | app.js:523-538. Selection changes before generation succeeds. GUESSED: failed load leaves selection and view inconsistent. |
| Retry ownership | READ PARTLY FIXED | app.js:126-145,509-520. Workspace and scope captured, but course, lesson and request identity are not fully scoped. |
| Restoration error suppression | READ STILL PRESENT | library.js:106-121,166-196; app.js:56-63. Changed-room navigation clears restoration error; fresh state can be saved after a failed restoration. GUESSED: unreadable workspace may be overwritten. Recommend P0. |
| Upload consistency | READ STILL PRESENT | library.js:291-330. Catalog failure removes in-memory metadata, not the persisted blob. Retry generates another ID. |
| Rejected IndexedDB open | READ FIXED | materials.js:8-31. Failed opens clear cached promise; writes resolve after transaction completion. Failed-open and aborted-transaction tests outstanding. Blocked upgrades lack explicit handling. |
| Progress semantics | READ STILL PRESENT | app.js:411-424; attempts.js:192-194; library.js:432-437. Submitted and partially marked lessons can be reported as complete or marked. Preserve Continue while separating coverage. |
| AI response validation | READ PARTLY FIXED | app.js:153-172,443-508; actions.js:33-49; src/lib/exam-tutor.functions.ts:73-80. MCQ validation exists; comprehensive task schemas, optional teaching-block validation, strict score validation and stable error codes remain. |

### Inventory ownership and coverage drift

READ: All original inventory rows name an owner or implicit representation; exclusive transition ownership is incomplete. In particular, current selection, view, results, pending metadata, error state, storage status and catalog metadata have multiple writers.

Existing coverage is source-inspected, not a claim of a newly executed test:
- Unit tests (scripts/folio.test.mjs): pack allocations/validation 12-51; draft failure recovery 54-85; marking memos and MCQ validation 88-120; hydration and merge 122-135; course replacement and archived grading 136-153; pending isolation and partial retry 155-190.
- Browser tests (scripts/folio-browser.mjs): offline lessons and mocks 34-46; draft persistence and backup 47-65; partial submission, external feedback and retake 66-81; theme and mobile width 82-91; subject folder/training and shared documents 92-128; subject creation, rename and upload 129-155.
- Route tests (src/test/app-routing.test.tsx:9-22) cover matching and route inventory, not bridge disposal or account lifecycles.

Missing dedicated coverage: host bridge disposal; startup corruption and migration; catalog failure; listing/filter empty states; navigation failure; stale pack loading; pack import persistence; upload rollback; extraction/decoding failure; IndexedDB open/abort; reader cancellation and URL disposal; live roadmap/lesson/assessment generation; lesson/mock failure; actual browser quota error; failed workspace restore; submit during hydration and pending refresh; failed marking across reload; timestamp ties; retake refresh; invalid backup/feedback; progress semantics; chat retry; scoped operation retry/cancellation; auth/rate-limit/gateway failure; per-task AI schemas; connectivity transitions; concurrent UI errors.

Additional machines (READ):
- Account sign-in/recovery and password reset: src/routes/auth.tsx:8-13; src/routes/reset-password.tsx:24-63.
- Subject identity/rename/version grouping: library.js:29-31,361-413,715-759.
- Document movement and memo association: library.js:687-699,780-787,798-807.
- Teaching preferences and relevant source retrieval: library.js:790-850.
- Revision priorities: library.js:474-486.
- AI rate-limit lifecycle: src/lib/exam-tutor.functions.ts:29-39.
- Pending reconciliation and partial marking retries: attempts.js:73-101,266-318.

### Additional risks

- READ: Imported-pack hydration uses scope-only guards and an unscoped rejection handler (library.js:197-210).
- READ: Pack import lacks rollback after catalog failure (attempts.js:608-622).
- READ: Memo association lacks persistence rollback (library.js:798-807).
- READ: Backup validation ignores unknown keys and defaults missing answers to blank (attempts.js:177-190). Full round-trip review deferred to Section 6.
- READ: Initial header claims saved before restoration (index.html:28). Runtime quota exercise deferred to Section 4.

### Next reviewed changes

1. P0: fail closed on history recovery before submission; retain original drafts and retry identity.
2. P0: protect corrupted workspace/catalog records from automatic overwrite.
3. P0: deterministic latest marked-attempt selection and objective marking integrity on feedback import.
4. P1: lesson selection rollback and scoped retry ownership.
5. P1: upload/catalog and pack-import recovery.
6. P1: separate submitted, partial and fully marked progress.
7. P1: validate each AI response task and optional teaching blocks.

Retain classic scripts, existing IDs and storage keys; no new dependency or migration. One reviewed change at a time, diff first. Do not equate source inspection with runtime verification. No live fault injection performed for this drift audit.

### Section 2b follow-up — history recovery gate

READ: the previous catch in attempts.js allowed a rejected history read to resolve without distinguishing failure from success. The new recovery gate requires a successful, current-visit hydration before a new snapshot is written. A superseded request cannot authorise submission. Missing listed snapshots and mismatched pending records fail closed. Retry keeps the captured snapshot ID and answers; recovery does not restore stale draft values. Existing pending snapshots remain authoritative. No storage keys, schemas, or course content changed.

New fault-injection unit cases cover failed reads, recovery of an existing snapshot, frozen new-snapshot retry, superseded reads, missing records and submission during loading. Full browser reload/failure injection, timestamp ordering, objective feedback integrity and corrupted workspace recovery remain separate reviewed work. CI results must be checked before merging.

### Section 3b follow-up — workspace restoration guard

READ: before this change syncLocation cleared the restoration error and save could serialise a fresh workspace over unreadable localStorage data. Recovery is now scoped to the failing workspace key. It blocks workspace writes and automatic pack initialisation, renders a separate recovery screen, and provides exact raw-record export (when readable), retry and library navigation. Validation checks basic persisted shapes while allowing missing legacy fields and preserving unknown fields. It is not a full persisted-schema validator. Recovery does not repair corrupt content or export separately stored draft/attempt data; those records are not deleted. A retry only clears the guard after a successful read and validation. No automatic reset, migration or storage-key changes.

Regression cases: conservative validation and scoped save guard (unit); invalid JSON, structurally invalid record, exact raw export, retry/reload/navigation, healthy subject access, repaired record recovery and built-in pack initialisation (offline browser). Catalog startup recovery, full nested schema validation and cross-tab conflicting writes remain separate work. CI required before merge.

### Section 3b follow-up — library catalog recovery

READ: library startup used a fresh catalog after restoration failure and allowed subsequent catalog writes. The recovery guard now prevents navigation and catalog/workspace saves until a valid catalog has been read. Invalid syntax, missing arrays and incompatible entries are rejected rather than normalised to an empty library. Original readable bytes are exportable; retry re-reads storage and does not register duplicate listeners. The catalog is published only after required startup persistence succeeds. Existing legacy migration now fills missing destinations only, never replacing an existing draft or workspace on retry. No new migration, keys, dependencies or content changes. Recovery requires successful reading/repair; it does not reconstruct missing metadata or export separately stored documents/submissions.

Added four unit cases and one offline browser scenario covering invalid syntax/shape, guarded saving, exact export, repaired catalog, and a migration quota failure followed by newer records. Full cross-tab conflicts and upload/pack-import transaction recovery remain separate. CI required before merge.

### Section 2b follow-up — deterministic historical results

READ: history sorting, pending reconciliation and summary selection previously disagreed on equal submission timestamps. They now share compareAttemptOrder (timestamp, then immutable ID), and both hydration and completed grading use refreshLatestMarkedResults. Latest means latest submission with a grade record (including partial grades), not latest arrival of feedback. Newer ungraded attempts do not erase the latest marked summary, archived versions cannot contribute to current totals, and a newer cached summary is retained if its snapshot has not been loaded. Equal timestamps are resolved using the recovered history. Existing history remains reviewable and exportable; no persisted record schema or key changes. Tests add tied/older/newer ordering, hydration repair of tied cached summaries, and historical feedback after retake with reload. This does not validate objective feedback scores or resolve cross-tab conflicts. CI required before merge.

### Section 2b follow-up — objective feedback integrity

READ: imported feedback previously validated row shape and allocation but could replace deterministic objective scores. It now recomputes protected scores from frozen answers only when the published assessment ID and unsigned content exactly match. A conflict rejects the entire import before confirmation or writing. Archived versions do not retain keys or reliable objective provenance, so all previously awarded finite marks are protected conservatively; previously pending marks can still be externally assessed with explicit disclosure. External text exports list protected scores without adding answer keys to frozen snapshots. The import also captures its selected attempt/workspace before asynchronous file reading and declines stale imports. Existing live AI marking paths, assessment formats, storage keys and schemas are unchanged. Tests cover MCQ, multiple selection, numerical scoring, edited drafts, archive preservation, mismatched same-ID content and actual browser rejection with exact grade/answer preservation. Existing archived ungraded marks cannot be independently verified without the original keys; no retroactive repair is attempted. CI required before merge.

### Section 3a follow-up — scoped lesson and assessment preparation

READ: openLesson and mock selection previously changed the current index before preparation, and ensureTest read mutable selection/course globals after awaiting AI. Preparation now captures workspace visit, scope, course object, lesson index and mock index. A visit/course-scoped request registry deduplicates concurrent lesson and assessment work; stale responses cannot publish. Selection commits only after successful preparation, with draft restoration for the original assessment. Failed selection retains the previous view (unless browser navigation supersedes it); retry validates the captured selection and rejects an obsolete retry closure. The generic coordinator still permits existing non-selection retries, and saves only its owning workspace. Existing mock and lesson IDs, storage keys and educational content are unchanged. No background network cancellation is introduced; obsolete responses are discarded. This does not cover all other AI operation owners or imported pack loading. Five fault-injection unit tests and an offline browser failure/retry scenario added. CI required before merge.

### Section 3c follow-up — document upload recovery

READ: addFiles previously assigned a new ID on every retry and left stored blobs behind when catalog writes failed. The queue now owns stable document metadata, extracted units and insert state. New sources use IndexedDB add (not put), so ID collisions cannot overwrite existing records. Catalog failure rolls back only the newly inserted unregistered source, and failed rollback keeps its original ID for registration retry. Completed queue entries are removed only after catalog persistence succeeds. The captured destination and catalog are checked before registration. Five fault-injection unit tests and one offline browser scenario cover extraction and insert failure, catalog rollback, cleanup failure, collision protection, multiple-file retry and reload after successful recovery. No old orphan records are deleted, and no persistent upload journal or cross-tab transaction is introduced. In-memory retry is lost on browser closure or abandoning the operation; an interrupted two-store commit can still leave an orphan in that case. Pack import recovery is separate. CI required before merge.

### Section 3c follow-up — imported study pack recovery

READ: pack import previously used put, registered metadata without rollback, and could navigate only after an unguarded asynchronous write. Import now validates before insert, captures one stable identity and catalog, uses insert-only add, and rolls back only its own unregistered record. Failed cleanup retains that identity for retry. Registration precedes route publication, which respects a changed browser hash. Imported-pack loading is scoped to the exact workspace visit and deduplicated; obsolete results/errors are discarded, missing or invalid packs have a retry/exit screen, and successful initial loading hydrates draft and attempt history. Existing offline workspace plans retain their previous restore path. Seven fault-injection unit cases and an offline import/read failure, retry, assessment and reload scenario added. No dependencies, storage keys or content changes. Recovery of abandoned imports across closure, existing orphan scans, cross-tab conflicts and comprehensive schema validation remain separate work. CI required before merge.

### Section 3d follow-up — accurate progress reporting

READ: submittedKeys and overview previously conflated submission with completion and partial results with fully marked results. A shared courseProgress selector derives six exclusive statuses from current-course assessment keys, latest matching submission, cached legacy summaries and draft values. An ungraded retake remains pending even when a previous marked attempt contributes to cumulative totals. Archived assessment IDs and out-of-range keys are excluded from current history selection. Lesson and mock progress are displayed separately in the roadmap, overview, mock list and results; learners can continue after submission even if marks are pending. Ready means cached lesson or published assessment, not evidence of reading the lesson. The legacy results fallback uses reviewed allocation and labels provisional percentages. Missing legacy markedMax derives from awarded rows; unknown coverage is not assumed full. Cumulative score retains the latest marked submission policy, based on reviewed marks in those summaries, not the latest ungraded retake. No changes to stored marks or schemas. Four unit cases and expanded offline browser partial-to-full progression coverage added. No explicit reading-completion tracking, cross-tab reconciliation or comprehensive legacy grade validation introduced. CI required before merge.

### Section 3e follow-up — generated teaching response validation

READ: live content was previously validated only at the JSON-object level on the server and partially at client publication. New task-specific server envelope schemas cover chat, transcription, digest, roadmap, lesson, test and mock; the client enforces nested teaching fields, rectangular tables, interactive step structures, practical numeric keys, existing MCQ rules, safe total allocation and stable generated IDs. Client projections retain supported content only, preventing model-supplied course flags, identities or unexpected controls from becoming state. Local bundled lessons and authentic pack formats retain their existing validation path. Invalid content is rejected before course/lesson/assessment publication; malformed client responses have AI_RESPONSE_INVALID. Six unit cases and a mocked-bridge offline browser scenario added. This validates structure, not factual accuracy or source truth. Strict marking validation, server error-code propagation and full service-failure classification remain the next reviewed change. CI required before merge.

### Section 3e follow-up — strict AI marking and service errors

READ: gradeRows previously clamped invalid scores; live legacy marking could replace deterministic scores and first-time training failures silently left partial grades. Strict row validation now rejects missing/duplicate/unknown keys, invalid scores and nonzero blank marks, preserving fractional credit. Automatic live marking requests only unresolved written rows from the frozen attempt, protects prior marks and local objective results, and validates feedback insights before applying any AI rows. Same-ID content mismatch and obsolete workspace/course visits are rejected. Initial failures preserve local grades and explain the pending-mark failure; retry failures preserve the previous result. External feedback shares strict row checks and existing objective guards. Server validates marking envelopes against the requested keys and allocations and classifies service failures; client retains error codes. Six unit cases and offline invalid-import browser coverage added. No new dependencies or storage keys; no retroactive grade repair. Academic accuracy of subjective feedback and actual paid-gateway/auth failures remain unverified. CI required before merge.

### Section 6 follow-up — strict draft backup restoration

READ: missing or null backup answers previously defaulted to blanks, unknown keys were ignored, and stored draft reads accepted arbitrary parsed values. Complete exported folio-draft-v1 backups already contain every leaf, including explicit empty strings and arrays. Restoration now requires the exact complete key set and validates all values before confirmation or writes; correct scope, assessment ID and unsigned assessment content remain mandatory. The file read captures workspace visit, selection, view, hash, generation and existing draft; obsolete reads and edits during reading cannot overwrite current work. The complete accepted draft becomes authoritative in memory before per-key writes; failed writes retain exact values and trigger the existing warning. Invalid persisted answer values flag a read failure without replacing memory or deleting raw storage. Seven unit cases and expanded browser invalid/valid backup round-trip coverage added. No new storage keys, dependencies or format changes. This is not an atomic multi-key transaction; failed writes remain recoverable only in memory until saved or backed up. IndexedDB fault testing, startup saved-state accuracy and cross-tab conflict handling remain separate. CI required before merge.

### Section 4 follow-up — browser storage status and workspace write recovery

READ: the initial header claimed a saved state before startup, a single workspace-write Boolean could mask another room's unsaved metadata, and failed history hydration did not affect the header. Startup now begins with a checking state; the saved indicator accounts for unresolved per-key draft failures, detached per-workspace write snapshots, current-visit history loading/failure and protected restore errors. Returning to an unsaved workspace restores its newer metadata in a new visit object rather than reading stale persisted bytes. Successful saves clear only their own workspace entry. Four unit cases and a Chromium scenario injecting QuotaExceededError at Storage.prototype.setItem cover independent failures, subject switching, exact backup, recovery and reload. Injection is deterministic fault simulation, not physical disk exhaustion. No keys, dependencies or persisted schema changes. Unsaved snapshots remain in memory only; cross-tab writes, general catalog mutations, blocked IndexedDB opens and full durable transaction recovery are separate. CI required before merge.

### Section 5 follow-up — IndexedDB and immutable submission recovery

READ: blocked opens previously had no recovery handler; transaction completion was already required. The connection owner now rejects blocked and failed opens, closes late abandoned successes, clears only its own cached connection on version change/unexpected close, and rejects transaction creation, request and abort failures. Frozen attempts use insert-only add; an existing ID is reusable only if its entire snapshot is identical. Hydration validates recovered scope, snapshot structure, exact answers, grade allocation, keys, totals and coverage before merging any history. Legacy missing schema/coverage fields are accepted where recoverable, without rewriting raw records. Six regression cases and a native Chromium transaction-abort/duplicate-insert scenario added. Existing simplified test fixtures were expanded to valid stored records; no existing assertions removed. No database migration or key changes. Cross-tab concurrent grade updates, retroactive data repair and physical disk exhaustion remain outside scope. CI required before merge.

CI correction: workflow 47970690490 failed four recovery tests (84/88 passed). The new assessment-key regular expression contained double-escaped digit classes and rejected legitimate lesson identifiers. Use explicit ASCII digit classes and require a string key; add a regression for actual lesson/mock identifiers and malformed keys. No validation or existing assertions relaxed. Re-run the complete release gate.

### Section 7 follow-up — authentication and host lifecycle

READ: the root auth subscription could throw during initialization, password-reset readiness stayed true on sign-out, rejected password updates lacked a catch, and the host bridge cleanup removed the global without verifying ownership. Optional auth subscriptions now fail independently of local study and ignore obsolete callbacks. The host installs a unique visit-owned bridge, checks ownership during cleanup, and discards responses after disposal. Password reset requires a current session, clears sensitive fields on identity changes, rechecks the session before updating, ignores obsolete outcomes and handles rejected updates; existing signed-in users retain the ability to update their own password. Account recovery provides explicit navigation back to local study. Supabase server authentication, CSRF, allowlist, auth storage and offline formats remain unchanged. Component tests mock the auth SDK and server RPC; they do not verify real account recovery, deployment headers or live gateway access. Source inspection of the tracked environment file found only publishable Supabase keys and public configuration; production bundle/credential verification remains part of the performance/release audit. CI required before merge.

### Section 8 follow-up — lazy built-in course copies

READ: sds600-v2.js depends on the original v1 pack; the memo and modes depend on v2. Deleting either original content file would break existing rooms. Three practice-mode copies and the training copy were constructed eagerly during startup. Enumerable lazy accessors preserve the existing modes API and build each requested pack once; the training factory caches on first access. Library selection reads labels without constructing content. Executed the pre-change and revised course builders and compared all four complete JSON outputs: exact equality, with complete-pack cloning reduced from five to one at script initialization (four deferred). A unit regression measures the clone count, cache identity and golden serialized fingerprints; offline browser checks retain course counts, mock totals and identities. Existing training assertions now call the lazy factory. No educational content, assessment IDs, storage keys, dependencies, or assets removed. This optimizes construction, not download size; actual memory and load-time improvements remain unmeasured. Broader UI dependency and generated-artifact cleanup requires separate reference verification. CI required before merge.

### Section 9 follow-up — narrow-screen reflow and keyboard navigation

READ: mobile CSS hid all question jump links, the skip link used the workspace router's hash, scrollable study tables lacked keyboard focus, and full renders could remove focused tab controls. Question links now use an expandable navigation region with spoken answered/partial/unanswered labels, wide tables have keyboard-focusable scroll regions and header scopes, skip navigation preserves the exact workspace hash, hash navigation focuses the selected tab, and dialog cleanup restores its opener or falls back to main when the opener was removed. Clipboard fallback does not open a stale workspace dialog. Mobile controls gain 44px minimum heights and long content wraps without forcing page-wide horizontal scrolling; wide tables retain their own horizontal scroll. Browser regression exercises 320, 360, 768 and 1280 CSS-pixel widths, long text, keyboard jump/skip, drawer Escape and focus return. Existing mobile screenshots and assertions retained. No data or dependencies removed. This is targeted reflow/keyboard testing, not full WCAG conformance or physical-device verification. CI required before merge.

### Section 7/9 follow-up — measured resource budgets

READ: PR 28 workflow 47975047872 emitted 638.10 kB main hosted JS (189.23 kB gzip), 2.07 kB auth JS (0.97 kB gzip), 72.06 kB CSS (12.31 kB gzip) and 289035-byte standalone HTML. The host now imports the tutor RPC module only on invocation and checks bridge ownership again after module loading. Existing server authentication and root auth subscription remain intact; this does not establish that the entire Supabase SDK is deferred. External Google Fonts links were removed and system fonts selected. Answer progress counts leaves in one pass and updates existing navigation only when answer coverage changes; exact per-key persistence remains synchronous. New browser checks prove unchanged progress control identity and saved answer bytes during ordinary typing; host tests cover disposal during deferred loading. The release gate measures all emitted client JS/CSS compressed sizes and standalone HTML bytes with explicit budgets of 210000/15000/320000 bytes respectively, uploads the report and records offline startup timings and optional Chromium heap observations. The baseline is rounded CI log data; total assets are not initial route transfer size, and timings are diagnostic rather than hardware-independent pass thresholds. No dependencies or storage changes. SDS600 retirement requires universal fixtures and legacy record recovery first. CI required before merge.

### Section 9 follow-up — universal learner acceptance

The existing acceptance gate relies heavily on bundled statistics packs. Add four test-only fixtures in computer science, biology, accounting and history, each using an actual user-created folder and uploaded text source. A deterministic mock of the existing host bridge verifies source identity on each request; no paid gateway or credentials are needed. Exercise source-based chat, generated roadmap, teaching sections, assessment controls, backup restoration, deterministic objective scoring, pending practical marking and retry, revision, refresh and independent frozen history. Check that other subjects' source markers never enter the current request and assert zero network requests or uncaught browser errors. All legacy tests remain intact; fixtures do not appear in production. READ: live roadmap validation currently omits mock descriptors while Mock Exams reads plan.mocks only; roadmap can expose its fallback exam, but the separate Mock Exams tab needs a follow-up. No real AI teaching quality, physical-device performance or multi-tab conflict claims. SDS600 retirement still requires compatibility/recovery work. CI required before merge.

### Universal mock examinations — shared availability and independent review

READ: generated roadmaps had a fallback exam while the Mock Exams tab showed none; request validation and progress each had separate fallback rules. One availableMocks selector now owns slots for the roadmap, Mock Exams, request validation and progress. Explicit saved lists (including empty lists) retain their order and identity; legacy single-paper objects remain supported, and generated courses without a list expose a subject-specific on-demand mock. Offline courses without papers do not inherit regression questions. The final lesson's action opens Mock Exams. Existing prepared papers display their actual title and marks; completed mock review selects its saved attempt, with explicit retake decisions respected. Existing mock/mock-N keys and storage formats unchanged. Three unit tests and a universal Biology browser scenario cover failed generation and retry, source isolation, distinct lesson/mock answers, deterministic scoring, cumulative totals, review and reload. No paid calls, dependency or learner data changes. Full real AI exam quality remains unverified; CI required before merge.

CI correction: workflow 47979711603 passed unit, React, build and resource checks but failed the existing responsive table-focus assertion (folio-browser.mjs:252). READ: the drawer close listener unconditionally refocused its opener even if the browser had already restored focus and the learner had moved elsewhere. GUESSED: a queued native dialog close event caused this timing-dependent failure; the log proves the focus loss but not its event ordering. Guard close cleanup against reopening and preserve meaningful focus outside the dialog. Wait for close cleanup before the existing opener assertion, and add a deterministic native close-then-focus regression without removing the original per-viewport focus checks. Rerun the full gate.

### SDS600 retirement phase 1 — optional legacy archive

READ: restoreCatalog created a built-in statistics folder even for fresh profiles; renderSubjectFolders manufactured that folder if absent and excluded imported statistics packs by name. Fresh catalogs now contain no compulsory subjects, with an empty-state explanation. Existing catalog records remain byte-for-byte unchanged. A legacy folder, if already present, appears separately as Previous study archive, and the optional recovery control can explicitly register the original folder ID when missing. Registration commits the catalog before navigation and rolls back its exact addition on failure. The original pack namespaces, direct routes, shared documents, lesson/test IDs, drafts, attempts and memorandum lookup are not migrated or deleted. Imported courses use the generic discovery rules, including statistics. Four unit cases cover empty startup, explicit recovery, failed registration and old catalog preservation. Existing legacy browser tests explicitly activate the archive before exercising the original checks; universal tests assert an empty initial library and no automatically created statistics folder after learning four subjects. Scripts remain bundled until a later retirement step removes the production dependency and verifies recovery without them. No storage-key or dependency changes. CI required before merge.

CI correction: workflow 47981627371 failed 22 of 97 unit tests because an extra closing brace after activateLegacyArchive prevented library.js from parsing. Removed the redundant brace. Parsed the complete corrected source and executed direct runtime assertions against the actual course, app, attempts and library scripts for empty startup, archive activation, failed catalog write rollback, existing catalog preservation and imported-course discovery. All direct assertions passed; full CI still required. No assertions removed.

### Permanent engineering contract

AGENTS.md requires validation before durable writes and publication, truthful save indicators, recoverable terminal states, explicit ownership and transitions for workflows with more than two modes, and same-commit documentation updates for lifecycle changes. These are review requirements, not evidence that every existing workflow already satisfies them. Existing unit, build and offline browser gates remain mandatory.

### Submission commit ownership

After the frozen attempt write or pending-record read completes, submission publication rechecks workspace identity, scope and assessment identity. A committed attempt remains recoverable in its original workspace; a superseded visit must not publish it or start grading in another workspace.

### Concurrent write protection and simultaneous errors — PR 47

READ: finishGrade previously used an unconditional put; a stale marking or import operation could replace a more recent grade. The grade writer now owns a compare-and-write guard inside one IndexedDB readwrite transaction. It compares the validated durable grade with the grade observed by the operation, rejects a changed or missing baseline with GRADE_WRITE_CONFLICT, and publishes only on transaction completion. Marking retry re-reads the durable result before preparing remaining marks. Feedback import conflict requires reviewing the newer grade before retrying; original submission and grade remain untouched. No schema or key change.

READ: per-answer writes previously overwrote the latest localStorage value regardless of the bytes observed at restore or previous write. Draft saves now check those bytes, retain the exact unsaved value and expose a backup-first recovery message on conflict. This is optimistic detection, not an atomic cross-tab compare-and-swap: simultaneous localStorage reads/writes can still race. Workspace/catalog writes and multi-device synchronisation remain out of scope; do not claim full cross-tab safety. No draft keys or values migrated.

READ: the toast region previously replaced each message and the shared problem string could hide another reported failure. Distinct concurrent notices are shown together until expiry; reported errors append without changing the existing scoped retry. Navigation and starting a new operation still clear the operation's previous error. Tests exercise conflicting grade transaction, transaction completion, stale answer detection and exact unsaved recovery, and simultaneous notices/errors. Full real-browser multi-tab conflict and hosted verification remain required. CI must pass before merging.

### Workspace and catalog write conflicts — PR 48

READ: save and catalogSave previously replaced entire localStorage records without comparing the bytes read during restoration. Workspace ownership is now the observed raw record per scoped key; a differing current value blocks replacement and retains detached unsaved metadata. Unrelated successful saves cannot clear conflict status. A matching baseline or identical candidate permits retry. Recovery offers export of unsaved metadata and failed answer writes, and retry for the current workspace; it never automatically discards or merges competing work.

READ: catalog restoration now records the original bytes and rechecks fresh catalog creation after legacy migration. Catalog save compares its observed bytes before replacing them. A conflict retains the rejected candidate as metadata for export; subsequent catalog saves fail closed until an explicit reload validates the latest stored catalog. Existing rollback behavior stays intact, including rollback of a failed memo association. Reload publishes the current catalog without writing it; the learner may need to reapply a change or select an original file again. Metadata export is for manual recovery, not a full backup of source blobs or a new import format. No learner storage keys, IDs or schemas change.

Both checks are optimistic, not atomic compare-and-swap. GUESSED: an interleaving between the check and setItem can still race; full atomic protection needs a separately reviewed asynchronous coordination design. Four additive unit regressions cover stale workspace, independent failures/export and retry, catalog conflict and failed reload, and fresh catalog creation race. Existing CI gates required; real multi-tab coverage remains outstanding.

### Multi-tab browser verification — PR 49

READ: the existing browser gate covers native transaction aborts and duplicate inserts, quota failures, and recovery but does not open a second page sharing the same durable records. Add an independent offline Chromium suite with two pages in one fresh browser context, exercising conflicting catalog creation and export/reload, conflicting draft and workspace writes and exact recovery downloads, a shared frozen partial submission, and rejected stale feedback import after a newer durable grade. Verify the committed grade and frozen answers survive reload, and require zero network requests or uncaught errors. Save screenshots and a structured report with the existing CI artifact. All previous tests and production code remain unchanged. This tests ordered cross-tab conflicts, not atomic localStorage compare-and-swap, physical-device behavior, or the hosted application. CI must run before declaring the new scenarios passed.

CI correction (run 48061997052): all earlier unit, build, offline and universal checks passed; the new browser suite timed out waiting for the catalog recovery download at line 64. READ: failed create/rename handlers roll back catalog mutations but leave the modal open, making the recovery actions behind it unavailable. Close the folder modal on catalog conflict only, after the rejected candidate is retained; ordinary quota failures still leave the form available. Add a browser assertion that the modal is closed, without removing the actual download check. Reopen the first page in a fresh page rather than using a same-document hash navigation to guarantee catalog restoration before importing the fixture. Full CI rerun required.

### Scoped explicit write-conflict recovery — PR 50

READ: the workspace retry guard rejected stale saves but offered no in-app way to abandon only the failed workspace candidate; the recovery panel also appeared only for failed workspace writes, not draft-only failures. Add a persistent recovery region refreshed when save status changes, including draft-only export. The current workspace owns its reload action: on explicit confirmation, read and validate the latest durable metadata before replacing the visit, skip the old visit's exit save, establish the new observed bytes, and clear only that workspace's failed metadata. Keep failed answer writes and unrelated workspace failures. A corrupt/missing record refuses recovery without changing the candidate. Existing history hydration creates a fresh owner and recovers immutable submissions; normal subsequent saves still use the optimistic byte guard.

For the exact current assessment, explicit confirmed draft recovery reads and validates all conflicting saved answers before publishing any replacement in memory. Only those conflicting keys lose their failed-write entries, and no durable answer is written by this action. Missing/corrupt saved answers refuse the entire recovery. The learner can export the rejected values before explicitly discarding them; unrelated failures remain visible. Tests add all-or-nothing draft validation, scoped workspace preflight, and real two-tab reload and draft-only export assertions. No existing test removed, no key or schema changes. CI required; atomic cross-tab locking remains out of scope.

### Page exit protection — PR 51

READ: failed workspace, draft and catalog writes retain memory-owned candidates; no beforeunload listener previously warned before a refresh or closing the page. Add a single dynamically registered beforeunload handler, owned by the page, whenever any failed-write candidate exists (including unrelated rooms), a catalog conflict remains, or a submission is in progress. Recompute on save-status transitions and submission entry/exit; recheck on event dispatch; remove when all such risks resolve. A read-only restoration failure is not itself unsaved work. The handler performs no writes, exports or asynchronous work. Recovery UI explicitly advises downloading unsaved data before leaving; native prompts are browser-dependent and cannot guarantee preservation if the user leaves or the browser terminates. Ordinary catalog failures that roll back a form change and in-flight non-submission operations are outside this guard's scope. Two new unit tests and additive browser assertions exercise activation, independent failure ownership, and release after scoped recovery. Browser tests dispatch a cancelable beforeunload event to verify the real registered handler, not native prompt rendering. No new storage, dependencies or changes to learner records. Existing CI gates remain mandatory.

### Failed frozen submission recovery — PR 52

READ: submit preserved its snapshot in the generic retry closure, but navigation clears that closure; after a rejected or unverified insert, a new submit could capture edited answers and generate a different ID. Retain the exact frozen candidate in a page-owned map keyed by workspace, assessment position and complete assessment ID before attempting the durable insert. A subsequent submit reuses that candidate, checks the original assessment version, and refuses to consume it if a different saved submission is pending. An identical verified insert (including acknowledgement recovery) releases the candidate before publication; the existing visit guard still controls publication. No change to the persisted attempt format or existing ID allocation. History-read failure before any insert remains governed by the existing retry closure. A pending insert candidate keeps the saved indicator and exit warning active even after leaving the room. Export is independent of the active assessment; explicit confirmed discard removes only the memory-owned copy and invalidates the generic retry, never deleting a committed record or changing a draft. This is not a crash-persistent queue, nor a cross-device duplicate-submission lock. Add unit regressions for returning to a room and a different pending attempt, and extend the offline browser scenario with an injected insert failure, export, edited draft and same-ID retry. Existing tests retained. CI required before merge.
