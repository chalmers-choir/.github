import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { announcementPreview } from "./announcement";

process.chdir("source");
const run = (cmd: string, ...args: string[]) =>
	execFileSync(cmd, args, { encoding: "utf8" }).trimEnd();
const git = (...args: string[]) => run("git", ...args);
const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, "utf8"));
const repo = "repos/" + process.env.GITHUB_REPOSITORY;
const api = (path: string, ...args: string[]) =>
	JSON.parse(run("gh", "api", repo + path, ...args));
const pr = event.pull_request;
const sha = git("rev-parse", "HEAD");
const base = pr?.base.sha ?? event.before;
const pkg = process.env.PACKAGE;
const file = pkg ? "packages/" + pkg + "/package.json" : "VERSION";
const prefix = pkg ? pkg + "/v" : "v";
const read = (ref: string, f: string) => git("show", ref + ":" + f);
const exists = (ref: string, f: string) => !!git("ls-tree", ref, "--", f);
function version(ref: string) {
	if (!exists(ref, file)) return "";
	const raw = read(ref, file);
	if (!pkg) return raw;
	const manifest = JSON.parse(raw);
	if (manifest.name !== "@chalmers-choir/" + pkg)
		throw Error("Unexpected package name");
	return manifest.version;
}
// Hotfixes come from release/X.Y while the default branch is on its way to a later version.
const branch: string = pr
	? pr.base.ref
	: (event.ref?.replace("refs/heads/", "") ?? event.repository.default_branch);
const hotfix = !pkg && branch.startsWith("release/");
const marker = "<!-- csk-release-" + (pkg || "app") + " -->";
let preview = "";
function comment(message: string) {
	if (!pr || pr.head.repo.full_name !== event.repository.full_name) return;
	const path = "/issues/" + pr.number + "/comments";
	const old = api(path + "?per_page=100").find(
		(c: any) =>
			c.user.login === "github-actions[bot]" && c.body.startsWith(marker),
	);
	if (!message && !old) return;
	api(
		old ? "/issues/comments/" + old.id : path,
		"-X",
		old ? "PATCH" : "POST",
		"-f",
		"body=" + marker + "\n" + (message || "No release proposed."),
	);
}

export function valid(v: string) {
	return (
		typeof v === "string" &&
		v.length <= 128 &&
		/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)?$/.test(
			v,
		) &&
		!v
			.slice(v.indexOf("-") + 1)
			.split(".")
			.some((p) => /^0\d+$/.test(p))
	);
}

function plan() {
	const old = version(base),
		v = version(sha);
	const tags = git("tag", "--list").split("\n");
	let releases:
		| {
				tag_name: string;
				draft: boolean;
				prerelease: boolean;
				published_at: string | null;
		  }[]
		| undefined;
	const releaseHistory = (): NonNullable<typeof releases> =>
		(releases ??= api(
			"/releases?per_page=100",
			"--paginate",
			"--slurp",
		).flat());
	const priorVersion = tags
		.filter((t) => t.startsWith(prefix))
		.map((t) => t.slice(prefix.length))
		.filter(valid)
		.sort((a, b) => Bun.semver.order(b, a))[0];
	const initial = !old && !pkg && priorVersion === v && valid(v);
	const changed = old !== v && !initial;
	const config = "release-notes.config.json";
	let announcement = "";
	let validationFailure: unknown;
	const merged = () =>
		api("/commits/" + sha + "/pulls").find(
			(p: any) => p.merged_at && p.base.ref === branch,
		);
	if (!pkg && exists(sha, config)) {
		const labels = changed ? ((pr ?? merged())?.labels ?? []) : [];
		const skip = labels.some((l: any) => l.name === "skip-whats-new");
		try {
			const publishedTags = releaseHistory()
				.filter(
					(r) =>
						r.draft === false && r.published_at && tags.includes(r.tag_name),
				)
				.map((r) => r.tag_name);
			announcement = execFileSync(
				"bunx",
				[
					"@chalmers-choir/release-notes@0.3.0",
					"validate",
					base,
					sha,
					"--published-tags",
					JSON.stringify(publishedTags),
					"--proposed-version",
					changed ? v : "",
					...(skip ? ["--skip"] : []),
				],
				{
					cwd: "..",
					encoding: "utf8",
					env: {
						...process.env,
						GIT_DIR: process.cwd() + "/.git",
						GH_TOKEN: "",
					},
				},
			);
		} catch (error) {
			if (!pr || !changed) throw error;
			validationFailure = error;
			const path = "releases/v" + v + ".json";
			if (valid(v) && exists(sha, path)) announcement = read(sha, path);
		}
	}
	if (!changed) {
		if (pr && pr.action === "synchronize") comment("");
		return;
	}
	if (
		!valid(v) ||
		(old && Bun.semver.order(v, old) !== 1) ||
		(!old && priorVersion && Bun.semver.order(v, priorVersion) < 0)
	)
		throw Error("Expected a higher SemVer without v or build metadata");
	if (hotfix) {
		const [major, minor] = v.split(".");
		if (v.includes("-") || branch !== `release/${major}.${minor}`)
			throw Error(`${branch} releases only its own fixes, without a suffix`);
		// Otherwise the hotfix would replace the test release on staging.
		const next = version("origin/" + event.repository.default_branch);
		if (next.includes("-") && Bun.semver.order(v, next) > 0)
			throw Error(`Expected a version below ${next} on the default branch`);
	}
	const tag = prefix + v;
	const pre = v.includes("-");
	const channel = pre
		? v.split("-").slice(1).join("-").split(".")[0]
		: "latest";
	if (pkg && pre && !["alpha", "beta", "rc"].includes(channel))
		throw Error("Use alpha, beta or rc");
	preview =
		"## " +
		tag +
		" (" +
		(pre ? "prerelease" : "stable") +
		")\nPrevious version: " +
		(old || priorVersion || "initial") +
		"\n\n";
	if (!pr && !merged())
		throw Error("Release must come from a merged pull request");
	if (tags.includes(tag) && (pr || git("rev-parse", tag + "^{commit}") !== sha))
		throw Error("Tag already in use");
	if (pkg && tags.includes(pkg + "-v" + v))
		throw Error("Legacy tag already exists");
	const history = releaseHistory();
	const existing = history.find((r: any) => r.tag_name === tag);
	if (
		existing &&
		(pr || !tags.includes(tag) || existing.draft || existing.prerelease !== pre)
	)
		throw Error("Conflicting release");
	const prior = history
		.filter(
			(r: any) =>
				!r.draft &&
				(r.tag_name.startsWith(prefix) ||
					(pkg && r.tag_name.startsWith(pkg + "-v"))),
		)
		.map((r: any) => r.tag_name as string)
		.filter((t: string) => tags.includes(t))
		.filter((t: string) => {
			const n = t.slice(prefix.length);
			return (
				valid(n) && (pre || !n.includes("-")) && Bun.semver.order(n, v) < 0
			);
		})
		.sort((a: string, b: string) =>
			Bun.semver.order(b.slice(prefix.length), a.slice(prefix.length)),
		)[0];
	if (pr) {
		if (pkg) {
			const status = run(
				"curl",
				"-sS",
				"-o",
				"/dev/null",
				"-w",
				"%{http_code}",
				"https://registry.npmjs.org/@chalmers-choir%2f" + pkg + "/" + v,
			);
			if (status !== "404")
				throw Error("npm version exists or registry unavailable: " + status);
		}
		const pending = api(
			"/pulls?state=open&per_page=100",
			"--paginate",
			"--slurp",
		).flat();
		for (const other of pending) {
			if (other.number === pr.number || other.base.ref !== pr.base.ref)
				continue;
			const files = api(
				"/pulls/" + other.number + "/files?per_page=100",
				"--paginate",
				"--slurp",
			).flat();
			if (
				!files.some((f: any) => f.filename === file && f.status !== "removed")
			)
				continue;
			const content = Buffer.from(
				api("/contents/" + file + "?ref=" + other.head.sha).content,
				"base64",
			)
				.toString()
				.trim();
			if ((pkg ? JSON.parse(content).version : content) === v)
				throw Error("Also proposed by #" + other.number);
		}
	}
	let notes = "";
	if (pkg) {
		const paths = new Set([
			"package.json",
			"tsconfig.json",
			"bun.lock",
			".github/workflows",
		]);
		function include(name: string) {
			const dir = "packages/" + name;
			if (paths.has(dir)) return;
			paths.add(dir);
			const m = JSON.parse(read(sha, dir + "/package.json"));
			for (const dep of Object.keys({
				...m.dependencies,
				...m.peerDependencies,
				...m.devDependencies,
			}))
				if (dep.startsWith("@chalmers-choir/")) include(dep.split("/")[1]);
		}
		include(pkg);
		notes = git(
			"log",
			"--format=- %s (%an, %h)",
			prior ? prior + ".." + sha : sha,
			"--",
			...paths,
		);
	} else {
		notes = api(
			"/releases/generate-notes",
			"-f",
			"tag_name=" + tag,
			"-f",
			"target_commitish=" + sha,
			...(prior ? ["-f", "previous_tag_name=" + prior] : []),
		).body;
	}
	const target = pkg
		? "Publish to npm (" + channel + ") and GitHub Releases."
		: process.env.TAG_ONLY
			? "Create the tag and GitHub Release."
			: hotfix
				? "Publish GHCR images and GitHub Release, then promote to production if checks pass. Staging is updated first, unless it runs a newer version. Shared dev is left alone."
				: "Publish GHCR images and GitHub Release, verify staging" +
					(pre ? " only." : ", then promote to production if checks pass.");
	preview +=
		target +
		"\n\n" +
		notes +
		(pr && announcement
			? announcementPreview(announcement, read(sha, config))
			: "");
	if (validationFailure) throw validationFailure;
	if (pr) {
		comment(
			preview.slice(0, 64000) +
				"\n\n✓ Version and configured announcement checks passed. See required CI checks for application tests.",
		);
		return;
	}
	if (!tags.includes(tag))
		api("/git/refs", "-f", "ref=refs/tags/" + tag, "-f", "sha=" + sha);
	appendFileSync(
		process.env.GITHUB_OUTPUT!,
		"tag=" + tag + "\nversion=" + v + "\nchannel=" + channel + "\n",
	);
	appendFileSync("../notes.md", notes + "\n");
}
try {
	plan();
} catch (e) {
	if (pr)
		comment(
			preview.slice(0, 64000) +
				"\n\n❌ Validation failed. Any announcement above is unverified. See the release check for details.",
		);
	throw e;
}
