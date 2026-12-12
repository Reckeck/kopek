//! The Flatpak bundle from the Linux tarball (`xtask bundle linux`), in an archlinux image.
//! flatpak-builder needs bubblewrap: the container must be privileged (GitHub-hosted runners
//! are; `podman run --privileged` locally).
//!
//! `KOPEK_APP_NAME` and `KOPEK_APP_FLATPAK_ID` come from the caller (`Channel::env` in crates/xtask).

use std::path::Path;

use anyhow::{Result, bail};

use super::LinuxArgs;
use crate::exec::{Cmd, run_inherited, which};

/// The committed manifest and metainfo are the dev app's.
/// The tarball under the name the manifest reads (`packaging/flatpak/dev.kopek.Kopek.yml`): the
/// release file name carries the bundle name and the version, the manifest must not.
const STAGED_TARBALL: &str = "linux-x86_64.tar.gz";
const TEMPLATE: &str = "dev.kopek.Kopek";
const DEV_NAME: &str = "<name>Kopek Dev</name>";
const REMOTE: &str = "https://dl.flathub.org/repo/flathub.flatpakrepo";
const SHARED_MODULES_URL: &str = "https://github.com/flathub/shared-modules.git";
/// The `flathub/shared-modules` commit the manifest's module
/// (`libayatana-appindicator/libayatana-appindicator-gtk3.json`) is taken from. Pinned because
/// flathub removes and renames modules there, and a build from `HEAD` would break the release
/// the day it does. To update: `git ls-remote <url> HEAD`, check that the manifest's module
/// still exists in that commit, then replace this constant.
const SHARED_MODULES_COMMIT: &str = "c91a81101cf9bcf9fc8132e8c3ebed741ad8bae6";

/// Another channel gets a copy of a template file under its own id and name.
fn rewrite(text: &str, flatpak_id: &str, app_name: &str) -> String {
    text.replace(TEMPLATE, flatpak_id)
        .replace(DEV_NAME, &format!("<name>{app_name}</name>"))
}

fn required(name: &str, what: &str) -> Result<String> {
    match std::env::var(name) {
        Ok(value) if !value.is_empty() => Ok(value),
        _ => bail!("{name}: {what}"),
    }
}

pub fn run(root: &Path, args: &LinuxArgs) -> Result<()> {
    let app_name = required("KOPEK_APP_NAME", "the channel product name")?;
    let flatpak_id = required("KOPEK_APP_FLATPAK_ID", "the channel Flatpak id")?;
    let bundle_name = crate::channel::bundle_name();
    let release = root.join(&args.out);
    let version = &args.version;
    if which("flatpak-builder").is_none() {
        run_inherited(
            root,
            // -Syu, never -Sy: the image lags the mirrors, and a database sync without a full
            // upgrade is a partial upgrade (new openssl against old libssl consumers).
            &Cmd::new("pacman").args([
                "-Syu",
                "--noconfirm",
                "--needed",
                "flatpak",
                "flatpak-builder",
                "git",
            ]),
        )?;
    }
    let flatpak = root.join("packaging/flatpak");
    let modules = flatpak.join("shared-modules");
    if modules.exists() {
        std::fs::remove_dir_all(&modules)?;
    }
    // A commit cannot be cloned with `--depth 1`: fetch exactly it into an empty repository.
    std::fs::create_dir_all(&modules)?;
    let modules_text = modules.display().to_string();
    for rest in [
        vec!["init", "--quiet"],
        vec![
            "fetch",
            "--depth",
            "1",
            SHARED_MODULES_URL,
            SHARED_MODULES_COMMIT,
        ],
        vec!["checkout", "--quiet", "FETCH_HEAD"],
    ] {
        run_inherited(
            root,
            &Cmd::new("git").args(["-C", &modules_text]).args(rest),
        )?;
    }
    std::fs::copy(
        release.join(format!("{bundle_name}-{version}-linux-x86_64.tar.gz")),
        flatpak.join(STAGED_TARBALL),
    )?;
    if flatpak_id != TEMPLATE {
        for suffix in ["yml", "metainfo.xml"] {
            let text = std::fs::read_to_string(flatpak.join(format!("{TEMPLATE}.{suffix}")))?;
            std::fs::write(
                flatpak.join(format!("{flatpak_id}.{suffix}")),
                rewrite(&text, &flatpak_id, &app_name),
            )?;
        }
    }
    run_inherited(
        root,
        &Cmd::new("flatpak").args(["remote-add", "--user", "--if-not-exists", "flathub", REMOTE]),
    )?;
    let manifest = format!("packaging/flatpak/{flatpak_id}.yml");
    run_inherited(
        root,
        &Cmd::new("flatpak-builder")
            .args([
                "--user",
                "--disable-rofiles-fuse",
                "--install-deps-from=flathub",
                "--force-clean",
            ])
            .args(["--repo=.flatpak-repo", ".flatpak-build", &manifest]),
    )?;
    let bundle = release.join(format!("{bundle_name}-{version}-x86_64.flatpak"));
    run_inherited(
        root,
        &Cmd::new("flatpak")
            .args([
                "build-bundle",
                &format!("--runtime-repo={REMOTE}"),
                ".flatpak-repo",
            ])
            .arg(bundle.display().to_string())
            .arg(&flatpak_id),
    )?;
    run_inherited(
        root,
        &Cmd::new("ls").arg("-l").arg(bundle.display().to_string()),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_manifest_gets_its_own_id_and_name() {
        let text = "id: dev.kopek.Kopek\n<name>Kopek Dev</name>\nx dev.kopek.Kopek";
        assert_eq!(
            rewrite(text, "io.kopek.Kopek", "Kopek"),
            "id: io.kopek.Kopek\n<name>Kopek</name>\nx io.kopek.Kopek"
        );
    }

    #[test]
    fn the_dev_template_is_left_as_it_is() {
        let text = "dev.kopek.Kopek";
        assert_eq!(rewrite(text, TEMPLATE, "x"), text);
    }

    #[test]
    fn the_shared_modules_pin_is_a_full_commit_hash() {
        assert_eq!(SHARED_MODULES_COMMIT.len(), 40);
        assert!(
            SHARED_MODULES_COMMIT
                .chars()
                .all(|ch| ch.is_ascii_hexdigit())
        );
    }

    #[test]
    fn the_manifest_takes_its_module_from_the_pinned_checkout() {
        let manifest = std::fs::read_to_string(
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../packaging/flatpak")
                .join(format!("{TEMPLATE}.yml")),
        )
        .unwrap();
        assert!(manifest.contains("shared-modules/libayatana-appindicator/"));
    }

    #[test]
    fn the_manifest_installs_the_app_and_the_agent_client() {
        let manifest = std::fs::read_to_string(
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../packaging/flatpak")
                .join(format!("{TEMPLATE}.yml")),
        )
        .unwrap();
        assert!(manifest.contains("*-cli) install -Dm755 \"$program\" /app/bin/kopek-cli"));
        assert!(manifest.contains("*) install -Dm755 \"$program\" /app/bin/kopek ;;"));
        assert!(manifest.contains("command: kopek\n"));
        // No new permission: the socket directory is reachable from the host as it is (E3).
        assert!(!manifest.contains("--filesystem=xdg-run"));
    }
}
