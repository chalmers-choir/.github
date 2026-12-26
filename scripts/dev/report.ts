import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";

type Gh = (path: string) => unknown;
type Pull = { number: number; state: string; head: { sha: string } };

/** Each app's address on dev, and the apps it exchanges data or sign-ins with. */
const apps: Record<string, { name: string; host: string; uses: string[] }> = {
	"csk-hub": {
		name: "CSK Hub",
		host: "dev-portal",
		uses: ["csk-bookie", "chalmers-sangkor", "klokkylen", "utantill"],
	},
	"csk-bookie": {
		name: "Bookie",
		host: "dev-bookie",
		uses: ["csk-hub", "chalmers-sangkor"],
	},
	"chalmers-sangkor": {
		name: "Website",
		host: "dev",
		uses: ["csk-hub", "csk-bookie"],
	},
	klokkylen: { name: "Klokkylen", host: "dev-klokkylen", uses: ["csk-hub"] },
	utantill: { name: "Utantill", host: "dev-utantill", uses: ["csk-hub"] },
};

const origin = (app: string) => `https://${apps[app]!.host}.chalmerssangkor.se`;

/** What a version is, in Markdown. A warning sign marks everything that isn't a stable release. */
export function describe(app: string, version: string | undefined, gh: Gh) {
	if (!version) return "❌ No answer";
	const repo = `chalmers-choir/${app}`;
	const sha = version.match(/^dev-([0-9a-f]{40})-\d+-\d+$/)?.[1];
	if (!sha) {
		const release = `[${version}](https://github.com/${repo}/releases/tag/v${version})`;
		return version.includes("-")
			? `⚠️ ${release}, a test release`
			: `${release}, a stable release`;
	}
	const commit = `\`${sha.slice(0, 8)}\``;
	try {
		const { status } = gh(`repos/${repo}/compare/HEAD...${sha}`) as {
			status: string;
		};
		if (status === "identical" || status === "behind")
			return `⚠️ \`main\` at ${commit}, not a release`;
		const pulls = gh(`repos/${repo}/commits/${sha}/pulls`) as Pull[];
		// A stacked pull request also contains the commits of the one below it.
		const pull =
			pulls.find(({ head }) => head.sha === sha) ??
			pulls.find(({ state }) => state === "open") ??
			pulls[0];
		// redirect.github.com keeps this comment from being listed on the other pull request.
		if (pull)
			return `⚠️ [PR #${pull.number}](https://redirect.github.com/${repo}/pull/${pull.number}) at ${commit}, not a release`;
	} catch (error) {
		// The deployment worked, so report it even if GitHub can't say where the commit is from.
		console.error(error);
	}
	return `⚠️ ${commit}, not a release`;
}

export function report(
	app: string,
	versions: Record<string, string | undefined>,
	run: string,
	gh: Gh,
) {
	const row = (other: string) =>
		`| [${apps[other]!.name}](${origin(other)}/) | ${describe(other, versions[other], gh)} |`;
	return `✅ Deployed to [shared dev](${origin(app)}/). [Deployment run](${run})

| On dev now | Version |
| --- | --- |
${[app, ...apps[app]!.uses].map(row).join("\n")}
`;
}

async function runningVersion(app: string) {
	try {
		const response = await fetch(`${origin(app)}/api/health`, {
			signal: AbortSignal.timeout(10_000),
		});
		const { version } = (await response.json()) as { version?: unknown };
		// The answer ends up in a comment, so accept nothing but a version.
		return response.ok &&
			typeof version === "string" &&
			/^[\w.-]+$/.test(version)
			? version
			: undefined;
	} catch {
		return undefined;
	}
}

if (import.meta.main) {
	const { APP, GITHUB_STEP_SUMMARY, REPORT, RUN_URL, VERSION } = process.env;
	const versions = Object.fromEntries(
		await Promise.all(
			apps[APP!]!.uses.map(
				async (app) => [app, await runningVersion(app)] as const,
			),
		),
	);
	const text = report(
		APP!,
		{ ...versions, [APP!]: VERSION },
		RUN_URL!,
		(path) =>
			JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8" })),
	);
	appendFileSync(GITHUB_STEP_SUMMARY!, text);
	writeFileSync(REPORT!, text);
}
