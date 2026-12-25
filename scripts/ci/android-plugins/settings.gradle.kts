// A Gradle build of the Kotlin side of the Android plugin crates alone (crates/plugin-*/android),
// for the gate: it compiles them and runs their JVM unit tests without the generated app project
// (crates/app/gen/android), which exists only in a bundle build. Run by
// scripts/ci/android-plugins-check.sh.

val crates = rootDir.resolve("../../../crates").canonicalFile
val plugins = (crates.listFiles() ?: emptyArray())
    .filter { it.name.startsWith("plugin-") && it.resolve("android/build.gradle.kts").isFile }
    .sortedBy { it.name }

// Tauri's Android library, which every plugin compiles against. The plugin's build script copies
// it next to the Kotlin sources (`android/.tauri/tauri-api`, git-ignored) when the crate is built
// for Android, which the clippy step before this one does.
val tauriApi = plugins.map { it.resolve("android/.tauri/tauri-api") }.firstOrNull { it.isDirectory }
    ?: error("no android/.tauri/tauri-api in any plugin crate: build the app for Android first (cargo xtask check platform:android)")

rootProject.name = "kopek-android-plugins"
include(":tauri-android")
project(":tauri-android").projectDir = tauriApi
for (plugin in plugins) {
    include(":${plugin.name}")
    project(":${plugin.name}").projectDir = plugin.resolve("android")
}
