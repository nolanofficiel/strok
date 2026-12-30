//! XPen Studio — backend Rust (Tauri).
//!
//! L'interface de dessin reste dans `ui/` (HTML/CSS/JS, canvas + Pointer Events).
//! Le Rust s'occupe de la fenêtre native, de l'installateur et des mises à jour
//! depuis les versions GitHub du dépôt `nolanofficiel/dessin`.

use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

const REPO: &str = "nolanofficiel/dessin";
const INSTALLER_NAME: &str = "XPen-Studio-Setup.exe";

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
#[tauri::command]
fn check_update() -> Result<Option<UpdateInfo>, String> {
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(10))
        .timeout(Duration::from_secs(20))
        .build();

    let body = agent
        .get(&format!(
            "https://api.github.com/repos/{REPO}/releases/latest"
        ))
        .set("User-Agent", "XPen-Studio")
        .set("Accept", "application/vnd.github+json")
        .call()
        .map_err(|e| format!("GitHub injoignable ({e})"))?
        .into_string()
        .map_err(|e| e.to_string())?;

    let json: serde_json::Value = serde_json::from_str(&body).map_err(|e| e.to_string())?;

    let Some(tag) = json.get("tag_name").and_then(|t| t.as_str()) else {
        let msg = json
            .get("message")
            .and_then(|m| m.as_str())
            .unwrap_or("aucune version publiée");
        return Err(format!("Réponse GitHub : {msg}"));
    };

    let latest = semver::Version::parse(tag.trim_start_matches('v'))
        .map_err(|e| format!("Version illisible : {e}"))?;
    let current = semver::Version::parse(env!("CARGO_PKG_VERSION"))
        .map_err(|e| format!("Version locale illisible : {e}"))?;

    if latest <= current {
        return Ok(None);
    }

    let asset = json
        .get("assets")
        .and_then(|a| a.as_array())
        .and_then(|assets| {
            assets.iter().find(|a| {
                a.get("name")
                    .and_then(|n| n.as_str())
                    .map(|n| {
                        let n = n.to_lowercase();
                        n.ends_with(".exe") && n.contains("setup")
                    })
                    .unwrap_or(false)
            })
        })
        .ok_or("L'installateur est absent de la dernière version publiée")?;

    let url = asset
        .get("browser_download_url")
        .and_then(|u| u.as_str())
        .unwrap_or("")
        .to_string();
    if url.is_empty() {
        return Err("Lien de téléchargement introuvable".into());
    }

    Ok(Some(UpdateInfo {
        version: latest.to_string(),
        notes: json
            .get("body")
            .and_then(|b| b.as_str())
            .unwrap_or("")
            .to_string(),
        url,
        size: asset.get("size").and_then(|s| s.as_u64()).unwrap_or(0),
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
        .set("User-Agent", "XPen-Studio")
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
    const INSTALLED_EXE: &str = r"XPen Studio\XPen Studio.exe";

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            app_version,
            check_update,
            install_update
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au lancement de XPen Studio");
}
