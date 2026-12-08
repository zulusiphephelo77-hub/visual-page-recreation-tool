# Pending submission and marking ownership

A published assessment version owns a pending submission lookup, keyed by the complete test ID (not its lesson position). Existing IndexedDB attempt and grade records remain authoritative. Legacy single-pending metadata is reconciled from history when a room opens. A retake records the last attempt ID that must not be automatically resumed, even after refresh. Older submissions remain available for marking from history.

- Unsubmitted draft → frozen attempt → stored → awaiting grading → graded / partial.
- Failed grading: retry the same saved ID; do not read edited draft values.
- Partial grade: keep all awarded rows, request remaining marks if authorised online AI is available, report failures without replacing the previous grade.
- Explicit retake: dismiss automatic resume for that assessment only; other assessment pending IDs remain unchanged.
- Completed grades never need repeated AI evaluation.
- Review of older attempts uses original assessment lesson context rather than the currently selected lesson.
- Existing offline courses continue to use local scoring and external feedback for practical answers. No network service or paid dependency is added.

Test legacy migration, independent pending records, retake refresh, local marks preserved on retry, correct lesson context, and the full existing offline acceptance suite. The browser test now reads the URL from Playwright rather than using the Node.js-global-inaccessible location object.

Remaining: cross-tab storage conflicts, storage failure reporting during hydration, archived course content recovery, scoped document/lesson operation cancellation and stronger AI schema validation.

PR 62: failed history preflight now retains a frozen candidate before any attempted insert. If an earlier saved pending submission is recovered, mark that original submission first while keeping the never-inserted candidate available for download/retry or explicit discard. An attempted insert or imported candidate retains the stricter conflicting-pending rule.

PR 63: grade persistence and Results presentation have independent owners. A committed grade remains in the original history even if the learner changes route or selection; only the original presentation may select Results or prefetch. A submission committed during navigation remains pending without starting a new marking request.

PR 71: new inserts compare observed same-assessment attempt IDs within the same IndexedDB transaction as the insert. A changed history aborts without overwriting either submission; the frozen candidate remains downloadable and must not silently rebase its first insertion baseline. Explicit retakes using current history remain admissible. Existing identical-ID acknowledgement recovery remains unchanged.

PR 72: known conflicting candidates expose a read-only saved submission review action instead of the frozen retry button. Review refreshes history, selects the original assessment's saved result, and retains unsaved answers without starting grading. Reimporting identical backup content into a live candidate preserves its original insertion baseline and conflict state.

PR 73: a Results retake refreshes submission history without restoring drafts. New same-version history requires renewed explicit retake consent; a retained frozen candidate blocks retake until resolved. The original selection owns the transition and the atomic insertion guard still applies.
