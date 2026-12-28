//! Additional catalog-gate tests against synthetic catalogs built in a
//! temporary directory, so they do not depend on the checked-in `src/`.
use oreslang_poc_catalog_gate::{validate, Expected};
use std::fs;
use std::path::{Path, PathBuf};

fn temp_root(tag: &str) -> PathBuf {
    let root = std::env::temp_dir().join(format!("atto-catalog-gate-{tag}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    fs::create_dir_all(root.join("libraries")).unwrap();
    fs::create_dir_all(root.join("patterns")).unwrap();
    fs::create_dir_all(root.join("validation")).unwrap();
    for rel in [
        "README.md",
        "libraries/README.md",
        "patterns/README.md",
        "validation/README.md",
    ] {
        fs::write(root.join(rel), "# catalog\n").unwrap();
    }
    root
}

fn library(root: &PathBuf, name: &str, probe: bool) {
    let dir = root.join("libraries").join(name);
    fs::create_dir_all(&dir).unwrap();
    fs::write(dir.join("README.md"), "Status: ok\n\n## Details\n").unwrap();
    if probe {
        fs::write(
            dir.join("example.ores"),
            "pub fnc main(): int { return 0; }\n",
        )
        .unwrap();
        fs::write(dir.join("expected.stdout"), format!("PASS:{name}\n")).unwrap();
    }
}

fn pattern(root: &PathBuf, number: usize, name: &str) {
    let dir = root.join("patterns").join(name);
    fs::create_dir_all(&dir).unwrap();
    fs::write(dir.join("README.md"), "Status: ok\n\n## Details\n").unwrap();
    fs::write(
        dir.join("example.ores"),
        "pub fnc main(): int { return 0; }\n",
    )
    .unwrap();
    fs::write(dir.join("expected.stdout"), format!("PASS:{number}\n")).unwrap();
}

#[test]
fn synthetic_catalog_with_exact_counts_validates() {
    let root = temp_root("ok");
    library(&root, "oreslang-alpha", true);
    library(&root, "oreslang-beta", false);
    pattern(&root, 1, "01-first");
    pattern(&root, 2, "02-second");
    let counts = validate(
        &root,
        Expected {
            libraries: 2,
            patterns: 2,
            library_probes: 1,
        },
    )
    .unwrap();
    assert_eq!(
        (counts.libraries, counts.patterns, counts.library_probes),
        (2, 2, 1)
    );
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn wrong_counts_and_wrong_oracle_bytes_fail_closed() {
    let root = temp_root("bad");
    library(&root, "oreslang-alpha", true);
    pattern(&root, 1, "01-first");
    assert!(validate(
        &root,
        Expected {
            libraries: 2,
            patterns: 1,
            library_probes: 1
        }
    )
    .is_err());
    assert!(validate(
        &root,
        Expected {
            libraries: 1,
            patterns: 1,
            library_probes: 0
        }
    )
    .is_err());
    fs::write(root.join("patterns/01-first/expected.stdout"), "PASS:99\n").unwrap();
    assert!(validate(
        &root,
        Expected {
            libraries: 1,
            patterns: 1,
            library_probes: 1
        }
    )
    .is_err());
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn pattern_numbering_gaps_and_missing_readmes_fail() {
    let root = temp_root("gap");
    library(&root, "oreslang-alpha", false);
    pattern(&root, 2, "02-second");
    assert!(validate(
        &root,
        Expected {
            libraries: 1,
            patterns: 1,
            library_probes: 0
        }
    )
    .is_err());
    fs::remove_file(root.join("patterns/02-second/README.md")).unwrap();
    assert!(validate(
        &root,
        Expected {
            libraries: 1,
            patterns: 1,
            library_probes: 0
        }
    )
    .is_err());
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn missing_root_and_empty_source_fail() {
    assert!(validate(
        Path::new("/definitely/not/a/catalog"),
        Expected {
            libraries: 0,
            patterns: 0,
            library_probes: 0
        }
    )
    .is_err());
    let root = temp_root("empty");
    library(&root, "oreslang-alpha", true);
    pattern(&root, 1, "01-first");
    fs::write(root.join("patterns/01-first/example.ores"), "   \n").unwrap();
    assert!(validate(
        &root,
        Expected {
            libraries: 1,
            patterns: 1,
            library_probes: 1
        }
    )
    .is_err());
    let _ = fs::remove_dir_all(&root);
}
