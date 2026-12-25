#!/usr/bin/env bash
# Compiles the Kotlin side of the Android plugin crates (crates/plugin-*/android) and runs their
# JVM unit tests: `compileDebugKotlin` + `testDebugUnitTest` of every plugin, through the Gradle
# build in scripts/ci/android-plugins. Needs the Android SDK (ANDROID_HOME), a JDK 17 and the
# plugins' `android/.tauri/tauri-api`, which a build of the app for Android leaves behind:
# xtask's platform:android runs this right after its clippy.
#
# Gradle itself is not in the CI image: the pinned distribution is downloaded once into
# GRADLE_USER_HOME (.cache/gradle, the folder CI caches) and checked against its sha256.
set -euo pipefail

GRADLE_VERSION=9.6.1
GRADLE_SHA256=9c0f7faeeb306cb14e4279a3e084ca6b596894089a0638e68a07c945a32c9e14

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$root/.cache/gradle}"
dist="$GRADLE_USER_HOME/kopek-dist/gradle-$GRADLE_VERSION"

if [[ ! -x "$dist/bin/gradle" ]]; then
  mkdir -p "$GRADLE_USER_HOME/kopek-dist"
  zip="$GRADLE_USER_HOME/kopek-dist/gradle-$GRADLE_VERSION-bin.zip"
  curl -fsSL --retry 3 -o "$zip" "https://services.gradle.org/distributions/gradle-$GRADLE_VERSION-bin.zip"
  echo "$GRADLE_SHA256  $zip" | sha256sum -c - >/dev/null
  rm -rf "$dist"
  unzip -q "$zip" -d "$GRADLE_USER_HOME/kopek-dist"
  rm -f "$zip"
fi

# Maven Central answers shared runner IPs with 429: ask Google's mirror first, as the bundle build does.
mkdir -p "$GRADLE_USER_HOME/init.d"
cp "$root/scripts/ci/gradle/mirror.init.gradle" "$GRADLE_USER_HOME/init.d/mirror.init.gradle"

# shellcheck disable=SC2086 # GRADLE_ARGS is a list of flags
exec "$dist/bin/gradle" --no-daemon --console=plain -p "$root/scripts/ci/android-plugins" \
  --project-cache-dir "$root/.cache/android-plugins/project-cache" \
  compileDebugKotlin testDebugUnitTest ${GRADLE_ARGS:-}
