type Git = (...args: string[]) => string;

/** Read the version exactly as the release planner does. The Git wrapper trims trailing whitespace. */
export function readReleaseVersion(
	git: Git,
	ref: string,
	file: string,
	pkg?: string,
) {
	if (!git("ls-tree", ref, "--", file)) return "";
	const raw = git("show", ref + ":" + file);
	if (!pkg) return raw;
	const manifest = JSON.parse(raw);
	if (manifest.name !== "@chalmers-choir/" + pkg)
		throw Error("Unexpected package name");
	return manifest.version;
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
