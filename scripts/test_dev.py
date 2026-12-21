"""Run the actual workflow shell steps with offline GitHub, registry and HTTP fixtures."""
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest

WORKFLOW = (Path(__file__).resolve().parents[1] / '.github/workflows/deploy-dev.yml').read_text()


def step(name):
    lines = WORKFLOW.split(name, 1)[1].split('run: |\n', 1)[1].splitlines()
    body = []
    for line in lines:
        if line and not line.startswith('          '):
            break
        body.append(line)
    return textwrap.dedent('\n'.join(body))


class Deploy(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / 'event').write_text('{"comment":{"id":123}}')

    def execute(self, name, mock, **variables):
        env = dict(os.environ, GITHUB_OUTPUT='out', GITHUB_EVENT_PATH='event', GITHUB_EVENT_NAME='issue_comment',
                   GITHUB_ACTOR='writer', GITHUB_RUN_ID='55', GITHUB_RUN_ATTEMPT='1', RUNNER_TEMP='.',
                   GITHUB_STEP_SUMMARY='summary', GH_TOKEN='fixture', PR='7')
        env.update(variables)
        return subprocess.run(['bash', '-c', mock + '\n' + step(name)], env=env, cwd=self.root, capture_output=True)

    def test_authorization(self):
        mock = """
        gh() {
          case "$*" in
            */permission*) echo "$ROLE" ;;
            */pulls/7*) echo '{"state":"open","head":{"repo":{"full_name":"chalmers-choir/csk-hub"},"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}' ;;
            */comments/123/reactions*content=+1*) touch reacted ;;
            *) exit 1 ;;
          esac
        }
        """
        for role, app, expected in [('read','csk-hub',False), ('write','utantill',False), ('write','csk-hub',True)]:
            result = self.execute('Resolve open same-repository PR', mock, ROLE=role, APP=app,
                                  GITHUB_REPOSITORY='chalmers-choir/' + app)
            self.assertEqual(result.returncode == 0, expected, result.stderr)
            self.assertEqual((self.root / 'reacted').exists(), expected)

    def test_images(self):
        mock = """
        docker() {
          if [[ $1 == login ]]; then cat >/dev/null; return; fi
          echo "$*" >> builds
          while [[ "$1" != --metadata-file ]]; do shift; done
          echo '{"containerimage.digest":"sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}' > "$2"
        }
        """
        for app in ['csk-hub', 'csk-bookie', 'klokkylen', 'utantill', 'chalmers-sangkor']:
            result = self.execute('Publish immutable', mock, APP=app, SHA='a'*40,
                                  GITHUB_REPOSITORY='chalmers-choir/' + app)
            self.assertEqual(result.returncode, 0, result.stderr)
            builds = (self.root / 'builds').read_text().splitlines()
            split = app not in ('utantill', 'chalmers-sangkor')
            self.assertEqual(len(builds), 2 if split else 1)
            for target, line in zip(['api', 'web'] if split else ['app'], builds):
                file = target + '.Dockerfile' if app == 'csk-bookie' else 'Dockerfile'
                self.assertIn('--file source/deploy/' + file, line)
                suffix = '-' + target if split else ''
                self.assertIn('ghcr.io/chalmers-choir/' + app + suffix + ':dev-', line)
                self.assertEqual('--target ' + target in line, app in ('csk-hub', 'klokkylen'))
            (self.root / 'builds').unlink()

    def test_health_and_confirmation(self):
        mock = """
        sleep() { :; }
        curl() {
          case "$*" in
            */api/health) echo '{"status":"ok","version":"new"}' ;;
            */build-version.txt) echo "$MARKER" ;;
            *) echo 200 ;;
          esac
        }
        """
        for image, marker, success in [('web','old',False),('web','new',True),('','',True)]:
            result = self.execute('Wait for this build', mock, HOST='preview.test', VERSION='new',
                                  MARKER=marker, WEB_IMAGE=image)
            self.assertEqual(result.returncode == 0, success, result.stderr)
        self.assertIn("needs.deploy.result == 'success'", WORKFLOW)
        result = self.execute('Link the verified preview', 'gh() { echo "$*"; }', PREVIEW='https://preview.test',
                              SHA='a'*40, GITHUB_REPOSITORY='org/app', GITHUB_SERVER_URL='https://github.com')
        self.assertIn('issues/7/comments', result.stdout.decode())
        self.assertIn('✅ [Shared dev](https://preview.test)', result.stdout.decode())


if __name__ == '__main__':
    unittest.main()
