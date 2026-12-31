//! Strok — backend Rust (Tauri).
//!
//! L'interface de dessin reste dans `ui/` (HTML/CSS/JS, canvas + Pointer Events).
//! La même interface sert aussi de version web sur GitHub Pages.
//! Le Rust s'occupe de la fenêtre native, de l'installateur et des mises à jour
//! depuis les versions GitHub du dépôt `nolanofficiel/strok`.

use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, WindowEvent};

const REPO: &str = "nolanofficiel/strok";
const INSTALLER_NAME: &str = "Strok-Setup.exe";

#[derive(Serialize, Clone)]
pub struct UpdateInfo {
    version: String,
    notes: String,
    url: String,
    size: u64,
    current: String,
}

/// Version de l'application (lue dans Cargo.toml).
#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Interroge la dernière version publiée sur GitHub.
/// Renvoie `None` si l'application est déjà à jour.
///
/// N'utilise pas l'API GitHub (limitée à 60 appels par heure et par adresse IP) :
/// la page `releases/latest` redirige vers le tag de la dernière version
/// (`.../releases/tag/vX.Y.Z`), sans limite.
#[tauri::command]
fn check_update() -> Result<Option<UpdateInfo>, String> {
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(10))
        .timeout(Duration::from_secs(20))
        .build();

    let resp = agent
        .get(&format!("https://github.com/{REPO}/releases/latest"))
        .set("User-Agent", "Strok")
        .call()
        .map_err(|e| format!("GitHub injoignable ({e})"))?;

    // URL finale après redirection : https://github.com/<repo>/releases/tag/vX.Y.Z
    let final_url = resp.get_url().to_string();
    let tag = final_url
        .split("/releases/tag/")
        .nth(1)
        .and_then(|t| t.split(['?', '#']).next())
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .ok_or("aucune version publiée sur GitHub")?;

    let latest = semver::Version::parse(tag.trim_start_matches('v'))
        .map_err(|e| format!("Version illisible : {e}"))?;
    let current = semver::Version::parse(env!("CARGO_PKG_VERSION"))
        .map_err(|e| format!("Version locale illisible : {e}"))?;

    if latest <= current {
        return Ok(None);
    }

    // Nom de l'installateur produit par la publication : Strok_<version>_x64-setup.exe
    let url = format!(
        "https://github.com/{REPO}/releases/download/{tag}/Strok_{latest}_x64-setup.exe"
    );

    Ok(Some(UpdateInfo {
        version: latest.to_string(),
        notes: String::new(),
        url,
        size: 0,
        current: current.to_string(),
    }))
}

/// Télécharge le nouvel installateur en arrière-plan, l'installe en silence,
/// puis relance l'application. La progression est envoyée à l'interface.
#[tauri::command]
fn install_update(app: AppHandle, url: String) -> Result<(), String> {
    std::thread::spawn(move || {
        if let Err(err) = download_and_launch(&app, &url) {
            let _ = app.emit("update-error", err);
        }
    });
    Ok(())
}

fn download_and_launch(app: &AppHandle, url: &str) -> Result<(), String> {
    let resp = ureq::get(url)
        .set("User-Agent", "Strok")
        .call()
        .map_err(|e| format!("Téléchargement impossible ({e})"))?;

    let total: u64 = resp
        .header("Content-Length")
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(0);

    let path: PathBuf = std::env::temp_dir().join(INSTALLER_NAME);
    let mut file = File::create(&path).map_err(|e| format!("Écriture impossible ({e})"))?;

    let mut reader = resp.into_reader();
    let mut buf = [0u8; 65_536];
    let mut done: u64 = 0;
    let mut last_emit: u64 = 0;

    loop {
        let n = reader
            .read(&mut buf)
            .map_err(|e| format!("Téléchargement interrompu ({e})"))?;
        if n == 0 {
            break;
        }
        file.write_all(&buf[..n])
            .map_err(|e| format!("Écriture impossible ({e})"))?;
        done += n as u64;
        if done - last_emit >= 200_000 || (total > 0 && done >= total) {
            last_emit = done;
            let _ = app.emit(
                "update-progress",
                serde_json::json!({ "done": done, "total": total }),
            );
        }
    }
    drop(file);

    let _ = app.emit(
        "update-progress",
        serde_json::json!({ "done": done, "total": if total > 0 { total } else { done } }),
    );
    let _ = app.emit("update-installing", ());

    launch_installer(&path)?;

    // Laisse le script de mise à jour démarrer avant de fermer l'application.
    std::thread::sleep(Duration::from_millis(800));
    app.exit(0);
    Ok(())
}

/// Sur Windows : attend la fermeture de l'application, lance l'installateur
/// NSIS en mode silencieux (`/S`), puis relance le nouvel exécutable.
#[cfg(target_os = "windows")]
fn launch_installer(path: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const INSTALLED_EXE: &str = r"Strok\Strok.exe";

    let installer = path.to_string_lossy().replace('\'', "''");
    let script = format!(
        "Start-Sleep -Milliseconds 1500; \
         Start-Process -FilePath '{installer}' -ArgumentList '/S' -Wait; \
         $exe = Join-Path $env:LOCALAPPDATA '{INSTALLED_EXE}'; \
         if (Test-Path $exe) {{ Start-Process -FilePath $exe }}"
    );

    Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            &script,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Lancement de l'installateur impossible ({e})"))
}

#[cfg(not(target_os = "windows"))]
fn launch_installer(_path: &Path) -> Result<(), String> {
    Err("Mise à jour automatique disponible seulement sur Windows".into())
}

/* ============================================================
   Fichiers de toile .strok (enregistrer / ouvrir)
   ============================================================ */

/// Contenu d'une toile : chemin du fichier et octets encodés en base64.
#[derive(Serialize, Clone)]
pub struct OpenedProject {
    path: String,
    data: String,
}

fn projects_dir() -> PathBuf {
    let home = std::env::var("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    let dir = home.join("Pictures").join("Strok");
    let _ = std::fs::create_dir_all(&dir);
    dir
}

fn encode_project(path: String, bytes: &[u8]) -> OpenedProject {
    OpenedProject {
        path,
        data: STANDARD.encode(bytes),
    }
}

/// Ouvre une boîte de dialogue et lit la toile choisie.
#[tauri::command]
fn pick_open_project() -> Result<Option<OpenedProject>, String> {
    let picked = rfd::FileDialog::new()
        .add_filter("Toile Strok", &["strok", "xpen"])
        .set_directory(projects_dir())
        .set_title("Ouvrir une toile Strok")
        .pick_file();
    match picked {
        Some(p) => {
            let path = p.to_string_lossy().to_string();
            let bytes = std::fs::read(&p).map_err(|e| format!("Lecture impossible ({e})"))?;
            Ok(Some(encode_project(path, &bytes)))
        }
        None => Ok(None),
    }
}

/// Lit une toile à partir de son chemin (toiles récentes).
#[tauri::command]
fn read_project(path: String) -> Result<OpenedProject, String> {
    let bytes = std::fs::read(&path).map_err(|e| format!("Lecture impossible ({e})"))?;
    Ok(encode_project(path, &bytes))
}

/// Enregistre la toile. Sans chemin courant, demande où l'enregistrer.
/// Renvoie le chemin utilisé, ou `None` si l'utilisateur annule.
#[tauri::command]
fn save_project(
    current_path: Option<String>,
    suggested: String,
    data: String,
) -> Result<Option<String>, String> {
    let bytes = STANDARD
        .decode(data.as_bytes())
        .map_err(|e| format!("Données invalides ({e})"))?;

    let path: Option<PathBuf> = match current_path {
        Some(p) if !p.is_empty() => Some(PathBuf::from(p)),
        _ => {
            let name = if suggested.is_empty() {
                "dessin.strok".to_string()
            } else {
                suggested
            };
            rfd::FileDialog::new()
                .add_filter("Toile Strok", &["strok"])
                .set_directory(projects_dir())
                .set_file_name(name)
                .set_title("Enregistrer la toile")
                .save_file()
                .map(|p| {
                    let has_ext = p
                        .extension()
                        .map(|e| {
                            e.eq_ignore_ascii_case("strok") || e.eq_ignore_ascii_case("xpen")
                        })
                        .unwrap_or(false);
                    if has_ext {
                        p
                    } else {
                        p.with_extension("strok")
                    }
                })
        }
    };

    let Some(path) = path else {
        return Ok(None);
    };

    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    // Écriture dans un fichier temporaire puis renommage, pour ne jamais
    // casser une toile existante si l'écriture échoue en cours de route.
    let tmp = path.with_extension("strok.tmp");
    std::fs::write(&tmp, &bytes).map_err(|e| format!("Écriture impossible ({e})"))?;
    std::fs::rename(&tmp, &path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        format!("Enregistrement impossible ({e})")
    })?;

    Ok(Some(path.to_string_lossy().to_string()))
}

/// Remet le zoom de la page à 100 %. L'interface ne doit jamais zoomer :
/// quand on zoome, seule la toile change.
#[tauri::command]
fn reset_zoom(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_zoom(1.0);
    }
    Ok(())
}

/// Ferme l'application (menu Fichier > Quitter).
#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// Réduit la fenêtre (bouton « Réduire » de la barre de titre).
#[tauri::command]
fn win_minimize(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.minimize();
    }
}

/// Agrandit la fenêtre, ou la remet à sa taille normale. Renvoie le nouvel état.
#[tauri::command]
fn win_toggle_maximize(app: AppHandle) -> bool {
    if let Some(win) = app.get_webview_window("main") {
        if win.is_maximized().unwrap_or(false) {
            let _ = win.unmaximize();
            false
        } else {
            let _ = win.maximize();
            true
        }
    } else {
        false
    }
}

/// Indique si la fenêtre est agrandie.
#[tauri::command]
fn win_is_maximized(app: AppHandle) -> bool {
    app.get_webview_window("main")
        .and_then(|w| w.is_maximized().ok())
        .unwrap_or(false)
}

/// Ferme la fenêtre (même chemin que le bouton Windows : demande de fermeture).
#[tauri::command]
fn win_close(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.close();
    }
}

/* ============================================================
   Import : images et PDF (menu Fichier > Importer, glisser-déposer)
   ============================================================ */

const IMPORT_MAX_BYTES: u64 = 80 * 1024 * 1024;

/// Fichier à importer : nom et contenu encodés en base64.
#[derive(Serialize, Clone)]
pub struct ImportedFile {
    name: String,
    data: String,
}

fn read_import_path(path: &Path) -> Result<ImportedFile, String> {
    let meta = std::fs::metadata(path).map_err(|e| format!("lecture impossible ({e})"))?;
    if !meta.is_file() {
        return Err("ce n'est pas un fichier".into());
    }
    if meta.len() > IMPORT_MAX_BYTES {
        return Err(format!(
            "fichier trop volumineux ({} Mo maximum)",
            IMPORT_MAX_BYTES / 1024 / 1024
        ));
    }
    let bytes = std::fs::read(path).map_err(|e| format!("lecture impossible ({e})"))?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "fichier".to_string());
    Ok(ImportedFile {
        name,
        data: STANDARD.encode(bytes),
    })
}

/// Ouvre une boîte de dialogue pour choisir une ou plusieurs images ou PDF.
#[tauri::command]
fn pick_import_files() -> Result<Vec<ImportedFile>, String> {
    let picked = rfd::FileDialog::new()
        .add_filter(
            "Image ou PDF",
            &["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg", "pdf"],
        )
        .set_title("Importer une image ou un PDF")
        .pick_files()
        .unwrap_or_default();
    let mut out = Vec::new();
    for p in picked {
        out.push(read_import_path(&p)?);
    }
    Ok(out)
}

/// Lit les fichiers déposés sur la fenêtre (glisser-déposer).
#[tauri::command]
fn read_import_files(paths: Vec<String>) -> Result<Vec<ImportedFile>, String> {
    let mut out = Vec::new();
    for p in paths {
        let path = PathBuf::from(&p);
        if path.is_dir() {
            continue;
        }
        out.push(read_import_path(&path)?);
    }
    Ok(out)
}

/* ============================================================
   Position et taille de la fenêtre (gardées entre deux lancements)
   ============================================================ */

#[derive(Serialize, Deserialize, Clone)]
struct WindowState {
    x: i32,
    y: i32,
    w: u32,
    h: u32,
    maximized: bool,
}

fn window_state_path() -> PathBuf {
    let base = std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    let dir = base.join("Strok");
    let _ = std::fs::create_dir_all(&dir);
    dir.join("window.json")
}

fn read_window_state() -> Option<WindowState> {
    let txt = std::fs::read_to_string(window_state_path()).ok()?;
    serde_json::from_str(&txt).ok()
}

fn write_window_state(st: &WindowState) {
    if let Ok(txt) = serde_json::to_string(st) {
        let _ = std::fs::write(window_state_path(), txt);
    }
}

/// Enregistre la position et la taille de la fenêtre (écran, taille, état).
fn remember_window(win: &WebviewWindow) {
    let maximized = win.is_maximized().unwrap_or(false);
    let minimized = win.is_minimized().unwrap_or(false);
    let mut st = read_window_state().unwrap_or(WindowState {
        x: 120,
        y: 80,
        w: 1440,
        h: 900,
        maximized: false,
    });
    st.maximized = maximized;
    if !maximized && !minimized {
        if let (Ok(pos), Ok(size)) = (win.outer_position(), win.outer_size()) {
            if size.width >= 400 && size.height >= 300 && pos.x > -20000 && pos.y > -20000 {
                st.x = pos.x;
                st.y = pos.y;
                st.w = size.width;
                st.h = size.height;
            }
        }
    }
    write_window_state(&st);
}

/// Remet la fenêtre sur le même écran, à la même place qu'avant.
fn restore_window(win: &WebviewWindow) {
    if let Some(st) = read_window_state() {
        if st.w >= 400 && st.h >= 300 {
            let _ = win.set_size(PhysicalSize::new(st.w, st.h));
        }
        if st.x > -20000 && st.y > -20000 {
            let _ = win.set_position(PhysicalPosition::new(st.x, st.y));
        }
        if st.maximized {
            let _ = win.maximize();
        }
    }
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("URL refusée".into());
    }
    Command::new("cmd")
        .args(["/C", "start", "", &url])
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/* ============================================================
   Statut Discord (« Rich Presence »)
   ============================================================ */

/// Identifiant de l'application Discord « Strok » (Portail des développeurs).
const DISCORD_CLIENT_ID: &str = "1588270120436764928";

/// Se connecte au premier canal Discord disponible (`discord-ipc-0` à `9`).
#[cfg(windows)]
fn discord_connect() -> Option<File> {
    (0..10).find_map(|i| {
        std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(format!(r"\\.\pipe\discord-ipc-{i}"))
            .ok()
    })
}

/// Envoie un message au format IPC Discord : code u32, taille u32, texte JSON.
#[cfg(windows)]
fn discord_send(pipe: &mut File, opcode: u32, json: &str) -> std::io::Result<()> {
    let mut frame = Vec::with_capacity(8 + json.len());
    frame.extend_from_slice(&opcode.to_le_bytes());
    frame.extend_from_slice(&(json.len() as u32).to_le_bytes());
    frame.extend_from_slice(json.as_bytes());
    pipe.write_all(&frame)?;
    pipe.flush()
}

/// Lit un message IPC Discord.
#[cfg(windows)]
fn discord_read(pipe: &mut File) -> std::io::Result<(u32, String)> {
    let mut header = [0u8; 8];
    pipe.read_exact(&mut header)?;
    let opcode = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    let mut body = vec![0u8; len.min(1 << 20)];
    pipe.read_exact(&mut body)?;
    Ok((opcode, String::from_utf8_lossy(&body).into_owned()))
}

/// Affiche « En train de dessiner » sur le profil Discord tant que Strok est ouvert.
/// Discord doit être lancé ; sinon la connexion est retentée toutes les 15 s.
fn start_discord_presence() {
    #[cfg(windows)]
    std::thread::spawn(|| {
        use std::time::{SystemTime, UNIX_EPOCH};
        let start_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        loop {
            if let Some(mut pipe) = discord_connect() {
                // Poignée de main (opcode 0), puis réponse READY de Discord.
                let handshake = format!(r#"{{"v":1,"client_id":"{DISCORD_CLIENT_ID}"}}"#);
                let ready = discord_send(&mut pipe, 0, &handshake)
                    .and_then(|_| discord_read(&mut pipe))
                    .is_ok();
                if ready {
                    let activity = format!(
                        r#"{{"cmd":"SET_ACTIVITY","args":{{"pid":{},"activity":{{"details":"En train de dessiner","timestamps":{{"start":{start_ms}}},"buttons":[{{"label":"Voir le site Strok","url":"https://nolanofficiel.github.io/strok/"}}],"instance":false}}}},"nonce":"strok"}}"#,
                        std::process::id()
                    );
                    if discord_send(&mut pipe, 1, &activity).is_ok() {
                        // Reste connecté et répond aux pings jusqu'à la fermeture de Discord.
                        while let Ok((op, _)) = discord_read(&mut pipe) {
                            if op == 3 && discord_send(&mut pipe, 4, "{}").is_err() {
                                break;
                            }
                        }
                    }
                }
            }
            std::thread::sleep(Duration::from_secs(15));
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    start_discord_presence();
    tauri::Builder::default()
        .setup(|app| {
            if let Some(win) = app.get_webview_window("main") {
                restore_window(&win);
                let w = win.clone();
                win.on_window_event(move |event| match event {
                    WindowEvent::Moved(_)
                    | WindowEvent::Resized(_)
                    | WindowEvent::CloseRequested { .. } => {
                        remember_window(&w);
                    }
                    _ => {}
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_version,
            check_update,
            install_update,
            pick_open_project,
            read_project,
            save_project,
            reset_zoom,
            quit_app,
            win_minimize,
            win_toggle_maximize,
            win_is_maximized,
            win_close,
            pick_import_files,
            read_import_files,
            open_url
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au lancement de Strok");
}
