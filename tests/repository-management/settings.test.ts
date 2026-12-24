import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	mergeSettings,
	repositories,
	rulesets,
	secretScanning,
} from "../../scripts/repository-management/rulesets";

const script = join(
	import.meta.dir,
	"../../scripts/repository-management/settings.ts",
);
const team = "orgs/chalmers-choir/teams/webmasters-active";
const root = "repos/chalmers-choir/csk-hub";
const owners = root + "/contents/.github/CODEOWNERS";

let work: string;
let github: Record<string, any>;

beforeEach(() => {
	work = mkdtempSync(join(tmpdir(), "settings-test-"));
	// Serves GET from github.json, stores PUT and PATCH there, and records every write.
	writeFileSync(
		join(work, "gh"),
		`#!${process.execPath}
const { readFileSync, writeFileSync, appendFileSync } = require("node:fs");
const [, , , , method, path] = process.argv.slice(2);
const file = ${JSON.stringify(join(work, "github.json"))};
const github = JSON.parse(readFileSync(file, "utf8"));
if (method !== "GET") {
  appendFileSync(${JSON.stringify(join(work, "writes"))}, method + " " + path + "\\n");
  const body = readFileSync(0, "utf8");
  if (body) Object.assign(github[path], JSON.parse(body));
  else github[path].enabled = true;
  writeFileSync(file, JSON.stringify(github));
  if (!body) process.exit(0);
}
if (!(path in github)) {
  console.error("gh: Not Found (HTTP 404)");
  process.exit(1);
}
console.log(JSON.stringify(github[path]));
`,
		{ mode: 0o755 },
	);
	// A repository that follows the rules.
	const [review, branch, releases, ci] = rulesets(repositories["csk-hub"]!);
	const live = { 1: review!, 20584712: branch!, 3: releases!, 5: ci! };
	github = {
		[team]: { privacy: "closed" },
		[root]: {
			full_name: "chalmers-choir/csk-hub",
			archived: false,
			private: false,
			permissions: { admin: true },
			...mergeSettings(repositories["csk-hub"]!),
			security_and_analysis: secretScanning,
		},
		[root + "/private-vulnerability-reporting"]: { enabled: true },
		[root + "/teams?per_page=100"]: [
			{ slug: "webmasters-active", permission: "admin" },
		],
		[owners]: { content: btoa("* @chalmers-choir/webmasters-active\n") },
		[root + "/rulesets?per_page=100"]: [
			...Object.entries(live).map(([id, { name }]) => ({ id: +id, name })),
			// Never read or changed: there is no response for it.
			{ id: 4, name: "Something else" },
		],
	};
	for (const [id, ruleset] of Object.entries(live))
		github[`${root}/rulesets/${id}`] = {
			...ruleset,
			source: "chalmers-choir/csk-hub",
			rules: ruleset.rules.toReversed(),
		};
});

afterEach(() => rmSync(work, { recursive: true, force: true }));

function settings(...args: string[]) {
	writeFileSync(join(work, "github.json"), JSON.stringify(github));
	const result = Bun.spawnSync(
		[process.execPath, script, "--repo", "csk-hub", ...args],
		{ env: { ...process.env, PATH: work + ":" + process.env.PATH } },
	);
	const writes = join(work, "writes");
	return {
		exitCode: result.exitCode,
		output: result.stdout.toString(),
		errors: result.stderr.toString(),
		writes: existsSync(writes)
			? readFileSync(writes, "utf8").trim().split("\n")
			: [],
	};
}

test("only an admin can merge without a review", () => {
	const [review, branch, releases] = rulesets(repositories["csk-hub"]!);
	expect(review!.bypass_actors).toEqual([
		{ actor_type: "RepositoryRole", actor_id: 5, bypass_mode: "pull_request" },
	]);
	expect(review!.rules[0]!.parameters).toMatchObject({
		required_approving_review_count: 1,
		require_code_owner_review: true,
	});
	expect(branch!.bypass_actors).toEqual([]);
	expect(releases!.bypass_actors).toEqual([]);
	expect(releases!.rules.map((rule) => rule.type)).toEqual([
		"deletion",
		"update",
	]);
});

test("csk-infra needs no review and only squashes", () => {
	const [branch, ...rest] = rulesets(repositories["csk-infra"]!);
	expect(rest.map(({ name }) => name)).not.toContain("Choir review");
	expect(
		branch!.rules.find((rule) => rule.type === "pull_request")!.parameters,
	).toMatchObject({
		allowed_merge_methods: ["squash"],
		required_approving_review_count: 0,
	});
});

test("hotfix branches are protected like the default branch", () => {
	const all = rulesets(repositories["csk-hub"]!);
	for (const { conditions } of all.filter((r) => r.target === "branch"))
		expect(conditions.ref_name.include).toEqual([
			"~DEFAULT_BRANCH",
			"refs/heads/release/[0-9]*",
		]);
});

test("every repository requires its checks to pass, for admins too", () => {
	for (const config of Object.values(repositories)) {
		const ci = rulesets(config).find(({ name }) => name === "Repository CI")!;
		const checks = ci.rules[0]!.parameters!.required_status_checks;
		expect(checks).not.toEqual([]);
		expect(ci.bypass_actors).toEqual([]);
	}
});

test("secret scanning and private vulnerability reporting are turned on", () => {
	const reporting = root + "/private-vulnerability-reporting";
	github[root].security_and_analysis = {
		secret_scanning: { status: "disabled" },
		secret_scanning_push_protection: { status: "disabled" },
	};
	github[reporting].enabled = false;
	const preview = settings();
	expect(preview.output).toContain("secret_scanning: disabled -> enabled");
	expect(preview.output).toContain(
		"private vulnerability reporting: off -> on",
	);
	const applied = settings("--apply");
	expect(applied.errors).toBe("");
	expect(applied.writes).toEqual([`PUT ${reporting}`, `PATCH ${root}`]);
});

test("a repository that follows the rules has no drift", () => {
	const result = settings("--check");
	expect(result.errors).toBe("");
	expect(result.exitCode).toBe(0);
	expect(result.output).toBe(
		"chalmers-choir/csk-hub\nUnmanaged: Something else (4)\n",
	);
});

test("drift is shown, and changed only with --apply", () => {
	github[root].allow_auto_merge = true;
	github[root + "/rulesets/1"].enforcement = "disabled";
	const preview = settings();
	expect(preview.exitCode).toBe(0);
	expect(preview.output).toContain("allow_auto_merge: true -> false");
	expect(preview.output).toContain(
		'-  "enforcement": "disabled",\n+  "enforcement": "active",',
	);
	const check = settings("--check");
	expect(check.exitCode).toBe(1);
	expect(check.writes).toEqual([]);

	const applied = settings("--apply");
	expect(applied.errors).toBe("");
	expect(applied.exitCode).toBe(0);
	expect(applied.writes).toEqual([`PUT ${root}/rulesets/1`, `PATCH ${root}`]);
});

test("an update keeps the attribution policy", () => {
	const key = "require_extra_approval_for_unattributed_changes";
	const { rules } = github[root + "/rulesets/1"];
	rules[0].parameters[key] = true;
	expect(settings("--check").exitCode).toBe(0);
});

for (const [reason, change] of [
	["Make webmasters-active visible", () => (github[team].privacy = "secret")],
	["Merge CODEOWNERS first", () => delete github[owners]],
	[
		"cannot inspect bypass",
		() => delete github[root + "/rulesets/1"].bypass_actors,
	],
] as const)
	test("nothing is applied: " + reason, () => {
		github[root].allow_auto_merge = true;
		change();
		const result = settings("--apply");
		expect(result.exitCode).toBe(2);
		expect(result.errors).toContain(reason);
		expect(result.writes).toEqual([]);
	});

test("a mistyped command changes nothing", () => {
	github[root].allow_auto_merge = true;
	for (const args of [["--aply"], ["--check", "--apply"]]) {
		const result = settings(...args);
		expect(result.exitCode).toBe(2);
		expect(result.writes).toEqual([]);
	}
});
