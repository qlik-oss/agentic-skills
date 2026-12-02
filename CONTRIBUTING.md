# Contributing to Qlik Agent Skills

Anyone can contribute to any area. All contributions follow the same review process.

## Choose a location

Put each skill in `<area>/skills/<skill-name>/`, choosing the area that matches the task. Every area uses this layout:

```text
<area>/
  README.md
  plugin.json
  .claude-plugin/plugin.json
  LICENSE
  NOTICE
  skills/
    <skill-name>/
      SKILL.md
      references/           # Optional
      scripts/              # Optional
      assets/               # Optional
```

`answers/skills/` uses the same skill layout for Qlik Answers and is not part of any plugin. `template/skill/` is a starter, not an area.

Search for an existing skill before adding one. Each skill has one location; link to related skills instead of copying them.

## Write a skill

Start from [template/skill](template/skill/). Frontmatter fields are defined in [spec/README.md](spec/README.md).

- The directory name must match the frontmatter `name`, and names must be unique across the repository.
- Write a `description` that states the task and when to use the skill. Avoid broad triggers.
- Include your authorship and an SPDX licence identifier.
- Set `metadata.provenance` to `qlik` or `community` and add the matching `qlik-contributed` or `community-contributed` tag. See [the skill specification](spec/README.md#contribution-provenance). Maintainers confirm the classification during review.
- Keep `SKILL.md` focused. Put supporting detail in `references/`, helpers in `scripts/` and output resources in `assets/`.
- Keep required resources inside the skill directory. If a skill depends on another skill, name it and make sure both are in the same plugin.
- Document prerequisites, file writes, external dependencies and network access. Request the least tool access needed.
- Include a realistic example. Update the area README when its skills change.

Adding a skill to an area adds it to that area's plugin, so increase the plugin version. Do not add skills to the legacy `qlik-cloud-skills` or `qlik-cloud-community-skills` plugins.

## Versioning

Every skill has a semver `metadata.version`. Any change to a file in an existing skill directory requires a higher version than on `main`. Patch, minor and major increases are all accepted.

- Each changed skill needs its own bump, including changes to references, scripts or assets only.
- Moving a skill without renaming it keeps its version history and requires a bump.
- New skills, deleted skills and `template/` are exempt. A renamed skill counts as a new skill.
- To roll back, revert the content and set a version above the one on `main`.

Plugin versions are separate from skill versions. Increase a plugin's version when its content or membership changes, and keep `plugin.json` and `.claude-plugin/plugin.json` aligned.

## Validate before review

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm run validate:spec
corepack pnpm run validate:versions
corepack pnpm run validate:claude
corepack pnpm run validate:plugins
corepack pnpm run test:scripts
```

These checks need no Claude, Codex, Kiro or Qlik account. `validate:spec` checks skill frontmatter and locations, and `validate:versions` checks version increases against `main`. `validate:claude` and `validate:plugins` check the manifests and marketplaces.

You can also run the upstream validator: `skills-ref validate <area>/skills/<skill-name>/`.

## Review and CI

Open a PR that describes the task, the affected skills and plugins, and your validation results. [CODEOWNERS](.github/CODEOWNERS) assigns reviewers.

- [Skill validation](.github/workflows/validate-skill-spec.yml) runs on `*/skills/**`, the spec and validation scripts. On PRs it also checks version increases.
- [Claude validation](.github/workflows/validate-claude-plugin.yml) runs on the Claude marketplace and manifests.
- [Package validation](.github/workflows/validate-agent-plugins.yml) runs on package files, both marketplaces and packaging scripts.
- [Skill lint](.github/workflows/lint-skills.yml) is advisory.
- [SkillSpector](.github/workflows/skillspector.yml) is advisory static security
  review for changed skills; see [the reporting and permission model](#skillspector-advisory-review).

Treat any failing validation as blocking. Skill lint and SkillSpector are advisory
exceptions, not required checks; scanner errors still need investigation.

## Add an area

1. Create `<area>/` using the layout above, with a README describing what the plugin does and its prerequisites.
2. Set the plugin identifier as `name` in both manifests.
3. Add the plugin to `.claude-plugin/marketplace.json` and `.agents/plugins/marketplace.json`.
Validation, CI and [CODEOWNERS](.github/CODEOWNERS) review routing pick up new areas automatically. Core maintainers are requested on every change, and skill reviewers are also requested for files under `<area>/skills/`.

## Security

Never add secrets, credentials, personal tenant data or instructions that bypass host controls. Explain why a skill needs scripts, file access or external resources. Changes that fetch external content need maintainer review.

Report vulnerabilities privately to `security@qlik.com` with the subject `[Agent Skills] Vulnerability Report`. Use issues for bugs and suggestions, and discussions for design questions. This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).

### SkillSpector advisory review

[SkillSpector](https://github.com/NVIDIA/SkillSpector) scans every remaining
`<area>/skills/<skill>/` directory touched by a PR, including reference/script
deletions and both sides of moves. Selection uses the merge base; entirely deleted
skills and the starter template are not scanned. Existing validation scopes are
unchanged. This is static analysis (`--no-llm`), not a security certification or
an Agent Skills-compatible runtime verification.

The read-only PR workflow installs SkillSpector at commit
`aadffa3c4284877924df1b63e559ec3e8318281c` (2.13.7) using its frozen upstream
dependency lock and Python 3.12. Installation downloads upstream source, Python
and dependencies. Scans read local skill files and write reports to runner
temporary storage; they do not execute skill scripts, request LLM credentials,
enable tracing, follow transitive URLs or inspect downloaded dependencies.
The scanner subprocess receives only PATH, a temporary HOME and locale.
External actions are pinned to immutable commits; review scanner/action updates
as security-sensitive dependency changes.

A separate `workflow_run` workflow, loaded from the default branch, updates one
bot-owned PR comment with severity counts, up to 20 findings with source-line
links, scan errors and coverage caveats. It lists `AE1` separately as a coverage
gap: the referenced file was not fully inspected and needs manual review. A
parser hint is shown when the scan evidence supports one. This presentation
does not suppress the finding or change its original severity in the detailed
report. If the rendered comment would exceed GitHub's comment size limit, it
is replaced by a short notice linking to the artifact. Publishers are
serialised per source repository and head branch, so unrelated PRs do not
replace each other's pending update. Full JSON, SARIF and logs are retained
in the linked scan-run artifact for 14 days. The publisher only executes
default-branch code, treats reports as untrusted data and verifies the open PR's
head commit and repository through GitHub before posting. It does not use PR
numbers supplied by artifacts. No `pull_request_target` or personal token is
needed. Fork PRs use the same report path after any required maintainer approval
to run Actions; comments require both workflows to be present on the default
branch and repository policy to allow the publisher's `pull-requests: write`.
Missing/invalid reports are reported as unavailable, never as clean scans.

Native SARIF upload is best effort in a separate data-only job with
`security-events: write`; it never checks out or executes PR code. It is limited
to same-repository PRs and at most 20 successfully reported skills per run
([GitHub's SARIF limit](https://docs.github.com/en/code-security/reference/code-scanning/sarif-files/sarif-support#file-compatibility)).
Forks, larger scans, permission failures and disabled code scanning retain SARIF
in the artifact. Per-skill analysis IDs keep changed-skill results separate;
this is not a full-repository baseline, and unchanged/deleted skills are not
rescanned. Native annotations only appear where GitHub can match findings to
changed lines; the comment covers findings elsewhere within changed skills too.
Check the comment's upload status and run logs. Actual hosted comment and
code-scanning delivery must be verified after deployment on the default branch;
local checks do not prove GitHub token permissions.

The initial static trial on 30 November 2026 scanned all 23 canonical skills:
all executions succeeded, with 73 findings (53 HIGH, 20 MEDIUM). Six skills had
complete coverage, 11 were complete with caveats, and six were partial (40-80%).
There were 37 incomplete-reference findings, eight anti-refusal matches, eight
autonomy matches and 20 other findings. Spot checks found context-blind matches:
Qlik's documented "no warning" failure modes were labelled anti-refusal, and
legitimate access-token guidance was labelled credential access. Parser limits
and runtime-generated reference paths also affect coverage. These are review
signals, not 73 confirmed vulnerabilities or a measured false-positive rate.
No baseline, shipped baseline or suppression is applied: inspect the cited
source and JSON completeness ledger before accepting a finding. Any future
suppression needs a specific rationale, maintainer review and a demonstrated
effect on retained findings and coverage reporting; do not blanket-ignore rules
or suppress incomplete analysis to make a scan appear clean.
