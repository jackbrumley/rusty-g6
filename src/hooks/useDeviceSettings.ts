import { invoke } from "@tauri-apps/api/core";
import { translate, type Language, type TranslationKey } from "../i18n";
import type { DecoderMode, DeviceFlag, DigitalFilter, MicSwitch, RgbColor, SbxEffect, ToastType } from "../types/g6";

export type DeviceSettingsActions = ReturnType<typeof useDeviceSettings>;

interface UseDeviceSettingsProps {
  showToast: (message: string, type: ToastType, durationMs?: number) => void;
  language: Language;
}

export function useDeviceSettings({ showToast, language }: UseDeviceSettingsProps) {
  const change = async (command: string, args: Record<string, unknown>, failureKey: TranslationKey): Promise<boolean> => {
    try {
      await invoke(command, args);
      return true;
    } catch (error) {
      const failure = translate(language, failureKey);
      console.error(`${failure}:`, error);
      showToast(`${failure}: ${error}`, "error", 4000);
      return false;
    }
  };

  return {
    toggleOutput: () => change("toggle_output", {}, "toast.dev.toggleOutput"),
    setSbxEnabled: (enabled: boolean) => change("set_sbx_enabled", { enabled }, "toast.dev.setSbxEnabled"),
    setScoutModeEnabled: (enabled: boolean) =>
      change("set_scout_mode_enabled", { enabled }, "toast.dev.setScoutModeEnabled"),
    setEffectEnabled: (effect: SbxEffect, enabled: boolean) =>
      change("set_effect_enabled", { effect, enabled }, "toast.dev.setEffectEnabled"),
    setEffectLevel: (effect: SbxEffect, level: number) =>
      change("set_effect_level", { effect, level }, "toast.dev.setEffectLevel"),
    setEqEnabled: (enabled: boolean) => change("set_eq_enabled", { enabled }, "toast.dev.setEqEnabled"),
    setEqPreamp: (gainDb: number) => change("set_eq_preamp", { gainDb }, "toast.dev.setEqPreamp"),
    setEqBand: (band: number, gainDb: number) => change("set_eq_band", { band, gainDb }, "toast.dev.setEqBand"),
    setEqBands: (gainsDb: number[]) => change("set_eq_bands", { gainsDb }, "toast.dev.setEqBands"),
    setDeviceFlag: (flag: DeviceFlag, enabled: boolean) =>
      change("set_device_flag", { flag, enabled }, "toast.dev.setDeviceFlag"),
    setDecoderMode: (mode: DecoderMode) => change("set_decoder_mode", { mode }, "toast.dev.setDecoderMode"),
    setLightingEnabled: (enabled: boolean) =>
      change("set_lighting_enabled", { enabled }, "toast.dev.setLightingEnabled"),
    setLightingColor: (color: RgbColor) => change("set_lighting_color", { color }, "toast.dev.setLightingColor"),
    setDacFilter: (filter: DigitalFilter) => change("set_dac_filter", { filter }, "toast.dev.setDacFilter"),
    setMicSwitch: (micSwitch: MicSwitch, enabled: boolean) =>
      change("set_mic_switch", { switch: micSwitch, enabled }, "toast.dev.setMicSwitch"),
    setMicEqBands: (gainsDb: number[]) => change("set_mic_eq_bands", { gainsDb }, "toast.dev.setMicEqBands"),
    setVoiceMorphEnabled: (enabled: boolean) =>
      change("set_voice_morph_enabled", { enabled }, "toast.dev.setVoiceMorphEnabled"),
    setVoiceMorphValues: (values: number[]) =>
      change("set_voice_morph_values", { values }, "toast.dev.setVoiceMorphValues"),
    setNoiseReductionLevel: (level: number) =>
      change("set_noise_reduction_level", { level }, "toast.dev.setNoiseReductionLevel"),
    setMicrophoneBoost: (dbValue: number) =>
      change("set_microphone_boost", { dbValue }, "toast.dev.setMicrophoneBoost"),
  };
}
