import { execFileSync } from "node:child_process";
const { PACKAGE, VERSION, CHANNEL } = process.env;
const name = "@chalmers-choir/" + PACKAGE;
// The version endpoint can become visible before the package listing on a retry.
const url = "https://registry.npmjs.org/" + name;
async function lookup(path: string): Promise<any> {
	const response = await fetch(path);
	if (response.status === 404) return undefined;
	if (!response.ok) throw Error("Registry unavailable: " + response.status);
	return response.json();
}
const metadata = await lookup(
	"https://registry.npmjs.org/" + name.replace("/", "%2f"),
);
const existing =
	metadata?.versions?.[VERSION!] ?? (await lookup(url + "/" + VERSION));
const latest =
	metadata?.["dist-tags"]?.[CHANNEL!] ??
	(await lookup(url + "/" + CHANNEL))?.version;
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
			"--ignore-scripts",
			"--registry=https://registry.npmjs.org",
			"--access",
			"public",
			"--provenance",
			"--tag",
			CHANNEL!,
		],
		{ stdio: "inherit" },
	);
}
