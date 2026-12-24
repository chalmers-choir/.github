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
	jobs: Record<string, { steps: { name?: string; run?: string }[] }>;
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
	comment("/deploy");
});

afterEach(() => rmSync(work, { recursive: true, force: true }));

const comment = (body: string) =>
	writeFileSync(
		join(work, "event"),
		JSON.stringify({ comment: { id: 123, body } }),
	);
const outputs = () => readFileSync(join(work, "output"), "utf8");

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
		const { ok } = step("Resolve what to deploy", mock, {
			ROLE: role,
			APP: app,
			GITHUB_REPOSITORY: "chalmers-choir/" + app,
		});
		expect(ok).toBe(allowed);
		expect(existsSync(join(work, "reacted"))).toBe(allowed);
	});

for (const [body, event, version, resolved] of [
	["/deploy main", "issue_comment", "", "sha=" + "c".repeat(40)],
	["/Deploy stable", "issue_comment", "", "release=1.2.0"],
	["/deploy production", "issue_comment", "", undefined],
	["", "workflow_dispatch", "main", "sha=" + "c".repeat(40)],
	["", "workflow_dispatch", "stable", "release=1.2.0"],
	["", "workflow_dispatch", "pull request", undefined],
] as const)
	test(`${event} "${body || version}" gives ${resolved ?? "an error"}`, () => {
		comment(body);
		const mock = `
      gh() {
        case "$*" in
          */permission*) echo write ;;
          */commits/HEAD*) echo ${"c".repeat(40)} ;;
          */releases/latest*) echo v1.2.0 ;;
          */reactions*) ;;
          *) exit 1 ;;
        esac
      }`;
		const { ok } = step("Resolve what to deploy", mock, {
			APP: "csk-hub",
			GITHUB_EVENT_NAME: event,
			GITHUB_REPOSITORY: "chalmers-choir/csk-hub",
			PR: "",
			VERSION: version,
		});
		expect(ok).toBe(resolved !== undefined);
		if (resolved) expect(outputs().trim().split("\n").at(-1)).toBe(resolved);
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
		const { ok } = step("Build the images, or find the release's", mock, {
			APP: app,
			SHA: "a".repeat(40),
			RELEASE: "",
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

test("uses a release's images without building them", () => {
	const mock = `
    docker() {
      if [[ $1 == login ]]; then cat >/dev/null; return; fi
      [[ "$1 $2 $3" == "buildx imagetools inspect" ]] && echo "${digest}"
    }`;
	const { ok } = step("Build the images, or find the release's", mock, {
		APP: "csk-hub",
		SHA: "",
		RELEASE: "1.2.0",
		GITHUB_REPOSITORY: "chalmers-choir/csk-hub",
	});
	expect(ok).toBe(true);
	expect(outputs().trim().split("\n")).toEqual([
		"version=1.2.0",
		`api=ghcr.io/chalmers-choir/csk-hub-api:1.2.0@${digest}`,
		`web=ghcr.io/chalmers-choir/csk-hub-web:1.2.0@${digest}`,
	]);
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
