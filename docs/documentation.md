# Writing documentation

Conventions for every CSK repository. Documentation is for the person trying to get something done,
not a description of everything that was built.

## Principles

- **One home per topic.** Find the page that already covers it and improve that one. Link to it from
  elsewhere, also across repositories, instead of repeating it.
- **Don't restate the code.** Leave out what a reader can look up in routes, schemas, configuration,
  scripts or tests. Write down intent, relationships, workflows, constraints and surprises.
- **Navigation before detail.** A reader finds the right page without knowing the source tree. Start
  each section with an overview that says where to go for what.
- **Keep purposes apart.** How something works, how to do something, reference and past decisions are
  different needs. Don't mix them on one page.
- **Documentation must earn its place.** Every page has a clear purpose and reader. Delete what is no
  longer true or useful. Git keeps the history.
- **Agents read the same pages as people.** `AGENTS.md` links to them and holds only what is specific
  to agents. See [agent instructions](#agent-instructions).

## In practice

- Update the documentation a change makes untrue in the same PR.
- A how-to guide gives the prerequisites, the steps in order, commands to copy, what to expect, and
  help for what commonly goes wrong. Run the commands before you publish them.
- The root README says what the project is and where to start. Larger repositories have a
  `docs/README.md` that leads to everything else.
- A README beside the code is for detail that only matters while editing that module. List it in the
  repository's documentation home.
- Don't describe what is finished or under development. It goes out of date first.

## Agent instructions

What holds everywhere is in this repository's [`AGENTS.md`](../AGENTS.md). Every other repository has its
own `AGENTS.md`, which starts by telling the agent to fetch the shared one and adds only what is special
there. It is a command and not a link, because a link is easy to skip. Copy the start from
[csk-shared](https://github.com/chalmers-choir/csk-shared/blob/main/AGENTS.md).

Next to it is a `CLAUDE.md` with the single line `@AGENTS.md`. Claude Code needs it when it works in
several repositories at once.

Both files are read in every session, so keep them short.

## Who owns what

| Repository | Owns |
| --- | --- |
| `.github` | Organization-wide conventions, shared workflows and releasing |
| [`webmasteriet-docs`](https://github.com/chalmers-choir/webmasteriet-docs) (private) | Webmästeriet onboarding, meeting records and [how the choir works](https://github.com/chalmers-choir/webmasteriet-docs/blob/main/choir/README.md) |
| [`csk-infra`](https://github.com/chalmers-choir/csk-infra/blob/main/docs/README.md) | Infrastructure, deployment, secrets and operations |
| [`csk-shared`](https://github.com/chalmers-choir/csk-shared) | Shared packages: their use, contracts and development |
| Each application | Its own domain, architecture, development and configuration |

An application explains how it takes part in a shared system and links to the owner for the rest.
