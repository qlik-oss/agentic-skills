import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function changedSkills(files, hasManifest) {
  return [...new Set(files.map((file) => file.match(/^([^/]+\/skills\/[^/]+)\//)?.[1])
    .filter((dir) => dir && hasManifest(`${dir}/SKILL.md`)))].sort();
}

function summarizeCoverageGap(skill, issue, ledger, readTarget) {
  const file = issue.evidence?.target_path;
  if (typeof file !== "string" || file.length > 1024 || /[\\\0-\x1f]/.test(file)
    || file.split("/").some((part) => !part || part === "." || part === "..")) return;
  const exceptions = ledger.filter((event) => event?.path === file);
  const event = exceptions.length === 1 ? exceptions[0] : undefined;
  const diagnostic = event?.parser_diagnostic;
  const gap = { file, line: diagnostic?.start_line ?? event?.start_line };
  const start = diagnostic?.source_start_offset;
  const end = diagnostic?.source_end_offset;
  if (readTarget && skill.split("/").at(-1).startsWith("qlik-") && file.endsWith(".md")
    && event?.reason_code === "static_parse_limit" && diagnostic?.check === "runtime_command_identity"
    && diagnostic.location_precision === "source_span"
    && Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end > start) {
    const source = readTarget(file);
    if (typeof source === "string") {
      // SkillSpector reports Python character offsets, not JavaScript UTF-16 offsets.
      const characters = Array.from(source);
      if (end <= characters.length && /^\$\(=[^\r\n]+\)$/.test(characters.slice(start, end).join(""))) {
        gap.hint = "qlik-dollar-sign-expansion";
      }
    }
  }
  return gap;
}

export function summarize(skill, report, exitCode, readTarget) {
  if (![0, 1].includes(exitCode) || report.execution_successful !== true
    || report.metadata?.llm_requested !== false || !Array.isArray(report.issues)
    || typeof report.analysis_completeness?.is_complete !== "boolean") {
    throw new Error("Scanner failed or returned an unexpected static report");
  }
  const coverage = report.analysis_completeness;
  const ledger = Array.isArray(coverage.ledger_exceptions) ? coverage.ledger_exceptions : [];
  return {
    skill,
    status: coverage.status,
    complete: coverage.is_complete,
    coverage: coverage.coverage_percent,
    findings: report.issues.map((issue) => {
      const gap = issue.id === "AE1" ? summarizeCoverageGap(skill, issue, ledger, readTarget) : undefined;
      return {
        severity: issue.severity,
        rule: issue.id,
        title: issue.pattern,
        file: issue.location?.file,
        line: issue.location?.start_line,
        ...(gap && { coverageGap: gap }),
      };
    }),
  };
}

export function rebaseSarif(sarif, skill) {
  for (const run of sarif.runs) {
    run.automationDetails = { id: `skillspector/${skill}/` };
    // Single-skill reports use skill-relative URIs; GitHub needs repository paths.
    const records = [...(run.results ?? []),
      ...(run.invocations ?? []).flatMap((invocation) => [
        ...(invocation.toolExecutionNotifications ?? []), ...(invocation.toolConfigurationNotifications ?? []),
      ])];
    for (const result of records) {
      for (const location of [...(result.locations ?? []), ...(result.relatedLocations ?? [])]) {
        const artifact = location.physicalLocation?.artifactLocation;
        if (!artifact) continue;
        const file = decodeURIComponent(artifact.uri ?? "");
        if (!file || file.startsWith("/") || file.split("/").includes("..")
          || file.includes("\\") || /^[a-z][a-z0-9+.-]*:/i.test(file)) {
          throw new Error(`Unexpected SARIF location: ${artifact.uri}`);
        }
        artifact.uri = `${skill}/${file}`.split("/").map(encodeURIComponent).join("/");
        delete artifact.uriBaseId;
      }
    }
  }
  return sarif.runs;
}

export function advisorySarif(sarif) {
  const advisory = structuredClone(sarif);
  for (const run of advisory.runs) {
    for (const rule of run.tool?.driver?.rules ?? []) {
      if (rule.properties) delete rule.properties["security-severity"];
    }
    for (const result of run.results ?? []) {
      result.level = "warning";
      if (result.properties) delete result.properties["security-severity"];
    }
  }
  return advisory;
}

export function scan({ base, head, output, scanner }) {
  mkdirSync(output, { recursive: true });
  const ancestor = execFileSync("git", ["merge-base", base, head], { encoding: "utf8" }).trim();
  const files = execFileSync("git", ["diff", "--name-only", "-z", "--no-renames", ancestor, head],
    { encoding: "utf8" }).split("\0").filter(Boolean);
  const skills = changedSkills(files, existsSync);
  const summary = { version: 1, skills: skills.map((skill) => ({
    skill, error: "Not scanned; check for job timeout/cancellation.", findings: [],
  })) };
  const save = () => writeFileSync(resolve(output, "summary.json"), JSON.stringify(summary));
  save();
  const sarif = { version: "2.1.0", $schema: "https://json.schemastore.org/sarif-2.1.0.json", runs: [] };
  for (const [index, skill] of skills.entries()) {
    const jsonFile = resolve(output, `${index}.json`);
    const sarifFile = resolve(output, `${index}.sarif`);
    const result = spawnSync(scanner, ["scan", "--no-llm", "--format", "json", "--output",
      jsonFile, "--report", `sarif=${sarifFile}`, "--", resolve(skill)], {
      encoding: "utf8",
      timeout: 180_000,
      maxBuffer: 8 * 1024 * 1024,
      // No inherited tokens, cloud credentials, provider settings, or tracing.
      env: { PATH: process.env.PATH, HOME: output, LANG: "C.UTF-8" },
    });
    writeFileSync(resolve(output, `${index}.log`),
      `${result.stdout ?? ""}\n${result.stderr ?? ""}\n${result.error?.message ?? ""}`);
    try {
      const report = JSON.parse(readFileSync(jsonFile, "utf8"));
      const entry = summarize(skill, report, result.status, (file) => {
        const blob = spawnSync("git", ["cat-file", "blob", `${head}:${skill}/${file}`],
          { encoding: "utf8", maxBuffer: 1024 * 1024 });
        if (blob.status === 0) return blob.stdout;
        console.warn(`${skill}: could not confirm the coverage-gap hint from the tracked Markdown file.`);
      });
      sarif.runs.push(...rebaseSarif(JSON.parse(readFileSync(sarifFile, "utf8")), skill));
      summary.skills[index] = entry;
    } catch (error) {
      console.error(`${skill}: ${error.message}`);
      summary.skills[index] = { skill, error: "Scan/report failed; see detailed logs.", findings: [] };
    }
    save();
  }
  if (sarif.runs.length) {
    writeFileSync(resolve(output, "results.sarif"), JSON.stringify(sarif));
    // GitHub accepts at most 20 runs per SARIF file. Keep the full artifact regardless.
    if (sarif.runs.length <= 20) {
      writeFileSync(resolve(output, "native.sarif"), JSON.stringify(advisorySarif(sarif)));
    }
  }
  console.log(`SkillSpector: ${skills.length} changed skills; ${summary.skills.filter((s) => s.error).length} scan errors.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [base, head, output, scanner] = process.argv.slice(2);
  if (!base || !head || !output || !scanner) {
    throw new Error("Usage: node scripts/scan-skillspector.mjs BASE HEAD OUTPUT SCANNER");
  }
  scan({ base, head, output: resolve(output), scanner: resolve(scanner) });
}
