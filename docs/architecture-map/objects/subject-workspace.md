---
type: object
status: verified
verified-at: 2026-12-09
source-revision: 92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d
---
# Subject workspace — library visit scope

## Why this shape
A library selection determines the active subject visit; changing its route cannot transfer answers or attempts to another subject.

## Source of truth
[Library startup](../../../public/exam-tutor/library.js#L538), [route selection and scoped key](../../../public/exam-tutor/library.js#L618), [workspace persistence](../../../public/exam-tutor/app.js#L85).

## Connected to
[Study source](study-source.md) records belong to a subject; [frozen submission](frozen-submission.md) carries its original scope. The [document import process](../processes/document-import.md) checks ownership.

## If you change this
- **Hits:** subject routing, workspace hydration, draft ownership, historical-attempt scope, imported-pack recovery.
- **Does not hit:** the server-side [AI authorisation](../processes/ai-request.md) allowlist. Client routing must never grant paid inference.

## Surfaces
Library navigation and saved browser records; no source of truth in this map.
