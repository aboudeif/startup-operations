#!/usr/bin/env node
/**
 * CI dependency-audit gate (M8, docs/TESTING.md).
 *
 * Reads `npm audit --json` output, prints every finding as a GitHub
 * annotation (so it is visible on the PR, not only in raw logs), and
 * exits non-zero when any high/critical vulnerability is present.
 * Lower-severity findings are reported but do not fail the build.
 */
import { readFileSync } from "node:fs";

const path = process.argv[2] ?? "audit.json";
const report = JSON.parse(readFileSync(path, "utf8"));
const vulnerabilities = report.vulnerabilities ?? {};
const entries = Object.values(vulnerabilities);

if (entries.length === 0) {
  console.log("npm audit: no vulnerabilities found.");
  process.exit(0);
}

const counts = {};
for (const entry of entries) {
  counts[entry.severity] = (counts[entry.severity] ?? 0) + 1;
  const via = (entry.via ?? [])
    .map((item) => (typeof item === "string" ? item : `${item.title} (${item.url})`))
    .join("; ");
  const fix =
    entry.fixAvailable === true
      ? "fix available via npm audit fix"
      : entry.fixAvailable
        ? `fix: ${entry.fixAvailable.name}@${entry.fixAvailable.version}${entry.fixAvailable.isSemVerMajor ? " (semver-major)" : ""}`
        : "no fix available";
  const line = `${entry.name} (${entry.severity}, ${entry.isDirect ? "direct" : "transitive"}, range ${entry.range}): ${via} — ${fix}`;
  const level = entry.severity === "high" || entry.severity === "critical" ? "error" : "warning";
  console.log(`::${level} title=npm audit ${entry.severity}::${line}`);
  console.log(line);
}

console.log(
  `npm audit: ${entries.length} vulnerable package(s): ${Object.entries(counts)
    .map(([severity, count]) => `${count} ${severity}`)
    .join(", ")}.`,
);

const blocking = entries.filter(
  (entry) => entry.severity === "high" || entry.severity === "critical",
);
if (blocking.length > 0) {
  console.error(
    `Failing: ${blocking.length} high/critical finding(s) must be fixed or explicitly triaged.`,
  );
  process.exit(1);
}
