import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

for (const [version, expected, bootstrap, allowPublish] of [
	["0.7.0", "latest"],
	["0.7.0-rc.1", "rc"],
	["0.6.0", ""],
	["v0.7.0", null],
	["0.7.0-rc.01", null],
	["0.5.0", null],
	// VERSION is new, and v0.6.0 was released by hand.
	["0.6.0", "", true],
	["0.7.0", "latest", true],
	["0.5.0", null, true],
	["0.7.0", null, false, false],
	["0.6.0", "", false, false],
] as [string, string | null, boolean?, boolean?][]) {
	const title =
		allowPublish === false
			? "validate only "
			: bootstrap
				? "added "
				: "merged ";
	test(title + version, () => {
		const cwd = mkdtempSync(tmpdir() + "/plan-");
		try {
			mkdirSync(cwd + "/source");
			const git = (...args: string[]) =>
				execFileSync("git", ["-C", cwd + "/source", ...args], {
					encoding: "utf8",
				}).trim();
			git("init", "-q");
			const commit = (v: string) => {
				writeFileSync(cwd + "/source/VERSION", v);
				git("add", "VERSION");
				git(
					"-c",
					"user.email=test@example.org",
					"-c",
					"user.name=test",
					"commit",
					"--allow-empty",
					"-qm",
					v,
				);
			};
			if (bootstrap) {
				git(
					"-c",
					"user.email=test@example.org",
					"-c",
					"user.name=test",
					"commit",
					"--allow-empty",
					"-qm",
					"before",
				);
				git("tag", "v0.6.0");
			} else commit("0.6.0");
			const before = git("rev-parse", "HEAD");
			commit(version);
			writeFileSync(
				cwd + "/event",
				JSON.stringify({ before, repository: { default_branch: "main" } }),
			);
			writeFileSync(
				cwd + "/gh",
				`#!/bin/sh
printf '%s\\n' "$*" >> "$GITHUB_OUTPUT.calls"
case "$2" in
 */pulls) echo '[{"merged_at":"today","base":{"ref":"main"}}]' ;;
 */releases/generate-notes) echo '{"body":"generated"}' ;;
 */git/refs) echo '{}' ;;
 *) echo '[]' ;;
esac`,
				{ mode: 0o755 },
			);
			const result = Bun.spawnSync(
				[process.execPath, import.meta.dir + "/../../scripts/release/plan.ts"],
				{
					cwd,
					env: {
						...process.env,
						PATH: cwd + ":" + process.env.PATH,
						GITHUB_OUTPUT: cwd + "/output",
						ALLOW_PUBLISH: String(allowPublish !== false),
						GITHUB_EVENT_PATH: cwd + "/event",
					},
				},
			);
			expect(result.exitCode === 0).toBe(expected !== null);
			if (expected)
				expect(
					require("node:fs").readFileSync(cwd + "/output", "utf8"),
				).toContain("channel=" + expected);
			else expect(require("node:fs").existsSync(cwd + "/output")).toBe(false);
			if (allowPublish === false)
				expect(require("node:fs").existsSync(cwd + "/output.calls")).toBe(
					false,
				);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	});
}
