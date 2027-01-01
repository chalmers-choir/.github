import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";

import { readReleaseVersion, valid } from "./version";

process.chdir("source");
const git = (...args: string[]) =>
	execFileSync("git", args, {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trimEnd();
const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, "utf8"));
const sha = git("rev-parse", "HEAD");
if (
	process.env.GITHUB_EVENT_NAME !== "push" ||
	sha !== event.after ||
	sha !== process.env.GITHUB_SHA
)
	throw Error("Expected the exact commit of a push");

/** Only proven ordinary, non-release pushes may avoid repeating PR checks. */
function requiresChecks() {
	if (
		event.created !== false ||
		event.forced !== false ||
		event.deleted !== false ||
		typeof event.before !== "string" ||
		!/^[0-9a-f]{40}$/.test(event.before)
	)
		return true;
	try {
		git("merge-base", "--is-ancestor", event.before, sha);
		const old = readReleaseVersion(git, event.before, "VERSION");
		const version = readReleaseVersion(git, sha, "VERSION");
		if (!valid(old) || old !== version) return true;
		// A missing or unfinished release should retain full merged-commit verification.
		const tag = "v" + version;
		const tagged = git("rev-parse", "refs/tags/" + tag + "^{commit}");
		git("merge-base", "--is-ancestor", tagged, event.before);
		const published = JSON.parse(
			execFileSync(
				"gh",
				[
					"api",
					"--method",
					"GET",
					"repos/" + process.env.GITHUB_REPOSITORY + "/releases/tags/" + tag,
				],
				{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
			),
		);
		return !(
			published.tag_name === tag &&
			published.draft === false &&
			published.prerelease === version.includes("-") &&
			typeof published.published_at === "string" &&
			published.published_at.length > 0
		);
	} catch {
		// Unavailable history, tag or release information never skips tests.
		return true;
	}
}

const required = requiresChecks();
console.log(
	required ? "Run full checks" : "Already published VERSION is unchanged",
);
appendFileSync(
	process.env.GITHUB_OUTPUT!,
	"checks-required=" + required + "\n",
);
