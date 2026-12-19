/// `g6_spec::SbxEffect`: also the keys of `G6Settings.effects`.
export type SbxEffect = "surround" | "crystalizer" | "bass" | "smart_volume" | "dialog_plus";

/// `g6_spec::EffectSettings`.
export interface EffectSettings {
  enabled: boolean;
  /// 0-100.
  level: number;
}

export const SBX_EFFECTS: { id: SbxEffect; name: string; description: string }[] = [
  { id: "surround", name: "Surround", description: "Makes sound feel wider, as if it is around you." },
  { id: "crystalizer", name: "Crystalizer", description: "Adds back detail lost in compressed music." },
  { id: "bass", name: "Bass", description: "Adds weight and punch to low notes." },
  { id: "smart_volume", name: "Smart Volume", description: "Keeps loud and quiet moments at a similar level." },
  { id: "dialog_plus", name: "Dialog Plus", description: "Makes voices clearer over music and effects." },
];

/// `g6_spec::MicSwitch`: also the keys of `MicProcessing`.
export type MicSwitch = "noise_reduction" | "echo_cancellation" | "smart_volume" | "equalizer";

/// `g6_spec::MicProcessing`.
export interface MicProcessing {
  noise_reduction: boolean;
  /// 0-100.
  noise_reduction_level: number;
  echo_cancellation: boolean;
  smart_volume: boolean;
  equalizer: boolean;
  /// The mic EQ's band gains in dB, lowest band first.
  equalizer_gains_db: number[];
  voice_morph: VoiceMorph;
}

/// `g6_spec::VoiceMorph`.
export interface VoiceMorph {
  enabled: boolean;
  /// In `g6_spec::VoiceMorphValue` order.
  values: number[];
}

/// The on/off mic features shown as plain switches (noise reduction has a
/// level too and is shown separately).
export const MIC_SWITCHES: { id: Exclude<MicSwitch, "noise_reduction">; name: string; description: string }[] = [
  {
    id: "echo_cancellation",
    name: "Echo cancellation",
    description: "Stops others hearing themselves when you use speakers.",
  },
  { id: "smart_volume", name: "Smart volume", description: "Evens out loud and quiet speech." },
  { id: "equalizer", name: "Mic EQ", description: "Shapes your voice's tone with the G6's mic EQ." },
];

/// `g6_spec::MICROPHONE_BOOST_STEPS_DB`.
export const MICROPHONE_BOOST_STEPS_DB = [0, 10, 20, 30];

/// `g6_spec::EqualizerSettings`: the graphic EQ of the active output.
export interface EqualizerSettings {
  enabled: boolean;
  preamp_db: number;
  /// Gains in dB of the bands in `EQ_BAND_FREQUENCIES`.
  band_gains_db: number[];
}

/// Band labels, in the order of `band_gains_db` (G6 bands 0x0b-0x14).
export const EQ_BAND_FREQUENCIES = ["31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];

/// Ranges and step in dB (device range dump; `g6_spec.rs` mirrors them).
export const EQ_PREAMP_LIMIT_DB = 6;
export const EQ_BAND_LIMIT_DB = 12;
export const EQ_GAIN_STEP_DB = 0.5;

/// `g6_spec::DeviceFlag`: on/off device features.
export type DeviceFlag = "direct_mode" | "spdif_out_direct";

/// `g6_spec::DecoderMode`: the decoder's dynamic range for Dolby/DTS.
export type DecoderMode = "Full" | "Normal" | "Night";

export const DECODER_MODES: { id: DecoderMode; name: string }[] = [
  { id: "Full", name: "Full range" },
  { id: "Normal", name: "Normal" },
  { id: "Night", name: "Night (compressed)" },
];

/// `g6_spec::RgbColor`.
export interface RgbColor {
  red: number;
  green: number;
  blue: number;
}

/// `g6_spec::LightingSettings`: the logo lighting.
export interface LightingSettings {
  enabled: boolean;
  color: RgbColor;
}

/// `g6_spec::DigitalFilter`: the DAC's reconstruction filter.
export type DigitalFilter =
  | "FastRollOffMinimumPhase"
  | "SlowRollOffMinimumPhase"
  | "NonOversampling"
  | "FastRollOffLinearPhase"
  | "SlowRollOffLinearPhase";

/// Named by how they sound; the technical name is in the description.
export const DIGITAL_FILTERS: { id: DigitalFilter; name: string; description: string }[] = [
  {
    id: "FastRollOffMinimumPhase",
    name: "Natural",
    description: "Fast roll-off, minimum phase. Flat treble, crisp attacks, no pre-echo.",
  },
  {
    id: "FastRollOffLinearPhase",
    name: "Accurate",
    description: "Fast roll-off, linear phase. The textbook filter: flattest, most neutral.",
  },
  {
    id: "SlowRollOffMinimumPhase",
    name: "Warm",
    description: "Slow roll-off, minimum phase. Gently softened treble, relaxed sound.",
  },
  {
    id: "SlowRollOffLinearPhase",
    name: "Soft",
    description: "Slow roll-off, linear phase. Softened treble with less ringing.",
  },
  {
    id: "NonOversampling",
    name: "Vintage",
    description: "NOS (non-oversampling). No digital filter: the softest highs, an analogue feel.",
  },
];

/// `g6_spec::G6Settings`: what the backend knows of the device's state.
export interface G6Settings {
  output: "Speakers" | "Headphones";
  sbx_enabled: boolean;
  scout_mode_enabled: boolean;
  effects: Record<SbxEffect, EffectSettings>;
  equalizer: EqualizerSettings;
  digital_filter: DigitalFilter | null;
  decoder_mode: DecoderMode | null;
  direct_mode: boolean;
  spdif_out_direct: boolean;
  lighting: LightingSettings;
  /// `null` until read from the device.
  microphone_boost_db: number | null;
  mic_processing: MicProcessing;
  firmware_version: string | null;
  last_read_time: number | null;
}

export type ToastType = "success" | "error" | "info";

export interface ToastMessage {
  id: number;
  message: string;
  type: ToastType;
  durationMs: number;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  notesUrl: string | null;
}

/// Backend settings (`app::settings::AppSettings`).
export interface AppSettings {
  close_to_tray: boolean;
  language: string;
  log_level: string;
  recording_source: RecordingSource;
  mic_level_db: number | null;
}

/// `g6_spec::MicMonitoring`: hearing yourself (Linux).
export interface MicMonitoring {
  enabled: boolean;
  level_db: number;
  min_db: number;
  max_db: number;
}

/// `g6_spec::MicLevel`: the G6's mic level (Linux) and its range, in dB.
export interface MicLevel {
  level_db: number;
  min_db: number;
  max_db: number;
}

/// `g6_spec::RecordingSource`: the G6's `PCM Capture Source` on Linux.
export type RecordingSource = "LineIn" | "ExternalMic" | "SpdifIn" | "WhatUHear";

export const RECORDING_SOURCES: { id: RecordingSource; name: string }[] = [
  { id: "ExternalMic", name: "Microphone (front jack)" },
  { id: "LineIn", name: "Line In" },
  { id: "SpdifIn", name: "S/PDIF In" },
  { id: "WhatUHear", name: "What U Hear (playback)" },
];

/// `app::system_info::SystemInfo`: the session log header and the Logs block.
export interface SystemInfo {
  appName: string;
  appVersion: string;
  buildProfile: string;
  executable: string;
  os: string;
  distribution: string;
  architecture: string;
  desktop: string;
  sessionType: string;
}
