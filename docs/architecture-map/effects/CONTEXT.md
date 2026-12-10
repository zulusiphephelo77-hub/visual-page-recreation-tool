# Change-impact router

Open the named card *before* editing. This is a one-hop index, not a duplicate description of the workflows.

| Proposed change | First card to inspect | Nearby contract |
| --- | --- | --- |
| Rename a subject or alter hash routing | [Subject workspace](../objects/subject-workspace.md) | [Lifecycle integrity](../../folio-lifecycle-integrity.md) |
| Import a file, move a file, fix extraction | [Document import](../processes/document-import.md) | [Study source](../objects/study-source.md) |
| Edit draft saving, submit, retry or retake | [Frozen submission](../objects/frozen-submission.md) | [Pending marking](../../folio-pending-marking.md) |
| Change feedback, grading or cumulative marks | [Grade record](../objects/grade-record.md) | [Submission process](../processes/submission-marking.md) |
| Change teaching renderer, visuals, packs or schemas | [Educational content](../objects/educational-content.md) | [State machines](../../folio-state-machines.md) |
| Change auth, gateway, live teaching or marking | [Authorised AI request](../processes/ai-request.md) | [Root rules](../../../AGENTS.md) |

**Incoming dependencies:** CI reads `scripts/folio*.mjs` and source paths; the Lovable-connected repository reads changes to main. Production source does not import this map. If a caller outside the repository relies on old paths, discover it before relocating anything.

**Check:** after updating a card, run `node scripts/folio-map-check.mjs` and the existing process tests. A map change cannot relax an invariant.
