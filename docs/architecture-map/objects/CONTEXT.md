# Object-card shelf

## Input
The current source file plus the [map contract](../CONTEXT.md).

## Process
One card per durable concept, citing its actual owning code. State why it exists, what changes hit and what apparently related area does not. Keep source of truth in code and link instead of copying the full implementation.

## Output
A verified, dated card with a source revision and local source line anchors.

## Check
Run `node scripts/folio-map-check.mjs`; check each claim against the cited code and the relevant lifecycle tests. The checker validates link integrity, not architectural truth.
