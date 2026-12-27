# Folio product experience revision

## Goal

Bring the public host, account screens, document library, study rooms and assessment workspace into one coherent, accessible product experience without changing learner-data semantics or server trust boundaries.

## Reference methods

- `lean-ctx`: use map-first, task-scoped repository exploration; inspect only the source owners and tests that the proposed surface change touches; retain concise durable context rather than repeatedly dumping whole files.
- `100x-engineer-skill`: define observable acceptance criteria, build the real path, verify it with the repository's existing checks and browser evidence, and report untested areas honestly. The external CLI is not assumed installed in this environment.

## Non-negotiable invariants

- No changes to answer values, question IDs, assessment IDs, draft keys, attempt/grade schemas, subject scope, IndexedDB stores, or storage keys.
- No change to auth, CSRF, AI allowlist, gateway, paid inference, or offline availability.
- Do not replace or migrate existing learner records.
- No new dependencies, paid services, telemetry, or remote assets.
- Preserve classic-script and standalone offline compatibility.
- Do not weaken, skip, or delete existing tests.

## Design direction

A calm, focused academic workspace: warm-neutral page surfaces, deep ink, restrained indigo-blue actions, clear success/warning/error states, consistent typography and spacing, legible data-heavy learning surfaces, and generous touch targets. Motion is decorative only and respects reduced-motion preferences.

## Workstreams

1. **Foundation and visual language** — shared design tokens, typography, surfaces, controls, focus states, and responsive rules across the host and embedded tutor.
2. **Library and onboarding** — upload zone, empty states, subject/folder cards, document search, pack shelf, save status, and account entry.
3. **Study room** — subject header, tabs, conversation, reader, source controls, roadmap and lesson presentation.
4. **Assessment and results** — question readability, answer controls, progress, marking status, feedback tables, history and retake affordances.
5. **Account and recovery** — sign-in, password recovery, status messaging, validation and error states.
6. **Verification and polish** — desktop/mobile browser acceptance, keyboard and reduced-motion review, offline budget, accessibility checks, regression tests, independent review.

## Acceptance criteria

- Every major surface uses the same semantic colour, spacing, radius, border, type and focus tokens.
- Controls remain understandable and usable at narrow mobile widths; touch targets remain at least 44px where already required.
- Loading, saved, pending, failed, success and warning states remain distinct and truthful.
- Imported content can wrap or scroll locally without forcing page-wide horizontal overflow.
- No content, control, route or workflow is removed as a visual shortcut.
- Existing learner records and offline export/import behavior remain byte-for-byte unaffected by this visual-only pass.
- Unit tests, production build, offline generation/budget, and existing browser acceptance must pass before merge.

## Standalone edition budget

The new hosted experience layer is intentionally excluded from the standalone offline HTML. The standalone edition retains its existing compact, accessible core styles so the fixed 320 KB artifact budget remains intact. This is a presentation-only difference: no learning, backup, restore, assessment, marking, or document capability is removed. The hosted site receives the full design layer.

## Delivery

All implementation is on `folio/product-experience-revision`, based on current `main`. Changes are submitted as a reviewable pull request and are not merged automatically. Each phase records its touched files, evidence, and remaining verification gaps.
