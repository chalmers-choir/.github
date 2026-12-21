"""Preview by default. Only --owners-pr and --apply write to GitHub."""
import argparse
import base64
import concurrent.futures
import difflib
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ORG = "chalmers-choir"
TEAM = "webmasters-active"
OWNERS = f"* @{ORG}/{TEAM}\n"
FILE = ".github/CODEOWNERS"
CONFIG = json.loads((Path(__file__).resolve().parents[1] / "github/repositories.json").read_text())
ACTIONS = 15368


def api(path, method="GET", data=None, missing=False):
    cmd = ["gh", "api", "--hostname", "github.com", "--method", method, path]
    if data is not None:
        cmd += ["--input", "-"]
    for _ in range(3 if method == "GET" else 1):
        result = subprocess.run(cmd, text=True, input=json.dumps(data) if data else "",
                                capture_output=True)
        if not result.returncode or "timed out" not in result.stderr:
            break
    if result.returncode:
        if missing and "(HTTP 404)" in result.stderr:
            return None
        raise RuntimeError(f"{path}: {result.stderr.strip()}")
    return json.loads(result.stdout)


def rulesets(config):
    methods = ["squash", "rebase"] if config.get("rebase", True) else ["squash"]

    def pr(review):
        return {"type": "pull_request", "parameters": {
            "allowed_merge_methods": methods,
            "dismiss_stale_reviews_on_push": review,
            "require_code_owner_review": review,
            "require_last_push_approval": False,
            "required_approving_review_count": int(review),
            "required_review_thread_resolution": not review,
        }}

    def policy(name, rules, bypass=None, tags=None):
        return dict(name="Choir " + name, enforcement="active", rules=rules,
                    target="tag" if tags else "branch", bypass_actors=bypass or [],
                    conditions={"ref_name": {"include": tags or ["~DEFAULT_BRANCH"], "exclude": []}})

    protect = [{"type": "deletion"}, {"type": "non_fast_forward"}]
    if config.get("review", True):
        # RepositoryRole 5 is Admin. Install review before migrating the legacy rule.
        yield policy("review", [pr(True)], [
            {"actor_type": "RepositoryRole", "actor_id": 5, "bypass_mode": "pull_request"}])
    branch = protect + [{"type": "required_linear_history"}, pr(False)]
    if config["checks"]:
        branch.append({"type": "required_status_checks", "parameters": {
            "strict_required_status_checks_policy": config.get("strict", False),
            "do_not_enforce_on_create": False,
            "required_status_checks": [{"context": name, "integration_id": ACTIONS}
                                       for name in config["checks"]],
        }})
    yield policy("branch", branch)
    yield policy("releases", [{"type": "deletion"}, {"type": "update"}], tags=["refs/tags/" + tag
                                           for tag in ["v*", *config.get("tags", [])]])


def canonical(value):
    if isinstance(value, list):
        return sorted(map(canonical, value), key=lambda x: json.dumps(x, sort_keys=True))
    if not isinstance(value, dict):
        return value
    result = {k: canonical(v) for k, v in value.items()}
    if result.get("type") == "pull_request":
        params = result["parameters"]
        for key, default in [
            ("dismissal_restriction", {"allowed_actors": [], "enabled": False}),
            ("required_reviewers", []),
        ]:
            if params.get(key) == default:
                del params[key]
    return result


def diff(old, new):
    def lines(obj):
        return json.dumps(canonical(obj), indent=2, sort_keys=True).splitlines()
    return list(difflib.unified_diff(lines(old), lines(new), "current", "desired", lineterm=""))


def inspect_repo(name, public):
    config = CONFIG[name]
    full = f"{ORG}/{name}"
    root = f"repos/{full}"
    repo = api(root)
    if repo["full_name"] != full or repo["archived"] or repo["private"]:
        raise RuntimeError(f"Unexpected repository: {full}")
    messages, errors, changes = [full], [], []
    if not public:
        teams = api(root + "/teams?per_page=100")
        if not repo["permissions"]["admin"] or not any(
            t["slug"] == TEAM and t["permission"] in ("push", "maintain", "admin") for t in teams
        ):
            errors.append("Need repository admin and team write access")

    file = api(root + "/contents/" + FILE, missing=True)
    current = base64.b64decode(file["content"]).decode() if file else ""
    if current != OWNERS:
        messages.append(f"{FILE}: {current!r} -> {OWNERS!r}")
        if file and (name != "csk-hub" or current.strip() != "* @liamcco @herr-ek"):
            errors.append("Unexpected ownership file. Review manually.")
        if not file:
            for other in ["CODEOWNERS", "docs/CODEOWNERS"]:
                if api(root + "/contents/" + other, missing=True):
                    errors.append(f"Review existing {other} before overriding")

    settings = dict(allow_merge_commit=False, allow_squash_merge=True,
                    allow_rebase_merge=config.get("rebase", True),
                    allow_auto_merge=False, delete_branch_on_merge=True)
    if public:
        hidden = settings.keys() - repo.keys()
        if hidden:
            messages.append(f"Hidden settings (check locally): {sorted(hidden)}")
            settings = {key: value for key, value in settings.items() if key in repo}
    patch = {k: v for k, v in settings.items() if repo[k] != v}
    for key, value in patch.items():
        messages.append(f"{key}: {repo[key]} -> {value}")

    path = root + "/rulesets"
    existing = list(api(path + "?per_page=100"))
    if len(existing) >= 100:
        raise RuntimeError(f"{full}: ruleset listing may be incomplete")
    for desired in rulesets(config):
        title = desired["name"]
        legacy = config.get("adopt") if title == "Choir branch" else None
        matches = [r for r in existing if r["name"] == title or r["id"] == legacy]
        if len(matches) > 1 or (legacy and (not matches or matches[0]["id"] != legacy)):
            raise RuntimeError(f"{full}: ambiguous or missing {title}")
        url, method, old = path, "POST", {}
        if matches:
            rule = matches[0]
            existing.remove(rule)
            url, method = f"{path}/{rule['id']}", "PUT"
            live = api(url)
            if live["source"] != full or live["target"] != desired["target"]:
                raise RuntimeError(f"{full}: unexpected source or target for {title}")
            if "bypass_actors" not in live:
                if not public:
                    errors.append(f"Cannot inspect bypass for {title}")
                live["bypass_actors"] = desired["bypass_actors"]
            old = {key: live[key] for key in desired}
            # Keep the existing attribution policy when updating a PR rule.
            for rule in live["rules"]:
                if rule["type"] == "pull_request":
                    key = "require_extra_approval_for_unattributed_changes"
                    if key in rule["parameters"]:
                        for item in desired["rules"]:
                            if item["type"] == "pull_request":
                                item["parameters"][key] = rule["parameters"][key]
        delta = diff(old, desired)
        if delta:
            messages.extend([f"{method} {url} ({title})", *delta])
            changes.append((url, method, desired))
    for rule in existing:
        messages.append(f"Unmanaged: {rule['name']} ({rule['id']})")
    if patch:
        changes.append((root, "PATCH", patch))
    return repo, current, changes, messages, errors


def validate_checks(repo):
    root = "repos/" + repo["full_name"]
    needed = set(CONFIG[repo["name"]]["checks"])
    for pr in api(root + "/pulls?state=all&per_page=10"):
        if not needed:
            break
        runs = api(root + "/commits/" + pr["head"]["sha"] + "/check-runs?per_page=100")
        needed -= {run["name"] for run in runs["check_runs"] if run["app"]["id"] == ACTIONS}
    return sorted(needed)


def owners_pr(repo, expected):
    full = repo["full_name"]
    branch = "codex/team-codeowners"
    pulls = api(f"repos/{full}/pulls?state=open&head={ORG}:{branch}")
    if pulls:
        print("Existing ownership PR:", pulls[0]["html_url"])
        return
    with tempfile.TemporaryDirectory() as tmp:
        def run(*args):
            subprocess.run(args, cwd=tmp, check=True)
        run("gh", "repo", "clone", full, ".", "--", "--depth=1")
        path = Path(tmp) / FILE
        if path.parent.is_symlink() or path.is_symlink() or (
            path.read_text() if path.exists() else ""
        ) != expected:
            raise RuntimeError(f"{full}: ownership path changed")
        path.parent.mkdir(exist_ok=True)
        path.write_text(OWNERS)
        run("git", "switch", "-c", branch)
        run("git", "add", FILE)
        run("git", "commit", "-m", "Request reviews from active webmasters")
        run("git", "push", "origin", branch)
        run("gh", "pr", "create", "--repo", full, "--head", branch,
            "--base", repo["default_branch"], "--title", "Request reviews from active webmasters",
            "--body", "Use the current webmaster team for all paths. See chalmers-choir/.github#7.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    for flag in ("check", "apply", "owners-pr", "public-check"):
        mode.add_argument("--" + flag, action="store_true")
    parser.add_argument("--repo", choices=CONFIG)
    args = parser.parse_args()
    names = [args.repo] if args.repo else list(CONFIG)
    blockers = []
    if not args.public_check and api(f"orgs/{ORG}/teams/{TEAM}")["privacy"] != "closed":
        blockers.append("Make webmasters-active visible before rollout")
    drift = False
    if not args.repo:
        inventory = api(f"orgs/{ORG}/repos?type=public&per_page=100")
        if len(inventory) >= 100:
            raise RuntimeError("Repository inventory may be incomplete")
        extra = {r["name"] for r in inventory if not r["archived"]} - CONFIG.keys()
        if extra:
            print("Unmanaged public repositories:", sorted(extra))
            drift = True
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        plans = list(pool.map(lambda name: inspect_repo(name, args.public_check), names))
    for repo, current, changes, messages, errors in plans:
        print(*messages, sep="\n")
        drift |= bool(changes) or current != OWNERS
        if args.apply:
            if current != OWNERS:
                errors.append("Merge CODEOWNERS first")
            missing = validate_checks(repo)
            if missing:
                errors.append(f"Unverified GitHub Actions checks: {missing}")
        blockers.extend(f"{repo['name']}: {error}" for error in errors)
    if blockers:
        print(*blockers, sep="\n", file=sys.stderr)
        return 2
    for repo, current, changes, _, _ in plans:
        if args.owners_pr and current != OWNERS:
            owners_pr(repo, current)
        if args.apply:
            for change in changes:
                api(*change)
            if changes:
                # GitHub can briefly serve the old state after a successful write.
                for delay in (0, 3, 8):
                    time.sleep(delay)
                    _, owners, pending, details, errors = inspect_repo(repo["name"], False)
                    if owners == OWNERS and not pending and not errors:
                        break
                else:
                    print(*details, *errors, sep="\n", file=sys.stderr)
                    raise RuntimeError(f"{repo['name']}: drift after apply")
    return int(drift and (args.check or args.public_check))


if __name__ == "__main__":
    sys.exit(main())
