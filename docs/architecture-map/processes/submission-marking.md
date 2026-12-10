---
type: process
status: verified
verified-at: 2026-12-09
source-revision: 92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d
---
# Assessment submission and marking

## Input
Current assessment draft scoped to a [subject workspace](../objects/subject-workspace.md).

## Movement
1. [Submit](../../../public/exam-tutor/attempts.js#L859) freezes original questions and exact answers.
2. [Persist the immutable attempt](../../../public/exam-tutor/attempts.js#L227) with a same-assessment history guard.
3. Check the write completed (not merely the IndexedDB request); recover the same attempt ID on retry.
4. [Grade only the saved attempt](../../../public/exam-tutor/attempts.js#L746), retaining prior valid marks.
5. [Persist grade separately](../../../public/exam-tutor/attempts.js#L808) with a conflict guard; publish Results only for the owning visit.

## Output
Immutable [frozen submission](../objects/frozen-submission.md) and independent [grade record](../objects/grade-record.md), or a recoverable pending state.

## Check
History-conflict, stale-navigation, marking retry, exact backup and cross-tab regression tests must pass before merge.

## If you change this
- **Hits:** draft snapshot, pending history, retry, grade persistence, result summaries.
- **Does not hit:** file extraction or original document bytes.
