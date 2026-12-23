// Runs the real scripts with a local origin and a fake registry.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scripts = join(import.meta.dir, "../../scripts/release");
const hash = "a".repeat(64);

let work: string;
let source: string;

beforeEach(() => {
	work = mkdtempSync(join(tmpdir(), "publish-test-"));
	source = join(work, "source");
	mkdirSync(source);
});

afterEach(() => rmSync(work, { recursive: true, force: true }));

const read = (file: string) => readFileSync(join(work, file), "utf8");
const command = (name: string, script: string) =>
	writeFileSync(join(work, name), "#!/bin/sh\n" + script, { mode: 0o755 });

function run(script: string, env: Record<string, string>) {
	return execFileSync(join(scripts, script), {
		cwd: source,
		encoding: "utf8",
		env: { ...process.env, PATH: work + ":" + process.env.PATH, ...env },
	});
}

for (const [version, prerelease] of [
	["0.1.0", false],
	["0.2.0-beta.1", true],
] as const)
	test(`a hyphen in the package's name is no prerelease: ${version}`, () => {
		command("gh", '[ "$2" = create ] || exit 1\necho "$@"\n');
		const args = run("finish.sh", { TAG: "release-notes/v" + version });
		expect(args.split(/\s/).includes("--prerelease")).toBe(prerelease);
	});

for (const [version, prerelease] of [
	["0.6.0", false],
	["0.7.0-rc.1", true],
] as const)
	test(`publishing twice builds and releases once: ${version}`, () => {
		const git = (...args: string[]) =>
			execFileSync("git", args, { cwd: source, encoding: "utf8" }).trim();
		git("init", "-q");
		git("remote", "add", "origin", source);
		const identity = [
			"-c",
			"user.name=test",
			"-c",
			"user.email=test@example.org",
		];
		git(...identity, "commit", "--allow-empty", "-qm", "initial");
		git("tag", "v" + version);
		command(
			"gh",
			`echo "$@" >> ../calls
case "$*" in
  "release view"*) test -f ../published && cat ../published ;;
  "release create"*) cp ../notes.md ../published ;;
  *) exit 1 ;;
esac
`,
		);
		command(
			"docker",
			`case "$2" in
  imagetools)
    if [ ! -f ../built ]; then echo "manifest not found" >&2; exit 1; fi
    echo "Digest: sha256:$HASH"
    ;;
  build)
    echo build >> ../built
    while [ "$1" != --metadata-file ]; do shift; done
    echo '{"containerimage.digest":"sha256:'"$HASH"'"}' > "$2"
    ;;
  *) exit 2 ;;
esac
`,
		);
		for (let attempt = 0; attempt < 2; attempt++) {
			writeFileSync(join(work, "notes.md"), "Generated notes");
			run("publish.sh", {
				HASH: hash,
				GITHUB_REPOSITORY: "example/app",
				GITHUB_REPOSITORY_OWNER: "example",
				GITHUB_SHA: git("rev-parse", "HEAD"),
				TAG: "v" + version,
				IMAGES: JSON.stringify([{ name: "app" }]),
			});
		}
		expect(read("built")).toBe("build\n");
		const created = read("calls")
			.split("\n")
			.filter((call) => call.startsWith("release create"));
		expect(created).toHaveLength(1);
		expect(created[0]!.includes("--prerelease")).toBe(prerelease);
		expect(read("published")).toContain(
			`ghcr.io/example/app:${version}@sha256:${hash}`,
		);
	});
