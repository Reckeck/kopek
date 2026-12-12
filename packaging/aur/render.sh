#!/usr/bin/env bash
# Render PKGBUILD for <name>-bin from the release tarball (or <name>-dev-bin from a dev build's:
# the binary in it decides). <name> is the base name of the release files (KOPEK_BUNDLE_NAME),
# read from the tarball's own name: <name>-<version>-linux-x86_64.tar.gz.
#
#   packaging/aur/render.sh <version> <tarball> [url] > PKGBUILD
#
# Without a url the source is the local file (CI builds the .pkg.tar.zst from
# it); with one it is the published download (what goes to the AUR).
set -euo pipefail

version="$1"
tarball="$2"
url="${3:-}"
sha="$(sha256sum "$tarball" | cut -d' ' -f1)"
name="$(basename "$tarball")"
# The app's program; the agent client (<program>-cli) lies next to it and is installed with it.
bin="$(tar -tzf "$tarball" | sed -n 's|^[^/]*/usr/bin/\([^/]\{1,\}\)$|\1|p' | grep -v -- '-cli$' | head -n 1 || true)"
[[ -n "$bin" ]] || { echo "no usr/bin/<program> in $tarball" >&2; exit 1; }
bundle="${name%-"$version"-linux-x86_64.tar.gz}"
[[ "$bundle" != "$name" && -n "$bundle" ]] || { echo "$name is not <name>-$version-linux-x86_64.tar.gz" >&2; exit 1; }
# The dev channel's program is <program>-dev; its package is <name>-dev-bin.
dev=""
[[ "$bin" == *-dev ]] && dev="-dev"
# The Multi Wallet Tracker name of the same channel (legacy, it does not follow KOPEK_BUNDLE_NAME):
# multi-wallet-tracker or multi-wallet-tracker-dev.
old="multi-wallet-tracker${dev}"
source="$name"
[[ -n "$url" ]] && source="$name::$url"

# pkgver allows no hyphen; "pre" keeps a pre-release older than its release
# for vercmp (0.2.0pre123 < 0.2.0).
pkgver="${version/-/pre}"

sed -e "s|@BUNDLE@|$bundle|g" -e "s|@DEV@|$dev|g" -e "s|@BIN@|$bin|g" -e "s|@OLD@|$old|g" -e "s|@PKGVER@|$pkgver|" -e "s|@VERSION@|$version|" -e "s|@SHA256@|$sha|" -e "s|@SOURCE@|$source|" \
  "$(dirname "$0")/PKGBUILD.in"
