# Issue tracker

Issues and specs live in GitHub Issues, in the repository they concern. Work that spans several
repositories goes in this one. The commands use the [GitHub CLI](https://cli.github.com), which finds
the repository from the Git remote when run inside a clone.

| Task | Command |
| --- | --- |
| Create | `gh issue create --title "<title>" --body-file <file>` |
| Read | `gh issue view <number> --json number,title,body,author,state,labels,comments` |
| List | `gh issue list --state open --json number,title,labels`, narrowed with `--label` |
| Comment | `gh issue comment <number> --body-file <file>` |
| Label | `gh issue edit <number> --add-label <label>` or `--remove-label <label>` |
| Close | `gh issue close <number> --comment "<reason>"` |

Issues and pull requests share one number series. If `#42` can be either, try `gh pr view 42` first,
then `gh issue view 42`.

## Linking to decisions

A draft ADR may be mentioned only in the branch and pull request that introduce it. Before linking to
an ADR from anywhere else, check that it exists on the repository's default branch on GitHub, and link
to that version. If it isn't there, link to the discussion or the pull request.

## Triage labels

These labels say what an issue is waiting for. Agent skills use the same names for the triage roles.

| Label | Meaning |
| --- | --- |
| `needs-triage` | A maintainer needs to evaluate the issue |
| `needs-info` | Waiting for more information from the reporter |
| `ready-for-agent` | Specified well enough for an agent to do on its own |
| `ready-for-human` | Needs a person to do it |
| `wontfix` | Decided against |

Every repository has them. A new repository needs them created with these names.

**PRs as a request surface: no.** Only issues are triaged, not pull requests from outside the
organization.

## Release category labels

Application repositories use `.github/release.yml` to group merged pull requests in GitHub Release
notes. When opening a pull request, apply the most appropriate category based on its actual changes:

| Label | Change |
| --- | --- |
| `breaking` | Incompatible API, configuration, schema or behavioral changes |
| `enhancement` | New features and user-facing improvements |
| `bug` | Fixes to incorrect behavior |
| `dependencies` | Dependency updates, including Renovate |
| `maintenance` | Refactors, internal cleanup, tooling and documentation |

Use the target repository's configured labels; create a missing configured label rather than
silently leaving a PR in Other improvements. Categories are separate from issue triage labels.
Recheck the category when reviewing or merging, including bot PRs. Preserve other labels.
Use `release-only` for a PR that only bumps the version and adds release notes, not for feature or
fix PRs. See [Releasing](releasing.md).

## Planning larger work

The `wayfinder` skill splits a large question into tickets under one issue, the map.

- **Map:** an issue labelled `wayfinder:map`, with notes, decisions so far and open questions.
- **Tickets:** sub-issues of the map, each labelled `wayfinder:research`, `wayfinder:prototype`,
  `wayfinder:grilling` or `wayfinder:task`.
- **Blockers:** GitHub's issue dependencies. The API takes the blocking issue's database ID, not its
  number:

  ```sh
  id=$(gh api repos/<owner>/<repo>/issues/<blocker> --jq .id)
  gh api --method POST repos/<owner>/<repo>/issues/<ticket>/dependencies/blocked_by -F issue_id="$id"
  ```

- **Next ticket:** the first in map order that is open, unassigned and has no open blocker. Claim it
  with `gh issue edit <number> --add-assignee @me` before starting.
- **Done:** comment with the answer, close the ticket, and add a one-line summary with a link to the
  map's decisions.

Where sub-issues or dependencies aren't available, put `Part of #<map>` or `Blocked by: #<number>` at
the top of the ticket, and list the tickets in the map.
