use super::*;

#[test]
fn targets_default_to_all_abis() {
    assert_eq!(targets(None), ["aarch64", "armv7", "x86_64"]);
    assert_eq!(targets(Some("  ")), ["aarch64", "armv7", "x86_64"]);
}

#[test]
fn targets_split_on_any_whitespace() {
    assert_eq!(targets(Some("aarch64\tx86_64\n")), ["aarch64", "x86_64"]);
}

#[test]
fn publishing_needs_the_release_key() {
    assert!(publish_key_error("true", "").is_some());
    assert!(publish_key_error("true", "abc").is_none());
    assert!(publish_key_error("false", "").is_none());
    assert!(publish_key_error("", "").is_none());
}

#[test]
fn missing_variable_names_itself() {
    let error = required("KOPEK_NO_SUCH_VARIABLE_FOR_TEST", "a thing").unwrap_err();
    assert_eq!(
        error.to_string(),
        "KOPEK_NO_SUCH_VARIABLE_FOR_TEST: a thing"
    );
}

#[test]
fn gradle_init_script_lands_in_init_d_and_is_rewritten() {
    let root = std::env::temp_dir().join(format!("kopek-gradle-init-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    let source = root.join(GRADLE_INIT_SCRIPT);
    std::fs::create_dir_all(source.parent().unwrap()).unwrap();
    std::fs::write(&source, "new").unwrap();
    let home = root.join("gradle-home");
    let stale = home.join("init.d/mirror.init.gradle");
    std::fs::create_dir_all(stale.parent().unwrap()).unwrap();
    std::fs::write(&stale, "old").unwrap();
    install_gradle_init(&root, &home).unwrap();
    assert_eq!(std::fs::read_to_string(&stale).unwrap(), "new");
    let _ = std::fs::remove_dir_all(&root);
}

#[test]
fn committed_init_script_exists() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let text = std::fs::read_to_string(root.join(GRADLE_INIT_SCRIPT)).unwrap();
    assert!(text.contains("maven-central.storage-download.googleapis.com"));
}
