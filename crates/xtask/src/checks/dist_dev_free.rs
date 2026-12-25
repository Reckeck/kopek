//! Rule `dist-dev-free`: a production `vite build` holds no developer tool. The vault browser
//! (spec kopek.vault-browser) is reached only behind `__DEV_TOOLS__`, so its page, route and
//! command names must be gone from the bundle. The check builds into a scratch directory and
//! searches every emitted file; `tests/checks/dev-only.check.ts` guards the sources.

use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

/// Where the scratch build goes, relative to the root (`.cache` is ignored by git).
pub const OUT_DIR: &str = ".cache/dist-dev-free";

/// Strings that only the developer tools carry.
pub const NEEDLES: [&str; 3] = ["vault-browser", "dev_vault_", "DevToolsCard"];

/// A file of the build that names a developer tool.
#[derive(Debug, PartialEq, Eq)]
pub struct Leak {
    pub file: String,
    pub needle: &'static str,
}

impl Leak {
    pub fn message(&self) -> String {
        format!(
            "error: {}: names `{}`; the production bundle must not hold a developer tool",
            self.file, self.needle
        )
    }
}

fn files(dir: &Path, out: &mut Vec<PathBuf>) -> Result<()> {
    for entry in fs::read_dir(dir).with_context(|| format!("read {}", dir.display()))? {
        let path = entry?.path();
        if path.is_dir() {
            files(&path, out)?;
        } else {
            out.push(path);
        }
    }
    Ok(())
}

/// Every needle found in the files under `dir` (file names count too: a chunk is named after its module).
pub fn find_leaks(dir: &Path) -> Result<Vec<Leak>> {
    let mut paths = Vec::new();
    files(dir, &mut paths)?;
    let mut leaks = Vec::new();
    for path in paths {
        let relative = path
            .strip_prefix(dir)
            .unwrap_or(&path)
            .display()
            .to_string();
        let bytes = fs::read(&path).with_context(|| format!("read {}", path.display()))?;
        let text = String::from_utf8_lossy(&bytes);
        for needle in NEEDLES {
            if relative.contains(needle) || text.contains(needle) {
                leaks.push(Leak {
                    file: relative.clone(),
                    needle,
                });
            }
        }
    }
    Ok(leaks)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("xtask-dist-dev-free-{name}"));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("assets")).unwrap();
        dir
    }

    #[test]
    fn a_clean_build_has_no_leak() {
        let dir = scratch("clean");
        fs::write(dir.join("assets/index.js"), "console.log('home')").unwrap();
        assert_eq!(find_leaks(&dir).unwrap(), []);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_command_name_and_a_chunk_name_are_leaks() {
        let dir = scratch("leaky");
        fs::write(dir.join("assets/index.js"), "call('dev_vault_record')").unwrap();
        fs::write(dir.join("assets/vault-browser-1a2b.js"), "x").unwrap();
        let mut leaks = find_leaks(&dir).unwrap();
        leaks.sort_by(|left, right| left.file.cmp(&right.file));
        assert_eq!(
            leaks,
            [
                Leak {
                    file: "assets/index.js".into(),
                    needle: "dev_vault_"
                },
                Leak {
                    file: "assets/vault-browser-1a2b.js".into(),
                    needle: "vault-browser"
                },
            ]
        );
        fs::remove_dir_all(dir).unwrap();
    }
}
