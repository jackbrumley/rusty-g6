//! Saved sound profiles: capture, persistence and CRUD helpers.
//! Stored atomically via `app::json_store` at `~/.config/rusty-g6/profiles.json`.

use crate::app::json_store;
use crate::g6_spec::{
    DecoderMode, DigitalFilter, EqualizerSettings, G6Settings, OutputDevice, SbxEffects,
};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

pub const PROFILES_VERSION: u32 = 1;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ProfileSource {
    User,
    SbcProfile,
    SbcEq,
    Imported,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct ProfileAudioSettings {
    pub sbx_enabled: bool,
    pub scout_mode_enabled: bool,
    pub effects: SbxEffects,
    pub equalizer: Option<EqualizerSettings>,
    pub decoder_mode: Option<DecoderMode>,
    pub digital_filter: Option<DigitalFilter>,
    /// Left `None` by default because toggling Direct Mode re-enumerates the G6 on USB.
    pub direct_mode: Option<bool>,
}

impl ProfileAudioSettings {
    pub fn from_device(current: &G6Settings, include_sbx: bool, include_eq: bool) -> Self {
        Self {
            sbx_enabled: include_sbx && current.sbx_enabled,
            scout_mode_enabled: include_sbx && current.scout_mode_enabled,
            effects: if include_sbx {
                current.effects.clone()
            } else {
                SbxEffects::default()
            },
            equalizer: if include_eq {
                Some(current.equalizer.clone())
            } else {
                None
            },
            decoder_mode: if include_sbx {
                current.decoder_mode
            } else {
                None
            },
            digital_filter: if include_sbx {
                current.digital_filter
            } else {
                None
            },
            direct_mode: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SoundProfile {
    pub id: String,
    pub name: String,
    pub source: ProfileSource,
    pub include_sbx: bool,
    pub include_eq: bool,
    /// Default / Headphones settings.
    pub settings: ProfileAudioSettings,
    /// Optional Speakers variant (e.g. from Windows Sound Blaster Command).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub speaker_settings: Option<ProfileAudioSettings>,
    pub updated_at: u64,
}

impl SoundProfile {
    pub fn from_device_settings(
        id: String,
        name: String,
        current: &G6Settings,
        include_sbx: bool,
        include_eq: bool,
    ) -> Self {
        Self {
            id,
            name,
            source: ProfileSource::User,
            include_sbx,
            include_eq,
            settings: ProfileAudioSettings::from_device(current, include_sbx, include_eq),
            speaker_settings: None,
            updated_at: now_unix_secs(),
        }
    }

    pub fn settings_for_output(&self, output: OutputDevice) -> &ProfileAudioSettings {
        if output == OutputDevice::Speakers {
            if let Some(ref speaker) = self.speaker_settings {
                return speaker;
            }
        }
        &self.settings
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct ProfilesStore {
    pub version: u32,
    pub active_profile_id: Option<String>,
    pub profiles: Vec<SoundProfile>,
}

impl Default for ProfilesStore {
    fn default() -> Self {
        Self {
            version: PROFILES_VERSION,
            active_profile_id: None,
            profiles: Vec::new(),
        }
    }
}

impl ProfilesStore {
    pub fn find(&self, id: &str) -> Option<&SoundProfile> {
        self.profiles.iter().find(|profile| profile.id == id)
    }

    pub fn find_mut(&mut self, id: &str) -> Option<&mut SoundProfile> {
        self.profiles.iter_mut().find(|profile| profile.id == id)
    }

    /// Save current device settings as a new profile or overwrite `target_id`.
    pub fn save_from_device(
        &mut self,
        name: &str,
        current: &G6Settings,
        include_sbx: bool,
        include_eq: bool,
        target_id: Option<&str>,
    ) -> Result<SoundProfile, String> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err("Profile name cannot be empty".to_string());
        }
        if !include_sbx && !include_eq {
            return Err("Select at least SBX or EQ to save".to_string());
        }

        if let Some(id) = target_id {
            let existing = self
                .find_mut(id)
                .ok_or_else(|| format!("Profile '{id}' not found"))?;
            let updated_settings =
                ProfileAudioSettings::from_device(current, include_sbx, include_eq);
            if current.output == OutputDevice::Speakers && existing.speaker_settings.is_some() {
                existing.speaker_settings = Some(updated_settings);
            } else {
                existing.settings = updated_settings;
            }
            existing.name = trimmed.to_string();
            existing.include_sbx = include_sbx;
            existing.include_eq = include_eq;
            existing.updated_at = now_unix_secs();
            let saved = existing.clone();
            self.active_profile_id = Some(saved.id.clone());
            return Ok(saved);
        }

        let id = self.next_unique_id(trimmed, ProfileSource::User);
        let profile = SoundProfile::from_device_settings(
            id,
            trimmed.to_string(),
            current,
            include_sbx,
            include_eq,
        );
        self.active_profile_id = Some(profile.id.clone());
        self.profiles.push(profile.clone());
        Ok(profile)
    }

    pub fn rename(&mut self, id: &str, new_name: &str) -> Result<SoundProfile, String> {
        let trimmed = new_name.trim();
        if trimmed.is_empty() {
            return Err("Profile name cannot be empty".to_string());
        }
        let profile = self
            .find_mut(id)
            .ok_or_else(|| format!("Profile '{id}' not found"))?;
        profile.name = trimmed.to_string();
        profile.updated_at = now_unix_secs();
        Ok(profile.clone())
    }

    pub fn delete(&mut self, id: &str) -> Result<(), String> {
        let before = self.profiles.len();
        self.profiles.retain(|profile| profile.id != id);
        if self.profiles.len() == before {
            return Err(format!("Profile '{id}' not found"));
        }
        if self.active_profile_id.as_deref() == Some(id) {
            self.active_profile_id = None;
        }
        Ok(())
    }

    /// Merge imported profiles. Matching `(source, name)` (for SBC imports) or
    /// matching `id` updates in place; otherwise appends with a unique ID.
    pub fn merge_imported(&mut self, incoming: Vec<SoundProfile>) -> Vec<SoundProfile> {
        let mut merged = Vec::with_capacity(incoming.len());
        for mut profile in incoming {
            let existing_idx = self.profiles.iter().position(|existing| {
                existing.id == profile.id
                    || (existing.source == profile.source
                        && existing.source != ProfileSource::User
                        && existing.name.eq_ignore_ascii_case(&profile.name))
            });
            if let Some(index) = existing_idx {
                profile.id = self.profiles[index].id.clone();
                profile.updated_at = now_unix_secs();
                self.profiles[index] = profile.clone();
            } else {
                profile.id = self.next_unique_id(&profile.id, profile.source);
                profile.updated_at = now_unix_secs();
                self.profiles.push(profile.clone());
            }
            merged.push(profile);
        }
        merged
    }

    fn next_unique_id(&self, hint: &str, source: ProfileSource) -> String {
        let used: HashSet<&str> = self.profiles.iter().map(|p| p.id.as_str()).collect();
        let slug = slugify_id(hint);
        let base = if slug.is_empty() {
            match source {
                ProfileSource::User => "profile".to_string(),
                ProfileSource::SbcProfile => "sbc-profile".to_string(),
                ProfileSource::SbcEq => "sbc-eq".to_string(),
                ProfileSource::Imported => "imported".to_string(),
            }
        } else {
            slug
        };
        if !used.contains(base.as_str()) {
            return base;
        }
        let mut counter = 2u32;
        loop {
            let candidate = format!("{base}-{counter}");
            if !used.contains(candidate.as_str()) {
                return candidate;
            }
            counter += 1;
        }
    }
}

pub fn profiles_path() -> Result<PathBuf, String> {
    crate::paths::profiles_file()
}

pub fn load() -> Result<ProfilesStore, String> {
    Ok(json_store::read_json::<ProfilesStore>(&profiles_path()?)?.unwrap_or_default())
}

pub fn save(store: &ProfilesStore) -> Result<(), String> {
    json_store::write_json(&profiles_path()?, store)
}

pub fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0)
}

pub fn slugify_id(text: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for ch in text.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    out.trim_matches('-').to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::g6_spec::EffectSettings;

    fn sample_device_settings(output: OutputDevice) -> G6Settings {
        let mut settings = G6Settings {
            output,
            sbx_enabled: true,
            ..Default::default()
        };
        settings.effects.surround = EffectSettings {
            enabled: true,
            level: 67,
        };
        settings.equalizer = EqualizerSettings {
            enabled: true,
            preamp_db: -1.5,
            band_gains_db: [1.0, 0.5, 0.0, -1.0, 0.0, 1.5, 2.0, 3.0, 1.0, 0.0],
        };
        settings
    }

    #[test]
    fn crud_and_round_trip() {
        let mut store = ProfilesStore::default();
        let device = sample_device_settings(OutputDevice::Headphones);
        let saved = store
            .save_from_device("My Gaming", &device, true, true, None)
            .unwrap();
        assert_eq!(saved.id, "my-gaming");
        assert_eq!(store.active_profile_id.as_deref(), Some("my-gaming"));

        let json = serde_json::to_string_pretty(&store).unwrap();
        let reloaded: ProfilesStore = serde_json::from_str(&json).unwrap();
        assert_eq!(reloaded, store);

        let renamed = store.rename("my-gaming", "FPS Main").unwrap();
        assert_eq!(renamed.name, "FPS Main");

        let mut updated_dev = device.clone();
        updated_dev.effects.surround.level = 85;
        let updated = store
            .save_from_device("FPS Main", &updated_dev, true, false, Some("my-gaming"))
            .unwrap();
        assert_eq!(updated.settings.effects.surround.level, 85);
        assert!(!updated.include_eq);
        assert!(updated.settings.equalizer.is_none());

        store.delete("my-gaming").unwrap();
        assert!(store.profiles.is_empty());
        assert!(store.active_profile_id.is_none());
    }

    #[test]
    fn speaker_variant_selected_only_for_speakers() {
        let mut hp = ProfileAudioSettings::default();
        hp.effects.surround = EffectSettings {
            enabled: true,
            level: 67,
        };
        let mut sp = ProfileAudioSettings::default();
        sp.effects.surround = EffectSettings {
            enabled: true,
            level: 100,
        };
        let profile = SoundProfile {
            id: "test".to_string(),
            name: "Test".to_string(),
            source: ProfileSource::SbcProfile,
            include_sbx: true,
            include_eq: false,
            settings: hp.clone(),
            speaker_settings: Some(sp.clone()),
            updated_at: 0,
        };
        assert_eq!(profile.settings_for_output(OutputDevice::Headphones), &hp);
        assert_eq!(profile.settings_for_output(OutputDevice::Speakers), &sp);
    }

    #[test]
    fn merge_deduplicates_sbc_and_handles_unicode_names() {
        let mut store = ProfilesStore::default();
        let p1 = SoundProfile {
            id: "sbc-profile-1".to_string(),
            name: "游戏配置".to_string(),
            source: ProfileSource::SbcProfile,
            include_sbx: true,
            include_eq: false,
            settings: ProfileAudioSettings::default(),
            speaker_settings: None,
            updated_at: 0,
        };
        let first = store.merge_imported(vec![p1.clone()]);
        assert_eq!(first[0].id, "sbc-profile-1");

        let mut p1_updated = p1;
        p1_updated.id = "different-id".to_string();
        p1_updated.settings.sbx_enabled = true;
        let second = store.merge_imported(vec![p1_updated]);
        assert_eq!(store.profiles.len(), 1);
        assert_eq!(second[0].id, "sbc-profile-1");
        assert!(store.profiles[0].settings.sbx_enabled);
    }
}
