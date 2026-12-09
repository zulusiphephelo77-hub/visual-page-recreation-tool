<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Rules

- Folio is a universal personal tutor. Preserve subject isolation, study content, exact answers, assessment identities and immutable submissions.
- Keep Supabase authentication, CSRF and the server-side AI allowlist. Offline study does not require authentication.
- Enforce MCQ theory training and local objective marking. Preserve authentic examination formats and existing attempts.
- Run the existing unit, build and offline browser tests before merging. Never introduce paid services without approval.

## Lifecycle integrity requirements

- Read docs/folio-state-machines.md, docs/folio-lifecycle-integrity.md and docs/folio-pending-marking.md before changing lifecycle code. Update the state-machine documentation in the same commit as any transition or ownership change.
- Separate validation, durable writes and in-memory publication. Validate before mutation; publish committed state only after storage confirms success. Preserve recoverable unsaved drafts in memory and report failures explicitly.
- Derive saved indicators from the actual write outcome, never from a click, timer or unrelated successful write. IndexedDB request success is not transaction completion.
- Give every error or terminal state a meaningful exit: scoped retry, export/recovery or explicit discard where appropriate. Never silently discard learner records.
- Any workflow with more than two modes must have an explicit state machine, named owner, transition guards and failure/recovery tests. Reject stale asynchronous results and errors after ownership changes.
- Audit read-only first, report evidence and proposed diff before edits, keep changes scoped, and never weaken existing regression tests. No new dependency, paid service or storage key without explicit approval.

## Architecture orientation

- For a small, source-linked guide to owners, workflows and first-order change impact, start at [docs/architecture-map/AGENTS.md](docs/architecture-map/AGENTS.md). The map is navigation, not a replacement for live code, lifecycle contracts or tests.
