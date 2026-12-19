//! Applies a saved `ProfileAudioSettings` snapshot to the G6 hardware,
//! sending only the settings that differ from the confirmed device state.

use super::G6DeviceManager;
use crate::app::profiles::ProfileAudioSettings;
use crate::g6_spec::{SbxEffect, SbxEffects};
use anyhow::{Context, Result};
use log::info;
use std::sync::atomic::Ordering;

const ALL_SBX_EFFECTS: [SbxEffect; 5] = [
    SbxEffect::Surround,
    SbxEffect::Crystalizer,
    SbxEffect::Bass,
    SbxEffect::SmartVolume,
    SbxEffect::DialogPlus,
];

impl G6DeviceManager {
    pub fn apply_profile(
        &self,
        target: &ProfileAudioSettings,
        include_sbx: bool,
        include_eq: bool,
    ) -> Result<()> {
        if !self.is_connected() {
            return Err(anyhow::anyhow!("G6 device is not connected"));
        }

        if !self.state_confirmed.load(Ordering::SeqCst) {
            info!("Device state not confirmed before applying profile; reading state first");
            self.read_device_state()
                .context("Cannot apply profile: failed to read current device state")?;
        }

        let current = self.get_settings();

        // Direct Mode causes the G6 to re-enumerate on USB, so only touch it
        // when the profile explicitly asks for a different value.
        if let Some(desired_direct) = target.direct_mode {
            if desired_direct != current.direct_mode {
                self.set_device_flag(crate::g6_spec::DeviceFlag::DirectMode, desired_direct)?;
                return Ok(());
            }
        }

        if include_sbx {
            if target.scout_mode_enabled {
                if !current.scout_mode_enabled {
                    self.set_scout_mode_enabled(true)?;
                }
            } else {
                if current.scout_mode_enabled {
                    self.set_scout_mode_enabled(false)?;
                }
                if current.sbx_enabled != target.sbx_enabled {
                    self.set_sbx_enabled(target.sbx_enabled)?;
                }
                for effect in ALL_SBX_EFFECTS {
                    let cur = effect_ref(&current.effects, effect);
                    let dst = effect_ref(&target.effects, effect);
                    if cur.level != dst.level {
                        self.set_effect_level(effect, dst.level)?;
                    }
                    if cur.enabled != dst.enabled {
                        self.set_effect_enabled(effect, dst.enabled)?;
                    }
                }
            }

            if let Some(mode) = target.decoder_mode {
                if current.decoder_mode != Some(mode) {
                    self.set_decoder_mode(mode)?;
                }
            }
            if let Some(filter) = target.digital_filter {
                if current.digital_filter != Some(filter) {
                    self.set_dac_filter(filter)?;
                }
            }
        }

        if include_eq {
            if let Some(ref eq) = target.equalizer {
                if current.equalizer.enabled != eq.enabled {
                    self.set_eq_enabled(eq.enabled)?;
                }
                if (current.equalizer.preamp_db - eq.preamp_db).abs() >= 0.01 {
                    self.set_eq_preamp(eq.preamp_db)?;
                }
                let bands_differ = current
                    .equalizer
                    .band_gains_db
                    .iter()
                    .zip(eq.band_gains_db.iter())
                    .any(|(a, b)| (a - b).abs() >= 0.01);
                if bands_differ {
                    self.set_eq_bands(eq.band_gains_db)?;
                }
            }
        }

        Ok(())
    }
}

fn effect_ref(effects: &SbxEffects, effect: SbxEffect) -> &crate::g6_spec::EffectSettings {
    match effect {
        SbxEffect::Surround => &effects.surround,
        SbxEffect::Crystalizer => &effects.crystalizer,
        SbxEffect::Bass => &effects.bass,
        SbxEffect::SmartVolume => &effects.smart_volume,
        SbxEffect::DialogPlus => &effects.dialog_plus,
    }
}
