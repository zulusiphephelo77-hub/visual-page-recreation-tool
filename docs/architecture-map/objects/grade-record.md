---
type: object
status: verified
verified-at: 2026-12-09
source-revision: 92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d
---
# Grade record — feedback owned by a frozen attempt

## Why this shape
A grade is separately persisted; pending subjective marks stay pending and feedback cannot overwrite another attempt's immutable answers.

## Source of truth
[Latest graded result derivation](../../../public/exam-tutor/attempts.js#L117), [marking and prior-grade reread](../../../public/exam-tutor/attempts.js#L725), [guarded grade persistence](../../../public/exam-tutor/attempts.js#L787).

## Connected to
[Frozen submission](frozen-submission.md) is the parent; [submission/marking workflow](../processes/submission-marking.md) handles retries; the [AI boundary](../processes/ai-request.md) may supply subjective evaluation.

## If you change this
- **Hits:** partial marks, retry conflict checking, latest-attempt totals, feedback import and Results display.
- **Does not hit:** original submitted answer storage, which must remain frozen.

## Surfaces
Results and history; `grade/<attempt-id>` is a pre-existing storage identifier, not a proposed migration.
