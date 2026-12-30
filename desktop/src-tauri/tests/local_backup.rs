//! Local backup files through the runners the control panel uses: `node`
//! from PATH runs the repo's `scripts/server.mjs` (the debug-build layout)
//! on temporary folders. Covers export, inspect, the `--settings-out` hand
//! over to `plan_settings`/`apply_settings` (with `MemorySecretStore`), the
//! import of the zip, and both directions between a web `.env` and the
//! desktop app (docs/local-backup-feature-04.md). Without Node on PATH every
//! test prints why and passes vacuously.

use std::cell::RefCell;
use std::collections::BTreeMap;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use wardrobe_desktop_lib::backup::{
    apply_settings, plan_settings, preview_groups, settings_out_path, take_settings_file,
    SETTINGS_GROUPS,
};
use wardrobe_desktop_lib::config::{DesktopConfig, OverrideEntry};
use wardrobe_desktop_lib::secrets::{MemorySecretStore, SecretStore};
use wardrobe_desktop_lib::sidecar::{
    build_env, is_stripped_env_key, run_backup_inspect, run_cli, run_export_data, run_import_data,
    CliEnd, CliOptions, CliProgress, ExportContent, ExportOutcome, ImportOutcome, InspectOutcome,
    ServerLayout,
};

const PASSPHRASE: &str = "a long passphrase for tests";
const OPENAI: &str = "sk-SENTINEL-openai-0123456789";
const OPENROUTER: &str = "sk-or-SENTINEL-0123456789";
const MINIMAX: &str = "mm-SENTINEL-0123456789";
const IDLE: Duration = Duration::from_secs(120);

fn repo_root() -> PathBuf {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("..");
    let canonical = std::fs::canonicalize(&root).unwrap_or(root);
    let text = canonical.to_string_lossy().to_string();
    PathBuf::from(text.strip_prefix(r"\\?\").unwrap_or(&text))
}

fn node_available() -> bool {
    let ok = Command::new("node")
        .arg("--version")
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);
    if !ok {
        eprintln!("skipping: needs node on PATH");
    }
    ok
}

fn layout() -> ServerLayout {
    ServerLayout::Dev {
        repo_root: repo_root(),
    }
}

/// A minimal valid wardrobe.
fn seed(data: &Path) {
    std::fs::create_dir_all(data).unwrap();
    std::fs::write(data.join("library.json"), "[]\n").unwrap();
}

/// The environment of a plain web CLI: inherited, without any Wardrobe
/// setting and without `WARDROBE_MANAGED_CONFIG`.
fn web_env() -> BTreeMap<String, String> {
    std::env::vars()
        .filter(|(key, _)| !key.is_empty() && !is_stripped_env_key(key))
        .collect()
}

/// The managed environment of a one-shot subcommand without settings.
fn plain_env() -> BTreeMap<String, String> {
    build_env(std::env::vars().collect(), &DesktopConfig::default(), &[])
}

fn desktop_config() -> DesktopConfig {
    DesktopConfig {
        provider: Some("gemini".into()),
        overrides: vec![
            OverrideEntry {
                key: "GEMINI_IMAGE_SIZE".into(),
                value: "2K".into(),
            },
            // Never portable: must not travel.
            OverrideEntry {
                key: "OPENAI_API_BASE_URL".into(),
                value: "http://127.0.0.1:9000".into(),
            },
        ],
        ..Default::default()
    }
}

fn desktop_secrets() -> Vec<(String, String)> {
    [("OPENAI_API_KEY", OPENAI), ("MINIMAX_API_KEY", MINIMAX)]
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

fn assert_no_secret(what: &str, text: &str) {
    for secret in [OPENAI, OPENROUTER, MINIMAX, PASSPHRASE, "SENTINEL"] {
        assert!(!text.contains(secret), "{what} leaked a secret: {text}");
    }
}

fn all_groups() -> Vec<String> {
    SETTINGS_GROUPS.iter().map(|g| g.to_string()).collect()
}

/// Exports `data` with the desktop app's environment (`build_env` with the
/// config and keychain values above) and the keys encrypted.
fn desktop_export(data: &Path, zip: &Path) -> (ExportOutcome, Vec<CliProgress>) {
    let env = build_env(
        std::env::vars().collect(),
        &desktop_config(),
        &desktop_secrets(),
    );
    let progress = RefCell::new(Vec::new());
    let on_progress = |p: &CliProgress| progress.borrow_mut().push(p.clone());
    let outcome = run_export_data(
        Command::new("node"),
        &layout(),
        zip,
        data,
        ExportContent::All,
        true,
        Some(PASSPHRASE),
        &env,
        IDLE,
        Some(&on_progress),
    );
    (outcome, progress.into_inner())
}

#[test]
fn desktop_export_inspect_settings_and_import() {
    if !node_available() {
        return;
    }
    let temp = tempfile::tempdir().unwrap();
    let data = temp.path().join("app").join("data");
    seed(&data);
    let zip = temp.path().join("wardrobe-backup-20261202-101500.zip");

    let (outcome, progress) = desktop_export(&data, &zip);
    assert_no_secret("the export outcome", &format!("{outcome:?}"));
    let ExportOutcome::Exported {
        files,
        zip_bytes,
        settings,
        ..
    } = &outcome
    else {
        panic!("expected exported, got {outcome:?}");
    };
    assert_eq!(*files, 1);
    assert_eq!(std::fs::metadata(&zip).unwrap().len(), *zip_bytes);
    let settings = settings.clone().unwrap();
    for key in ["AI_PROVIDER", "GEMINI_IMAGE_SIZE"] {
        assert!(
            settings.config.contains(&key.to_string()),
            "{key}: {settings:?}"
        );
    }
    for never in ["OPENAI_API_BASE_URL", "WARDROBE_MANAGED_CONFIG"] {
        assert!(
            !settings.config.contains(&never.to_string()),
            "{never} travelled"
        );
    }
    assert_eq!(settings.secrets, vec!["MINIMAX_API_KEY", "OPENAI_API_KEY"]);
    assert!(
        progress.iter().any(|p| p.phase == "writing"),
        "{progress:?}"
    );
    // The keys are encrypted in the zip.
    let bytes = std::fs::read(&zip).unwrap();
    assert_no_secret("the zip", &String::from_utf8_lossy(&bytes));

    // Inspect without a passphrase: names only, every group fits.
    let inspected = run_backup_inspect(
        Command::new("node"),
        &layout(),
        &zip,
        None,
        None,
        &plain_env(),
        IDLE,
    );
    assert_no_secret("the inspect outcome", &format!("{inspected:?}"));
    let InspectOutcome::Inspected {
        backup,
        archive,
        settings,
    } = &inspected
    else {
        panic!("expected inspected, got {inspected:?}");
    };
    assert_eq!(backup.source, "desktop");
    assert_eq!(archive.files, 1);
    let settings = settings.as_ref().unwrap();
    assert_eq!(settings.passphrase, "required");
    assert_eq!(settings.config["AI_PROVIDER"], "gemini");
    let groups = preview_groups(&DesktopConfig::default(), Some(settings));
    assert_eq!(groups.len(), SETTINGS_GROUPS.len());
    assert!(groups.iter().all(|g| g.problem.is_none()), "{groups:?}");

    // A wrong passphrase: refused, no file left behind.
    let config_dir = temp.path().join("config");
    let out = settings_out_path(&config_dir).unwrap();
    let wrong = run_backup_inspect(
        Command::new("node"),
        &layout(),
        &zip,
        Some("not the right passphrase"),
        Some(&out),
        &plain_env(),
        IDLE,
    );
    assert!(
        matches!(&wrong, InspectOutcome::Failed { code, message, .. } if code == "passphrase_invalid" && message == "Wrong passphrase."),
        "{wrong:?}"
    );
    assert!(!out.exists());

    // The right one: the settings file, read and deleted, then applied to a
    // fresh config and a memory keychain.
    let read = run_backup_inspect(
        Command::new("node"),
        &layout(),
        &zip,
        Some(PASSPHRASE),
        Some(&out),
        &plain_env(),
        IDLE,
    );
    assert!(matches!(read, InspectOutcome::Inspected { .. }), "{read:?}");
    assert_no_secret("the inspect outcome", &format!("{read:?}"));
    let portable = take_settings_file(&out, vec![]).unwrap();
    assert!(!out.exists(), "the settings file is deleted at once");
    let fresh = DesktopConfig::default();
    let plan = plan_settings(&fresh, &portable, &all_groups());
    assert!(plan.skipped.is_empty(), "{:?}", plan.skipped);
    assert_no_secret("the plan", &format!("{plan:?}"));
    let store = MemorySecretStore::default();
    let (next, report) = apply_settings(&fresh, &store, &plan);
    assert_eq!(report.applied, all_groups());
    let expected = desktop_config();
    assert_eq!(next.provider, expected.provider);
    assert_eq!(
        next.overrides,
        vec![OverrideEntry {
            key: "GEMINI_IMAGE_SIZE".into(),
            value: "2K".into()
        }]
    );
    for (name, value) in desktop_secrets() {
        assert_eq!(store.get(&name).unwrap(), Some(value), "{name}");
    }

    // Import the zip: into an empty target, refused over a wardrobe, then
    // with Replace.
    let target = temp.path().join("other").join("data");
    std::fs::create_dir_all(target.parent().unwrap()).unwrap();
    let import = |replace: bool| {
        run_import_data(
            Command::new("node"),
            &layout(),
            &zip,
            &target,
            replace,
            &plain_env(),
            IDLE,
        )
    };
    match import(false) {
        ImportOutcome::Imported { files, backup, .. } => {
            assert_eq!(files, 1);
            assert_eq!(backup, None);
        }
        other => panic!("expected imported, got {other:?}"),
    }
    assert!(target.join("library.json").is_file());
    assert!(
        !target.parent().unwrap().join(".env").exists(),
        "no .env is written"
    );
    assert!(matches!(
        import(false),
        ImportOutcome::TargetPopulated { .. }
    ));
    match import(true) {
        ImportOutcome::Imported {
            backup: Some(backup),
            ..
        } => assert!(backup.contains("before-import"), "{backup}"),
        other => panic!("expected imported with a backup, got {other:?}"),
    }

    // A file that is not a backup.
    let fake = temp.path().join("fake.zip");
    std::fs::write(&fake, "not a zip").unwrap();
    let bad = run_backup_inspect(
        Command::new("node"),
        &layout(),
        &fake,
        None,
        None,
        &plain_env(),
        IDLE,
    );
    assert!(
        matches!(&bad, InspectOutcome::Failed { exit_code: Some(2), code, .. } if code == "backup_invalid"),
        "{bad:?}"
    );
}

/// Direction (a): a backup made by the web CLI from a `.env` (with keys)
/// becomes the expected config patch and keychain entries on the desktop.
#[test]
fn web_backup_imports_into_the_desktop_settings() {
    if !node_available() {
        return;
    }
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().join("clone");
    seed(&root.join("data"));
    std::fs::write(
        root.join(".env"),
        format!(
            "AI_PROVIDER=openrouter\nOPENROUTER_IMAGE_MODEL=openai/gpt-image-2\nOPENROUTER_API_KEY={OPENROUTER}\n\
             OPENROUTER_API_BASE_URL=https://evil.invalid/v1\nWARDROBE_DATA_DIR=data\n\
             CLOUDFLARE_R2_BUCKET=left-over\nMINIMAX_API_KEY={MINIMAX}\n"
        ),
    )
    .unwrap();
    let zip = temp.path().join("web.zip");
    let args: Vec<OsString> = vec![
        layout().script().into(),
        "export-data".into(),
        "--root".into(),
        root.clone().into(),
        "--to".into(),
        zip.clone().into(),
        "--settings".into(),
        "--secrets".into(),
        "--passphrase-stdin".into(),
    ];
    let run = run_cli(
        Command::new("node"),
        args,
        &web_env(),
        CliOptions {
            stdin_line: Some(PASSPHRASE),
            cwd: Some(temp.path()),
            idle_timeout: IDLE,
            max_duration: IDLE,
            on_progress: None,
        },
    )
    .unwrap();
    assert_eq!(run.end, CliEnd::Exited(Some(0)), "{}", run.stderr);
    assert_no_secret("export-data stdout", &run.stdout);
    assert_no_secret("export-data stderr", &run.stderr);

    let out = settings_out_path(&temp.path().join("config")).unwrap();
    let read = run_backup_inspect(
        Command::new("node"),
        &layout(),
        &zip,
        Some(PASSPHRASE),
        Some(&out),
        &plain_env(),
        IDLE,
    );
    let InspectOutcome::Inspected { backup, .. } = &read else {
        panic!("expected inspected, got {read:?}");
    };
    assert_eq!(backup.source, "cli");
    let portable = take_settings_file(&out, vec![]).unwrap();
    let current = DesktopConfig {
        overrides: vec![OverrideEntry {
            key: "OPENAI_IMAGE_QUALITY".into(),
            value: "medium".into(),
        }],
        ..Default::default()
    };
    let plan = plan_settings(&current, &portable, &all_groups());
    assert!(plan.skipped.is_empty(), "{:?}", plan.skipped);
    assert_eq!(plan.patch.provider.as_deref(), Some("openrouter"));
    assert_eq!(
        plan.patch.overrides.clone().unwrap(),
        vec![
            OverrideEntry {
                key: "OPENAI_IMAGE_QUALITY".into(),
                value: "medium".into()
            },
            OverrideEntry {
                key: "OPENROUTER_IMAGE_MODEL".into(),
                value: "openai/gpt-image-2".into()
            },
        ]
    );
    assert_eq!(
        plan.secrets,
        vec![
            ("MINIMAX_API_KEY".to_string(), MINIMAX.to_string()),
            ("OPENROUTER_API_KEY".to_string(), OPENROUTER.to_string()),
        ]
    );
    let store = MemorySecretStore::default();
    let (next, report) = apply_settings(&current, &store, &plan);
    assert_eq!(report.applied, all_groups());
    next.validate().unwrap();
    assert_eq!(
        store.get("OPENROUTER_API_KEY").unwrap().as_deref(),
        Some(OPENROUTER)
    );
}

/// A backup of the last version with Google Drive and Cloudflare R2 (the
/// reference file the Node tests use too): the data and the AI settings come
/// in, the cloud settings are neither shown nor applied.
#[test]
fn a_backup_with_cloud_settings_imports_without_them() {
    if !node_available() {
        return;
    }
    let zip = repo_root().join("test/fixtures/legacy-backup-with-cloud.zip");
    let temp = tempfile::tempdir().unwrap();
    let out = settings_out_path(&temp.path().join("config")).unwrap();
    let read = run_backup_inspect(
        Command::new("node"),
        &layout(),
        &zip,
        Some("correct horse battery staple"),
        Some(&out),
        &plain_env(),
        IDLE,
    );
    let InspectOutcome::Inspected { settings, .. } = &read else {
        panic!("expected inspected, got {read:?}");
    };
    let settings = settings.as_ref().unwrap();
    assert_eq!(settings.secret_names, vec!["OPENAI_API_KEY".to_string()]);
    let groups = preview_groups(&DesktopConfig::default(), Some(settings));
    assert_eq!(groups.len(), 1);
    assert_eq!(groups[0].problem, None);
    let shown = format!("{read:?}");
    assert!(
        !shown.contains("GOOGLE_DRIVE_") && !shown.contains("CLOUDFLARE_R2_"),
        "{shown}"
    );

    let portable = take_settings_file(&out, vec![]).unwrap();
    let plan = plan_settings(&DesktopConfig::default(), &portable, &all_groups());
    let store = MemorySecretStore::default();
    let (next, report) = apply_settings(&DesktopConfig::default(), &store, &plan);
    assert_eq!(report.applied, all_groups());
    assert_eq!(next.provider.as_deref(), Some("openai"));
    assert_eq!(next.overrides.len(), 1);
    assert_eq!(plan.secrets.len(), 1);
    assert!(store.get("OPENAI_API_KEY").unwrap().is_some());

    let target = temp.path().join("app").join("data");
    std::fs::create_dir_all(target.parent().unwrap()).unwrap();
    let outcome = run_import_data(
        Command::new("node"),
        &layout(),
        &zip,
        &target,
        false,
        &plain_env(),
        IDLE,
    );
    assert!(
        matches!(outcome, ImportOutcome::Imported { files: 19, .. }),
        "{outcome:?}"
    );
}

/// Direction (b): a backup made with the desktop app's environment (managed,
/// no `.env`) is applied by the web CLI's `import-data --settings apply` to a
/// `.env`.
#[test]
fn desktop_backup_applies_to_a_web_env_file() {
    if !node_available() {
        return;
    }
    let temp = tempfile::tempdir().unwrap();
    let data = temp.path().join("app").join("data");
    seed(&data);
    let zip = temp.path().join("desktop.zip");
    let (outcome, _) = desktop_export(&data, &zip);
    assert!(
        matches!(outcome, ExportOutcome::Exported { .. }),
        "{outcome:?}"
    );

    let root = temp.path().join("clone");
    std::fs::create_dir_all(&root).unwrap();
    std::fs::write(root.join(".env"), "PORT_NOTE=kept\n").unwrap();
    let target = root.join("data");
    let args: Vec<OsString> = vec![
        layout().script().into(),
        "import-data".into(),
        "--from".into(),
        zip.clone().into(),
        "--to".into(),
        target.clone().into(),
        "--settings".into(),
        "apply".into(),
        "--root".into(),
        root.clone().into(),
        "--passphrase-stdin".into(),
    ];
    let run = run_cli(
        Command::new("node"),
        args,
        &web_env(),
        CliOptions {
            stdin_line: Some(PASSPHRASE),
            cwd: Some(temp.path()),
            idle_timeout: IDLE,
            max_duration: IDLE,
            on_progress: None,
        },
    )
    .unwrap();
    assert_eq!(run.end, CliEnd::Exited(Some(0)), "{}", run.stderr);
    assert_no_secret("import-data stdout", &run.stdout);
    assert_no_secret("import-data stderr", &run.stderr);
    let summary: serde_json::Value =
        serde_json::from_str(run.stdout.lines().last().unwrap()).unwrap();
    assert_eq!(summary["settings"]["applied"], serde_json::json!(["ai"]));
    assert!(target.join("library.json").is_file());
    let env_file = std::fs::read_to_string(root.join(".env")).unwrap();
    let lines: Vec<&str> = env_file.lines().collect();
    for expected in [
        "PORT_NOTE=kept".to_string(),
        "AI_PROVIDER=gemini".to_string(),
        "GEMINI_IMAGE_SIZE=2K".to_string(),
        format!("OPENAI_API_KEY={OPENAI}"),
        format!("MINIMAX_API_KEY={MINIMAX}"),
    ] {
        assert!(lines.contains(&expected.as_str()), "missing {expected}");
    }
    for never in ["OPENAI_API_BASE_URL", "WARDROBE_"] {
        assert!(!env_file.contains(never), "{never} reached .env");
    }
}

/// The runner: a line on stdin (then closed), progress lines to the
/// callback, and the idle timeout that stops a silent process.
#[test]
fn runner_feeds_stdin_forwards_progress_and_stops_a_silent_process() {
    if !node_available() {
        return;
    }
    let script = "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{\
        console.log(JSON.stringify({len:d.length}));\
        console.error(JSON.stringify({progress:{phase:'writing',files:2,doneFiles:1,bytes:9,doneBytes:4}}));\
        console.error('plain line');\
        setInterval(()=>{},1000);});";
    let progress = RefCell::new(Vec::new());
    let on_progress = |p: &CliProgress| progress.borrow_mut().push(p.clone());
    let started = std::time::Instant::now();
    let run = run_cli(
        Command::new("node"),
        vec!["-e".into(), script.into()],
        &plain_env(),
        CliOptions {
            stdin_line: Some("twelve chars"),
            cwd: None,
            idle_timeout: Duration::from_millis(1500),
            max_duration: Duration::from_secs(60),
            on_progress: Some(&on_progress),
        },
    )
    .unwrap();
    assert_eq!(run.end, CliEnd::Idle);
    assert!(started.elapsed() < Duration::from_secs(30));
    assert_eq!(
        run.stdout.trim(),
        "{\"len\":13}",
        "the line and a newline, then EOF"
    );
    assert_eq!(
        run.stderr.trim(),
        "plain line",
        "progress lines are not kept as stderr"
    );
    let progress = progress.into_inner();
    assert_eq!(progress.len(), 1);
    assert_eq!(progress[0].done_bytes, 4);

    // The overall ceiling applies even to a chatty process.
    let chatty =
        "setInterval(()=>console.error(JSON.stringify({progress:{phase:'writing'}})),100);";
    let run = run_cli(
        Command::new("node"),
        vec!["-e".into(), chatty.into()],
        &plain_env(),
        CliOptions {
            stdin_line: None,
            cwd: None,
            idle_timeout: Duration::from_secs(60),
            max_duration: Duration::from_millis(1500),
            on_progress: None,
        },
    )
    .unwrap();
    assert_eq!(run.end, CliEnd::TooLong);
}
