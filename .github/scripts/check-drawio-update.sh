#!/usr/bin/env bash
# Checks a Draw.io release before the drawio submodule is updated to it.
# Both jobs of .github/workflows/update-drawio.yml run it: the build job
# before it builds anything, and the job that opens the pull request again
# before it commits the new submodule pointer.
#
# Usage: check-drawio-update.sh [tag [expected-sha]]
#   tag           a jgraph/drawio release tag such as v33.0.6; empty or
#                 missing for the latest release.
#   expected-sha  optional: the commit the tag must resolve to, as checked
#                 by an earlier job.
#
# Run it from the root of a checkout of main: the current version is the one
# of the drawio submodule commit in HEAD. gh needs GH_TOKEN (read access is
# enough) and GH_REPO (this repository, for the pull request check).
#
# Writes tag, sha, version, old_sha, old_version and changed (true or false)
# to $GITHUB_OUTPUT, or to stdout outside GitHub Actions. It exits with an
# error if the tag fails a check:
# - the tag is vX.Y.Z and belongs to a published release (no draft, no
#   pre-release) of jgraph/drawio,
# - the tag's commit is on jgraph/drawio's dev branch,
# - its VERSION file says X.Y.Z,
# - X.Y.Z is newer than the VERSION of the submodule commit on main, and the
#   tag's commit descends from that commit (no downgrade, no side branch).
# changed is false, without an error, if the submodule already points to the
# tag's commit or a pull request for update-drawio-<tag> exists already.

set -euo pipefail

DRAWIO_REPO=jgraph/drawio
DRAWIO_BRANCH=dev

fail() {
	echo "::error::$*" >&2
	exit 1
}

output() {
	echo "$1=$2" >> "${GITHUB_OUTPUT:-/dev/stdout}"
}

# The VERSION file of jgraph/drawio at a commit.
drawio_version() {
	local version
	version="$(gh api -H "Accept: application/vnd.github.raw+json" \
		"repos/$DRAWIO_REPO/contents/VERSION?ref=$1")" ||
		fail "Cannot read VERSION of $DRAWIO_REPO at $1."
	version="$(printf '%s' "$version" | tr -d '[:space:]')"
	[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
		fail "VERSION of $DRAWIO_REPO at $1 is not X.Y.Z: '$version'."
	echo "$version"
}

# The status of GitHub's comparison base...head: "behind" if head is an
# ancestor of base, "identical" if they are the same commit.
compare_status() {
	gh api "repos/$DRAWIO_REPO/compare/$1...$2?per_page=1" --jq .status ||
		fail "Cannot compare $1 with $2 in $DRAWIO_REPO."
}

TAG="${1:-}"
EXPECTED_SHA="${2:-}"

if [ -z "$TAG" ]; then
	TAG="$(gh api "repos/$DRAWIO_REPO/releases/latest" --jq .tag_name)"
fi
[[ "$TAG" =~ ^v([0-9]+\.[0-9]+\.[0-9]+)$ ]] ||
	fail "'$TAG' is not a release tag of the form vX.Y.Z."
VERSION="${BASH_REMATCH[1]}"

RELEASE="$(gh api "repos/$DRAWIO_REPO/releases/tags/$TAG" --jq '"\(.draft) \(.prerelease)"')" ||
	fail "$DRAWIO_REPO has no release $TAG."
[ "$RELEASE" = "false false" ] ||
	fail "Release $TAG of $DRAWIO_REPO is a draft or a pre-release."

# The commit of the tag (an annotated tag is resolved to its commit).
SHA="$(gh api -H "Accept: application/vnd.github.sha" \
	"repos/$DRAWIO_REPO/commits/refs/tags/$TAG")" ||
	fail "Cannot resolve tag $TAG of $DRAWIO_REPO."
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] ||
	fail "Tag $TAG of $DRAWIO_REPO resolved to '$SHA', not a commit SHA."
if [ -n "$EXPECTED_SHA" ] && [ "$SHA" != "$EXPECTED_SHA" ]; then
	fail "Tag $TAG of $DRAWIO_REPO points to $SHA now, not to $EXPECTED_SHA as checked before."
fi

OLD_SHA="$(git rev-parse HEAD:drawio)"
[[ "$OLD_SHA" =~ ^[0-9a-f]{40}$ ]] ||
	fail "Cannot read the drawio submodule commit of HEAD."

output tag "$TAG"
output sha "$SHA"
output version "$VERSION"
output old_sha "$OLD_SHA"

if [ "$SHA" = "$OLD_SHA" ]; then
	echo "Submodule already at $TAG ($SHA), nothing to do."
	output changed false
	exit 0
fi

OLD_VERSION="$(drawio_version "$OLD_SHA")"
output old_version "$OLD_VERSION"

[ "$(drawio_version "$SHA")" = "$VERSION" ] ||
	fail "VERSION of $DRAWIO_REPO at $TAG ($SHA) is not $VERSION."

if [ "$VERSION" = "$OLD_VERSION" ] ||
	[ "$(printf '%s\n%s\n' "$OLD_VERSION" "$VERSION" | sort -V | tail -n 1)" != "$VERSION" ]; then
	fail "$TAG is not newer than the submodule on main ($OLD_VERSION, $OLD_SHA)."
fi

# GitHub compares base...head; a commit that is an ancestor of base is
# "behind" it.
[ "$(compare_status "$SHA" "$OLD_SHA")" = "behind" ] ||
	fail "$TAG ($SHA) does not descend from the submodule commit on main ($OLD_SHA)."

case "$(compare_status "$DRAWIO_BRANCH" "$SHA")" in
	behind | identical) ;;
	*) fail "$TAG ($SHA) is not on the $DRAWIO_BRANCH branch of $DRAWIO_REPO." ;;
esac

echo "$TAG ($SHA) passed the checks: published release, on $DRAWIO_BRANCH, VERSION $VERSION, newer than and descending from $OLD_VERSION ($OLD_SHA)."

BRANCH="update-drawio-$TAG"
if [ "$(gh pr list --head "$BRANCH" --state all --json number --jq length)" != "0" ]; then
	echo "A PR for $BRANCH already exists, nothing to do."
	output changed false
	exit 0
fi

output changed true
