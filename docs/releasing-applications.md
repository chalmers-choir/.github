# Application releases

Set up [CI](continuous-integration.md) first, because the release runs it on the merged commit.
Copy [the starter](../workflow-templates/release.yml), replacing the image names,
Dockerfile paths, migration directory, branch and [workflow version](workflow-versions.md).
Configure CSK_INFRA_TOKEN for Actions write on csk-infra only. Customize .github/release.yml categories and label administrative
PRs release-only. Bootstrap VERSION at the last existing tag without republishing.

Bump VERSION. To opt into announcements add release-notes.config.json and follow
[the CLI contract](https://github.com/chalmers-choir/csk-shared/tree/main/packages/release-notes).
Review the localized copy, generated PR list and deployment targets. Stable notes
compare with the last stable release, candidates with the preceding release.
Merge publishes the exact commit, images and release, then explicitly dispatches
infra. No release event listener or manual tag is needed.

## Recovery

Rerun the original push job on the same SHA. It accepts its own tag and identical
version and SHA image digests. An incomplete pair requires verifying build provenance
and restoring only the missing alias from the verified digest before retrying.
Never replace a published alias. Conflicting artifacts require a new version.
A failed build cannot dispatch. For a failed dispatch check CSK_INFRA_TOKEN and
rerun. For later failures retry the infra run after following its deployment policy.
A retry cannot move staging backwards.
