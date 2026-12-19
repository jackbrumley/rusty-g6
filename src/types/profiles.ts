import { translate, type Language, type TranslationKey } from "../i18n";
import type { DecoderMode, DigitalFilter, EffectSettings, EqualizerSettings, SbxEffect } from "./g6";

export type ProfileSource = "user" | "sbc_profile" | "sbc_eq" | "imported";

export interface ProfileAudioSettings {
  sbx_enabled: boolean;
  scout_mode_enabled: boolean;
  effects: Record<SbxEffect, EffectSettings>;
  equalizer: EqualizerSettings | null;
  decoder_mode: DecoderMode | null;
  digital_filter: DigitalFilter | null;
  direct_mode: boolean | null;
}

export interface SoundProfile {
  id: string;
  name: string;
  source: ProfileSource;
  include_sbx: boolean;
  include_eq: boolean;
  settings: ProfileAudioSettings;
  speaker_settings?: ProfileAudioSettings | null;
  updated_at: number;
}

export interface ProfilesStore {
  version: number;
  active_profile_id: string | null;
  profiles: SoundProfile[];
}

export interface DetectedWindowsPath {
  label: string;
  path: string;
  json_count: number;
}

export interface ImportReport {
  store: ProfilesStore;
  imported_count: number;
  skipped: string[];
  errors: string[];
}

export function profileSourceLabel(source: ProfileSource, language: Language = "en"): string {
  const key = `profiles.source.${source}` as TranslationKey;
  return translate(language, key);
}

export function summarizeProfile(profile: SoundProfile, language: Language = "en"): string {
  const t = (key: TranslationKey) => translate(language, key);
  const parts: string[] = [];
  if (profile.include_sbx) {
    if (profile.settings.scout_mode_enabled) {
      parts.push(t("profiles.summary.scout"));
    } else if (profile.settings.sbx_enabled) {
      const fx = profile.settings.effects;
      const active: string[] = [];
      if (fx.surround.enabled) active.push(`Sur ${fx.surround.level}%`);
      if (fx.crystalizer.enabled) active.push(`Cry ${fx.crystalizer.level}%`);
      if (fx.bass.enabled) active.push(`Bass ${fx.bass.level}%`);
      if (fx.smart_volume.enabled) active.push(`SVM ${fx.smart_volume.level}%`);
      if (fx.dialog_plus.enabled) active.push(`Dlg ${fx.dialog_plus.level}%`);
      parts.push(active.length > 0 ? `SBX · ${active.join(" · ")}` : t("profiles.summary.sbxOn"));
    } else {
      parts.push(t("profiles.summary.sbxOff"));
    }
  }
  if (profile.include_eq && profile.settings.equalizer) {
    const eq = profile.settings.equalizer;
    parts.push(eq.enabled ? `EQ · Pre ${eq.preamp_db >= 0 ? "+" : ""}${eq.preamp_db} dB` : t("profiles.summary.eqOff"));
  }
  if (profile.speaker_settings) {
    parts.push(t("profiles.summary.hpSpk"));
  }
  return parts.join("  |  ") || t("profiles.summary.empty");
}
