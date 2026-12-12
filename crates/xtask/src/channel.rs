//! The names a build ships under, by release channel. prod (main) is the release; dev
//! (development), none and local builds are the dev app, which installs next to it with its own
//! data. These are application identifiers: changing one loses the users' data.
//! `crates/app/tauri.conf.json` holds the dev values (a test below checks).

/// The Android application ids: the only place they are written, apart from the dev value in
/// `crates/app/tauri.android.conf.json` (a test keeps the two equal). Android cannot carry the
/// app-private data from one application id to another, so changing these is what makes a
/// build a different app: the previous ids were `mwt.app` (release) and `dev.mwt.app` (dev),
/// and putting them back is this edit plus the `identifier` of `tauri.android.conf.json`.
const ANDROID_ID_PROD: &str = "io.kopek.app";
const ANDROID_ID_DEV: &str = "dev.kopek.app";

/// The variable that holds the base name of every release file (`<name>-<version>-<platform>.<ext>`).
/// It is defined once, in the `[env]` of `mise.toml`; CI jobs take it from the `version` job, which
/// runs under mise (`xtask version --output`), and the containers and scripts get it from
/// `Channel::env`.
pub const BUNDLE_NAME_VAR: &str = "KOPEK_BUNDLE_NAME";

/// The base name when the variable is not set (a bare `cargo test`). A test keeps it equal to
/// the value in `mise.toml`.
pub const DEFAULT_BUNDLE_NAME: &str = "kopek";

/// The base name of the release files: the variable, else the default. The file names do not
/// carry the channel (dev and prod builds are told apart by the version, `X.Y.Z-N`).
pub fn bundle_name() -> String {
    bundle_name_from(std::env::var(BUNDLE_NAME_VAR).ok().as_deref())
}

fn bundle_name_from(value: Option<&str>) -> String {
    value
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .unwrap_or(DEFAULT_BUNDLE_NAME)
        .to_string()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Channel {
    Prod,
    Dev,
}

/// The files of an icon folder that go into the bundle, in the order the config lists them.
pub const ICON_FILES: [&str; 6] = [
    "32x32.png",
    "128x128.png",
    "128x128@2x.png",
    "icon.icns",
    "icon.ico",
    "icon.png",
];

impl Channel {
    pub fn label(self) -> &'static str {
        match self {
            Self::Prod => "prod",
            Self::Dev => "dev",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Prod => "Kopek",
            Self::Dev => "Kopek Dev",
        }
    }

    /// The installed program (`/usr/bin/kopek`, the `.exe`, the Flatpak command, what the autostart
    /// entry starts). An identity like the identifiers, not a file name: it does not follow
    /// `KOPEK_BUNDLE_NAME` (it is also the `[[bin]]` of `crates/app/Cargo.toml` and the dev value of
    /// `tauri.conf.json`).
    pub fn bin(self) -> &'static str {
        match self {
            Self::Prod => "kopek",
            Self::Dev => "kopek-dev",
        }
    }

    /// The agent client shipped next to the app (`crates/kopek-cli`, spec vault-cli E10).
    pub fn cli_bin(self) -> &'static str {
        match self {
            Self::Prod => "kopek-cli",
            Self::Dev => "kopek-dev-cli",
        }
    }

    pub fn id(self) -> &'static str {
        match self {
            Self::Prod => "io.kopek.desktop",
            Self::Dev => "dev.kopek.desktop",
        }
    }

    pub fn android_id(self) -> &'static str {
        match self {
            Self::Prod => ANDROID_ID_PROD,
            Self::Dev => ANDROID_ID_DEV,
        }
    }

    pub fn flatpak_id(self) -> &'static str {
        match self {
            Self::Prod => "io.kopek.Kopek",
            Self::Dev => "dev.kopek.Kopek",
        }
    }

    /// The package this channel's `bin` replaces: the Multi Wallet Tracker one. deb and rpm
    /// declare it replaced and provided, so an upgrade swaps the old package for the new.
    pub fn replaced_bin(self) -> &'static str {
        match self {
            Self::Prod => "multi-wallet-tracker",
            Self::Dev => "multi-wallet-tracker-dev",
        }
    }

    /// The icon folder under `crates/app`.
    pub fn icons(self) -> &'static str {
        match self {
            Self::Prod => "icons/prod",
            Self::Dev => "icons/dev",
        }
    }

    /// Release-profile switches of the channel, for every build (local and CI alike). dev ships
    /// pre-releases and local builds: no LTO and 16 codegen units, the optimizer runs in parallel.
    /// prod sets nothing, so `[profile.release]` (full LTO, one unit) applies. A name for which
    /// `is_set` says the caller already chose a value is left out.
    pub fn build_env(self, is_set: impl Fn(&str) -> bool) -> Vec<(&'static str, &'static str)> {
        let all: &[(&str, &str)] = match self {
            Self::Prod => &[],
            Self::Dev => &[
                ("CARGO_PROFILE_RELEASE_LTO", "off"),
                ("CARGO_PROFILE_RELEASE_CODEGEN_UNITS", "16"),
            ],
        };
        all.iter()
            .copied()
            .filter(|(name, _)| !is_set(name))
            .collect()
    }

    /// `build_env` against the environment of this process.
    pub fn build_env_here(self) -> Vec<(&'static str, &'static str)> {
        self.build_env(|name| std::env::var_os(name).is_some_and(|value| !value.is_empty()))
    }

    /// The names the build scripts read (they do not call xtask: the pacman and flatpak
    /// containers have no cargo), with the release file base name of this process.
    pub fn env(self) -> Vec<(&'static str, String)> {
        vec![
            ("KOPEK_APP_NAME", self.name().to_string()),
            ("KOPEK_APP_BIN", self.bin().to_string()),
            ("KOPEK_APP_CLI", self.cli_bin().to_string()),
            ("KOPEK_APP_ID", self.id().to_string()),
            ("KOPEK_APP_ANDROID_ID", self.android_id().to_string()),
            ("KOPEK_APP_FLATPAK_ID", self.flatpak_id().to_string()),
            ("KOPEK_APP_ICONS", self.icons().to_string()),
            (BUNDLE_NAME_VAR, bundle_name()),
        ]
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use serde_json::json;

    use super::*;

    fn read(path: &str) -> String {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        std::fs::read_to_string(root.join(path)).unwrap_or_else(|error| panic!("{path}: {error}"))
    }

    fn json(path: &str) -> serde_json::Value {
        serde_json::from_str(&read(path)).unwrap()
    }

    #[test]
    fn bundle_name_is_the_variable_or_the_default() {
        assert_eq!(bundle_name_from(None), "kopek");
        assert_eq!(bundle_name_from(Some("")), "kopek");
        assert_eq!(bundle_name_from(Some("  ")), "kopek");
        assert_eq!(bundle_name_from(Some("other")), "other");
        assert_eq!(bundle_name_from(Some(" other\n")), "other");
    }

    #[test]
    fn bundle_name_has_no_channel_suffix() {
        // Dev and prod files differ by the version (`0.1.0-145` / `0.2.0`), not by the name; only
        // the installed program (`bin`) carries `-dev`.
        let (dev, prod) = (Channel::Dev.env(), Channel::Prod.env());
        let bundle = |env: &[(&str, String)]| {
            env.iter()
                .find(|(name, _)| *name == BUNDLE_NAME_VAR)
                .map(|(_, value)| value.clone())
        };
        assert_eq!(bundle(&dev), bundle(&prod));
        assert_eq!(bundle(&dev), Some(bundle_name()));
    }

    #[test]
    fn the_default_is_the_value_in_mise_toml() {
        let mise = read("mise.toml");
        let line = format!("{BUNDLE_NAME_VAR} = \"{DEFAULT_BUNDLE_NAME}\"");
        assert!(
            mise.lines().any(|text| text == line),
            "mise.toml [env] lacks {line}"
        );
    }

    #[test]
    fn none_has_the_dev_names() {
        use crate::version::Kind;
        assert_eq!(Kind::None.names(), Channel::Dev);
        assert_eq!(Kind::Prod.names(), Channel::Prod);
        let error = Kind::None.publishing("build").unwrap_err().to_string();
        assert!(error.contains("--channel none"), "{error}");
        assert_eq!(Kind::Dev.publishing("build").unwrap(), Channel::Dev);
    }

    #[test]
    fn dev_builds_without_lto_and_prod_keeps_the_profile() {
        let unset = |_: &str| false;
        assert_eq!(
            Channel::Dev.build_env(unset),
            [
                ("CARGO_PROFILE_RELEASE_LTO", "off"),
                ("CARGO_PROFILE_RELEASE_CODEGEN_UNITS", "16")
            ]
        );
        assert!(Channel::Prod.build_env(unset).is_empty());
        // A value the caller set is respected: only the other name is added.
        let lto_set = |name: &str| name == "CARGO_PROFILE_RELEASE_LTO";
        assert_eq!(
            Channel::Dev.build_env(lto_set),
            [("CARGO_PROFILE_RELEASE_CODEGEN_UNITS", "16")]
        );
        assert!(Channel::Dev.build_env(|_| true).is_empty());
    }

    #[test]
    fn the_cli_of_each_channel_is_a_binary_of_kopek_cli() {
        let manifest = read("crates/kopek-cli/Cargo.toml");
        for channel in [Channel::Prod, Channel::Dev] {
            let line = format!("name = \"{}\"", channel.cli_bin());
            assert!(manifest.contains(&line), "kopek-cli lacks the bin {line}");
            assert_eq!(channel.cli_bin(), format!("{}-cli", channel.bin()));
            assert!(
                channel
                    .env()
                    .contains(&("KOPEK_APP_CLI", channel.cli_bin().to_string()))
            );
        }
    }

    #[test]
    fn desktop_and_flatpak_identifiers_are_frozen() {
        assert_eq!(Channel::Prod.id(), "io.kopek.desktop");
        assert_eq!(Channel::Prod.flatpak_id(), "io.kopek.Kopek");
        assert_eq!(Channel::Dev.id(), "dev.kopek.desktop");
        assert_eq!(Channel::Dev.flatpak_id(), "dev.kopek.Kopek");
    }

    #[test]
    fn tauri_configs_hold_the_dev_names() {
        let dev = Channel::Dev;
        let config = json("crates/app/tauri.conf.json");
        assert_eq!(config["identifier"], dev.id());
        assert_eq!(config["productName"], dev.name());
        assert_eq!(config["mainBinaryName"], dev.bin());
        let icon = format!("{}/icon.png", dev.icons());
        let icons = config["bundle"]["icon"].as_array().unwrap();
        assert!(icons.iter().any(|item| *item == icon.as_str()), "{icons:?}");
        let android = json("crates/app/tauri.android.conf.json");
        assert_eq!(android["identifier"], dev.android_id());
        let old = json!([dev.replaced_bin()]);
        let linux = &config["bundle"]["linux"];
        assert_eq!(linux["deb"]["replaces"], old);
        assert_eq!(linux["deb"]["conflicts"], old);
        assert_eq!(linux["deb"]["provides"], old);
        assert_eq!(linux["rpm"]["obsoletes"], old);
        assert_eq!(linux["rpm"]["provides"], old);
    }
}
