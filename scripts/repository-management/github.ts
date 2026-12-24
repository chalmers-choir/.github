export async function run(
	command: string[],
	options: { cwd?: string; input?: string } = {},
) {
	const process = Bun.spawn(command, {
		cwd: options.cwd,
		stdin: new Blob([options.input ?? ""]),
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr, exitCode] = await Promise.all([
		new Response(process.stdout).text(),
		new Response(process.stderr).text(),
		process.exited,
	]);
	return { stdout, stderr: stderr.trim(), exitCode };
}

type Method = "GET" | "POST" | "PUT" | "PATCH";

async function request(path: string, method: Method, data?: unknown) {
	const command = ["gh", "api", "--hostname", "github.com"];
	command.push("--method", method, path);
	if (data !== undefined) command.push("--input", "-");
	const input = data === undefined ? undefined : JSON.stringify(data);
	// Only reads are repeated. A write that timed out may still have happened.
	for (let attempts = method === "GET" ? 3 : 1; ; attempts--) {
		const result = await run(command, { input });
		if (
			result.exitCode === 0 ||
			attempts === 1 ||
			!result.stderr.includes("timed out")
		)
			return result;
	}
}

export async function api<T = any>(
	path: string,
	method: Method = "GET",
	data?: unknown,
): Promise<T> {
	const { stdout, stderr, exitCode } = await request(path, method, data);
	if (exitCode !== 0) throw Error(`${path}: ${stderr}`);
	// Some writes answer with nothing.
	return JSON.parse(stdout || "null");
}

/** The response, or undefined when GitHub answers 404. */
export async function find<T = any>(path: string): Promise<T | undefined> {
	const { stdout, stderr, exitCode } = await request(path, "GET");
	if (exitCode === 0) return JSON.parse(stdout);
	if (stderr.includes("(HTTP 404)")) return undefined;
	throw Error(`${path}: ${stderr}`);
}
