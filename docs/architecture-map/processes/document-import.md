---
type: process
status: verified
verified-at: 2026-12-09
source-revision: 92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d
---
# Document import — file to subject source

## Input
Selected learner file and existing [subject workspace](../objects/subject-workspace.md).

## Movement
1. [Queue and verify upload ownership](../../../public/exam-tutor/library.js#L738) before accepting a file.
2. [Extract supported document units](../../../public/exam-tutor/materials.js#L67); preserve original bytes and processing failures.
3. [Register document and durable source](../../../public/exam-tutor/library.js#L801); [add files](../../../public/exam-tutor/library.js#L905) with owner checks and recovery.
4. Retrieve only [relevant excerpts](../../../public/exam-tutor/library.js#L1696) for subsequent teaching.

## Output
A discoverable [study source](../objects/study-source.md) in its original subject, or a recoverable error; never an invented successful upload.

## Check
Durable transaction success and catalog ownership precede a saved indicator. Existing upload recovery and universal browser tests are required.

## If you change this
- **Hits:** upload queue, storage, catalog, reader and extraction; tests for interrupted upload.
- **Does not hit:** frozen submitted assessments.
