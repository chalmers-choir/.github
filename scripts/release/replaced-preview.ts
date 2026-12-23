import { execFileSync } from "node:child_process";

const gh = (...args: string[]) =>
	execFileSync("gh", ["api", ...args], { encoding: "utf8" });

/** The commit of the pull request that a dev Compose file runs, or nothing if it runs a release. */
export function previewCommit(compose: string) {
	return compose.match(/^ {4}image: \S+:dev-([0-9a-f]{40})-\d+-\d+@/m)?.[1];
}

export function replacedMessage(tag: string, url: string) {
	return `ℹ️ [${tag}](${url}) will replace this pull request on shared dev once it runs in production. To put the pull request back after that, comment \`/deploy\`.`;
}

if (import.meta.main) {
	const { APP, GITHUB_REPOSITORY, RELEASE_URL, TAG } = process.env;
	const compose = gh(
		`repos/chalmers-choir/csk-infra/contents/dev/${APP}/compose.yml?ref=dev`,
		"-H",
		"Accept: application/vnd.github.raw+json",
	);
	const commit = previewCommit(compose);
	const pulls: { number: number; state: string }[] = commit
		? JSON.parse(gh(`repos/${GITHUB_REPOSITORY}/commits/${commit}/pulls`))
		: [];
	const open = pulls.find(({ state }) => state === "open");
	if (open) {
		gh(
			`repos/${GITHUB_REPOSITORY}/issues/${open.number}/comments`,
			"-f",
			"body=" + replacedMessage(TAG!, RELEASE_URL!),
		);
		console.log(`Commented on #${open.number}.`);
	} else {
		console.log("No open pull request is on shared dev.");
	}
}
