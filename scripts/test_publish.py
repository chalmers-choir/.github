"""Exercise the real release scripts with a local origin and fake registries."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parent


class Publishing(unittest.TestCase):
    def test_package_name_is_not_a_prerelease_suffix(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            (root / 'source').mkdir()
            gh = root / 'gh'
            gh.write_text('#!/bin/sh\n[ "$2" = create ] || exit 1\necho "$@"\n')
            gh.chmod(0o755)
            for version in ('0.1.0', '0.2.0-beta.1'):
                tag = 'release-notes/v' + version
                args = subprocess.check_output([SCRIPTS / 'finish.sh'], cwd=root / 'source',
                    env=dict(os.environ, PATH=work + ':' + os.environ['PATH'], TAG=tag), text=True)
                self.assertEqual('--prerelease' in args.split(), '-' in version)

    def test_stable_and_candidate_recovery(self):
        for version in ('0.6.0', '0.7.0-rc.1'):
            with self.subTest(version=version), tempfile.TemporaryDirectory() as work:
                root = Path(work)
                src = root / 'source'
                src.mkdir()

                def git(*args):
                    return subprocess.check_output(['git', *args], cwd=src, text=True).strip()

                git('init', '-q')
                git('remote', 'add', 'origin', str(src))
                git('-c', 'user.name=test', '-c', 'user.email=test@example.org',
                    'commit', '--allow-empty', '-qm', 'initial')
                git('tag', 'v' + version)
                (root / 'gh').write_text("""#!/bin/sh
echo "$@" >> ../calls
case "$*" in
 "release view"*) test -f ../published && cat ../published ;;
 "release create"*) cp ../notes.md ../published ;;
 *) exit 1 ;;
esac
""")
                (root / 'docker').write_text("""#!/bin/sh
case "$2" in
 imagetools)
   if [ ! -f ../built ]; then echo "manifest not found" >&2; exit 1; fi
   echo "Digest: sha256:$HASH"
   ;;
 build)
   echo build >> ../built
   while [ "$1" != --metadata-file ]; do shift; done
   echo '{"containerimage.digest":"sha256:'"$HASH"'"}' > "$2"
   ;;
 *) exit 2 ;;
esac
""")
                for name in ['docker', 'gh']:
                    (root / name).chmod(0o755)
                env = dict(os.environ, PATH=work + ':' + os.environ['PATH'], HASH='a'*64,
                           GITHUB_REPOSITORY='example/app', GITHUB_REPOSITORY_OWNER='example',
                           GITHUB_SHA=git('rev-parse', 'HEAD'), TAG='v'+version,
                           IMAGES=json.dumps([{'name':'app'}]))
                for _ in range(2):
                    (root / 'notes.md').write_text('Generated notes')
                    subprocess.run([SCRIPTS / 'publish.sh'], cwd=src, env=env, check=True)
                self.assertEqual((root / 'built').read_text(), 'build\n')
                calls = (root / 'calls').read_text()
                self.assertEqual(calls.count('release create'), 1)
                self.assertEqual('--prerelease' in calls, '-' in version)
                self.assertIn('ghcr.io/example/app:'+version+'@sha256:'+'a'*64,
                              (root / 'published').read_text())


if __name__ == '__main__':
    unittest.main()
