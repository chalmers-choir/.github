// Runs the shell steps of the workflow itself, with a fake GitHub, registry and web server.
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

type Workflow = {
	jobs: Record<
		string,
		{ if?: string; steps: { name?: string; run?: string }[] }
	>;
};
const { jobs } = Bun.YAML.parse(
	readFileSync(
		join(import.meta.dir, "../../.github/workflows/deploy-dev.yml"),
		"utf8",
	),
) as Workflow;

let work: string;

beforeEach(() => {
	work = mkdtempSync(join(tmpdir(), "deploy-dev-test-"));
	writeFileSync(join(work, "event"), '{"comment":{"id":123}}');
});

afterEach(() => rmSync(work, { recursive: true, force: true }));

/** Runs a named step after `mock`, which defines the commands it calls as functions. */
function step(name: string, mock: string, env: Record<string, string>) {
	const script = Object.values(jobs)
		.flatMap((job) => job.steps)
		.find((item) => item.name === name)?.run;
	if (!script) throw Error("No step named " + name);
	const result = Bun.spawnSync(["bash", "-c", mock + "\n" + script], {
		cwd: work,
		env: {
			...process.env,
			GH_TOKEN: "fixture",
			GITHUB_ACTOR: "writer",
			GITHUB_EVENT_NAME: "issue_comment",
			GITHUB_EVENT_PATH: "event",
			GITHUB_OUTPUT: "output",
			GITHUB_RUN_ATTEMPT: "1",
			GITHUB_RUN_ID: "55",
			GITHUB_STEP_SUMMARY: "summary",
			PR: "7",
			RUNNER_TEMP: ".",
			...env,
		},
	});
	return { ok: result.exitCode === 0, output: result.stdout.toString() };
}

for (const [role, app, allowed] of [
	["read", "csk-hub", false],
	// The pull request is in another repository.
	["write", "utantill", false],
	["write", "csk-hub", true],
] as const)
	test(`${role} access may ${allowed ? "" : "not "}deploy ${app}`, () => {
		const pull = {
			state: "open",
			head: {
				repo: { full_name: "chalmers-choir/csk-hub" },
				sha: "a".repeat(40),
			},
		};
		const mock = `
      gh() {
        case "$*" in
          */permission*) echo "$ROLE" ;;
          */pulls/7*) echo '${JSON.stringify(pull)}' ;;
          */comments/123/reactions*content=+1*) touch reacted ;;
          *) exit 1 ;;
        esac
      }`;
		const { ok } = step("Resolve open same-repository PR", mock, {
			ROLE: role,
			APP: app,
			GITHUB_REPOSITORY: "chalmers-choir/" + app,
		});
		expect(ok).toBe(allowed);
		expect(existsSync(join(work, "reacted"))).toBe(allowed);
	});

const digest = "sha256:" + "b".repeat(64);
const image = (name: string) => `ghcr.io/chalmers-choir/${name}:dev-`;

for (const [app, builds] of Object.entries({
	"csk-hub": [
		["Dockerfile --target api", image("csk-hub-api")],
		["Dockerfile --target web", image("csk-hub-web")],
	],
	"csk-bookie": [
		["api.Dockerfile", image("csk-bookie-api")],
		["web.Dockerfile", image("csk-bookie-web")],
	],
	klokkylen: [
		["Dockerfile --target api", image("klokkylen-api")],
		["Dockerfile --target web", image("klokkylen-web")],
	],
	utantill: [["Dockerfile", image("utantill")]],
	"chalmers-sangkor": [["Dockerfile", image("chalmers-sangkor")]],
}))
	test("builds the images of " + app, () => {
		const mock = `
      docker() {
        if [[ $1 == login ]]; then cat >/dev/null; return; fi
        echo "$*" >> builds
        while [[ "$1" != --metadata-file ]]; do shift; done
        echo '{"containerimage.digest":"${digest}"}' > "$2"
      }`;
		const { ok } = step("Publish immutable API and web images", mock, {
			APP: app,
			SHA: "a".repeat(40),
			GITHUB_REPOSITORY: "chalmers-choir/" + app,
		});
		expect(ok).toBe(true);
		const lines = readFileSync(join(work, "builds"), "utf8")
			.trimEnd()
			.split("\n");
		expect(lines).toHaveLength(builds.length);
		for (const [index, [file, name]] of builds.entries()) {
			expect(lines[index]).toContain(
				`--file source/deploy/${file} --build-arg`,
			);
			expect(lines[index]).toContain(`--tag ${name}`);
		}
	});

for (const [description, web, marker, healthy] of [
	["waits for the old web image", "web", "old", false],
	["accepts the new web image", "web", "new", true],
	["checks only the API without a web image", "", "", true],
] as const)
	test(description, () => {
		const mock = `
      sleep() { :; }
      curl() {
        case "$*" in
          */api/health) echo '{"status":"ok","version":"new"}' ;;
          */build-version.txt) echo "$MARKER" ;;
          *) echo 200 ;;
        esac
      }`;
		const { ok } = step("Wait for this build and the web frontend", mock, {
			HOST: "preview.test",
			VERSION: "new",
			MARKER: marker,
			WEB_IMAGE: web,
		});
		expect(ok).toBe(healthy);
	});

test("comments with the link once the preview is healthy", () => {
	expect(jobs.confirm!.if).toContain("needs.deploy.result == 'success'");
	const { output } = step("Link the verified preview", 'gh() { echo "$*"; }', {
		PREVIEW: "https://preview.test",
		SHA: "a".repeat(40),
		GITHUB_REPOSITORY: "org/app",
		GITHUB_SERVER_URL: "https://github.com",
	});
	expect(output).toContain("issues/7/comments");
	expect(output).toContain("✅ [Shared dev](https://preview.test)");
});
