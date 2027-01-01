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

test("announcement validation uses published release history without publishing historical edits", () => {
	const cwd = mkdtempSync(tmpdir() + "/release-history-");
	try {
		const source = cwd + "/source";
		mkdirSync(source);
		mkdirSync(source + "/releases");
		const git = (...args: string[]) =>
			execFileSync("git", ["-C", source, ...args], { encoding: "utf8" }).trim();
		const write = (file: string, value: unknown) =>
			writeFileSync(source + "/" + file, JSON.stringify(value));
		const commit = (version: string) => {
			writeFileSync(source + "/VERSION", version);
			git("add", ".");
			git(
				"-c",
				"user.email=test@example.org",
				"-c",
				"user.name=test",
				"commit",
				"--allow-empty",
				"-qm",
				version,
			);
			return git("rev-parse", "HEAD");
		};
		git("init", "-q");
		write("release-notes.config.json", {
			directory: "releases",
			versionFile: "VERSION",
			locales: ["en"],
			defaultLocale: "en",
			requireExplicitSkip: true,
		});
		const base = commit("0.2.0");
		for (const tag of ["v0.1.0", "v0.1.1", "v0.1.2", "v0.2.0"]) git("tag", tag);
		const note = (version: string) => ({
			version,
			date: "2026-12-21",
			locales: {
				en: {
					summary: "Updates",
					changes: [{ title: "New", description: "Example" }],
				},
			},
		});
		write("releases/v0.1.0.json", note("0.1.0"));
		commit("0.2.0");
		const published = (tag_name: string) => ({
			tag_name,
			draft: false,
			published_at: "2026-12-21",
			prerelease: false,
		});
		const history = [
			[published("v0.2.0"), { ...published("v0.1.1"), draft: true }],
			[published("v0.1.0"), published("v0.0.9")],
		];
		writeFileSync(cwd + "/history", JSON.stringify(history));
		writeFileSync(
			cwd + "/gh",
			`#!/bin/bash
printf '%s\\n' "$2" >> "$CASE/api-calls"
case "$2" in
 */releases\\?*) cat "$CASE/history" ;;
 */pulls) echo '[{"merged_at":"today","base":{"ref":"main"},"labels":[{"name":"skip-whats-new"}]}]' ;;
 */releases/generate-notes) echo '{"body":"generated"}' ;;
 */git/refs) echo '{}' ;;
 *) echo '[]' ;;
esac`,
			{ mode: 0o755 },
		);
		// The package checks schema and history in its own suite. This stub records the
		// exact contract at the workflow boundary, or runs the local CLI for an integration check.
		writeFileSync(
			cwd + "/bunx",
			`#!/bin/bash
printf '%s\\n' "$@" > "$CASE/args"
test -z "$GH_TOKEN" || exit 90
if [[ -n "$CSK_TEST_RELEASE_NOTES_CLI" ]]; then
  shift
  exec bun "$CSK_TEST_RELEASE_NOTES_CLI" "$@"
fi
test "$FAIL_NOTES" != yes
`,
			{ mode: 0o755 },
		);

		const run = (before: string, fail = false, allowPublish = true) => {
			rmSync(cwd + "/output", { force: true });
			writeFileSync(cwd + "/api-calls", "");
			writeFileSync(
				cwd + "/event",
				JSON.stringify({ before, repository: { default_branch: "main" } }),
			);
			return Bun.spawnSync(
				[process.execPath, import.meta.dir + "/../../scripts/release/plan.ts"],
				{
					cwd,
					env: {
						...process.env,
						PATH: cwd + ":" + process.env.PATH,
						CASE: cwd,
						FAIL_NOTES: fail ? "yes" : "",
						ALLOW_PUBLISH: String(allowPublish),
						GH_TOKEN: "fixture-token",
						GITHUB_REPOSITORY: "example/app",
						GITHUB_OUTPUT: cwd + "/output",
						GITHUB_EVENT_PATH: cwd + "/event",
					},
				},
			);
		};
		const args = () => readFileSync(cwd + "/args", "utf8").split("\n");
		const calls = () => readFileSync(cwd + "/api-calls", "utf8");
		expect(run(base, false, false).exitCode).toBe(0);
		expect(args().slice(4, 8)).toEqual([
			"--published-tags",
			JSON.stringify(["v0.2.0", "v0.1.0"]),
			"--proposed-version",
			"",
		]);
		expect(calls().trim().split("\n")).toEqual([
			"repos/example/app/releases?per_page=100",
		]);
		expect(existsSync(cwd + "/output")).toBe(false);
		// Even on an unrelated commit the history is validated. A failed validator
		// must not produce release outputs. The real CLI rejects the missing release.
		const previous = git("rev-parse", "HEAD");
		write("releases/v0.1.1.json", note("0.1.1"));
		const draft = commit("0.2.0");
		expect(run(previous, true, false).exitCode).not.toBe(0);
		commit("0.2.0");
		expect(run(draft, true, false).exitCode).not.toBe(0);
		expect(existsSync(cwd + "/output")).toBe(false);
		rmSync(source + "/releases/v0.1.1.json");
		const beforeBump = commit("0.2.0");
		commit("0.3.0");
		expect(run(beforeBump).exitCode).toBe(0);
		expect(args().slice(6, 9)).toEqual([
			"--proposed-version",
			"0.3.0",
			"--skip",
		]);
		expect(readFileSync(cwd + "/output", "utf8")).toContain("tag=v0.3.0");
		expect(calls().match(/releases\?per_page=100/g)).toHaveLength(1);
		// The proposed-version exception must not hide a conflicting draft release.
		writeFileSync(
			cwd + "/history",
			JSON.stringify([...history, [{ ...published("v0.3.0"), draft: true }]]),
		);
		expect(run(beforeBump).exitCode).not.toBe(0);
		expect(existsSync(cwd + "/output")).toBe(false);
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});
