#!/usr/bin/env bash
# Builds dist/splunky-<version>.tar.gz from the splunky/ app folder, with CHANGELOG.md added as splunky/CHANGELOG.md.
# Usage examples:
#   ./build-package.sh              build the package, version read from splunky/default/app.conf
#   ./build-package.sh && tar -tzf dist/splunky-*.tar.gz     build and list the content
set -euo pipefail
cd "$(dirname "$0")"
version=$(awk -F' *= *' '/^version/ {print $2; exit}' splunky/default/app.conf)
mkdir -p dist
tar -czf "dist/splunky-${version}.tar.gz" --transform 's,^CHANGELOG.md$,splunky/CHANGELOG.md,' splunky CHANGELOG.md
echo "dist/splunky-${version}.tar.gz"
