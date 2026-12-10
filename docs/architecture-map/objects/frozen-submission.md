---
type: object
status: verified
verified-at: 2026-12-09
source-revision: 92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d
---
# Frozen submission — immutable assessment answers

## Why this shape
A submitted assessment preserves exact answers and a stable attempt ID even if navigation changes or later marking fails.

## Source of truth
[Durable insert with history guard](../../../public/exam-tutor/attempts.js#L227), [scoped history hydration](../../../public/exam-tutor/attempts.js#L243), [submission entry](../../../public/exam-tutor/attempts.js#L858), [IndexedDB transaction completion](../../../public/exam-tutor/materials.js#L43).

## Connected to
[Subject workspace](subject-workspace.md) identifies scope; [grade record](grade-record.md) evaluates but never edits it; [submission/marking workflow](../processes/submission-marking.md) orders durable operations.

## If you change this
- **Hits:** draft snapshot, duplicate detection, simultaneous-tab history guard, retry, backup/export, historical results.
- **Does not hit:** course-content generation. Updating lessons must not modify old submitted questions or answers.

## Surfaces
Assessment review, retry and export; immutable IndexedDB attempt record.
