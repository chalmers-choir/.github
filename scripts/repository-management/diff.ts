import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// GitHub adds these to pull request rules that don't set them.
const pullRequestDefaults = {
	dismissal_restriction: { allowed_actors: [], enabled: false },
	required_reviewers: [],
};

// Sorts keys and lists, because GitHub returns them in any order.
function canonical(value: unknown): unknown {
	if (Array.isArray(value)) {
		const key = (item: unknown) => JSON.stringify(item);
		return value
			.map(canonical)
			.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
	}
	if (typeof value !== "object" || value === null) return value;
	const result = Object.fromEntries(
		Object.entries(value)
			.sort(([a], [b]) => (a < b ? -1 : 1))
			.map(([key, item]) => [key, canonical(item)]),
	);
	if (result.type === "pull_request") {
		const parameters = result.parameters as Record<string, unknown>;
		for (const [key, value] of Object.entries(pullRequestDefaults))
			if (Bun.deepEquals(parameters[key], value)) delete parameters[key];
	}
	return result;
}

/** The lines of a unified diff, or none when the two mean the same. */
export function diff(current: unknown, desired: unknown): string[] {
	const text = (value: unknown) =>
		JSON.stringify(canonical(value), null, 2) + "\n";
	if (text(current) === text(desired)) return [];
	const directory = mkdtempSync(join(tmpdir(), "settings-"));
	try {
		writeFileSync(join(directory, "current"), text(current));
		writeFileSync(join(directory, "desired"), text(desired));
		const git = ["git", "diff", "--no-index", "--no-color", "--no-ext-diff"];
		const result = Bun.spawnSync([...git, "current", "desired"], {
			cwd: directory,
		});
		// Git exits with 1 when the files differ.
		if (result.exitCode !== 1) throw Error(result.stderr.toString());
		const lines = result.stdout.toString().trimEnd().split("\n");
		return lines.slice(lines.findIndex((line) => line.startsWith("@@")));
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}
