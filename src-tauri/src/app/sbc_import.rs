//! Importer for Windows Sound Blaster Command G6 presets (`Profiles/*.json`,
//! `Presets/EQ/*.json`) and Rusty G6 profile exports.

use crate::app::profiles::{
    now_unix_secs, slugify_id, ProfileAudioSettings, ProfileSource, ProfilesStore, SoundProfile,
};
use crate::g6_spec::{
    validate_eq_gain, EffectSettings, EqualizerSettings, SbxEffects, EQ_BAND_LIMIT_DB,
    EQ_PREAMP_LIMIT_DB,
};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq)]
pub enum ParsedImport {
    Profiles(Vec<SoundProfile>),
    Skipped(String),
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct ImportBatch {
    pub profiles: Vec<SoundProfile>,
    pub skipped: Vec<String>,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct DetectedWindowsPath {
    pub label: String,
    pub path: String,
    pub json_count: usize,
}

/// Auto-detect and parse one JSON file's content.
pub fn parse_profile_json(text: &str, fallback_name: &str) -> Result<ParsedImport, String> {
    let cleaned = text.strip_prefix('\u{feff}').unwrap_or(text);
    let value: Value = serde_json::from_str(cleaned)
        .map_err(|error| format!("Invalid JSON for '{fallback_name}': {error}"))?;

    if is_sbc_profile(&value) {
        return parse_sbc_profile(&value, fallback_name);
    }
    if is_sbc_eq(&value) {
        return parse_sbc_eq(&value, fallback_name);
    }
    if let Some(profiles) = try_parse_rusty_profiles(&value) {
        return Ok(ParsedImport::Profiles(profiles));
    }

    Err(format!(
        "Unrecognized profile JSON format in '{fallback_name}'"
    ))
}

fn is_sbc_profile(value: &Value) -> bool {
    let Some(settings) = value.get("Settings").and_then(Value::as_array) else {
        return false;
    };
    if value.get("Type").and_then(Value::as_i64) == Some(4) {
        return true;
    }
    settings.iter().any(|entry| {
        entry.get("Type").and_then(Value::as_i64).is_some() && entry.get("SBXMaster").is_some()
    })
}

fn is_sbc_eq(value: &Value) -> bool {
    let Some(settings) = value.get("Settings").and_then(Value::as_array) else {
        return false;
    };
    settings.iter().any(|entry| {
        entry.get("Bands").and_then(Value::as_array).is_some() && entry.get("PreAmp").is_some()
    })
}

fn parse_sbc_profile(value: &Value, fallback_name: &str) -> Result<ParsedImport, String> {
    // SBC's BaseProfile template has Type == 4 and is not a user-selectable preset.
    if value.get("Type").and_then(Value::as_i64) == Some(4) {
        return Ok(ParsedImport::Skipped("BaseProfile template".to_string()));
    }
    let settings_arr = value
        .get("Settings")
        .and_then(Value::as_array)
        .ok_or_else(|| "Missing Settings array in SBC profile".to_string())?;

    let mut speaker: Option<ProfileAudioSettings> = None;
    let mut headphone: Option<ProfileAudioSettings> = None;
    for entry in settings_arr {
        let Some(entry_type) = entry.get("Type").and_then(Value::as_i64) else {
            continue;
        };
        let parsed = parse_sbc_sbx_entry(entry);
        match entry_type {
            0 => speaker = Some(parsed),
            1 => headphone = Some(parsed),
            _ => {}
        }
    }

    let default_settings = headphone
        .or_else(|| speaker.clone())
        .ok_or_else(|| "No Speaker or Headphone settings found in SBC profile".to_string())?;

    let name = pick_sbc_display_name(value, fallback_name);
    let raw_id = value
        .get("Id")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(fallback_name);
    let id = format!("sbc-sbx-{}", non_empty_slug(raw_id, &name));

    Ok(ParsedImport::Profiles(vec![SoundProfile {
        id,
        name,
        source: ProfileSource::SbcProfile,
        include_sbx: true,
        include_eq: false,
        settings: default_settings,
        speaker_settings: speaker,
        updated_at: now_unix_secs(),
    }]))
}

fn parse_sbc_sbx_entry(entry: &Value) -> ProfileAudioSettings {
    let sbx_enabled = entry
        .pointer("/SBXMaster/Enable")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let scout_mode_enabled = entry
        .pointer("/Scout/Enable")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let effects = SbxEffects {
        surround: parse_sbc_effect(entry.get("Surround")),
        crystalizer: parse_sbc_effect(entry.get("Crystalizer")),
        bass: parse_sbc_effect(entry.get("Bass")),
        smart_volume: parse_sbc_effect(entry.get("SVM")),
        dialog_plus: parse_sbc_effect(entry.get("DialogPlus")),
    };
    ProfileAudioSettings {
        sbx_enabled,
        scout_mode_enabled,
        effects,
        equalizer: None,
        decoder_mode: None,
        digital_filter: None,
        direct_mode: None,
    }
}

fn parse_sbc_effect(node: Option<&Value>) -> EffectSettings {
    let enabled = node
        .and_then(|v| v.get("Enable"))
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let raw_level = node
        .and_then(|v| v.get("Level"))
        .and_then(Value::as_f64)
        .unwrap_or(0.5);
    let percent = if (0.0..=1.0).contains(&raw_level) {
        (raw_level * 100.0).round()
    } else {
        raw_level.round()
    }
    .clamp(0.0, 100.0) as u8;
    EffectSettings {
        enabled,
        level: percent,
    }
}

fn parse_sbc_eq(value: &Value, fallback_name: &str) -> Result<ParsedImport, String> {
    let settings_arr = value
        .get("Settings")
        .and_then(Value::as_array)
        .ok_or_else(|| "Missing Settings array in SBC EQ preset".to_string())?;

    let mut speaker: Option<ProfileAudioSettings> = None;
    let mut headphone: Option<ProfileAudioSettings> = None;
    for entry in settings_arr {
        let eq = parse_sbc_eq_entry(entry)?;
        let audio = ProfileAudioSettings {
            equalizer: Some(eq),
            ..Default::default()
        };
        match entry.get("Type").and_then(Value::as_str).unwrap_or("") {
            "Speaker" => speaker = Some(audio),
            "Headphone" => headphone = Some(audio),
            _ => {
                if headphone.is_none() {
                    headphone = Some(audio);
                }
            }
        }
    }

    let default_settings = headphone
        .or_else(|| speaker.clone())
        .ok_or_else(|| "No EQ curves found in SBC EQ preset".to_string())?;

    let base_name = pick_sbc_display_name(value, fallback_name);
    let raw_id = value
        .get("Id")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(fallback_name);
    let id = format!("sbc-eq-{}", non_empty_slug(raw_id, &base_name));

    Ok(ParsedImport::Profiles(vec![SoundProfile {
        id,
        name: base_name,
        source: ProfileSource::SbcEq,
        include_sbx: false,
        include_eq: true,
        settings: default_settings,
        speaker_settings: speaker,
        updated_at: now_unix_secs(),
    }]))
}

fn parse_sbc_eq_entry(entry: &Value) -> Result<EqualizerSettings, String> {
    let raw_preamp = entry.get("PreAmp").and_then(Value::as_f64).unwrap_or(0.0) as f32;
    let preamp_db = validate_eq_gain(
        raw_preamp.clamp(-EQ_PREAMP_LIMIT_DB, EQ_PREAMP_LIMIT_DB),
        EQ_PREAMP_LIMIT_DB,
    )
    .map_err(|error| format!("Invalid EQ preamp: {error}"))?;

    let bands_arr = entry
        .get("Bands")
        .and_then(Value::as_array)
        .ok_or_else(|| "Missing Bands array in SBC EQ preset".to_string())?;
    if bands_arr.len() != 10 {
        return Err(format!(
            "Expected 10 EQ bands in SBC preset, got {}",
            bands_arr.len()
        ));
    }

    let mut parsed_bands: Vec<(i64, f32)> = Vec::with_capacity(10);
    for band in bands_arr {
        let freq = band
            .get("Frequency")
            .and_then(Value::as_i64)
            .ok_or_else(|| "EQ band is missing Frequency".to_string())?;
        let raw_gain = band
            .get("Value")
            .and_then(Value::as_f64)
            .ok_or_else(|| "EQ band is missing Value".to_string())? as f32;
        let clamped = raw_gain.clamp(-EQ_BAND_LIMIT_DB, EQ_BAND_LIMIT_DB);
        let snapped = validate_eq_gain(clamped, EQ_BAND_LIMIT_DB)
            .map_err(|error| format!("Invalid EQ band gain at {freq} Hz: {error}"))?;
        // Normalize -0.0 produced by rounding tiny negative floats.
        parsed_bands.push((freq, if snapped == 0.0 { 0.0 } else { snapped }));
    }
    parsed_bands.sort_by_key(|(freq, _)| *freq);

    let mut band_gains_db = [0.0f32; 10];
    for (idx, (_, gain)) in parsed_bands.into_iter().enumerate() {
        band_gains_db[idx] = gain;
    }

    Ok(EqualizerSettings {
        enabled: true,
        preamp_db: if preamp_db == 0.0 { 0.0 } else { preamp_db },
        band_gains_db,
    })
}

fn try_parse_rusty_profiles(value: &Value) -> Option<Vec<SoundProfile>> {
    if let Ok(store) = serde_json::from_value::<ProfilesStore>(value.clone()) {
        if !store.profiles.is_empty() || value.get("profiles").is_some() {
            return Some(store.profiles);
        }
    }
    if let Ok(list) = serde_json::from_value::<Vec<SoundProfile>>(value.clone()) {
        return Some(list);
    }
    if let Ok(single) = serde_json::from_value::<SoundProfile>(value.clone()) {
        return Some(vec![single]);
    }
    None
}

fn pick_sbc_display_name(value: &Value, fallback_name: &str) -> String {
    if let Some(name) = value.get("Name").and_then(Value::as_str) {
        let trimmed = name.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if let Some(id) = value.get("Id").and_then(Value::as_str) {
        let trimmed = id.trim();
        if !trimmed.is_empty() {
            return prettify_id(trimmed);
        }
    }
    prettify_id(fallback_name)
}

/// Convert PascalCase IDs like `"FootstepEnhancer"` to `"Footstep Enhancer"` while
/// keeping short acronyms like `"FPS"` and `"RPG"` intact.
fn prettify_id(raw: &str) -> String {
    let mut out = String::new();
    let chars: Vec<char> = raw.chars().collect();
    for (idx, &ch) in chars.iter().enumerate() {
        if idx > 0 && ch.is_ascii_uppercase() {
            let prev = chars[idx - 1];
            let next_lower = chars.get(idx + 1).is_some_and(|c| c.is_ascii_lowercase());
            if prev.is_ascii_lowercase()
                || prev.is_ascii_digit()
                || (prev.is_ascii_uppercase() && next_lower)
            {
                out.push(' ');
            }
        }
        out.push(ch);
    }
    out.trim().to_string()
}

fn non_empty_slug(primary: &str, secondary: &str) -> String {
    let first = slugify_id(primary);
    if !first.is_empty() {
        return first;
    }
    let second = slugify_id(secondary);
    if !second.is_empty() {
        return second;
    }
    "preset".to_string()
}

/// Import one JSON file or recursively scan a directory (up to depth 4, skipping Lighting).
pub fn import_from_path(path: &Path) -> Result<ImportBatch, String> {
    if !path.exists() {
        return Err(format!("Path does not exist: {}", path.display()));
    }
    let mut batch = ImportBatch::default();
    if path.is_file() {
        import_file(path, &mut batch);
    } else if path.is_dir() {
        let mut files = Vec::new();
        collect_json_files(path, 0, &mut files);
        files.sort();
        for file in files {
            import_file(&file, &mut batch);
        }
    }
    Ok(batch)
}

fn import_file(path: &Path, batch: &mut ImportBatch) {
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("preset");
    let text = match fs::read_to_string(path) {
        Ok(content) => content,
        Err(error) => {
            batch
                .errors
                .push(format!("Failed reading '{}': {error}", path.display()));
            return;
        }
    };
    match parse_profile_json(&text, stem) {
        Ok(ParsedImport::Profiles(profiles)) => batch.profiles.extend(profiles),
        Ok(ParsedImport::Skipped(reason)) => {
            batch.skipped.push(format!("{stem}: {reason}"));
        }
        Err(error) => batch.errors.push(error),
    }
}

fn collect_json_files(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > 4 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let file_name = entry.file_name();
        let name = file_name.to_string_lossy();
        if path.is_dir() {
            if name.eq_ignore_ascii_case("Lighting") {
                continue;
            }
            collect_json_files(&path, depth + 1, out);
        } else if path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case("json"))
        {
            if name.eq_ignore_ascii_case("PresetConfig.json")
                || name.eq_ignore_ascii_case("sbcommand_driver.json")
            {
                continue;
            }
            out.push(path);
        }
    }
}

/// Scan mounted Linux media roots for Windows Sound Blaster Command G6 folders.
pub fn detect_windows_sbc_paths() -> Vec<DetectedWindowsPath> {
    let mut found = Vec::new();
    let mut seen = HashSet::new();
    let roots = ["/run/media", "/mnt", "/media"];
    for root in roots {
        let root_path = Path::new(root);
        if !root_path.is_dir() {
            continue;
        }
        scan_for_windows_root(root_path, 0, &mut seen, &mut found);
    }
    found
}

fn scan_for_windows_root(
    dir: &Path,
    depth: usize,
    seen: &mut HashSet<PathBuf>,
    found: &mut Vec<DetectedWindowsPath>,
) {
    if depth > 3 {
        return;
    }
    let factory = dir.join("ProgramData/Creative/SBCommand/Product/G6");
    if factory.is_dir() && seen.insert(factory.clone()) {
        let count = count_importable_jsons(&factory);
        if count > 0 {
            found.push(DetectedWindowsPath {
                label: "Windows Factory Presets (ProgramData)".to_string(),
                path: factory.to_string_lossy().to_string(),
                json_count: count,
            });
        }
    }

    let users_dir = dir.join("Users");
    if users_dir.is_dir() {
        if let Ok(users) = fs::read_dir(&users_dir) {
            for user in users.flatten() {
                let creative_dir = user.path().join("AppData/Local/Creative");
                if let Ok(guids) = fs::read_dir(&creative_dir) {
                    for guid in guids.flatten() {
                        let g6_dir = guid.path().join("Product/G6");
                        if g6_dir.is_dir() && seen.insert(g6_dir.clone()) {
                            let count = count_importable_jsons(&g6_dir);
                            if count > 0 {
                                let user_name = user.file_name().to_string_lossy().to_string();
                                found.push(DetectedWindowsPath {
                                    label: format!("Windows User Presets ({user_name})"),
                                    path: g6_dir.to_string_lossy().to_string(),
                                    json_count: count,
                                });
                            }
                        }
                    }
                }
            }
        }
        return;
    }

    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            scan_for_windows_root(&path, depth + 1, seen, found);
        }
    }
}

fn count_importable_jsons(dir: &Path) -> usize {
    let mut files = Vec::new();
    collect_json_files(dir, 0, &mut files);
    files.len()
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE_SBC_PROFILE_CUSTOM: &str = "\u{feff}{\"Version\":\"1.0.0.0\",\"Type\":1,\"Id\":\"11111111-2222-3333-4444-555555555555\",\"Name\":\"Custom FPS\",\"Product\":\"G6\",\"Settings\":[{\"Type\":0,\"Surround\":{\"Enable\":true,\"Level\":1.0,\"Mode\":0},\"Crystalizer\":{\"Enable\":true,\"Level\":0.8},\"Bass\":{\"Enable\":false,\"Level\":0.5,\"XOver\":80.0},\"SVM\":{\"Enable\":false,\"Level\":0.2,\"Mode\":0},\"DialogPlus\":{\"Enable\":false,\"Level\":0.5,\"Mode\":0},\"Scout\":{\"Enable\":false},\"SBXMaster\":{\"Enable\":true}},{\"Type\":1,\"Surround\":{\"Enable\":true,\"Level\":0.67,\"Mode\":0},\"Crystalizer\":{\"Enable\":true,\"Level\":0.5},\"Bass\":{\"Enable\":false,\"Level\":0.5},\"SVM\":{\"Enable\":true,\"Level\":0.2},\"DialogPlus\":{\"Enable\":false,\"Level\":0.5},\"Scout\":{\"Enable\":false},\"SBXMaster\":{\"Enable\":true}}]}";

    const SAMPLE_SBC_BASE: &str = r#"{"Type":4,"Id":"BaseProfile","Name":"","Settings":[{"Type":0,"SBXMaster":{"Enable":true}}]}"#;

    const SAMPLE_SBC_EQ_UNSORTED: &str = r#"{"Version":"1.0.0.0","Product":"G6","Id":"eq-custom-1","Name":"Custom FPS","Type":1,"Settings":[{"Type":"Speaker","PreAmp":8.2,"Bands":[{"Frequency":16000,"Value":2.0},{"Frequency":31,"Value":2.0},{"Frequency":62,"Value":-4.7},{"Frequency":125,"Value":-6.29999971},{"Frequency":250,"Value":1.78813934E-07},{"Frequency":500,"Value":-1.78813934E-07},{"Frequency":1000,"Value":0.0},{"Frequency":2000,"Value":4.0},{"Frequency":4000,"Value":5.0},{"Frequency":8000,"Value":-15.0}]},{"Type":"Headphone","PreAmp":0.0,"Bands":[{"Frequency":31,"Value":1.0},{"Frequency":62,"Value":1.5},{"Frequency":125,"Value":0.0},{"Frequency":250,"Value":0.0},{"Frequency":500,"Value":0.0},{"Frequency":1000,"Value":0.0},{"Frequency":2000,"Value":2.0},{"Frequency":4000,"Value":3.0},{"Frequency":8000,"Value":0.0},{"Frequency":16000,"Value":-1.0}]}]}"#;

    #[test]
    fn parses_custom_sbc_profile_with_bom_and_variants() {
        let parsed = parse_profile_json(SAMPLE_SBC_PROFILE_CUSTOM, "fallback").unwrap();
        let ParsedImport::Profiles(profiles) = parsed else {
            panic!("expected profiles");
        };
        assert_eq!(profiles.len(), 1);
        let p = &profiles[0];
        assert_eq!(p.name, "Custom FPS");
        assert_eq!(p.source, ProfileSource::SbcProfile);
        assert!(p.include_sbx && !p.include_eq);
        // Headphone (Type 1) is default settings.
        assert_eq!(p.settings.effects.surround.level, 67);
        assert!(p.settings.effects.smart_volume.enabled);
        assert_eq!(p.settings.effects.smart_volume.level, 20);
        // Speaker (Type 0) is stored in speaker_settings.
        let sp = p.speaker_settings.as_ref().unwrap();
        assert_eq!(sp.effects.surround.level, 100);
        assert_eq!(sp.effects.crystalizer.level, 80);
        assert!(!sp.effects.smart_volume.enabled);
    }

    #[test]
    fn skips_sbc_base_profile_template() {
        let parsed = parse_profile_json(SAMPLE_SBC_BASE, "BaseProfile").unwrap();
        assert!(matches!(parsed, ParsedImport::Skipped(_)));
    }

    #[test]
    fn parses_sbc_eq_sorts_bands_clamps_and_snaps() {
        let parsed = parse_profile_json(SAMPLE_SBC_EQ_UNSORTED, "eq").unwrap();
        let ParsedImport::Profiles(profiles) = parsed else {
            panic!("expected profiles");
        };
        let p = &profiles[0];
        assert_eq!(p.source, ProfileSource::SbcEq);
        assert!(!p.include_sbx && p.include_eq);

        let sp_eq = p
            .speaker_settings
            .as_ref()
            .unwrap()
            .equalizer
            .as_ref()
            .unwrap();
        assert_eq!(sp_eq.preamp_db, 6.0);
        assert_eq!(
            sp_eq.band_gains_db,
            [2.0, -4.5, -6.5, 0.0, 0.0, 0.0, 4.0, 5.0, -12.0, 2.0]
        );

        let hp_eq = p.settings.equalizer.as_ref().unwrap();
        assert_eq!(hp_eq.preamp_db, 0.0);
        assert_eq!(hp_eq.band_gains_db[9], -1.0);
    }

    #[test]
    fn parses_rusty_profile_export_round_trip() {
        let mut store = ProfilesStore::default();
        store.profiles.push(SoundProfile {
            id: "demo".to_string(),
            name: "游戏配置".to_string(),
            source: ProfileSource::User,
            include_sbx: true,
            include_eq: false,
            settings: ProfileAudioSettings::default(),
            speaker_settings: None,
            updated_at: 100,
        });
        let text = serde_json::to_string(&store).unwrap();
        let ParsedImport::Profiles(parsed) = parse_profile_json(&text, "export").unwrap() else {
            panic!("expected profiles");
        };
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].name, "游戏配置");
    }

    #[test]
    fn rejects_invalid_json() {
        assert!(parse_profile_json("{bad json", "broken").is_err());
        assert!(parse_profile_json(r#"{"foo": 123}"#, "unknown").is_err());
    }
}
