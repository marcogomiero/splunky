#!/usr/bin/env bash
# Builds dist/splunky-<version>-build<build>.tar.gz from the splunky/ app folder, with CHANGELOG.md added as splunky/CHANGELOG.md.
# Versions: "version" in app.conf stays Major.Minor.Revision (required by Splunkbase), "build" is the fourth number and grows with
# every package. The Git tag of a release is v<version>+<build>, for example v1.7.0+11.
# Usage examples:
#   ./build-package.sh              build the package, version and build read from splunky/default/app.conf
#   ./build-package.sh && tar -tzf dist/splunky-*.tar.gz     build and list the content
set -euo pipefail
cd "$(dirname "$0")"
version=$(awk -F' *= *' '/^version/ {print $2; exit}' splunky/default/app.conf)
build=$(awk -F' *= *' '/^build/ {print $2; exit}' splunky/default/app.conf)
mkdir -p dist
tar -czf "dist/splunky-${version}-build${build}.tar.gz" --transform 's,^CHANGELOG.md$,splunky/CHANGELOG.md,' splunky CHANGELOG.md
echo "dist/splunky-${version}-build${build}.tar.gz"
echo "tag: v${version}+${build}"
