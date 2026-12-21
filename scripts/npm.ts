import { execFileSync } from "node:child_process";
const { PACKAGE, VERSION, CHANNEL } = process.env;
const name = "@chalmers-choir/" + PACKAGE;
const registry = await fetch(
	"https://registry.npmjs.org/" + encodeURIComponent(name),
);
if (!registry.ok && registry.status !== 404)
	throw Error("Registry unavailable");
const metadata = registry.ok ? await registry.json() : {};
const latest = metadata["dist-tags"]?.[CHANNEL!];
const existing = metadata.versions?.[VERSION!];
const [pack] = JSON.parse(
	execFileSync("npm", ["pack", "--json", "--ignore-scripts"], {
		encoding: "utf8",
	}),
);
if (pack.name !== name || pack.version !== VERSION)
	throw Error("Unexpected tarball");
if (existing) {
	if (existing.dist.integrity !== pack.integrity)
		throw Error("Published archive differs");
	console.log("Already published identical archive");
} else {
	if (latest && Bun.semver.order(latest, VERSION!) >= 0)
		throw Error("Refusing to rewind dist-tag");
	execFileSync(
		"npm",
		[
			"publish",
			pack.filename,
			"--access",
			"public",
			"--provenance",
			"--tag",
			CHANNEL!,
		],
		{ stdio: "inherit" },
	);
}
