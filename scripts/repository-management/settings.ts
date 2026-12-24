#!/usr/bin/env bun
// Compares the organization's repositories with docs/repository-settings.md, and applies it.
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { diff } from "./diff";
import { api, find, run } from "./github";
import {
	mergeSettings,
	repositories,
	type Rule,
	type Ruleset,
	rulesets,
	secretScanning,
} from "./rulesets";

const usage = `Usage: bun run settings [--check | --apply | --owners-pr] [--repo <name>]

Without a mode it previews the changes and writes nothing.

  --check       Exit with 1 if a repository differs from the rules
  --apply       Change the settings
  --owners-pr   Open a pull request that adds the code owners
  --repo        Only this repository: ${Object.keys(repositories).join(", ")}`;

const ORG = "chalmers-choir";
const TEAM = "webmasters-active";
const OWNERS = `* @${ORG}/${TEAM}\n`;
const OWNERS_FILE = ".github/CODEOWNERS";

type Change = {
	path: string;
	method: "POST" | "PUT" | "PATCH";
	data?: unknown;
};

async function inspect(name: string) {
	const config = repositories[name]!;
	const full = `${ORG}/${name}`;
	const root = `repos/${full}`;
	const repo = await api(root);
	if (repo.full_name !== full || repo.archived || repo.private)
		throw Error(`Unexpected repository: ${full}`);
	const messages = [full];
	const errors: string[] = [];
	const changes: Change[] = [];

	const teams = await api<any[]>(root + "/teams?per_page=100");
	if (
		!repo.permissions.admin ||
		!teams.some(
			(team) =>
				team.slug === TEAM &&
				["push", "maintain", "admin"].includes(team.permission),
		)
	)
		errors.push("Need repository admin and team write access");

	const file = await find(`${root}/contents/${OWNERS_FILE}`);
	const owners = file ? Buffer.from(file.content, "base64").toString() : "";
	if (owners !== OWNERS) {
		messages.push(
			`${OWNERS_FILE}: ${JSON.stringify(owners)} -> ${JSON.stringify(OWNERS)}`,
		);
		if (file) errors.push("Unexpected ownership file. Review manually.");
		else
			for (const other of ["CODEOWNERS", "docs/CODEOWNERS"])
				if (await find(`${root}/contents/${other}`))
					errors.push(`Review existing ${other} before overriding`);
	}

	const patch: Record<string, unknown> = Object.fromEntries(
		Object.entries(mergeSettings(config)).filter(
			([key, value]) => repo[key] !== value,
		),
	);
	for (const [key, value] of Object.entries(patch))
		messages.push(`${key}: ${repo[key]} -> ${value}`);

	const security = Object.entries(secretScanning).filter(
		([key, { status }]) => repo.security_and_analysis?.[key]?.status !== status,
	);
	if (security.length)
		patch.security_and_analysis = Object.fromEntries(security);
	for (const [key, { status }] of security)
		messages.push(
			`${key}: ${repo.security_and_analysis?.[key]?.status} -> ${status}`,
		);

	const reporting = root + "/private-vulnerability-reporting";
	if (!(await api(reporting)).enabled) {
		messages.push("private vulnerability reporting: off -> on");
		changes.push({ path: reporting, method: "PUT" });
	}

	const path = root + "/rulesets";
	let unmanaged = await api<{ id: number; name: string }[]>(
		path + "?per_page=100",
	);
	if (unmanaged.length >= 100)
		throw Error(`${full}: ruleset listing may be incomplete`);
	for (const desired of rulesets(config)) {
		const title = desired.name;
		const adopt = title === "Choir branch" ? config.adopt : undefined;
		const matches = unmanaged.filter(
			(ruleset) => ruleset.name === title || ruleset.id === adopt,
		);
		if (matches.length > 1 || (adopt && matches[0]?.id !== adopt))
			throw Error(`${full}: ambiguous or missing ${title}`);
		const match = matches[0];
		let change: Change = { path, method: "POST", data: desired };
		let current = {};
		if (match) {
			unmanaged = unmanaged.filter((ruleset) => ruleset !== match);
			change = { path: `${path}/${match.id}`, method: "PUT", data: desired };
			const live = await api<Ruleset & { source: string }>(change.path);
			if (live.source !== full || live.target !== desired.target)
				throw Error(`${full}: unexpected source or target for ${title}`);
			// GitHub leaves it out for those who may not see it.
			if (!live.bypass_actors)
				throw Error(`${full}: cannot inspect bypass for ${title}`);
			current = Object.fromEntries(
				Object.keys(desired).map((key) => [key, live[key as keyof Ruleset]]),
			);
			keepAttributionPolicy(live.rules, desired.rules);
		}
		const delta = diff(current, desired);
		if (delta.length) {
			messages.push(`${change.method} ${change.path} (${title})`, ...delta);
			changes.push(change);
		}
	}
	for (const { name, id } of unmanaged)
		messages.push(`Unmanaged: ${name} (${id})`);
	if (Object.keys(patch).length)
		changes.push({ path: root, method: "PATCH", data: patch });
	return {
		name,
		owners,
		changes,
		messages,
		errors,
		defaultBranch: repo.default_branch as string,
	};
}

type Plan = Awaited<ReturnType<typeof inspect>>;

// Set in GitHub's own interface, so an update must not reset it.
function keepAttributionPolicy(live: Rule[], desired: Rule[]) {
	const key = "require_extra_approval_for_unattributed_changes";
	const parameters = (rules: Rule[]) =>
		rules.find((rule) => rule.type === "pull_request")?.parameters;
	const from = parameters(live);
	const to = parameters(desired);
	if (from && to && key in from) to[key] = from[key];
}

async function apply(plan: Plan) {
	for (const { path, method, data } of plan.changes)
		await api(path, method, data);
	if (!plan.changes.length) return;
	let after = plan;
	// GitHub can briefly serve the old state after a successful write.
	for (const seconds of [0, 3, 8]) {
		await Bun.sleep(seconds * 1000);
		after = await inspect(plan.name);
		if (
			after.owners === OWNERS &&
			!after.changes.length &&
			!after.errors.length
		)
			return;
	}
	console.error([...after.messages, ...after.errors].join("\n"));
	throw Error(`${plan.name}: drift after apply`);
}

async function openOwnersPullRequest({ name, owners, defaultBranch }: Plan) {
	const full = `${ORG}/${name}`;
	const branch = "team-codeowners";
	const [existing] = await api<any[]>(
		`repos/${full}/pulls?state=open&head=${ORG}:${branch}`,
	);
	if (existing) {
		console.log("Existing ownership PR:", existing.html_url);
		return;
	}
	const cwd = mkdtempSync(join(tmpdir(), "owners-"));
	try {
		const step = async (...command: string[]) => {
			const { stdout, stderr, exitCode } = await run(command, { cwd });
			if (exitCode !== 0) throw Error(`${command.join(" ")}: ${stderr}`);
			if (stdout) console.log(stdout.trimEnd());
		};
		await step("gh", "repo", "clone", full, ".", "--", "--depth=1");
		const file = join(cwd, OWNERS_FILE);
		const isLink = (path: string) =>
			lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
		if (
			isLink(dirname(file)) ||
			isLink(file) ||
			(existsSync(file) ? readFileSync(file, "utf8") : "") !== owners
		)
			throw Error(`${full}: ownership path changed`);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, OWNERS);
		const title = "Request reviews from active webmasters";
		await step("git", "switch", "-c", branch);
		await step("git", "add", OWNERS_FILE);
		await step("git", "commit", "-m", title);
		await step("git", "push", "origin", branch);
		const body =
			"Use the current webmaster team for all paths. See chalmers-choir/.github#7.";
		const create = ["gh", "pr", "create", "--repo", full, "--head", branch];
		await step(
			...create,
			"--base",
			defaultBranch,
			"--title",
			title,
			"--body",
			body,
		);
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
}

/** Returns the exit code. */
async function main() {
	const { values } = parseArgs({
		options: {
			check: { type: "boolean" },
			apply: { type: "boolean" },
			"owners-pr": { type: "boolean" },
			repo: { type: "string" },
			help: { type: "boolean", short: "h" },
		},
	});
	if (values.help) {
		console.log(usage);
		return 0;
	}
	const modes = [values.check, values.apply, values["owners-pr"]];
	if (modes.filter(Boolean).length > 1)
		throw Error("Choose one of --check, --apply and --owners-pr");
	if (values.repo !== undefined && !Object.hasOwn(repositories, values.repo))
		throw Error(`Unknown repository ${values.repo}`);

	const blockers: string[] = [];
	let drift = false;
	const team = await api(`orgs/${ORG}/teams/${TEAM}`);
	// GitHub ignores a code owner that it can't see.
	if (team.privacy !== "closed") blockers.push(`Make ${TEAM} visible`);
	if (!values.repo) {
		const inventory = await api<any[]>(
			`orgs/${ORG}/repos?type=public&per_page=100`,
		);
		if (inventory.length >= 100)
			throw Error("Repository inventory may be incomplete");
		const extra = inventory
			.filter(
				(repo) => !repo.archived && !Object.hasOwn(repositories, repo.name),
			)
			.map((repo) => repo.name);
		if (extra.length) {
			console.log("Unmanaged public repositories:", extra.sort().join(", "));
			drift = true;
		}
	}

	const names = values.repo ? [values.repo] : Object.keys(repositories);
	const plans = await Promise.all(names.map(inspect));
	for (const { name, owners, changes, messages, errors } of plans) {
		console.log(messages.join("\n"));
		if (changes.length || owners !== OWNERS) drift = true;
		if (values.apply && owners !== OWNERS)
			errors.push("Merge CODEOWNERS first");
		blockers.push(...errors.map((error) => `${name}: ${error}`));
	}
	if (blockers.length) {
		console.error(blockers.join("\n"));
		return 2;
	}
	for (const plan of plans) {
		if (values["owners-pr"] && plan.owners !== OWNERS)
			await openOwnersPullRequest(plan);
		if (values.apply) await apply(plan);
	}
	return values.check && drift ? 1 : 0;
}

try {
	process.exitCode = await main();
} catch (error) {
	// 1 means drift, so a check that couldn't finish must not exit with it.
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 2;
}
