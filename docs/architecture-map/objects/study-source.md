---
type: object
status: verified
verified-at: 2026-12-09
source-revision: 92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d
---
# Study source — local uploaded material

## Why this shape
The original file and extracted units must be associated with the owning subject without treating an upload button as successful durable storage.

## Source of truth
[IndexedDB open and storage transaction](../../../public/exam-tutor/materials.js#L12), [transaction completion](../../../public/exam-tutor/materials.js#L43), [upload registration](../../../public/exam-tutor/library.js#L801), [relevant source retrieval](../../../public/exam-tutor/library.js#L1698).

## Connected to
[Subject workspace](subject-workspace.md), [document import](../processes/document-import.md), and [authorised AI request](../processes/ai-request.md) for online extraction when needed.

## If you change this
- **Hits:** source persistence, extraction, catalog registration, reader, relevant excerpts and recoverable upload errors.
- **Does not hit:** already frozen [submission answers](frozen-submission.md). A file move is not an answer rewrite.

## Surfaces
Browser document library and extraction/reader; IndexedDB remains authoritative.
