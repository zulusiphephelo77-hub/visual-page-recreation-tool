import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateMap } from "./folio-map-check.mjs";

function fixture(sourceLink = "../../../src/source.js#L2") {
  const root = mkdtempSync(join(tmpdir(), "folio-map-"));
  const dir = join(root, "docs", "architecture-map");
  mkdirSync(join(dir, "objects"), { recursive: true });
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, "src", "source.js"), "one\ntwo\n");
  writeFileSync(join(dir, "AGENTS.md"), "# Catalog\n[Cards](objects/card.md)\n");
  const card = `---
type: object
status: verified
verified-at: 2026-12-09
source-revision: 92b732fbdcd6c4cd2630b5055ac5e1ec12f28c1d
---
# Sample
## Source of truth
[Source](${sourceLink})
[Second source point](${sourceLink})
## If you change this
- **Hits:** source.
- **Does not hit:** other.
`;
  for (let i = 0; i < 4; i++) writeFileSync(join(dir, "objects", i === 0 ? "card.md" : "card" + i + ".md"), card);
  return root;
}

test("map checker accepts verified cards and in-range source anchors", () => {
  const root = fixture();
  try { assert.deepEqual(validateMap(root), []); }
  finally { rmSync(root, { recursive: true, force: true }); }
});

test("map checker rejects missing source targets", () => {
  const root = fixture("../../../src/gone.js#L2");
  try { assert.ok(validateMap(root).some(e => e.includes("broken link"))); }
  finally { rmSync(root, { recursive: true, force: true }); }
});

test("map checker rejects stale code-line citations", () => {
  const root = fixture("../../../src/source.js#L999");
  try { assert.ok(validateMap(root).some(e => e.includes("stale source line"))); }
  finally { rmSync(root, { recursive: true, force: true }); }
});
