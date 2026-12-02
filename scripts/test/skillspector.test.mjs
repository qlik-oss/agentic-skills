import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { advisorySarif, changedSkills, rebaseSarif, summarize } from "../scan-skillspector.mjs";
import comment from "../skillspector-comment.cjs";

const skill = "example/skills/demo";
const finding = { severity: "HIGH", rule: "AR2", title: "Anti-Refusal Statement", file: "SKILL.md", line: 3 };
const entry = { skill, complete: false, status: "partial", coverage: 50, findings: [finding] };
const options = { repo: "qlik-oss/agentic-skills", sha: "a".repeat(40),
  runUrl: "https://github.com/qlik-oss/agentic-skills/actions/runs/1" };

test("changed-skill selection includes deleted references and both sides of moves, not deleted skills or unrelated files", () => {
  const files = ["new-area/skills/moved/SKILL.md", `${skill}/references/deleted.md`,
    `${skill}/SKILL.md`, "old/skills/gone/SKILL.md", "README.md", "area/skills/README.md",
    "template/skill/SKILL.md"];
  assert.deepEqual(changedSkills(files, (file) => !file.startsWith("old/")), [skill, "new-area/skills/moved"]);
});

test("findings exit code is advisory but scanner errors and wrong analysis scope are not clean reports", () => {
  const report = { execution_successful: true, metadata: { llm_requested: false },
    analysis_completeness: { is_complete: false, status: "partial", coverage_percent: 50 },
    issues: [{ severity: "HIGH", id: "AR2", pattern: finding.title, location: { file: "SKILL.md", start_line: 3 } }] };
  assert.deepEqual(summarize(skill, report, 1), entry);
  for (const code of [2, null]) assert.throws(() => summarize(skill, report, code));
  assert.throws(() => summarize(skill, { ...report, execution_successful: false }, 0));
  assert.throws(() => summarize(skill, { ...report, metadata: { llm_requested: true } }, 0));
  assert.throws(() => summarize(skill, { ...report, analysis_completeness: {} }, 0));
});

test("AE1 adds a Qlik hint only when the parser span matches documented expansion", () => {
  const file = "references/expansion-order.md";
  const qlikSkill = "analytics/skills/qlik-dollar-sign-expansion";
  const prefix = "\u{1F4DD} Qlik syntax:\n`";
  const source = `${prefix}$(=expr)\` and \`$(shell)\``;
  const start = Array.from(prefix).length;
  const diagnostic = { check: "runtime_command_identity", location_precision: "source_span",
    source_start_offset: start, source_end_offset: start + 8, start_line: 2 };
  const report = { execution_successful: true, metadata: { llm_requested: false },
    analysis_completeness: { is_complete: false, status: "partial", coverage_percent: 50,
      ledger_exceptions: [{ path: file, reason_code: "static_parse_limit", parser_diagnostic: diagnostic }] },
    issues: [{ severity: "HIGH", id: "AE1", pattern: "Incomplete referenced artifact analysis",
      location: { file: "SKILL.md", start_line: 30 }, evidence: { target_path: file } }] };
  const readTarget = (path) => {
    assert.equal(path, file);
    return source;
  };
  const [coverage] = summarize(qlikSkill, report, 1, readTarget).findings;
  assert.equal(coverage.severity, "HIGH");
  assert.deepEqual(coverage.coverageGap, { file, line: 2, hint: "qlik-dollar-sign-expansion" });
  assert.equal(summarize(skill, report, 1, readTarget).findings[0].coverageGap.hint, undefined);
  diagnostic.source_start_offset = start + "$(=expr)` and `".length;
  diagnostic.source_end_offset = diagnostic.source_start_offset + 8;
  assert.deepEqual(summarize(qlikSkill, report, 1, readTarget).findings[0].coverageGap, { file, line: 2 });
  report.issues[0].evidence.target_path = "../expansion-order.md";
  assert.equal(summarize(qlikSkill, report, 1, assert.fail).findings[0].coverageGap, undefined);
});

test("SARIF locations are rebased per skill, including related locations", () => {
  const location = () => ({ physicalLocation: { artifactLocation: { uri: "references/my%20file.md" } } });
  const runs = rebaseSarif({ runs: [{ results: [{ locations: [location()], relatedLocations: [location()] }] }] }, skill);
  assert.equal(runs[0].automationDetails.id, `skillspector/${skill}/`);
  assert.equal(runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri, `${skill}/references/my%20file.md`);
  assert.equal(runs[0].results[0].relatedLocations[0].physicalLocation.artifactLocation.uri, `${skill}/references/my%20file.md`);
  for (const uri of ["../outside", "/tmp/file", "file:///tmp/file", "%2e%2e/outside", "a\\b"]) {
    assert.throws(() => rebaseSarif({ runs: [{ results: [{ locations: [
      { physicalLocation: { artifactLocation: { uri } } },
    ] }] }] }, skill));
  }
});

test("native advisory SARIF downgrades findings without mutating detailed SARIF", () => {
  const sarif = { runs: [{ tool: { driver: { rules: [
    { id: "AE1", properties: { "security-severity": "8.0", tags: ["security"] } },
    { id: "INFO", properties: { tags: ["note"] } },
  ] } }, results: [
    { ruleId: "AE1", level: "error", properties: { severity: "HIGH", "security-severity": "8.0" } },
    { ruleId: "INFO", level: "note", properties: { severity: "INFO" } },
  ] }] };

  const native = advisorySarif(sarif);

  assert.equal(native.runs[0].results[0].level, "warning");
  assert.equal(native.runs[0].results[1].level, "warning");
  assert.equal("security-severity" in native.runs[0].tool.driver.rules[0].properties, false);
  assert.equal("security-severity" in native.runs[0].results[0].properties, false);
  assert.equal(native.runs[0].tool.driver.rules[0].properties.tags[0], "security");
  assert.equal(sarif.runs[0].results[0].level, "error");
  assert.equal(sarif.runs[0].results[0].properties["security-severity"], "8.0");
});

test("comment shows severity, exact source lines, partial coverage and bounded findings", () => {
  const body = comment.render({ version: 1, skills: [{ ...entry, findings: Array(23).fill(finding) }] }, options);
  assert.match(body, /HIGH: 23/);
  assert.match(body, /incomplete: \*\*1\*\*/);
  assert.match(body, /50% \(partial\)/);
  assert.ok(body.includes(`/blob/${options.sha}/${skill}/SKILL.md#L3`));
  assert.match(body, /Showing 20 of 23/);
  assert.equal((body.match(/Anti-Refusal Statement/g) ?? []).length, 20);
});

test("coverage findings are counted separately and do not crowd out source findings", () => {
  const findings = [...Array(30).fill({ ...finding, rule: "AE1" }), { ...finding, title: "Source finding" }];
  const body = comment.render({ version: 1, skills: [{ ...entry, findings }] }, options);
  assert.match(body, /HIGH: 1, MEDIUM: 0, LOW: 0, INFO: 0, coverage gaps: 30/);
  assert.match(body, /\| HIGH \| AR2: Source finding \|/);
  assert.match(body, /\| Coverage gap \| AE1: Referenced file not fully inspected\. \|/);
  assert.match(body, /not that it confirmed a vulnerability\. Review the affected content manually/);
  assert.match(body, /Showing 20 of 31/);
  assert.doesNotMatch(body, /Qlik|HIGH \| AE1/);
});

test("coverage findings link to the affected file and the original reference", () => {
  const gap = { file: "references/expansion-order.md", line: 3, hint: "qlik-dollar-sign-expansion" };
  const findings = [{ ...finding, rule: "AE1", line: 30, coverageGap: gap }, {
    ...finding, rule: "AE1", coverageGap: { file: "references/other.md" },
  }];
  const body = comment.render({ version: 1, skills: [{ ...entry, findings }] }, options);
  assert.ok(body.includes("likely mistook Qlik `$(=...)` expression syntax for a runtime command"));
  const fileUrl = `${options.repo}/blob/${options.sha}/${skill}`;
  assert.ok(body.includes(`${fileUrl}/${gap.file}#L3) (referenced at [${skill}/SKILL.md:30]`));
  assert.ok(body.includes(`${fileUrl}/references/other.md) (referenced at [${skill}/SKILL.md:3]`));
  const unsafe = comment.render({ version: 1, skills: [{ ...entry, findings: [{
    ...findings[0], coverageGap: { ...gap, file: "../elsewhere.md" },
  }] }] }, options);
  assert.doesNotMatch(unsafe, /elsewhere\.md|likely mistook/);
});

test("empty, failed and caveated reports are distinguished from clean complete scans", () => {
  assert.match(comment.render(undefined, options), /report unavailable/);
  assert.match(comment.render({ version: 1, skills: [] }, options), /No remaining changed/);
  assert.match(comment.render({ version: 1, skills: [{ skill, error: "timeout", findings: [] }] }, options), /scan errors: \*\*1\*\*/);
  const body = comment.render({ version: 1, skills: [{ ...entry, complete: true, coverage: 100,
    status: "complete_with_caveats", findings: [] }] }, options);
  assert.match(body, /complete with caveats: \*\*1\*\*/);
  assert.match(body, /Zero findings does not imply complete analysis/);
});

test("untrusted findings cannot inject markdown, mentions, HTML or link destinations", () => {
  const body = comment.render({ version: 1, skills: [{ ...entry, findings: [{
    ...finding, title: "<img> @maintainer [click](https://evil) | **bad**\n# header",
    file: "references/a](https:evil).md",
  }, { ...finding, file: "../outside" }] }] }, options);
  assert.ok(!body.includes("<img>"));
  assert.ok(!body.includes("@maintainer"));
  assert.ok(!body.includes("[click]"));
  assert.ok(body.includes("a%5D%28https%3Aevil%29.md#L3"));
  assert.match(body, /Location unavailable/);
  assert.throws(() => comment.render({ version: 1, skills: [{ ...entry, skill: "../wrong" }] }, options));
  assert.throws(() => comment.render({ version: 1, skills: [{ ...entry, coverage: null }] }, options));
});

const oversized = { ...finding, title: "<".repeat(220), file: `references/${"%".repeat(200)}.md` };
const oversizedSummary = { version: 1, skills: Array.from({ length: 40 }, (_, i) => ({
  ...entry, skill: `example/skills/s${i}`, status: "<".repeat(220), findings: Array(20).fill(oversized),
})) };

test("oversized rendered comments fall back to a compact artifact-linked report", () => {
  const body = comment.render(oversizedSummary, options);
  assert.ok(body.length <= comment.MAX_BODY);
  assert.ok(body.startsWith("<!-- skillspector-advisory -->"));
  assert.match(body, /Report too large for a PR comment/);
  assert.ok(body.includes(`${options.runUrl}#artifacts`));
  assert.doesNotMatch(body, /\| Level \|/);
});

test("comment publisher concurrency is scoped to the source repository and head branch", () => {
  const workflow = readFileSync(resolve(import.meta.dirname, "../../.github/workflows/skillspector-comment.yml"), "utf8");
  const lines = workflow.split("\n");
  const start = lines.indexOf("concurrency:") + 1;
  const end = lines.findIndex((line, i) => i >= start && !line.startsWith("  "));
  const settings = Object.fromEntries(lines.slice(start, end).map((line) => line.trim().split(/: (.*)/s, 2)));
  assert.ok(settings.group.includes("github.event.workflow_run.head_repository.full_name"));
  assert.ok(settings.group.includes("github.event.workflow_run.head_branch"));
  assert.equal(settings["cancel-in-progress"], "false");
  assert.equal(settings.queue, "max");
});

function publisher(t, { stale = false, foreign = false, existing = true, fork = false, wrongRun = false, invalid = false, large = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "skillspector-"));
  const previous = process.env.REPORT_DIR;
  process.env.REPORT_DIR = directory;
  t.after(() => {
    if (previous === undefined) delete process.env.REPORT_DIR;
    else process.env.REPORT_DIR = previous;
    rmSync(directory, { recursive: true, force: true });
  });
  writeFileSync(join(directory, "summary.json"), invalid ? "not JSON" : JSON.stringify(large ? oversizedSummary : { version: 1, skills: [entry] }));
  const mutations = [];
  const warnings = [];
  const pr = { number: 7, state: "open", head: { sha: stale ? "b".repeat(40) : options.sha,
    repo: { id: foreign ? 999 : 2 } }, base: { repo: { id: 1 } } };
  const context = { repo: { owner: "qlik-oss", repo: "agentic-skills" }, payload: {
    repository: { id: 1 }, workflow_run: { id: 1, event: "pull_request",
      path: wrongRun ? ".github/workflows/other.yml" : ".github/workflows/skillspector.yml",
      repository: { id: 1 }, pull_requests: fork ? [] : [{ number: 7 }], head_sha: options.sha,
      head_repository: { id: 2 }, html_url: options.runUrl },
  } };
  const github = { rest: {
    repos: { listPullRequestsAssociatedWithCommit: async () => ({ data: [{ number: 7 }] }) },
    pulls: { get: async () => ({ data: pr }) },
    actions: { listJobsForWorkflowRun: "jobs" },
    issues: {
      listComments: "comments",
      updateComment: async (data) => mutations.push({ type: "update", ...data }),
      createComment: async (data) => mutations.push({ type: "create", ...data }),
    },
  }, paginate: async (method) => method === "jobs" ? [] : [
    { id: 12, user: { login: "contributor" }, body: "<!-- skillspector-advisory --> forged" },
    ...(existing ? [{ id: 13, user: { login: "github-actions[bot]" }, body: "<!-- skillspector-advisory --> previous" }] : []),
  ] };
  return { invoke: () => comment.publish({ github, context, core: { info() {}, warning(message) { warnings.push(message); } } }), mutations, warnings };
}

test("publisher updates only its bot comment, deriving the PR from GitHub rather than artifact data", async (t) => {
  const { invoke, mutations } = publisher(t);
  await invoke();
  assert.equal(mutations.length, 1);
  assert.equal(mutations[0].type, "update");
  assert.equal(mutations[0].comment_id, 13);
});

test("fork runs with empty PR associations use verified commit associations", async (t) => {
  const { invoke, mutations } = publisher(t, { fork: true, existing: false });
  await invoke();
  assert.equal(mutations[0].type, "create");
  assert.equal(mutations[0].issue_number, 7);
});

for (const condition of ["stale", "foreign"]) {
  test(`publisher ignores ${condition} head commits`, async (t) => {
    const { invoke, mutations } = publisher(t, { [condition]: true });
    await invoke();
    assert.equal(mutations.length, 0);
  });
}

test("publisher rejects a different source workflow", async (t) => {
  const { invoke, mutations } = publisher(t, { wrongRun: true });
  await assert.rejects(invoke, /Unexpected source workflow/);
  assert.equal(mutations.length, 0);
});

test("invalid artifacts replace an old advisory with an explicit unavailable report", async (t) => {
  const { invoke, mutations, warnings } = publisher(t, { invalid: true });
  await invoke();
  assert.equal(warnings.length, 1);
  assert.match(mutations[0].body, /report unavailable/);
});

test("publisher posts the compact fallback when the rendered report is oversized", async (t) => {
  const { invoke, mutations } = publisher(t, { large: true });
  await invoke();
  assert.equal(mutations.length, 1);
  assert.ok(mutations[0].body.length <= comment.MAX_BODY);
  assert.match(mutations[0].body, /Report too large for a PR comment/);
});

test("scan wrapper uses merge-base selection, scrubs credentials and retains scan errors", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "skillspector-scan-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args],
  { cwd: directory, encoding: "utf8" }).trim();
  const write = (file, content = "fixture") => {
    mkdirSync(dirname(join(directory, file)), { recursive: true });
    writeFileSync(join(directory, file), content);
  };
  git("init", "-q");
  for (const name of ["demo", "error", "base-only"]) write(`example/skills/${name}/SKILL.md`);
  write(`${skill}/references/removed.md`);
  git("add", ".");
  git("commit", "-qm", "root");
  const root = git("rev-parse", "HEAD");
  write("example/skills/base-only/SKILL.md", "base branch change");
  git("add", ".");
  git("commit", "-qm", "base only");
  const base = git("rev-parse", "HEAD");
  git("checkout", "--detach", "-q", root);
  rmSync(join(directory, `${skill}/references/removed.md`));
  write("example/skills/error/SKILL.md", "head change");
  git("add", ".");
  git("commit", "-qm", "head");
  const scanner = join(directory, "scanner.cjs");
  write("scanner.cjs", `#!/usr/bin/env node
const fs = require("node:fs");
if (process.argv.at(-1).endsWith("/error")) process.exit(2);
const report = { execution_successful: true, metadata: { llm_requested: false },
  analysis_completeness: { is_complete: true, status: "complete", coverage_percent: 100 }, issues: [],
  credentialsStripped: process.env.GITHUB_TOKEN === undefined };
fs.writeFileSync(process.argv[process.argv.indexOf("--output") + 1], JSON.stringify(report));
fs.writeFileSync(process.argv[process.argv.indexOf("--report") + 1].slice(6),
  JSON.stringify({runs:[{tool:{driver:{name:"SkillSpector"}},results:[]}]}));
process.exit(1);
`);
  chmodSync(scanner, 0o755);
  const output = join(directory, "output");
  execFileSync(process.execPath, [resolve("scripts/scan-skillspector.mjs"), base, "HEAD", output, scanner],
    { cwd: directory, env: { ...process.env, GITHUB_TOKEN: "sanitized-example" }, stdio: "pipe" });
  const summary = JSON.parse(readFileSync(join(output, "summary.json"), "utf8"));
  assert.deepEqual(summary.skills.map((s) => s.skill), [skill, "example/skills/error"]);
  assert.equal(summary.skills[0].complete, true);
  assert.match(summary.skills[1].error, /failed/);
  assert.equal(JSON.parse(readFileSync(join(output, "0.json"), "utf8")).credentialsStripped, true);
  assert.equal(existsSync(join(output, "native.sarif")), true);
  assert.equal(JSON.parse(readFileSync(join(output, "results.sarif"), "utf8")).runs.length, 1);
});
