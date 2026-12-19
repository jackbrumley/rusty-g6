//! Tauri commands for saving, switching, importing and exporting sound profiles.

use crate::app::commands::device::notify_device_changed;
use crate::app::profiles::{self, ProfilesStore, SoundProfile};
use crate::app::sbc_import::{self, DetectedWindowsPath};
use crate::app::state::AppState;
use serde::Serialize;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::{DialogExt, FilePath};

#[derive(Debug, Clone, Serialize)]
pub struct ImportReport {
    pub store: ProfilesStore,
    pub imported_count: usize,
    pub skipped: Vec<String>,
    pub errors: Vec<String>,
}

fn notify_profiles_updated(app: &AppHandle) {
    if let Err(error) = app.emit("profiles-updated", ()) {
        log::error!("Failed to notify the UI of profile updates: {error}");
    }
    crate::app::tray::sync_output_state(app);
}

fn persist_store(state: &AppState, store: &ProfilesStore) -> Result<(), String> {
    profiles::save(store)?;
    let _ = state;
    Ok(())
}

/// Shared path for applying a profile from either the UI or the system tray.
pub fn apply_profile_by_id(app: &AppHandle, id: &str) -> Result<ProfilesStore, String> {
    let state = app.state::<AppState>();
    let profile = {
        let store = state.profiles.lock().unwrap();
        store
            .find(id)
            .cloned()
            .ok_or_else(|| format!("Profile '{id}' not found"))?
    };

    log::info!("User requested: Apply profile '{}'", profile.name);
    let result = {
        let manager = state.device_manager.lock().unwrap();
        let output = manager.get_settings().output;
        let target = profile.settings_for_output(output);
        manager.apply_profile(target, profile.include_sbx, profile.include_eq)
    };
    notify_device_changed(app);
    result.map_err(|error| {
        log::error!("Apply profile '{}' failed: {error:#}", profile.name);
        format!("{error:#}")
    })?;

    let snapshot = {
        let mut store = state.profiles.lock().unwrap();
        store.active_profile_id = Some(profile.id.clone());
        persist_store(&state, &store)?;
        store.clone()
    };
    notify_profiles_updated(app);
    Ok(snapshot)
}

#[tauri::command(async)]
pub fn list_profiles(app: AppHandle) -> Result<ProfilesStore, String> {
    let state = app.state::<AppState>();
    let snapshot = state.profiles.lock().unwrap().clone();
    Ok(snapshot)
}

#[tauri::command(async)]
pub fn save_current_profile(
    app: AppHandle,
    name: String,
    include_sbx: bool,
    include_eq: bool,
    target_id: Option<String>,
) -> Result<ProfilesStore, String> {
    let state = app.state::<AppState>();
    let current = {
        let manager = state.device_manager.lock().unwrap();
        manager.get_settings()
    };
    let snapshot = {
        let mut store = state.profiles.lock().unwrap();
        store.save_from_device(
            &name,
            &current,
            include_sbx,
            include_eq,
            target_id.as_deref(),
        )?;
        persist_store(&state, &store)?;
        store.clone()
    };
    notify_profiles_updated(&app);
    Ok(snapshot)
}

#[tauri::command(async)]
pub fn apply_profile(app: AppHandle, id: String) -> Result<ProfilesStore, String> {
    apply_profile_by_id(&app, &id)
}

#[tauri::command(async)]
pub fn rename_profile(app: AppHandle, id: String, name: String) -> Result<ProfilesStore, String> {
    let state = app.state::<AppState>();
    let snapshot = {
        let mut store = state.profiles.lock().unwrap();
        store.rename(&id, &name)?;
        persist_store(&state, &store)?;
        store.clone()
    };
    notify_profiles_updated(&app);
    Ok(snapshot)
}

#[tauri::command(async)]
pub fn delete_profile(app: AppHandle, id: String) -> Result<ProfilesStore, String> {
    let state = app.state::<AppState>();
    let snapshot = {
        let mut store = state.profiles.lock().unwrap();
        store.delete(&id)?;
        persist_store(&state, &store)?;
        store.clone()
    };
    notify_profiles_updated(&app);
    Ok(snapshot)
}

#[tauri::command(async)]
pub fn detect_windows_presets() -> Vec<DetectedWindowsPath> {
    sbc_import::detect_windows_sbc_paths()
}

#[tauri::command(async)]
pub fn import_profiles_from_path(app: AppHandle, path: String) -> Result<ImportReport, String> {
    let batch = sbc_import::import_from_path(std::path::Path::new(&path))?;
    commit_import_batch(&app, batch)
}

#[tauri::command(async)]
pub fn import_profiles_dialog(
    app: AppHandle,
    mode: String,
) -> Result<Option<ImportReport>, String> {
    let paths = pick_import_paths(&app, &mode)?;
    let Some(paths) = paths else {
        return Ok(None);
    };

    let mut combined = sbc_import::ImportBatch::default();
    for path in paths {
        match sbc_import::import_from_path(&path) {
            Ok(batch) => {
                combined.profiles.extend(batch.profiles);
                combined.skipped.extend(batch.skipped);
                combined.errors.extend(batch.errors);
            }
            Err(error) => combined.errors.push(error),
        }
    }
    Ok(Some(commit_import_batch(&app, combined)?))
}

fn pick_import_paths(app: &AppHandle, mode: &str) -> Result<Option<Vec<PathBuf>>, String> {
    if mode == "folder" {
        let picked = app
            .dialog()
            .file()
            .set_title("Select Windows Sound Blaster Command Folder")
            .blocking_pick_folder();
        return Ok(picked.map(|p| vec![file_path_to_pathbuf(p)]));
    }

    let picked = app
        .dialog()
        .file()
        .set_title("Import Profile or EQ Preset JSON")
        .add_filter("JSON presets", &["json"])
        .blocking_pick_files();
    Ok(picked.map(|list| list.into_iter().map(file_path_to_pathbuf).collect()))
}

fn file_path_to_pathbuf(fp: FilePath) -> PathBuf {
    fp.into_path().unwrap_or_default()
}

fn commit_import_batch(
    app: &AppHandle,
    batch: sbc_import::ImportBatch,
) -> Result<ImportReport, String> {
    let state = app.state::<AppState>();
    let (store, imported_count) = {
        let mut store = state.profiles.lock().unwrap();
        let merged = store.merge_imported(batch.profiles);
        let count = merged.len();
        if count > 0 {
            persist_store(&state, &store)?;
        }
        (store.clone(), count)
    };
    if imported_count > 0 {
        notify_profiles_updated(app);
    }
    Ok(ImportReport {
        store,
        imported_count,
        skipped: batch.skipped,
        errors: batch.errors,
    })
}

#[tauri::command(async)]
pub fn export_profile_dialog(app: AppHandle, id: Option<String>) -> Result<Option<String>, String> {
    let state = app.state::<AppState>();
    let (suggested_name, json) = {
        let store = state.profiles.lock().unwrap();
        if let Some(ref target_id) = id {
            let profile: &SoundProfile = store
                .find(target_id)
                .ok_or_else(|| format!("Profile '{target_id}' not found"))?;
            let text = serde_json::to_string_pretty(profile)
                .map_err(|error| format!("Failed serializing profile: {error}"))?;
            (format!("{}.json", profile.id), text)
        } else {
            let text = serde_json::to_string_pretty(&*store)
                .map_err(|error| format!("Failed serializing profiles: {error}"))?;
            ("rusty-g6-profiles.json".to_string(), text)
        }
    };

    let Some(target) = app
        .dialog()
        .file()
        .set_title("Export Profile JSON")
        .set_file_name(&suggested_name)
        .add_filter("JSON", &["json"])
        .blocking_save_file()
    else {
        return Ok(None);
    };

    let path = file_path_to_pathbuf(target);
    std::fs::write(&path, json)
        .map_err(|error| format!("Failed writing '{}': {error}", path.display()))?;
    Ok(Some(path.to_string_lossy().to_string()))
}
