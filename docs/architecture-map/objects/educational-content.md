---
type: object
status: verified
verified-at: 2026-12-10
source-revision: 77f65db5f4ba794aefb404dac626559c0ac672a8
---
# Educational content — validated lessons, visuals, packs and identifiers

## Why this shape
Generated roadmaps, lessons, visualisations, assessments and portable study packs must be validated before publication, rendered safely without executing HTML/JavaScript, and kept strictly separate from student answer storage.

## Source of truth
[Roadmap validation](../../../public/exam-tutor/app.js#L290), [teaching and visual validation](../../../public/exam-tutor/app.js#L440), [generated assessment validation](../../../public/exam-tutor/app.js#L1006), [reusable visual and section renderer](../../../public/exam-tutor/app.js#L1380), [lesson and mock progression selector](../../../public/exam-tutor/attempts.js#L514), [portable study pack export and schema](../../../public/exam-tutor/attempts.js#L1082).

## Stable identifiers
- `localStorage`: catalog `folio.library.v2`; workspace metadata `folio.room.<kind>.<id>` (omits `answers` and `files`); per-leaf drafts `<scope>/draft/<encodedTestId>/<leafKey>`.
- `IndexedDB` (`folio-tutor-materials`, store `sources`): uploaded files `<docId>`, course digest `index-<courseId>`, imported packs `pack/<packId>`, immutable submissions `attempt/<scope>/<uuid>`, separate grades `grade/<attemptId>`.
- Validated interchange schemas: `folio-pack-v1`, `folio-draft-v1`, `folio-attempt-v1`, `folio-feedback-v1`.

## Connected to
[Subject workspace](subject-workspace.md) owns active course pointers; [authorised AI request](../processes/ai-request.md) validates server envelopes before returning content.

## If you change this
- **Hits:** structured teaching renderer, safe math slider evaluator, MCQ-only training enforcement, progression state badges, portable pack export/import and server Zod schemas.
- **Does not hit:** student draft keys, [frozen submission answers](frozen-submission.md), [grade records](grade-record.md) or legacy SDS600 archive bytes.

## Surfaces
Teach, Roadmap, Assessments, Mock Exams, Revision, Chat and portable study packs; browser storage and validated schemas remain authoritative.
