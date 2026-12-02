const fs = require("node:fs");
const path = require("node:path");

const MARKER = "<!-- skillspector-advisory -->";
// GitHub rejects comment bodies over 65,536 characters; keep headroom.
const MAX_BODY = 60000;
const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"];
const skillPath = /^[A-Za-z0-9_-]+\/skills\/[A-Za-z0-9_-]+$/;
const escape = (value) => String(value).slice(0, 220)
  .replace(/[&<>"'`|\\\[\]*_~@!\r\n]/g, (char) => `&#${char.charCodeAt(0)};`);
const uriSegment = (value) => encodeURIComponent(value)
  .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

function location(skill, file, line, repo, sha, server, allowFileOnly = false) {
  const hasLine = Number.isSafeInteger(line) && line > 0;
  if (typeof file !== "string" || !file || file.startsWith("/") || file.includes("\\")
    || file.split("/").some((part) => !part || part === ".." || part === ".")
    || !(hasLine || (allowFileOnly && line == null))) return "Location unavailable";
  const relative = `${skill}/${file}`;
  const url = `${server}/${repo}/blob/${sha}/${relative.split("/").map(uriSegment).join("/")}${hasLine ? `#L${line}` : ""}`;
  if (url.length > 1500) return "Location too long; see artifact";
  return `[${escape(relative)}${hasLine ? `:${line}` : ""}](${url})`;
}

function render(summary, options) {
  const body = renderFull(summary, options);
  if (body.length <= MAX_BODY) return body;
  return [header(options).join("\n"),
    "**Report too large for a PR comment.** The rendered findings exceed GitHub's comment size limit; this is not a clean scan.",
    "Download the linked artifact for the full findings, coverage ledger and SARIF."].join("\n");
}

function header({ sha, runUrl }) {
  return [MARKER, "### SkillSpector (advisory, static only)", "",
    `Commit: \`${sha}\`. No LLM analysis; findings are review prompts, not confirmed vulnerabilities.`,
    `[Detailed JSON, SARIF and logs](${runUrl}#artifacts) · [Scan run](${runUrl})`, ""];
}

function renderFull(summary, { repo, sha, runUrl, server = "https://github.com", sarifStatus }) {
  const lines = header({ sha, runUrl });
  if (!summary) {
    lines.push("**Scan report unavailable.** Check the run for installation, timeout or artifact errors; this is not a clean scan.");
    return lines.join("\n");
  }
  if (summary.version !== 1 || !Array.isArray(summary.skills) || summary.skills.length > 500) {
    throw new Error("Invalid SkillSpector summary");
  }
  let errors = 0;
  let incomplete = 0;
  let caveats = 0;
  const findings = [];
  for (const entry of summary.skills) {
    if (typeof entry.skill !== "string" || entry.skill.length > 250 || !skillPath.test(entry.skill) || !Array.isArray(entry.findings)
      || entry.findings.length > 10000) throw new Error("Invalid skill report");
    if (entry.error) errors++;
    else {
      if (typeof entry.complete !== "boolean" || !Number.isFinite(entry.coverage)
        || entry.coverage < 0 || entry.coverage > 100) throw new Error("Invalid scan coverage");
      if (!entry.complete) incomplete++;
      else if (entry.status !== "complete") caveats++;
    }
    for (const finding of entry.findings) {
      if (!SEVERITIES.includes(finding.severity) || typeof finding.rule !== "string"
        || typeof finding.title !== "string") throw new Error("Invalid finding");
      findings.push({ ...finding, skill: entry.skill });
    }
  }
  const otherFindings = findings.filter((finding) => finding.rule !== "AE1");
  const gapCount = findings.length - otherFindings.length;
  const totals = SEVERITIES.map((s) => `${s}: ${otherFindings.filter((f) => f.severity === s).length}`).join(", ");
  lines.push(`Skills: **${summary.skills.length}** · scan errors: **${errors}** · incomplete: **${incomplete}** · complete with caveats: **${caveats}**.`,
    `Findings: **${findings.length}** (${totals}${gapCount ? `, coverage gaps: ${gapCount}` : ""}).`, "");
  if (errors || incomplete || caveats) {
    lines.push("**Coverage caveats:** review the per-skill coverage below and the full JSON ledger. Zero findings does not imply complete analysis.", "");
    lines.push("| Skill | Static coverage |", "| --- | --- |");
    for (const entry of summary.skills.slice(0, 40)) {
      lines.push(`| ${escape(entry.skill)} | ${entry.error ? "ERROR" : `${entry.coverage}% (${escape(entry.status)})`} |`);
    }
    if (summary.skills.length > 40) lines.push("| More skills | See artifact |");
    lines.push("");
  }
  if (gapCount) {
    lines.push("**AE1 coverage gaps** mean SkillSpector did not fully inspect a referenced file, not that it confirmed a vulnerability. Review the affected content manually. If valid syntax confused the parser, report it to SkillSpector.", "");
  }
  findings.sort((a, b) => Number(a.rule === "AE1") - Number(b.rule === "AE1")
    || SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  if (findings.length) {
    lines.push("| Level | Rule / finding | Location |", "| --- | --- | --- |");
    for (const finding of findings.slice(0, 20)) {
      const source = location(finding.skill, finding.file, finding.line, repo, sha, server);
      if (finding.rule === "AE1") {
        const gap = finding.coverageGap;
        const target = gap && location(finding.skill, gap.file, gap.line, repo, sha, server, true);
        const hasTarget = target?.startsWith("[");
        const where = hasTarget ? `${target} (referenced at ${source})` : source;
        const hint = hasTarget && gap.hint === "qlik-dollar-sign-expansion"
          ? " The static parser likely mistook Qlik `$(=...)` expression syntax for a runtime command." : "";
        lines.push(`| Coverage gap | AE1: Referenced file not fully inspected.${hint} | ${where} |`);
      } else {
        lines.push(`| ${finding.severity} | ${escape(finding.rule)}: ${escape(finding.title)} | ${source} |`);
      }
    }
    if (findings.length > 20) lines.push("", `Showing 20 of ${findings.length}; all findings remain in the artifact. No baseline/suppressions applied.`);
  } else {
    lines.push(summary.skills.length ? "No static findings reported in the scanned skills." : "No remaining changed skill directories to scan (for example, deleted skills).");
  }
  lines.push("", `Native SARIF upload: **${escape(sarifStatus ?? "not available")}**. The artifact remains the authoritative changed-skill report.`,
    "Advisory only; this does not replace repository validation or maintainer security review.");
  return lines.join("\n");
}

async function publish({ github, context, core }) {
  const run = context.payload.workflow_run;
  const { owner, repo } = context.repo;
  if (run.event !== "pull_request" || run.path !== ".github/workflows/skillspector.yml"
    || run.repository.id !== context.payload.repository.id) throw new Error("Unexpected source workflow");
  const candidates = run.pull_requests.length ? run.pull_requests : (await github.rest.repos.listPullRequestsAssociatedWithCommit({
    owner, repo, commit_sha: run.head_sha, per_page: 100,
  })).data;
  for (const candidate of candidates) {
    const { data: pr } = await github.rest.pulls.get({ owner, repo, pull_number: candidate.number });
    if (pr.state !== "open" || pr.head.sha !== run.head_sha || pr.head.repo?.id !== run.head_repository.id
      || pr.base.repo.id !== context.payload.repository.id) continue;
    const jobs = await github.paginate(github.rest.actions.listJobsForWorkflowRun, {
      owner, repo, run_id: run.id, per_page: 100,
    });
    const sarifStatus = jobs.find((job) => job.name === "Native SARIF")?.steps
      ?.find((step) => step.name === "Upload SARIF")?.conclusion ?? "not uploaded";
    const options = { repo: `${owner}/${repo}`, sha: run.head_sha,
      runUrl: run.html_url, server: context.serverUrl, sarifStatus };
    let body;
    try {
      const file = path.join(process.env.REPORT_DIR, "summary.json");
      let summary;
      if (fs.existsSync(file)) {
        if (fs.statSync(file).size > 5 * 1024 * 1024) throw new Error("Oversized summary");
        summary = JSON.parse(fs.readFileSync(file, "utf8"));
      }
      body = render(summary, options);
    } catch (error) {
      core.warning(`Invalid SkillSpector report: ${error.message}`);
      body = render(undefined, options);
    }
    if (body.length > MAX_BODY) throw new Error("SkillSpector fallback comment exceeds size limit");
    const comments = await github.paginate(github.rest.issues.listComments, {
      owner, repo, issue_number: pr.number, per_page: 100,
    });
    const existing = comments.find((comment) => comment.user?.login === "github-actions[bot]"
      && comment.body?.startsWith(MARKER));
    // Do not let a late completion overwrite the report for a newer commit.
    const { data: current } = await github.rest.pulls.get({ owner, repo, pull_number: pr.number });
    if (current.head.sha !== run.head_sha || current.state !== "open") continue;
    if (existing) await github.rest.issues.updateComment({ owner, repo, comment_id: existing.id, body });
    else await github.rest.issues.createComment({ owner, repo, issue_number: pr.number, body });
    core.info(`Updated advisory for PR ${pr.number}`);
  }
}

module.exports = { MAX_BODY, render, publish };
