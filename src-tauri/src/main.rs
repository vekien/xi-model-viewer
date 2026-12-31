// XI Model Viewer — Tauri shell. The frontend (../ui) does all parsing and
// rendering; these commands only provide filesystem access to the FFXI install.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod eyedropper;
mod github;
mod lists;
mod tools;

use serde::Serialize;
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

/// PID of the in-flight `xi_run_stream` child (for cancel).
static XI_STREAM_PID: Mutex<Option<u32>> = Mutex::new(None);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DirEntry {
    name: String,
    is_dir: bool,
}

/// The frontend joins paths Windows-style (`gamePath\ROM\1\58.DAT`); accept those
/// on POSIX boxes, matching what scripts/serve.py does. Backslash is a legal filename
/// character on unix, but no FFXI DAT uses one.
fn norm(path: &str) -> std::path::PathBuf {
    if cfg!(windows) {
        std::path::PathBuf::from(path)
    } else {
        std::path::PathBuf::from(path.replace('\\', "/"))
    }
}

/// An `xi` CLI argument, with `norm`'s rule applied to absolute paths only. The
/// mixer builds recipe and output paths Windows-style and hands them to the CLI
/// as plain arguments, which `norm` never sees; on POSIX the CLI then looks for
/// a file literally named `xi-tools\exports\…`. Other arguments (specs, action
/// ids, ROM-relative DATs the CLI normalises itself) are passed through as-is.
fn norm_arg(arg: &str) -> String {
    if !cfg!(windows) && arg.starts_with('/') && arg.contains('\\') {
        arg.replace('\\', "/")
    } else {
        arg.to_string()
    }
}

#[tauri::command]
fn list_dir(path: String) -> Result<Vec<DirEntry>, String> {
    let path = norm(&path);
    let mut out = Vec::new();
    for entry in std::fs::read_dir(&path).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        out.push(DirEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            is_dir: entry.file_type().map(|t| t.is_dir()).unwrap_or(false),
        });
    }
    Ok(out)
}

#[tauri::command]
fn read_file(path: String) -> Result<tauri::ipc::Response, String> {
    std::fs::read(norm(&path))
        .map(tauri::ipc::Response::new)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn file_exists(path: String) -> bool {
    norm(&path).is_file()
}

#[tauri::command]
fn write_file(path: String, contents: Vec<u8>) -> Result<(), String> {
    let path = norm(&path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, contents).map_err(|e| e.to_string())
}

/// Delete one file (the mixer's recipe organizer). Missing is not an error.
#[tauri::command]
fn delete_file(path: String) -> Result<(), String> {
    let path = norm(&path);
    match std::fs::remove_file(&path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// Persistent user data dir: `%LOCALAPPDATA%\XiModelViewer` (or XDG/HOME fallback).
/// Created on first call. Used for notes.json and similar editable JSON.
fn user_data_dir_path() -> Result<std::path::PathBuf, String> {
    let base = env_path("XI_DATA_DIR")
        .or_else(|| {
            std::env::var("LOCALAPPDATA")
                .or_else(|_| std::env::var("APPDATA"))
                .ok()
                .map(std::path::PathBuf::from)
        })
        .or_else(|| env_path("XDG_DATA_HOME"))
        .or_else(|| env_path("HOME").map(|h| h.join(".local").join("share")))
        .ok_or_else(|| "could not resolve user data directory".to_string())?;
    let dir = base.join("XiModelViewer");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

#[tauri::command]
fn user_data_dir() -> Result<String, String> {
    user_data_dir_path().map(|p| p.to_string_lossy().into_owned())
}

/// Where downloaded asset lists live (`<user data>/lists`), whether or not
/// anything has been downloaded. The frontend reads a list from here when it
/// finds one, and falls back to the copy baked into this build.
#[tauri::command]
fn lists_dir() -> Result<String, String> {
    user_data_dir_path().map(|p| lists::lists_dir(&p).to_string_lossy().into_owned())
}

/// Which lists are in effect and where each comes from. Disk only — opening
/// Settings must not spend a network request.
#[tauri::command]
fn lists_status() -> Result<lists::ListsStatus, String> {
    user_data_dir_path().map(|p| lists::status(&p))
}

/// Fetch xi-tools' list manifest and replace anything whose contents moved.
/// One round trip plus the files that actually differ; never fails the boot.
#[tauri::command]
async fn lists_update() -> Result<lists::ListsSync, String> {
    let dir = user_data_dir_path()?;
    tauri::async_runtime::spawn_blocking(move || lists::sync(&dir))
        .await
        .map_err(|e| format!("list update failed: {e}"))
}

#[tauri::command]
fn pick_folder(initial: Option<String>) -> Option<String> {
    let mut dialog = rfd::FileDialog::new().set_title("Select FFXI game folder");
    if let Some(p) = initial {
        if Path::new(&p).is_dir() {
            dialog = dialog.set_directory(p);
        }
    }
    dialog
        .pick_folder()
        .map(|p| p.to_string_lossy().into_owned())
}

// ---------------------------------------------------------------------------
// Machine-specific paths. Each default below is what shipped hardcoded; set the
// matching env var to point the app elsewhere (non-Windows boxes, alt installs).
//   XI_GAME_DIR   FFXI install directory
//   XI_VGMSTREAM  vgmstream-cli executable (macOS/Linux: the bundle is win32)
//   XI_CLI        xi-tools folder (or xi.exe); Python 3.14 + .venv
//   XI_CACHE_DIR  where the embedded vgmstream is unpacked
// ---------------------------------------------------------------------------
const DEFAULT_GAME_DIR: &str = r"C:\Program Files (x86)\PlayOnline\SquareEnix\FINAL FANTASY XI";

/// Loads `.env` so the overrides work when the app is launched directly (Finder,
/// `cargo run`, a shortcut) and not just through start.sh / build.sh. Real
/// environment variables are never overwritten; the first file found wins.
/// Searched: `$XI_ENV_FILE`, the cwd and its parents, then next to the binary.
fn load_dotenv() {
    if let Some(f) = env_path("XI_ENV_FILE") {
        if dotenvy::from_path(&f).is_ok() {
            return;
        }
        eprintln!("XI_ENV_FILE set but unreadable: {}", f.display());
    }
    if dotenvy::dotenv().is_ok() {
        return;
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let _ = dotenvy::from_path(dir.join(".env"));
        }
    }
}

/// Reads an env var, treating unset and blank as "not configured".
fn env_path(name: &str) -> Option<std::path::PathBuf> {
    let v = std::env::var(name).ok()?;
    let v = v.trim();
    (!v.is_empty()).then(|| std::path::PathBuf::from(v))
}

// vgmstream (ATRAC3 decoder) is embedded in the exe so the app is a single
// self-contained file. On first use it's extracted to a per-user cache dir.
// Bump VGM_VERSION whenever these files change to force a re-extract.
//
// Windows only. find_vgmstream() never reaches extract_vgmstream() on anything
// else — Linux and macOS take a vgmstream-cli from PATH — so on those targets
// this is ten megabytes of unreachable payload. LTO does strip it from the
// release build today, but that is a `lto = true` in Cargo.toml away from
// quietly not being true, and the Linux packages are the ones that would carry
// it. Say it in cfg rather than hope the optimiser keeps noticing.
#[cfg(windows)]
const VGM_VERSION: &str = "1";
#[cfg(windows)]
const VGM_FILES: &[(&str, &[u8])] = &[
    ("vgmstream-cli.exe", include_bytes!("../vgmstream/vgmstream-cli.exe")),
    ("avcodec-vgmstream-59.dll", include_bytes!("../vgmstream/avcodec-vgmstream-59.dll")),
    ("avformat-vgmstream-59.dll", include_bytes!("../vgmstream/avformat-vgmstream-59.dll")),
    ("avutil-vgmstream-57.dll", include_bytes!("../vgmstream/avutil-vgmstream-57.dll")),
    ("swresample-vgmstream-4.dll", include_bytes!("../vgmstream/swresample-vgmstream-4.dll")),
    ("libatrac9.dll", include_bytes!("../vgmstream/libatrac9.dll")),
    ("libcelt-0061.dll", include_bytes!("../vgmstream/libcelt-0061.dll")),
    ("libcelt-0110.dll", include_bytes!("../vgmstream/libcelt-0110.dll")),
    ("libg719_decode.dll", include_bytes!("../vgmstream/libg719_decode.dll")),
    ("libmpg123-0.dll", include_bytes!("../vgmstream/libmpg123-0.dll")),
    ("libspeex-1.dll", include_bytes!("../vgmstream/libspeex-1.dll")),
    ("libvorbis.dll", include_bytes!("../vgmstream/libvorbis.dll")),
];

/// Extracts the embedded vgmstream to %LOCALAPPDATA%\XiModelViewer\vgmstream on
/// first run (or after a version bump) and returns the cli path.
#[cfg(windows)]
fn extract_vgmstream() -> Option<std::path::PathBuf> {
    // XI_CACHE_DIR wins; otherwise the Windows locations, then the XDG/HOME
    // cache on unix, then the system temp dir as a last resort.
    let base = env_path("XI_CACHE_DIR").or_else(|| {
        std::env::var("LOCALAPPDATA")
            .or_else(|_| std::env::var("APPDATA"))
            .or_else(|_| std::env::var("TEMP"))
            .ok()
            .map(std::path::PathBuf::from)
            .or_else(|| env_path("XDG_CACHE_HOME"))
            .or_else(|| env_path("HOME").map(|h| h.join(".cache")))
            .or_else(|| Some(std::env::temp_dir()))
    })?;
    let dir = base.join("XiModelViewer").join("vgmstream");
    let cli = dir.join("vgmstream-cli.exe");
    let marker = dir.join(".version");

    let up_to_date = std::fs::read_to_string(&marker)
        .map(|v| v.trim() == VGM_VERSION)
        .unwrap_or(false);

    if !up_to_date || !cli.is_file() {
        if std::fs::create_dir_all(&dir).is_err() {
            return None;
        }
        for (name, bytes) in VGM_FILES {
            let p = dir.join(name);
            // A version bump rewrites unconditionally. Length alone is only the
            // cheap skip for an unchanged version: a replacement binary of the
            // same size is invisible to it, and the .version marker below is
            // stamped either way, so the stale file would be trusted forever.
            let needs = !up_to_date
                || std::fs::metadata(&p).map(|m| m.len() != bytes.len() as u64).unwrap_or(true);
            if needs && std::fs::write(&p, bytes).is_err() {
                return None;
            }
        }
        let _ = std::fs::write(&marker, VGM_VERSION);
    }
    cli.is_file().then_some(cli)
}

/// Locate vgmstream-cli. Order: XI_VGMSTREAM, a co-located `vgmstream` folder
/// (dev), the embedded copy extracted to the user cache (Windows — the bundled
/// build is win32), then a `vgmstream-cli` on PATH — how macOS/Linux get one.
fn find_vgmstream() -> Option<std::path::PathBuf> {
    if let Some(p) = env_path("XI_VGMSTREAM") {
        if p.is_file() {
            return Some(p);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            for name in ["vgmstream-cli.exe", "vgmstream-cli"] {
                let co = dir.join("vgmstream").join(name);
                if co.is_file() {
                    return Some(co);
                }
            }
        }
    }
    #[cfg(windows)]
    {
        if let Some(p) = extract_vgmstream() {
            return Some(p);
        }
    }
    for name in ["vgmstream-cli", "vgmstream-cli.exe"] {
        if let Ok(p) = which_on_path(name) {
            return Some(p);
        }
    }
    None
}

/// Decodes any .bgw/.spw (including ATRAC3) to WAV bytes via vgmstream-cli.
/// `-i` = single linear pass (no fake loop expansion). Returns the WAV file bytes.
#[tauri::command]
fn decode_vgmstream(path: String) -> Result<tauri::ipc::Response, String> {
    let vgm = find_vgmstream().ok_or("vgmstream-cli not found")?;
    // Unique per *call*, not per process: Tauri runs sync commands on a thread
    // pool and a zone load fires several decodes at once (ambient beds + BGM).
    // One shared path meant two runs clobbering each other's WAV, then racing to
    // delete it — intermittent silence or noise, worse on faster machines.
    static VGM_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let seq = VGM_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let out = std::env::temp_dir().join(format!("xi_vgm_{}_{}.wav", std::process::id(), seq));

    let status = std::process::Command::new(&vgm)
        .arg("-i")
        .arg("-o")
        .arg(&out)
        .arg(norm(&path))
        .output()
        .map_err(|e| format!("failed to run vgmstream: {e}"))?;

    if !status.status.success() || !out.exists() {
        let msg = String::from_utf8_lossy(&status.stderr);
        return Err(format!("vgmstream failed: {}", msg.trim()));
    }

    let bytes = std::fs::read(&out).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&out);
    Ok(tauri::ipc::Response::new(bytes))
}

/// Finds the `xi` CLI (xi-tools). Checks XI_CLI, then PATH, then the
/// `~/.local/bin` install shim.
fn find_xi() -> Option<std::path::PathBuf> {
    if let Some(p) = env_path("XI_CLI") {
        if let Some(f) = xi_in(&p) {
            return Some(f);
        }
    }
    for name in ["xi.exe", "xi.cmd", "xi.bat", "xi"] {
        if let Ok(p) = which_on_path(name) {
            return Some(p);
        }
    }
    let home = env_path("USERPROFILE").or_else(|| env_path("HOME"))?;
    xi_in(&home.join(".local").join("bin"))
}

/// Resolves `p` to a runnable xi: `p` itself if it's a file, else the first
/// xi variant inside it if it's a folder (repo root, `.venv/Scripts`, `.venv/bin`).
///
/// `venv/Scripts/xi.cmd` is what the release's python.zip brings (tools.rs). It comes
/// after `.venv`, so a folder already set up with uv keeps its own environment.
pub(crate) fn xi_in(p: &Path) -> Option<std::path::PathBuf> {
    if p.is_file() {
        return Some(p.to_path_buf());
    }
    if !p.is_dir() {
        return None;
    }
    // A .cmd only runs on Windows: elsewhere finding one would hide that xi is missing.
    #[cfg(windows)]
    const NAMES: &[&str] = &["xi.exe", "xi.cmd", "xi.bat", "xi"];
    #[cfg(not(windows))]
    const NAMES: &[&str] = &["xi"];
    let search = [
        p.to_path_buf(),
        p.join(".venv").join("Scripts"),
        p.join(".venv").join("bin"),
        p.join("venv").join("Scripts"),
        p.join("venv").join("bin"),
    ];
    for dir in &search {
        for n in NAMES {
            let f = dir.join(n);
            if f.is_file() {
                return Some(f);
            }
        }
    }
    None
}

fn which_on_path(name: &str) -> Result<std::path::PathBuf, ()> {
    let paths = std::env::var_os("PATH").ok_or(())?;
    for dir in std::env::split_paths(&paths) {
        let full = dir.join(name);
        if full.is_file() {
            return Ok(full);
        }
    }
    Err(())
}

/// Resolves the xi executable: configured path → managed/override install → PATH.
pub(crate) fn resolve_xi(configured: &Option<String>) -> Option<std::path::PathBuf> {
    if let Some(c) = configured {
        if !c.trim().is_empty() {
            if let Some(f) = xi_in(Path::new(c.trim())) {
                return Some(f);
            }
        }
    }
    let managed = tools::xi_tools_dir();
    if tools::install_complete(&managed) {
        if let Some(f) = xi_in(&managed) {
            return Some(f);
        }
    }
    find_xi()
}

/// True if a runnable xi can be resolved from the given path (or PATH).
#[tauri::command]
fn xi_available(xi_path: Option<String>) -> bool {
    resolve_xi(&xi_path).is_some()
}

/// Report from `xi_setup` — folder validation + optional `uv sync`.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct XiSetupReport {
    ok: bool,
    /// ready | missing_folder | not_xi_tools | missing_uv | error
    status: String,
    message: String,
    detail: String,
    uv: Option<String>,
    python: Option<String>,
    xi_exe: Option<String>,
    did_sync: bool,
}

fn find_uv() -> Option<std::path::PathBuf> {
    for name in ["uv.exe", "uv"] {
        if let Ok(p) = which_on_path(name) {
            return Some(p);
        }
    }
    let home = env_path("USERPROFILE").or_else(|| env_path("HOME"))?;
    for rel in [
        std::path::PathBuf::from(".local").join("bin").join("uv.exe"),
        std::path::PathBuf::from(".local").join("bin").join("uv"),
        std::path::PathBuf::from(".cargo").join("bin").join("uv.exe"),
        std::path::PathBuf::from(".cargo").join("bin").join("uv"),
    ] {
        let p = home.join(&rel);
        if p.is_file() {
            return Some(p);
        }
    }
    None
}

fn looks_like_xi_tools(dir: &Path) -> bool {
    let py = dir.join("pyproject.toml");
    if !py.is_file() {
        return false;
    }
    let Ok(text) = std::fs::read_to_string(&py) else {
        return false;
    };
    // project name = "xi" and/or scripts entry for the CLI
    text.contains("name = \"xi\"")
        || text.contains("name='xi'")
        || text.contains("xi.xi_cli")
        || text.contains("xi = ")
}

fn run_quiet(cmd: &mut std::process::Command) -> Result<std::process::Output, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.output().map_err(|e| e.to_string())
}

fn cmd_text(out: &std::process::Output) -> String {
    let mut s = String::new();
    s.push_str(&String::from_utf8_lossy(&out.stdout));
    if !out.stderr.is_empty() {
        if !s.is_empty() {
            s.push('\n');
        }
        s.push_str(&String::from_utf8_lossy(&out.stderr));
    }
    s.trim().to_string()
}

/// Validate an xi-tools folder; optionally install Python 3.14 + deps via uv.
///
/// An xi that already runs is all it takes: the release's python.zip, or an environment
/// uv made earlier. Only without one is uv needed, for the README's `uv sync`.
#[tauri::command]
fn xi_setup(folder: String, install: bool) -> XiSetupReport {
    let root = norm(folder.trim());
    if folder.trim().is_empty() || !root.is_dir() {
        return XiSetupReport {
            ok: false,
            status: "missing_folder".into(),
            message: "Choose the xi-tools repo folder.".into(),
            detail: String::new(),
            uv: None,
            python: None,
            xi_exe: None,
            did_sync: false,
        };
    }
    if !looks_like_xi_tools(&root) {
        return XiSetupReport {
            ok: false,
            status: "not_xi_tools".into(),
            message: "That folder doesn’t look like xi-tools (missing pyproject.toml / project xi)."
                .into(),
            detail: root.display().to_string(),
            uv: None,
            python: None,
            xi_exe: None,
            did_sync: false,
        };
    }

    let uv = find_uv();
    let uv_path = uv.as_ref().map(|p| p.to_string_lossy().into_owned());

    // Prefer an xi that is already there: an existing venv, or python.zip's.
    if let Some(exe) = xi_in(&root) {
        // Quick smoke: --help
        let mut help = std::process::Command::new(&exe);
        help.arg("--help").current_dir(&root);
        if let Ok(out) = run_quiet(&mut help) {
            if out.status.success() {
                return XiSetupReport {
                    ok: true,
                    status: "ready".into(),
                    message: "xi-tools is ready.".into(),
                    detail: String::new(),
                    uv: uv_path,
                    python: None,
                    xi_exe: Some(exe.to_string_lossy().into_owned()),
                    did_sync: false,
                };
            }
        }
    }

    let (Some(uv), Some(uv_s)) = (uv, uv_path) else {
        // `install` is the self-managed install, which has just tried to fetch python.zip.
        let message = if install && cfg!(windows) {
            "XI Tools downloaded, but the Python it runs on did not. \
             Click Install / Update to try again, or install uv."
        } else {
            "uv is not installed. Install uv, then try again (see xi-tools README)."
        };
        return XiSetupReport {
            ok: false,
            status: "missing_uv".into(),
            message: message.into(),
            detail: "https://docs.astral.sh/uv/getting-started/installation/".into(),
            uv: None,
            python: None,
            xi_exe: None,
            did_sync: false,
        };
    };

    if !install {
        return XiSetupReport {
            ok: false,
            status: "error".into(),
            message: "xi CLI not found in this folder. Run Check / Install to set up the venv."
                .into(),
            detail: String::new(),
            uv: Some(uv_s),
            python: None,
            xi_exe: None,
            did_sync: false,
        };
    }

    let mut log = String::new();

    // Ensure Python 3.14 is available to uv (no-op if already present).
    {
        let mut c = std::process::Command::new(&uv);
        c.args(["python", "install", "3.14"]).current_dir(&root);
        match run_quiet(&mut c) {
            Ok(out) => {
                let t = cmd_text(&out);
                if !t.is_empty() {
                    log.push_str(&t);
                    log.push('\n');
                }
                if !out.status.success() {
                    // Not fatal — sync may still find another 3.14
                    log.push_str("(uv python install 3.14 reported a non-zero exit)\n");
                }
            }
            Err(e) => {
                log.push_str(&format!("uv python install failed: {e}\n"));
            }
        }
    }

    // Install project deps into .venv
    {
        let mut c = std::process::Command::new(&uv);
        c.args(["sync"]).current_dir(&root);
        match run_quiet(&mut c) {
            Ok(out) => {
                let t = cmd_text(&out);
                if !t.is_empty() {
                    log.push_str(&t);
                    log.push('\n');
                }
                if !out.status.success() {
                    return XiSetupReport {
                        ok: false,
                        status: "error".into(),
                        message: "uv sync failed — see detail (Python 3.14 required)."
                            .into(),
                        detail: log,
                        uv: Some(uv_s),
                        python: None,
                        xi_exe: None,
                        did_sync: true,
                    };
                }
            }
            Err(e) => {
                return XiSetupReport {
                    ok: false,
                    status: "error".into(),
                    message: format!("Could not run uv sync: {e}"),
                    detail: log,
                    uv: Some(uv_s),
                    python: None,
                    xi_exe: None,
                    did_sync: false,
                };
            }
        }
    }
    // Only reached after a successful `uv sync` (failures return above).
    let did_sync = true;

    // Confirm CLI + capture Python version
    let mut python = None;
    {
        let mut c = std::process::Command::new(&uv);
        c.args(["run", "python", "--version"]).current_dir(&root);
        if let Ok(out) = run_quiet(&mut c) {
            let t = cmd_text(&out);
            if !t.is_empty() {
                python = Some(t);
            }
        }
    }

    let mut help_ok = false;
    {
        let mut c = std::process::Command::new(&uv);
        c.args(["run", "xi", "--help"]).current_dir(&root);
        match run_quiet(&mut c) {
            Ok(out) => {
                let t = cmd_text(&out);
                if !t.is_empty() {
                    // keep log short — only first line if huge
                    let first = t.lines().next().unwrap_or("").to_string();
                    if !first.is_empty() {
                        log.push_str(&first);
                        log.push('\n');
                    }
                }
                help_ok = out.status.success();
                if !help_ok {
                    log.push_str(&t);
                }
            }
            Err(e) => {
                log.push_str(&format!("uv run xi --help failed: {e}\n"));
            }
        }
    }

    let xi_exe = xi_in(&root).map(|p| p.to_string_lossy().into_owned());

    if help_ok || xi_exe.is_some() {
        let py_note = python
            .as_deref()
            .map(|p| format!(" ({p})"))
            .unwrap_or_default();
        return XiSetupReport {
            ok: true,
            status: "ready".into(),
            message: format!("xi-tools is ready{py_note}."),
            detail: log,
            uv: Some(uv_s),
            python,
            xi_exe,
            did_sync,
        };
    }

    XiSetupReport {
        ok: false,
        status: "error".into(),
        message: "Setup finished but `xi --help` did not succeed. Check Python 3.14 and the log."
            .into(),
        detail: log,
        uv: Some(uv_s),
        python,
        xi_exe,
        did_sync,
    }
}

#[tauri::command]
fn pick_file(
    initial: Option<String>,
    title: Option<String>,
    exts: Option<Vec<String>>,
) -> Option<String> {
    let mut dialog =
        rfd::FileDialog::new().set_title(title.as_deref().unwrap_or("Open a DAT file"));
    // Optional extension filter (e.g. ["exe"] for a Blender browse). An empty
    // list adds nothing, so the dialog shows everything as before.
    if let Some(list) = exts {
        let refs: Vec<&str> = list.iter().map(String::as_str).collect();
        if !refs.is_empty() {
            dialog = dialog.add_filter("Files", &refs);
        }
    }
    if let Some(p) = initial {
        // `initial` may be a file (start beside it) or a folder (start in its
        // parent, as the DAT-open callers have always done).
        if let Some(dir) = Path::new(&p).parent() {
            if dir.is_dir() {
                dialog = dialog.set_directory(dir);
            }
        }
    }
    dialog.pick_file().map(|p| p.to_string_lossy().into_owned())
}

/// Native "save as" dialog: the path the user chose, or None on cancel. Nothing
/// is written here — the caller writes the file through `write_file`.
#[tauri::command]
fn save_file(
    initial: Option<String>,
    title: Option<String>,
    exts: Option<Vec<String>>,
    file_name: Option<String>,
) -> Option<String> {
    let mut dialog = rfd::FileDialog::new().set_title(title.as_deref().unwrap_or("Save file"));
    // The first extension is also what the dialog appends to a name typed
    // without one.
    if let Some(list) = exts {
        let refs: Vec<&str> = list.iter().map(String::as_str).collect();
        if !refs.is_empty() {
            dialog = dialog.add_filter("Files", &refs);
        }
    }
    if let Some(name) = file_name {
        dialog = dialog.set_file_name(name);
    }
    if let Some(p) = initial {
        // `initial` is the folder to start in; one that has gone leaves the
        // dialog wherever the system last had it.
        let dir = Path::new(&p);
        if dir.is_dir() {
            dialog = dialog.set_directory(dir);
        }
    }
    dialog.save_file().map(|p| p.to_string_lossy().into_owned())
}

/// Apply optional env overrides (e.g. FFXI_DIR from Settings → Game path).
fn apply_xi_env(
    cmd: &mut std::process::Command,
    env: &Option<std::collections::HashMap<String, String>>,
) {
    if let Some(map) = env {
        for (k, v) in map {
            let key = k.trim();
            if key.is_empty() {
                continue;
            }
            let val = v.trim();
            if val.is_empty() {
                cmd.env_remove(key);
            } else {
                cmd.env(key, val);
            }
        }
    }
}

/// Runs `xi mesh export DAT [args…]`. Returns the CLI's combined stdout/stderr.
#[tauri::command]
fn xi_mesh_export(
    dat_path: String,
    output_dir: String,
    args: Vec<String>,
    xi_path: Option<String>,
    env: Option<std::collections::HashMap<String, String>>,
) -> Result<String, String> {
    let xi = resolve_xi(&xi_path)
        .ok_or("xi CLI not found — set the xi-tools path in Settings")?;
    let mut cmd = std::process::Command::new(&xi);
    cmd.arg("mesh")
        .arg("export")
        .arg(norm(&dat_path))
        .arg("--output")
        .arg(norm(&output_dir));
    for a in &args {
        cmd.arg(a);
    }
    apply_xi_env(&mut cmd, &env);
    // Prefer running inside the checkout so relative paths / .env resolve.
    if let Some(cfg) = xi_path.as_ref().map(|s| s.trim()).filter(|s| !s.is_empty()) {
        let p = norm(cfg);
        if p.is_dir() {
            cmd.current_dir(&p);
        } else if let Some(parent) = p.parent() {
            if parent.is_dir() {
                cmd.current_dir(parent);
            }
        }
    }
    let out = run_quiet(&mut cmd).map_err(|e| format!("failed to run xi: {e}"))?;
    let text = cmd_text(&out);
    if out.status.success() {
        Ok(text)
    } else {
        Err(format!("xi export failed:\n{text}"))
    }
}

fn prepare_xi_cmd(
    args: &[String],
    xi_path: &Option<String>,
    env: &Option<std::collections::HashMap<String, String>>,
) -> Result<std::process::Command, String> {
    if args.is_empty() {
        return Err("xi_run: no arguments".into());
    }
    let xi = resolve_xi(xi_path)
        .ok_or("xi CLI not found — set the xi-tools folder in Settings")?;
    let mut cmd = std::process::Command::new(&xi);
    for a in args {
        cmd.arg(norm_arg(a));
    }
    apply_xi_env(&mut cmd, env);
    // Unbuffered Python so Click/print lines stream instead of batching.
    cmd.env("PYTHONUNBUFFERED", "1");
    cmd.env("PYTHONIOENCODING", "utf-8");
    // Prefer running inside the checkout so relative paths / .env resolve.
    if let Some(cfg) = xi_path.as_ref().map(|s| s.trim()).filter(|s| !s.is_empty()) {
        let p = norm(cfg);
        if p.is_dir() {
            cmd.current_dir(&p);
        } else if let Some(parent) = p.parent() {
            if parent.is_dir() {
                cmd.current_dir(parent);
            }
        }
    }
    Ok(cmd)
}

/// Run an arbitrary `xi <args…>` (cwd = xi-tools folder when configured as a dir).
/// Blocking — prefer `xi_run_stream` for long jobs (zone export).
#[tauri::command]
fn xi_run(
    args: Vec<String>,
    xi_path: Option<String>,
    env: Option<std::collections::HashMap<String, String>>,
) -> Result<String, String> {
    let mut cmd = prepare_xi_cmd(&args, &xi_path, &env)?;
    let out = run_quiet(&mut cmd).map_err(|e| format!("failed to run xi: {e}"))?;
    let text = cmd_text(&out);
    if out.status.success() {
        Ok(text)
    } else {
        Err(format!("xi failed ({args:?}):\n{text}"))
    }
}

/// Background `xi` with live stdout → `xi-log` and stderr → `xi-err` events, so a
/// caller reading JSON off stdout is not tripped by a uv or Python warning landing
/// between two lines of it. UI stays responsive. Returns process exit code
/// (0 = ok). Only one streamed job at a time.
#[tauri::command]
async fn xi_run_stream(
    app: AppHandle,
    args: Vec<String>,
    xi_path: Option<String>,
    env: Option<std::collections::HashMap<String, String>>,
) -> Result<i32, String> {
    tauri::async_runtime::spawn_blocking(move || xi_run_stream_sync(&app, args, xi_path, env))
        .await
        .map_err(|e| format!("xi stream task failed: {e}"))?
}

fn xi_run_stream_sync(
    app: &AppHandle,
    args: Vec<String>,
    xi_path: Option<String>,
    env: Option<std::collections::HashMap<String, String>>,
) -> Result<i32, String> {
    let mut cmd = prepare_xi_cmd(&args, &xi_path, &env)?;
    cmd.stdout(std::process::Stdio::piped());
    cmd.stderr(std::process::Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    // Check and claim under one lock: two calls arriving together both passed
    // a separate check before either had claimed the slot, and both ran.
    let mut child = {
        let mut slot = XI_STREAM_PID.lock().map_err(|e| e.to_string())?;
        if slot.is_some() {
            return Err("another xi command is already running — Stop it first".into());
        }
        let child = cmd.spawn().map_err(|e| format!("failed to spawn xi: {e}"))?;
        *slot = Some(child.id());
        child
    };

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let app_out = app.clone();
    let app_err = app.clone();
    let t_out = std::thread::spawn(move || {
        if let Some(pipe) = stdout {
            for line in BufReader::new(pipe).lines() {
                match line {
                    Ok(l) => {
                        let _ = app_out.emit("xi-log", l);
                    }
                    Err(_) => break,
                }
            }
        }
    });
    let t_err = std::thread::spawn(move || {
        if let Some(pipe) = stderr {
            for line in BufReader::new(pipe).lines() {
                match line {
                    Ok(l) => {
                        let _ = app_err.emit("xi-err", l);
                    }
                    Err(_) => break,
                }
            }
        }
    });

    let status = child.wait().map_err(|e| {
        let _ = XI_STREAM_PID.lock().map(|mut s| s.take());
        format!("xi wait failed: {e}")
    })?;
    let _ = t_out.join();
    let _ = t_err.join();
    if let Ok(mut slot) = XI_STREAM_PID.lock() {
        slot.take();
    }

    let code = status.code().unwrap_or(if status.success() { 0 } else { 1 });
    let _ = app.emit(
        "xi-log",
        if code == 0 {
            format!("# exit {code}")
        } else {
            format!("# exit {code} (failed)")
        },
    );
    if code == 0 {
        Ok(code)
    } else {
        Err(format!("xi exited with code {code}"))
    }
}

/// Kill the in-flight streamed xi process (if any).
#[tauri::command]
fn xi_run_cancel() -> Result<(), String> {
    let pid = {
        let mut slot = XI_STREAM_PID.lock().map_err(|e| e.to_string())?;
        slot.take()
    };
    let Some(pid) = pid else {
        return Ok(());
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let _ = std::process::Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
    #[cfg(unix)]
    {
        let _ = std::process::Command::new("kill")
            .args(["-TERM", &pid.to_string()])
            .output();
    }
    Ok(())
}

/// Command-line arguments the app was launched with (argv[0] dropped).
///
/// Parsed on the frontend (`ui/js/launch.js`) so one parser covers both the
/// Tauri shell and browser dev mode, where the same options arrive as a query
/// string. Used by the zone-preview launch: `xi-model-viewer --zone ROM/171/34.DAT`.
#[tauri::command]
fn launch_args() -> Vec<String> {
    // args_os + lossy: a path the shell handed us in some other encoding is
    // worth showing mangled, but never worth panicking over.
    std::env::args_os()
        .skip(1)
        .map(|a| a.to_string_lossy().into_owned())
        .collect()
}

#[tauri::command]
fn default_game_path() -> String {
    // XI_GAME_DIR is returned as-is so a mistyped override is visible in the
    // UI rather than silently falling back to the Windows default.
    if let Some(p) = env_path("XI_GAME_DIR") {
        return p.to_string_lossy().into_owned();
    }
    if Path::new(DEFAULT_GAME_DIR).exists() {
        DEFAULT_GAME_DIR.to_string()
    } else {
        String::new()
    }
}

/// The running build's version, e.g. `1.0.8`. Read by the boot update check
/// (`ui/js/update.js`) to compare against the newest GitHub release. The release
/// workflow stamps Cargo.toml and tauri.conf.json from the same input, so this
/// is the version the released exe reports.
#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppReleaseInfo {
    version: String,
    tag: String,
    name: String,
    url: String,
    download_url: String,
    download_name: String,
    download_bytes: u64,
    notes: String,
    published_at: String,
}

/// Newest app release via github.com HTML (no api.github.com, no browser CORS).
#[tauri::command]
fn app_latest_release() -> Result<AppReleaseInfo, String> {
    use github::{APP_REPO as REPO, OWNER};

    let client = github::client(std::time::Duration::from_secs(12), false)?;
    let tag = github::latest_tag(&client, OWNER, REPO)?;

    // The published name is the usual case; the scrape below corrects it when a
    // release names its exe differently.
    let fallback_name = format!("xi-model-viewer-{tag}.exe");
    let (download_url, download_name) = github::find_asset(&client, OWNER, REPO, &tag, ".exe")
        .unwrap_or_else(|| {
            (
                github::asset_url(OWNER, REPO, &tag, &fallback_name),
                fallback_name.clone(),
            )
        });

    Ok(AppReleaseInfo {
        version: github::version_of(&tag),
        tag: tag.clone(),
        name: tag.clone(),
        url: github::tag_url(OWNER, REPO, &tag),
        download_url,
        download_name,
        download_bytes: 0,
        notes: String::new(),
        published_at: String::new(),
    })
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // Empty title arg so `start` treats the URL as the target, not a window title.
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|e| format!("failed to open url: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("failed to open url: {e}"))?;
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("failed to open url: {e}"))?;
        return Ok(());
    }
    #[allow(unreachable_code)]
    Err("opening links is not supported on this platform".into())
}

/// Opens the system file manager with `path` selected.
///
/// Explorer's `/select` parsing is fragile: a single `/select,C:\Program Files\…`
/// arg is split on spaces and dumps you in Documents. Pass `/select,` and the
/// path as *two* argv entries instead. Also strip a `\\?\` prefix from
/// canonicalize — explorer rejects those.
#[tauri::command]
fn reveal_path(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err(format!("not found: {path}"));
    }
    // Prefer a fully resolved path so junctions / relative segments don't confuse Explorer.
    let canon = std::fs::canonicalize(target).unwrap_or_else(|_| target.to_path_buf());
    let mut path_str = canon.to_string_lossy().into_owned();
    if let Some(stripped) = path_str.strip_prefix(r"\\?\") {
        path_str = stripped.to_string();
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg("/select,")
            .arg(&path_str)
            .spawn()
            .map_err(|e| format!("failed to open file manager: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("-R")
            .arg(&path_str)
            .spawn()
            .map_err(|e| format!("failed to open file manager: {e}"))?;
        return Ok(());
    }
    // No portable "select the file" on Linux, so settle for its folder.
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let p = Path::new(&path_str);
        std::process::Command::new("xdg-open")
            .arg(p.parent().unwrap_or(p))
            .spawn()
            .map_err(|e| format!("failed to open file manager: {e}"))?;
        return Ok(());
    }
    #[allow(unreachable_code)]
    Err("reveal not supported on this platform".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    // One test: these all mutate process-wide env, so they must not run in
    // parallel with each other.
    #[test]
    fn env_overrides_win_over_hardcoded_defaults() {
        assert!(env_path("XI_DEFINITELY_UNSET_VAR").is_none());

        std::env::set_var("XI_GAME_DIR", "   ");
        assert!(env_path("XI_GAME_DIR").is_none(), "blank must count as unset");

        std::env::set_var("XI_GAME_DIR", "/tmp/fake-ffxi");
        assert_eq!(default_game_path(), "/tmp/fake-ffxi");

        std::env::remove_var("XI_GAME_DIR");
        let fallback = default_game_path();
        assert!(fallback.is_empty() || fallback == DEFAULT_GAME_DIR);

        // A non-existent override is ignored so the normal search still runs.
        std::env::set_var("XI_VGMSTREAM", "/tmp/definitely-not-here/vgmstream-cli");
        assert_ne!(
            find_vgmstream().as_deref(),
            Some(Path::new("/tmp/definitely-not-here/vgmstream-cli"))
        );
        std::env::remove_var("XI_VGMSTREAM");

        // XI_CLI accepts a folder as well as a file.
        let dir = std::env::temp_dir().join("xi_cli_test");
        std::fs::create_dir_all(&dir).unwrap();
        let shim = dir.join("xi");
        std::fs::write(&shim, b"#!/bin/sh\n").unwrap();
        std::env::set_var("XI_CLI", &dir);
        assert_eq!(find_xi(), Some(shim));
        std::env::remove_var("XI_CLI");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// python.zip's launcher is found on its own, and an environment uv made wins over it.
    #[test]
    fn xi_in_finds_the_bundled_launcher_after_a_uv_venv() {
        let root = std::env::temp_dir().join(format!("xi_in_test_{}", std::process::id()));
        let bundled = root.join("venv").join("Scripts").join("xi.cmd");
        std::fs::create_dir_all(bundled.parent().unwrap()).unwrap();
        std::fs::write(&bundled, b"@echo off\r\n").unwrap();
        assert_eq!(xi_in(&root), cfg!(windows).then(|| bundled.clone()));

        if cfg!(windows) {
            let own = root.join(".venv").join("Scripts").join("xi.exe");
            std::fs::create_dir_all(own.parent().unwrap()).unwrap();
            std::fs::write(&own, b"").unwrap();
            assert_eq!(xi_in(&root), Some(own));
        }
        let _ = std::fs::remove_dir_all(&root);
    }

    /// The file tree sends `<gamePath>\ROM\1`, so listing must work with either
    /// separator on unix. Runs against the real install when XI_GAME_DIR (or
    /// .env) points at one; otherwise a temp dir stands in.
    #[test]
    fn list_dir_accepts_windows_style_separators() {
        load_dotenv();
        let (root, sub) = match env_path("XI_GAME_DIR").filter(|p| p.join("ROM").is_dir()) {
            Some(game) => (game, "ROM"),
            None => {
                let tmp = std::env::temp_dir().join("xi_norm_test");
                std::fs::create_dir_all(tmp.join("ROM")).unwrap();
                (tmp, "ROM")
            }
        };

        let backslashed = format!("{}\\{sub}", root.display());
        let listed = list_dir(backslashed.clone())
            .unwrap_or_else(|e| panic!("failed to list {backslashed}: {e}"));
        let forward = list_dir(root.join(sub).display().to_string()).unwrap();
        assert_eq!(listed.len(), forward.len());
    }

    /// The mixer hands `xi ability compose` a recipe path built as
    /// `<xi-tools>\exports\ability\mixer\…`; on unix the CLI must receive it
    /// with forward slashes, while specs and ids pass through untouched.
    #[test]
    fn xi_args_normalise_windows_style_absolute_paths_only() {
        let recipe = r"/Users/me/xi-tools\exports\ability\mixer\_work\a.recipe.json";
        if cfg!(windows) {
            assert_eq!(norm_arg(recipe), recipe);
        } else {
            assert_eq!(norm_arg(recipe), "/Users/me/xi-tools/exports/ability/mixer/_work/a.recipe.json");
        }
        for untouched in ["ability", "ws:1:HumeMale", "ability.tiger_fury", r"ROM\118\114.DAT", "/already/posix"] {
            assert_eq!(norm_arg(untouched), untouched);
        }
    }

    #[test]
    fn dotenv_fills_gaps_but_never_overwrites_the_environment() {
        let f = std::env::temp_dir().join("xi_dotenv_test.env");
        std::fs::write(
            &f,
            "# comment\n\nXI_TEST_FROM_FILE=/tmp/from-file\nexport XI_TEST_QUOTED=\"/tmp/quoted\"\nXI_TEST_PRESET=/tmp/from-file\n",
        )
        .unwrap();

        std::env::set_var("XI_TEST_PRESET", "/tmp/from-env");
        std::env::set_var("XI_ENV_FILE", &f);
        load_dotenv();

        assert_eq!(env_path("XI_TEST_FROM_FILE").unwrap().to_str(), Some("/tmp/from-file"));
        assert_eq!(env_path("XI_TEST_QUOTED").unwrap().to_str(), Some("/tmp/quoted"));
        assert_eq!(
            env_path("XI_TEST_PRESET").unwrap().to_str(),
            Some("/tmp/from-env"),
            "a real env var must beat the .env file"
        );

        for k in ["XI_ENV_FILE", "XI_TEST_FROM_FILE", "XI_TEST_QUOTED", "XI_TEST_PRESET"] {
            std::env::remove_var(k);
        }
        let _ = std::fs::remove_file(&f);
    }
}

fn main() {
    load_dotenv();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            list_dir,
            read_file,
            file_exists,
            write_file,
            delete_file,
            user_data_dir,
            lists_dir,
            lists_status,
            lists_update,
            default_game_path,
            pick_folder,
            pick_file,
            save_file,
            decode_vgmstream,
            xi_mesh_export,
            xi_run,
            xi_run_stream,
            xi_run_cancel,
            xi_available,
            xi_setup,
            tools::tools_status,
            tools::tools_check_updates,
            tools::tools_install_or_update,
            tools::tools_set_local_path,
            tools::tools_clear_local_path,
            tools::pick_tools_folder,
            eyedropper::screen_pick,
            open_url,
            reveal_path,
            launch_args,
            app_version,
            app_latest_release
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
