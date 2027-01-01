import { expect, test } from "bun:test";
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

type Fixture = {
	old?: string;
	next?: string;
	tag?: boolean;
	tagAfter?: boolean;
	release?: "draft" | "unpublished" | "missing" | "wrong-channel";
	branch?: string;
	before?: "missing" | "creation" | "unrelated";
	forced?: boolean;
	wrongSha?: boolean;
	pr?: boolean;
};

const cases: [string, boolean | null, Fixture?][] = [
	["ordinary merge", false],
	["trimmed version", false, { old: "0.6.0\n" }],
	["stable release", true, { next: "0.7.0" }],
	["release candidate", true, { next: "0.7.0-rc.1" }],
	[
		"ordinary merge after a published prerelease",
		false,
		{ old: "0.7.0-rc.1", next: "0.7.0-rc.1" },
	],
	["hotfix version bump", true, { next: "0.6.1", branch: "release/0.6" }],
	["ordinary hotfix branch merge", false, { branch: "release/0.6" }],
	["unchanged version without a release tag", true, { tag: false }],
	["tag is not an ancestor of the previous commit", true, { tagAfter: true }],
	["unfinished release with a draft", true, { release: "draft" }],
	["tag with no published release", true, { release: "unpublished" }],
	["release missing or API unavailable", true, { release: "missing" }],
	[
		"release channel disagrees with the tag",
		true,
		{ release: "wrong-channel" },
	],
	["VERSION removed", true, { next: undefined }],
	["VERSION introduced", true, { old: undefined }],
	["invalid unchanged VERSION", true, { old: "v0.6.0", next: "v0.6.0" }],
	["previous commit missing", true, { before: "missing" }],
	["new hotfix branch", true, { before: "creation", branch: "release/0.6" }],
	["non-fast-forward push", true, { before: "unrelated" }],
	["force push", true, { forced: true }],
	["wrong checked-out commit", null, { wrongSha: true }],
	["not a push", null, { pr: true }],
];

for (const [name, required, overrides] of cases) {
	test("release preflight: " + name, () => {
		const example: Fixture = { old: "0.6.0", next: "0.6.0", ...overrides };
		const cwd = mkdtempSync(join(tmpdir(), "release-preflight-"));
		try {
			const source = join(cwd, "source");
			mkdirSync(source);
			const git = (...args: string[]) =>
				execFileSync(
					"git",
					[
						"-c",
						"user.name=test",
						"-c",
						"user.email=test@example.org",
						...args,
					],
					{ cwd: source, encoding: "utf8" },
				).trim();
			const branch = example.branch ?? "main";
			git("init", "-qb", branch);
			let revision = 0;
			function commit(version: string | undefined) {
				writeFileSync(join(source, "note"), String(++revision));
				const path = join(source, "VERSION");
				if (version === undefined) rmSync(path, { force: true });
				else writeFileSync(path, version);
				git("add", "-A");
				git("commit", "--allow-empty", "-qm", version ?? "no version");
				return git("rev-parse", "HEAD");
			}
			let before = commit(example.old);
			const tag = "v" + example.old?.trimEnd();
			if (example.old && example.tag !== false && !example.tagAfter)
				git("tag", tag);
			const sha = commit(example.next);
			if (example.tagAfter) git("tag", tag);
			if (example.before === "unrelated") {
				git("switch", "--orphan", "unrelated");
				before = commit(example.old);
				git("switch", branch);
			}
			if (example.before === "missing") before = "f".repeat(40);
			if (example.before === "creation") before = "0".repeat(40);

			const release = {
				tag_name: tag,
				draft: example.release === "draft",
				prerelease: example.release === "wrong-channel" || tag.includes("-"),
				published_at:
					example.release === "unpublished" ? null : "2026-12-01T00:00:00Z",
			};
			writeFileSync(
				join(cwd, "event"),
				JSON.stringify({
					before,
					after: sha,
					ref: "refs/heads/" + branch,
					created: example.before === "creation",
					deleted: false,
					forced: example.forced ?? false,
				}),
			);
			writeFileSync(
				join(cwd, "gh"),
				`#!/bin/sh
printf '%s\\n' "$@" >> "$GITHUB_OUTPUT.calls"
test "$1" = api && test "$2" = --method && test "$3" = GET && test "$#" = 4 || exit 91
test "$RELEASE_MISSING" != yes || exit 1
printf '%s\\n' "$FIXTURE_RELEASE"
`,
				{ mode: 0o755 },
			);

			const output = join(cwd, "output");
			const refs = git("show-ref");
			const result = Bun.spawnSync(
				[
					process.execPath,
					join(import.meta.dir, "../../scripts/release/preflight.ts"),
				],
				{
					cwd,
					env: {
						...process.env,
						PATH: cwd + ":" + process.env.PATH,
						GITHUB_EVENT_NAME: example.pr ? "pull_request" : "push",
						GITHUB_EVENT_PATH: join(cwd, "event"),
						GITHUB_OUTPUT: output,
						GITHUB_REPOSITORY: "example/app",
						GITHUB_SHA: example.wrongSha ? before : sha,
						FIXTURE_RELEASE: JSON.stringify(release),
						RELEASE_MISSING: example.release === "missing" ? "yes" : "",
					},
				},
			);
			expect(result.exitCode === 0).toBe(required !== null);
			if (required === null) expect(existsSync(output)).toBe(false);
			else
				expect(readFileSync(output, "utf8")).toBe(
					"checks-required=" + required + "\n",
				);
			if (required === false)
				expect(readFileSync(output + ".calls", "utf8")).toBe(
					"api\n--method\nGET\nrepos/example/app/releases/tags/" + tag + "\n",
				);
			expect(git("show-ref")).toBe(refs);
			expect(git("status", "--porcelain")).toBe("");
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	});
}
