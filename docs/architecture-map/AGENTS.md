# Folio architecture map

This is a **navigation catalog**, not a second specification. Read only the branch needed for your change.

- [Workspace contract and evidence rules](CONTEXT.md)
- [Subject workspace](objects/subject-workspace.md) — library identity, routing and scope.
- [Study source](objects/study-source.md) — document storage and extraction.
- [Frozen submission](objects/frozen-submission.md) — immutable learner answers.
- [Grade record](objects/grade-record.md) — marking separately from answers.
- [Educational content](objects/educational-content.md) — validated lessons, visuals, packs and storage identifiers.
- [Document import](processes/document-import.md) — file to subject source.
- [Submission and marking](processes/submission-marking.md) — durable snapshot to grade.
- [Authorised AI request](processes/ai-request.md) — browser-to-server trust boundary.
- [Change-impact routing](effects/CONTEXT.md) — what a proposed edit hits.

Start with [root AGENTS.md](../../AGENTS.md) for mandatory rules and [state-machine contract](../folio-state-machines.md) for detailed transition history. Verify map references against the current code before changing it.
