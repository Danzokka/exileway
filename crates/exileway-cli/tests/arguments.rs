//! O que a linha de comando promete a quem escolhe o build ou o agente.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::{env, fs};

fn root(name: &str) -> PathBuf {
    let dir = env::temp_dir().join(format!("exileway-arguments-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(dir.join("builds")).unwrap();
    fs::create_dir_all(dir.join("bin")).unwrap();
    let save =
        |name: &str| fs::write(dir.join("builds").join(name), r#"<PathOfBuilding2><Build level="60" className="Monk"/></PathOfBuilding2>"#);
    save("Test.xml").unwrap();
    dir
}

/// Se deu certo, e o que foi escrito nas duas saídas.
fn run(root: &Path, args: &[&str]) -> (bool, String) {
    let home = root.join("home");
    let mut command = Command::new(env!("CARGO_BIN_EXE_exway"));
    command.args(args).env("EXILEWAY_ROOT", root).env("HOME", &home).env("USERPROFILE", &home).env("PATH", root.join("bin"));
    let output = command.env_remove("XDG_DATA_HOME").env_remove("APPDATA").env_remove("LOCALAPPDATA").output().unwrap();
    (output.status.success(), String::from_utf8_lossy(&[output.stdout, output.stderr].concat()).into_owned())
}

#[test]
fn an_unknown_build_is_an_error_and_never_the_one_in_use() {
    let root = root("build");
    for args in [&["upgrades", "Boots"][..], &["lookup", "spark"], &["char"]] {
        let (ok, said) = run(&root, &[&["--build", "Nobody"], args].concat());
        assert!(!ok && said.contains("build not found: Nobody"), "{args:?}: {said}");
    }
    for args in [&["ask", "hi"][..], &["mcp"], &["builds"], &["plans"], &["use", "Test"], &["trade", "--name", "x"]] {
        let (ok, said) = run(&root, &[&["--build", "Test"], args].concat());
        assert!(!ok && said.contains("--build does not work"), "{args:?}: {said}");
    }
    fs::remove_dir_all(root).unwrap();
}

#[cfg(unix)]
#[test]
fn a_question_only_goes_to_the_agent_that_was_asked_for() {
    use std::os::unix::fs::PermissionsExt;
    let root = root("agent");
    let claude = root.join("bin/claude");
    fs::write(&claude, "#!/bin/sh\n[ \"$1\" = --version ] && exit\necho called > \"$HOME/../called\"\n").unwrap();
    fs::set_permissions(&claude, fs::Permissions::from_mode(0o700)).unwrap();
    let (ok, said) = run(&root, &["ask", "--agent", "codex", "hi"]);
    assert!(!ok && said.contains("Codex was not found"), "{said}");
    assert!(!root.join("called").exists());
    // Sem escolha, vale o que está instalado.
    fs::create_dir_all(root.join("home")).unwrap();
    assert!(run(&root, &["ask", "hi"]).0 && root.join("called").exists());
    fs::remove_dir_all(root).unwrap();
}
