import contextlib
import io
import unittest
from unittest.mock import patch

import github_settings as settings


class SettingsTest(unittest.TestCase):
    def test_review_is_the_only_bypass(self):
        review, branch, tags = settings.rulesets(settings.CONFIG["csk-hub"])
        self.assertEqual(review["bypass_actors"], [
            {"actor_type": "RepositoryRole", "actor_id": 5, "bypass_mode": "pull_request"}])
        self.assertEqual(review["rules"][0]["parameters"]["required_approving_review_count"], 1)
        self.assertTrue(review["rules"][0]["parameters"]["require_code_owner_review"])
        self.assertFalse(branch["bypass_actors"] or tags["bypass_actors"])
        self.assertEqual({r["type"] for r in tags["rules"]}, {"deletion", "update"})
        self.assertIn("required_status_checks", {r["type"] for r in branch["rules"]})

    def test_single_gate_for_every_repo(self):
        for name, config in settings.CONFIG.items():
            with self.subTest(repo=name):
                branch = next(r for r in settings.rulesets(config) if r["name"] == "Choir branch")
                checks = [rule["parameters"]["required_status_checks"] for rule in branch["rules"]
                          if rule["type"] == "required_status_checks"]
                self.assertEqual(checks, [[{"context": "required", "integration_id": 15368}]])

    def test_gate_must_have_passed_on_actions(self):
        pr = {"head": {"sha": "abc"}}
        for provider, conclusion in [(15368, "skipped"), (1, "success"), (15368, "success")]:
            run = {"app": {"id": provider}, "name": "required", "conclusion": conclusion}
            with patch.object(settings, "api", side_effect=[[pr], {"check_runs": [run]}]):
                missing = settings.validate_checks({"full_name": "org/repo"})
                self.assertEqual(missing, [] if provider == 15368 and conclusion == "success"
                                 else ["required"])

    def test_infra(self):
        branch, tags = settings.rulesets(settings.CONFIG["csk-infra"])
        rules = {r["type"]: r.get("parameters") for r in branch["rules"]}
        self.assertEqual(rules["pull_request"]["allowed_merge_methods"], ["squash"])
        self.assertEqual(rules["pull_request"]["required_approving_review_count"], 0)
        self.assertTrue(rules["required_status_checks"]["strict_required_status_checks_policy"])

    def test_authenticated_drift_check(self):
        name = "csk-hub"
        full = settings.ORG + "/" + name
        review, branch, tags = settings.rulesets(settings.CONFIG[name])
        rules = {1: review, 20584712: branch, 3: tags}
        root = "repos/" + full
        data = {
            root: dict(full_name=full, archived=False, private=False, permissions={"admin": True},
                       allow_merge_commit=False, allow_squash_merge=True, allow_rebase_merge=True,
                       allow_auto_merge=False, delete_branch_on_merge=True),
            root + "/teams?per_page=100": [{"slug": settings.TEAM, "permission": "admin"}],
            root + "/contents/" + settings.FILE: {
                "content": settings.base64.b64encode(settings.OWNERS.encode()).decode()},
            root + "/rulesets?per_page=100": [dict(id=i, name=r["name"]) for i, r in rules.items()],
        }
        for i, rule in rules.items():
            data[root + "/rulesets/" + str(i)] = dict(rule, source=full)
        branch["rules"].reverse()
        with patch.object(settings, "api", side_effect=lambda path, **kw: data[path]):
            self.assertEqual(settings.inspect_repo(name)[2], [])
            data[root + "/rulesets/1"]["enforcement"] = "disabled"
            self.assertEqual(len(settings.inspect_repo(name)[2]), 1)

            del data[root + "/rulesets/1"]["bypass_actors"]
            with self.assertRaisesRegex(RuntimeError, "cannot inspect bypass"):
                settings.inspect_repo(name)

    def run_mode(self, mode, privacy="closed", owners=settings.OWNERS, missing=None):
        plan = ({"name": "csk-hub"}, owners, [("rules", "PUT", {})], [], [])
        with (patch("sys.argv", ["settings", "--repo", "csk-hub", *mode]),
              patch.object(settings, "inspect_repo", return_value=plan),
              patch.object(settings, "validate_checks", return_value=missing or []),
              patch.object(settings, "api", return_value={"privacy": privacy}) as api,
              patch.object(settings, "owners_pr") as create,
              contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO())):
            result = settings.main()
            api.assert_called_once_with("orgs/chalmers-choir/teams/webmasters-active")
            create.assert_not_called()
            return result

    def test_no_writes(self):
        self.assertEqual(self.run_mode([]), 0)
        self.assertEqual(self.run_mode(["--check"]), 1)
        self.assertEqual(self.run_mode(["--owners-pr"], "secret", ""), 2)
        self.assertEqual(self.run_mode(["--apply"], "secret"), 2)
        self.assertEqual(self.run_mode(["--apply"], owners=""), 2)
        self.assertEqual(self.run_mode(["--apply"], missing=["typo"]), 2)


if __name__ == "__main__":
    unittest.main()
