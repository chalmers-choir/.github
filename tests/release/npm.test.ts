import { expect, test } from "bun:test";
import {
	mkdtempSync,
	writeFileSync,
	rmSync,
	existsSync,
	readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";

for (const [scenario, expected] of [
	["fresh", "publish"],
	["delayed", "skip"],
	["conflict", "fail"],
	["older", "fail"],
	["offline", "fail"],
] as const) {
	test("npm trusted publication: " + scenario, () => {
		const cwd = mkdtempSync(tmpdir() + "/npm-release-");
		try {
			writeFileSync(
				cwd + "/npm",
				`#!/bin/sh
case "$1" in
 pack) echo '[{"name":"@chalmers-choir/example","version":"0.1.0","filename":"example.tgz","integrity":"expected"}]' ;;
 publish) echo "$@" > called ;;
 *) exit 1 ;;
esac
`,
				{ mode: 0o755 },
			);
			writeFileSync(
				cwd + "/registry.ts",
				`
  globalThis.fetch=async (url)=>{
    if(process.env.SCENARIO==="offline")return new Response("",{status:503})
    if(url.endsWith("/0.1.0") && ["delayed","conflict"].includes(process.env.SCENARIO)){
      return Response.json({dist:{integrity:process.env.SCENARIO==="delayed"?"expected":"other"}})
    }
    if(url.endsWith("/latest") && process.env.SCENARIO==="older")return Response.json({version:"0.2.0"})
    return new Response("",{status:404})
  }`,
			);
			const result = Bun.spawnSync(
				[
					process.execPath,
					"--preload",
					cwd + "/registry.ts",
					import.meta.dir + "/../../scripts/release/npm.ts",
				],
				{
					cwd,
					env: {
						PATH: cwd + ":" + process.env.PATH,
						SCENARIO: scenario,
						PACKAGE: "example",
						VERSION: "0.1.0",
						CHANNEL: "latest",
					},
				},
			);
			expect(result.exitCode === 0).toBe(expected !== "fail");
			expect(existsSync(cwd + "/called")).toBe(expected === "publish");
			if (expected === "publish")
				expect(readFileSync(cwd + "/called", "utf8")).toContain(
					"--access public --provenance --tag latest",
				);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	});
}
