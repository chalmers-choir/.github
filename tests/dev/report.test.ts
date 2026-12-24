import { expect, test } from "bun:test";
import { describe, report } from "../../scripts/dev/report";

const sha = "a".repeat(40);
const build = `dev-${sha}-123-1`;

const github =
	(status: string, pulls: object[] = []) =>
	(path: string) => {
		if (path.endsWith(`/compare/HEAD...${sha}`)) return { status };
		if (path.endsWith(`/commits/${sha}/pulls`)) return pulls;
		throw Error("Unexpected " + path);
	};
const offline = () => {
	throw Error("No answer from GitHub");
};

test("only a stable release has no warning", () => {
	expect(describe("csk-hub", "0.9.0", offline)).toBe(
		"[0.9.0](https://github.com/chalmers-choir/csk-hub/releases/tag/v0.9.0), a stable release",
	);
	expect(describe("csk-hub", "0.9.0-beta.1", offline)).toMatch(
		/^⚠️ .*a test release$/,
	);
	expect(describe("csk-hub", undefined, offline)).toBe("❌ No answer");
});

test("tells main from a pull request", () => {
	// GitHub also lists the merged pull request of a commit on main.
	const merged = [{ number: 6, state: "closed", head: { sha: "b" } }];
	for (const status of ["identical", "behind"])
		expect(describe("csk-hub", build, github(status, merged))).toBe(
			"⚠️ `main` at `aaaaaaaa`, not a release",
		);
	expect(
		describe(
			"csk-hub",
			build,
			github("diverged", [
				{ number: 8, state: "open", head: { sha: "b" } },
				{ number: 7, state: "open", head: { sha } },
			]),
		),
	).toContain("[PR #7](");
});

test("still names the commit when GitHub can't say where it is from", () => {
	for (const gh of [offline, github("ahead")])
		expect(describe("csk-hub", build, gh)).toBe("⚠️ `aaaaaaaa`, not a release");
});

test("lists the deployed app first, and then those it works with", () => {
	const text = report(
		"chalmers-sangkor",
		{ "chalmers-sangkor": "0.4.0", "csk-hub": build },
		"https://run.test",
		github("ahead"),
	);
	expect(text).toStartWith(
		"✅ Deployed to [shared dev](https://dev.chalmerssangkor.se/). [Deployment run](https://run.test)",
	);
	const rows = text.trimEnd().split("\n").slice(4);
	expect(rows).toHaveLength(3);
	expect(rows[0]).toContain("Website");
	expect(rows[0]).toContain("0.4.0");
	expect(rows[1]).toContain("CSK Hub");
	expect(rows[1]).toContain("⚠️");
	expect(rows[2]).toContain("Bookie");
	expect(rows[2]).toContain("❌ No answer");
});
