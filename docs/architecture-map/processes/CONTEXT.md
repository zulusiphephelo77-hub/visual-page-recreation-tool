# Workflow-card shelf

## Input
A real production entry point and the object's owner card, not a speculative process diagram.

## Process
Describe the actual Input → Movement → Output, and put a check before the next irreversible step. Show only direct change impact.

## Output
A dated process card citing source lines; no new runtime orchestration.

## Check
Run `node scripts/folio-map-check.mjs` and the existing regression tests for that process. Any failed check blocks the PR.
