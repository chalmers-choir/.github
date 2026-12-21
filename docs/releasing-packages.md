# Package releases

Register each package in csk-shared's publish.yml matrix. Use the unscoped
directory name and @chalmers-choir scope. Test the complete workspace and inspect
npm pack. Change only the requested manifest versions and refresh bun.lock.
One merge can release several packages. The release job filters history by package,
internal dependencies and common build inputs. Prefer squash merges with PR numbers.

Configure npm trusted publishing for csk-shared and the calling publish.yml
workflow. A new name may require a maintainer to bootstrap the first public
archive from the tagged revision. Rerun the original job after setup. Identical
npm archives are skipped and a missing GitHub Release is completed. Mismatched
integrity or a dist-tag rewind stops the job. Never unpublish or replace an
artifact. Consumers adopt exact versions through their own PRs.
