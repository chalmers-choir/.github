// Production runs 0.8.3 while the default branch is on 0.9.0-beta.1.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scripts = join(import.meta.dir, "../../scripts/release");
const repository = {
	default_branch: "master",
	full_name: "chalmers-choir/csk-hub",
};
const digest = "sha256:" + "a".repeat(64);

let work: string;
let source: string;

const git = (...args: string[]) =>
	execFileSync(
		"git",
		["-c", "user.name=test", "-c", "user.email=test@example.org", ...args],
		{ cwd: source, encoding: "utf8" },
	).trim();

function commit(version: string) {
	writeFileSync(join(source, "VERSION"), version);
	git("add", ".");
	git("commit", "--allow-empty", "-qm", version);
	return git("rev-parse", "HEAD");
}

function defaultBranch(version: string) {
	git("switch", "-q", "master");
	commit(version);
	git("update-ref", "refs/remotes/origin/master", "HEAD");
}

beforeEach(() => {
	work = mkdtempSync(join(tmpdir(), "hotfix-test-"));
	source = join(work, "source");
	mkdirSync(source);
	git("init", "-qb", "master");
	git("remote", "add", "origin", source);
	commit("0.8.3");
	git("tag", "v0.8.3");
	git("branch", "release/0.8");
	defaultBranch("0.9.0-beta.1");
	git("tag", "v0.9.0-beta.1");
	writeFileSync(
		join(work, "gh"),
		`#!/bin/sh
echo "$@" >> ${work}/calls
case "$2" in
 */commits/*/pulls) echo "[{\\"merged_at\\":\\"today\\",\\"base\\":{\\"ref\\":\\"$MERGED_TO\\"}}]" ;;
 */releases\\?*) echo '[[{"tag_name":"v0.9.0-beta.1","prerelease":true},{"tag_name":"v0.8.3"}]]' ;;
 */releases/generate-notes) echo '{"body":"generated"}' ;;
 *) echo '[]' ;;
esac
`,
		{ mode: 0o755 },
	);
});

afterEach(() => rmSync(work, { recursive: true, force: true }));

const calls = () => readFileSync(join(work, "calls"), "utf8");

function release(branch: string, version: string, options: any = {}) {
	git("switch", "-q", branch);
	const before = git("rev-parse", "HEAD");
	const sha = commit(version);
	const event = options.pr
		? {
				action: "opened",
				repository,
				pull_request: {
					number: 7,
					base: { ref: branch, sha: before },
					head: { sha, repo: repository },
				},
			}
		: { before, ref: "refs/heads/" + branch, repository };
	writeFileSync(join(work, "event"), JSON.stringify(event));
	const result = Bun.spawnSync([process.execPath, join(scripts, "plan.ts")], {
		cwd: work,
		env: {
			...process.env,
			PATH: work + ":" + process.env.PATH,
			GITHUB_REPOSITORY: repository.full_name,
			GITHUB_OUTPUT: join(work, "output"),
			GITHUB_EVENT_PATH: join(work, "event"),
			MERGED_TO: options.mergedTo ?? branch,
		},
	});
	const output = join(work, "output");
	return {
		errors: result.stderr.toString(),
		output: existsSync(output) ? readFileSync(output, "utf8") : "",
	};
}

test("a hotfix is released, with notes since the version it fixes", () => {
	const { errors, output } = release("release/0.8", "0.8.4");
	expect(errors).toBe("");
	expect(output).toBe("tag=v0.8.4\nversion=0.8.4\nchannel=latest\n");
	expect(calls()).toContain("previous_tag_name=v0.8.3");
});

test("the default branch continues with its next beta", () => {
	const { errors, output } = release("master", "0.9.0-beta.2");
	expect(errors).toBe("");
	expect(output).toContain("tag=v0.9.0-beta.2\n");
	expect(calls()).toContain("previous_tag_name=v0.9.0-beta.1");
});

for (const [version, reason] of [
	["0.9.0", "releases only its own fixes"],
	["0.8.4-rc.1", "releases only its own fixes"],
	["0.8.2", "Expected a higher SemVer"],
] as const)
	test(`release/0.8 can't release ${version}`, () => {
		const { errors, output } = release("release/0.8", version);
		expect(errors).toContain(reason);
		expect(output).toBe("");
	});

test("a hotfix can't pass a beta of the same version", () => {
	defaultBranch("0.8.4-beta.1");
	expect(release("release/0.8", "0.8.4").errors).toContain(
		"Expected a version below 0.8.4-beta.1",
	);
});

for (const [branch, version, other] of [
	["release/0.8", "0.8.4", "master"],
	["master", "0.9.0", "release/0.8"],
] as const)
	test(`${branch} needs a pull request merged to itself`, () => {
		const { errors } = release(branch, version, { mergedTo: other });
		expect(errors).toContain("must come from a merged pull request");
	});

for (const [branch, version, target] of [
	[
		"release/0.8",
		"0.8.4",
		"Staging is updated first, unless it runs a newer version.",
	],
	[
		"master",
		"0.9.0",
		"Publish GHCR images and GitHub Release, verify staging, then promote to production if checks pass.",
	],
	[
		"master",
		"0.9.0-beta.2",
		"Publish GHCR images and GitHub Release, verify staging only.",
	],
] as const)
	test(`the preview says where ${version} goes`, () => {
		const { errors } = release(branch, version, { pr: true });
		expect(errors).toBe("");
		expect(calls()).toContain(target);
	});

for (const hotfix of [false, true])
	test(`only a hotfix asks csk-infra for one: ${hotfix}`, () => {
		git("switch", "-q", "release/0.8");
		const sha = commit("0.8.4");
		git("tag", "v0.8.4");
		const images = `ghcr.io/chalmers-choir/csk-hub-api:0.8.4@${digest}`;
		const url = "https://github.com/chalmers-choir/csk-hub/releases/tag/v0.8.4";
		execFileSync(
			join(scripts, "request-deployment.sh"),
			[
				"--app",
				"csk-hub",
				"--tag",
				"v0.8.4",
				"--migrations",
				"apps/api/drizzle",
				...(hotfix ? ["--hotfix"] : []),
			],
			{
				cwd: source,
				env: {
					...process.env,
					PATH: work + ":" + process.env.PATH,
					GITHUB_REPOSITORY: repository.full_name,
					NOTES: images,
					RELEASE_URL: url,
				},
			},
		);
		expect(calls()).toBe(
			`workflow run propose-deployment.yml --repo chalmers-choir/csk-infra -f sha=${sha} -f app=csk-hub -f version=0.8.4 -f images=${images}  -f release_url=${url} -f migrations=no${hotfix ? " -f hotfix=true" : ""}\n`,
		);
	});
