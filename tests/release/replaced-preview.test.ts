import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { previewCommit } from "../../scripts/release/replaced-preview";

const commit = "a".repeat(40);
const compose = (tag: string) =>
	`services:\n  migrate:\n    image: ghcr.io/chalmers-choir/klokkylen-api:${tag}@sha256:${"b".repeat(64)}\n`;
const preview = compose(`dev-${commit}-123-1`);

/** Runs the script with a `gh` that answers from files and records the comments. */
function run(composeFile: string, pulls: object[]) {
	const dir = mkdtempSync(join(tmpdir(), "replaced-preview-"));
	writeFileSync(join(dir, "compose"), composeFile);
	writeFileSync(join(dir, "pulls"), JSON.stringify(pulls));
	writeFileSync(join(dir, "comments"), "");
	writeFileSync(
		join(dir, "gh"),
		`#!/bin/sh
case "$2" in
  */contents/dev/klokkylen/*ref=dev) cat "${dir}/compose" ;;
  */commits/${commit}/pulls) cat "${dir}/pulls" ;;
  */comments) echo "$2 $4" >> "${dir}/comments" ;;
  *) exit 1 ;;
esac
`,
	);
	chmodSync(join(dir, "gh"), 0o755);
	const { exitCode } = Bun.spawnSync(
		["bun", "scripts/release/replaced-preview.ts"],
		{
			env: {
				...process.env,
				PATH: dir + ":" + process.env.PATH,
				APP: "klokkylen",
				GITHUB_REPOSITORY: "chalmers-choir/klokkylen",
				TAG: "v1.2.0",
				RELEASE_URL: "https://example.com/v1.2.0",
			},
		},
	);
	expect(exitCode).toBe(0);
	return readFileSync(join(dir, "comments"), "utf8");
}

test("finds the pull request's commit, and none for a release", () => {
	expect(previewCommit(preview)).toBe(commit);
	expect(previewCommit(compose("1.2.0"))).toBeUndefined();
});

test("comments on the open pull request that is on dev", () => {
	const comments = run(preview, [
		{ number: 7, state: "closed" },
		{ number: 8, state: "open" },
	]);
	expect(comments).toStartWith(
		"repos/chalmers-choir/klokkylen/issues/8/comments body=",
	);
	expect(comments).toContain("[v1.2.0](https://example.com/v1.2.0)");
	expect(comments).toContain("/deploy");
});

test("stays quiet for a merged pull request or a release", () => {
	expect(run(preview, [{ number: 7, state: "closed" }])).toBe("");
	expect(run(compose("1.2.0"), [])).toBe("");
});
