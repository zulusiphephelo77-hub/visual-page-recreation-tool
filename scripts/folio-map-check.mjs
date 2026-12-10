// Source-linked, dependency-free architecture-map integrity check.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, basename, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const file = join(dir, name);
    return statSync(file).isDirectory() ? walk(file) : [file];
  });
}

export function validateMap(root) {
  const errors = [];
  const map = join(root, "docs", "architecture-map");
  if (!existsSync(map)) return ["Missing docs/architecture-map"];
  const files = walk(map).filter(file => file.endsWith(".md"));
  if (!files.some(file => basename(file) === "AGENTS.md")) errors.push("Missing architecture-map/AGENTS.md");
  let cards = 0, anchors = 0;
  for (const file of files) {
    const content = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    const name = relative(root, file).split(sep).join("/");
    const local = relative(map, file).split(sep).join("/");
    if (/^(objects|processes)\/[^/]+\.md$/.test(local) && basename(file) !== "CONTEXT.md") {
      cards++;
      for (const required of [
        /^---\n[\s\S]*?\n---\n/,
        /^type: (object|process)$/m,
        /^status: verified$/m,
        /^verified-at: \d{4}-\d{2}-\d{2}$/m,
        /^source-revision: [a-f0-9]{40}$/m,
        /^## Source of truth$/m,
        /^## If you change this$/m,
        /\*\*Hits:\*\*/,
        /\*\*Does not hit:\*\*/
      ]) {
        if (!required.test(content)) errors.push(name + ": missing verified card field " + required);
      }
      // A process uses documented step links rather than a single source-of-truth section.
      if (local.startsWith("processes/") && !content.includes("## Source of truth"))
        errors.splice(errors.indexOf(name + ": missing verified card field " + /^## Source of truth$/m), 1);
    }
    for (const match of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const link = match[1];
      if (/^(https?:|mailto:|#)/.test(link)) continue;
      const [pathname, fragment = ""] = link.split("#");
      const destination = resolve(dirname(file), decodeURIComponent(pathname));
      if (!(destination === root || destination.startsWith(root + sep))) {
        errors.push(name + ": link escapes repository: " + link); continue;
      }
      if (!existsSync(destination) || statSync(destination).isDirectory()) {
        errors.push(name + ": broken link: " + link); continue;
      }
      const anchor = fragment.match(/^L(\d+)(?:-L(\d+))?$/);
      if (anchor) {
        anchors++;
        const count = readFileSync(destination, "utf8").split("\n").length;
        const from = Number(anchor[1]), to = Number(anchor[2] ?? anchor[1]);
        if (from < 1 || to < from || to > count)
          errors.push(name + ": stale source line: " + link + " (file has " + count + " lines)");
      } else if (fragment) {
        errors.push(name + ": unsupported source fragment: " + link);
      }
    }
  }
  if (cards < 4) errors.push("Expected at least four source-backed cards");
  if (anchors < 8) errors.push("Expected at least eight source line citations");
  return errors;
}

const current = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (current) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const errors = validateMap(root);
  if (errors.length) {
    for (const error of errors) console.error("Folio map:", error);
    process.exitCode = 1;
  } else console.log("Folio architecture map: verified local links, evidence fields and source line anchors.");
}
