# AGENTS.md

This repository is the source for task-focused Qlik Agent Skills, portable Agent Plugins packages and Claude plugin metadata.

## Operating principles

- Prefer evidence-based changes over aspirational wording.
- Keep repo-local validation scoped to the files and paths that are actually checked by CI.
- Do not claim cross-runtime compatibility unless it is verified in that runtime.
- Do not require personal Claude or other vendor account access for routine repository validation.
- Separate required repo-local checks from optional host-specific runtime verification.

## Required validation

Run these before considering a change ready for review:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm run validate:spec
corepack pnpm run validate:versions
corepack pnpm run validate:claude
corepack pnpm run validate:plugins
corepack pnpm run test:scripts
```

`validate:versions` compares your working tree with the merge base of `origin/main` (or `main`).

## Skill versioning

- Any change to a file inside an existing skill folder (`<category>/skills/<skill>/`) must increase that skill's `metadata.version`. Patch, minor, and major bumps are all accepted.
- Each changed skill needs its own bump; one PR can touch several skills.
- New skills, fully deleted skills, and `template/` are exempt.
- Rollbacks roll forward: revert the content, but set a version above the current one on `main`.

## Contribution provenance

Every skill must set `metadata.provenance` to `qlik` or `community` and include the matching `qlik-contributed` or `community-contributed` tag. `validate:spec` checks that the field and tag agree; agents and reviewers must also check that the classification is factually correct.

- For an existing skill, preserve its established origin across moves and package changes. Check the path and metadata on the merge base or `origin/main`, following renames with Git history when necessary. A skill previously under `community/skills/` remains `community`; moving it into a task-area package does not make it `qlik`.
- For a new skill, use `qlik` only when the contribution is explicitly identified as Qlik-originated and that classification is confirmed by a Qlik maintainer. Otherwise use `community`.
- Do not infer `qlik` provenance from the task area, use of Qlik products or APIs, package inclusion, a Qlik-looking username or email address, or GitHub association alone.
- Check all three representations together: `metadata.provenance`, the contribution tag in `metadata.tags`, and the contribution label in the area README. They must describe the same origin.
- If the available evidence is missing or conflicting, flag the provenance for maintainer confirmation instead of guessing or silently relabelling it.

## CI scope

The repo’s automated validation is intentionally scoped to the relevant repo paths.

- Skill spec validation is defined in `.github/workflows/validate-skill-spec.yml`. It triggers on any file inside any `<category>/skills/` folder and, on pull requests, also runs the skill version-bump check.
- Claude plugin validation is defined in `.github/workflows/validate-claude-plugin.yml`.
- Portable package and selection validation is defined in `.github/workflows/validate-agent-plugins.yml`. This workflow uses category-independent paths (`*/skills/**`, `*/plugin.json`, `*/.claude-plugin/**` and package notices), both catalogues and packaging tooling. Answers skill changes can trigger it, but Answers remains excluded from plugin membership.
- Skill lint remains advisory in `.github/workflows/lint-skills.yml`.
- SkillSpector is advisory in `.github/workflows/skillspector.yml`, with a
  default-branch-only publisher in `.github/workflows/skillspector-comment.yml`.
  It scans changed skills without LLMs; see CONTRIBUTING.md for reporting and permissions.

These are not required status checks in branch protection: a failure is shown on the PR but does not block merging, so reviewers should treat a failing validation as blocking. Skill lint and SkillSpector are advisory exceptions, not merge gates.

Do not widen those workflows unless the repo policy explicitly changes.

## Organisation and ownership

- Each skill has one canonical location by task area. Preserve attribution, licences and applicable support notices.
- Maintenance review is routed through `.github/CODEOWNERS`; package inclusion does not create a Qlik Support commitment.
- Category packages use `<category>/` as their root and contain `plugin.json`, `.claude-plugin/plugin.json` and `skills/`. Keep manifest identities, descriptions and versions aligned.
- Increase plugin versions when packaged content or membership changes, including affected legacy entries. This release decision is reviewed separately from automated skill-version checks.
- Discover categories from the shared folder convention; do not add category allowlists to tooling or CI. Version comparisons discover skill locations from each Git revision, including removed categories.
- The legacy Claude plugins `qlik-cloud-skills` and `qlik-cloud-community-skills` keep their original membership until they are removed after 15 December 2026. Do not add skills to them.
- Generated/custom bundles must not introduce a second editable skill copy.

## Documentation standards

When editing docs or repo messaging:

- avoid broad claims like “works everywhere” or “fully supported across all tools” unless the support is explicitly validated per host runtime
- prefer language like “designed for Agent Skills-compatible runtimes” or “should be verified in the consuming host environment”
- keep PR and review guidance aligned with the repo’s actual validation gates

## Review expectations

- Required for routine repo changes: the repo-local validation commands above
- Optional and host-specific: runtime checks that depend on a specific agent or Claude installation flow
- Personal vendor account access should not be required for normal contribution and review flow
- If a change introduces scripts, network access, file I/O, or external dependencies, document the need, keep the scope narrow, and prefer least-privilege permissions
- Never add secrets, credentials, user data, or tokens to skills, examples, or docs

## Files to check when editing repo guidance

- `README.md`
- `CONTRIBUTING.md`
- `.github/pull_request_template.md`
- `.github/workflows/validate-skill-spec.yml`
- `.github/workflows/validate-claude-plugin.yml`
- `.claude-plugin/marketplace.json` and `.agents/plugins/marketplace.json`
- `INSTALLATION.md`
- Area `README.md` and both plugin manifests
- `.github/workflows/validate-agent-plugins.yml`
