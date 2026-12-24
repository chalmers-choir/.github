// The rules every repository gets. See docs/repository-settings.md.
import config from "./repositories.json";

export type RepositoryConfig = {
	adopt?: number;
	checks: string[];
	upToDate?: boolean;
	homepage?: string;
	review?: boolean;
	rebase?: boolean;
	tags?: string[];
};

export type Rule = { type: string; parameters?: Record<string, unknown> };

export type Ruleset = {
	name: string;
	enforcement: string;
	target: string;
	rules: Rule[];
	bypass_actors: unknown[];
	conditions: { ref_name: { include: string[]; exclude: string[] } };
};

export const repositories: Record<string, RepositoryConfig> = config;

export function mergeSettings(config: RepositoryConfig) {
	return {
		allow_merge_commit: false,
		allow_squash_merge: true,
		allow_rebase_merge: config.rebase ?? true,
		allow_auto_merge: false,
		delete_branch_on_merge: true,
		...(config.homepage ? { homepage: config.homepage } : {}),
	};
}

export const secretScanning = {
	secret_scanning: { status: "enabled" },
	secret_scanning_push_protection: { status: "enabled" },
};

export function rulesets(config: RepositoryConfig): Ruleset[] {
	const pullRequest = (review: boolean): Rule => ({
		type: "pull_request",
		parameters: {
			allowed_merge_methods:
				(config.rebase ?? true) ? ["squash", "rebase"] : ["squash"],
			dismiss_stale_reviews_on_push: review,
			require_code_owner_review: review,
			require_last_push_approval: false,
			required_approving_review_count: review ? 1 : 0,
			required_review_thread_resolution: !review,
		},
	});
	const ruleset = (
		name: string,
		target: "branch" | "tag",
		include: string[],
		rules: Rule[],
		bypass: unknown[] = [],
	): Ruleset => ({
		name,
		enforcement: "active",
		target,
		rules,
		bypass_actors: bypass,
		conditions: { ref_name: { include, exclude: [] } },
	});

	// Hotfixes are released from branches such as release/0.8.
	const branch = ["~DEFAULT_BRANCH", "refs/heads/release/[0-9]*"];
	const review = ruleset(
		"Choir review",
		"branch",
		branch,
		[pullRequest(true)],
		// RepositoryRole 5 is Admin.
		[
			{
				actor_type: "RepositoryRole",
				actor_id: 5,
				bypass_mode: "pull_request",
			},
		],
	);
	return [
		// Review comes first, so that it is in place before the adopted rule changes.
		...((config.review ?? true) ? [review] : []),
		ruleset("Choir branch", "branch", branch, [
			{ type: "deletion" },
			{ type: "non_fast_forward" },
			{ type: "required_linear_history" },
			pullRequest(false),
		]),
		ruleset(
			"Choir releases",
			"tag",
			["v*", ...(config.tags ?? [])].map((tag) => "refs/tags/" + tag),
			[{ type: "deletion" }, { type: "update" }],
		),
		ruleset("Repository CI", "branch", branch, [
			{
				type: "required_status_checks",
				parameters: {
					// A new branch has no results yet.
					do_not_enforce_on_create: true,
					required_status_checks: config.checks.map((context) => ({
						context,
						// GitHub Actions
						integration_id: 15368,
					})),
					strict_required_status_checks_policy: config.upToDate ?? false,
				},
			},
		]),
	];
}
