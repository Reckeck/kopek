// The versions `tauri android init` writes into the generated app project (tauri-cli's template):
// the plugins are compiled here by what compiles them in a release. Move them together with the
// tauri-cli version; GRADLE_VERSION in ../android-plugins-check.sh is the wrapper's of that project.
buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath("com.android.tools.build:gradle:9.3.1")
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.2.10")
    }
}

allprojects {
    repositories {
        google()
        mavenCentral()
    }
}
