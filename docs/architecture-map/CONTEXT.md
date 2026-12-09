# Architecture map contract

## Job
Give an unfamiliar engineer a **two-hop** way to find the owning source, a real workflow and its immediately affected neighbours, following the ICM Architect catalog / shelf / checked-step pattern. The map never owns learner data, runtime decisions or a duplicate specification.

## Inputs
[Root engineering rules](../../AGENTS.md), [lifecycle contract](../folio-lifecycle-integrity.md), [pending-marking contract](../folio-pending-marking.md), and source at main commit `92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d` (2026-12-09 inspection).

## Process
1. Start from [catalog](AGENTS.md), choose only the relevant card.
2. Follow each **Source of truth** link into production source. The cited lines and source revision are evidence *at that revision*, not a promise about future code.
3. Check **Hits** and **Does not hit** before opening adjacent files. Any uncertain dependency is not called verified.
4. Make the narrowly scoped change and run Folio's existing tests. Update the relevant map card only if an owner or link changed.

## Outputs
Versioned object cards, real workflow cards and a short [change-impact index](effects/CONTEXT.md). No generated copies of existing state-machine documentation.

## Check
`node scripts/folio-map-check.mjs` validates local links, source line anchors and card evidence fields; its fixtures test broken links and stale line numbers. Existing Folio unit, production-build and browser checks remain mandatory. A passing map check is **not** proof that a described workflow works.

## Universes
- **Live**: implemented source path with a named owner and evidence.
- **Leftover**: compatibility path still called by current code (e.g. SDS600 archive); do not delete casually.
- **Ghost**: a proposal or unwired name. Never describe it as a working feature.

This map covers a small verified slice, not every Folio subsystem. Expand only after source-backed inspection. Do not relocate `public/exam-tutor/`, create runtime folders, add storage keys or duplicate learner state.
