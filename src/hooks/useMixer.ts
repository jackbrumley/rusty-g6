import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "preact/hooks";
import { IS_LINUX } from "../app/platform";
import { translate, type Language } from "../i18n";
import type { AppSettings, MicLevel, MicMonitoring, RecordingSource, ToastType } from "../types/g6";

export type Mixer = ReturnType<typeof useMixer>;

export function useMixer(
  showToast: (message: string, type: ToastType, durationMs?: number) => void,
  language: Language
) {
  const [recordingSource, setRecordingSourceState] = useState<RecordingSource | null>(null);
  const [micLevel, setMicLevelState] = useState<MicLevel | null>(null);
  const [micMonitoring, setMicMonitoringState] = useState<MicMonitoring | null>(null);
  const languageRef = useRef(language);
  languageRef.current = language;

  const loadMixerState = () => {
    invoke<MicLevel>("get_mic_level")
      .then(setMicLevelState)
      .catch((error) => console.error("Failed to read the mic level:", error));
    invoke<MicMonitoring>("get_mic_monitoring")
      .then(setMicMonitoringState)
      .catch((error) => console.error("Failed to read mic monitoring:", error));
  };

  useEffect(() => {
    if (!IS_LINUX) {
      return;
    }
    invoke<RecordingSource>("get_recording_source")
      .then(setRecordingSourceState)
      .catch((error) =>
        showToast(translate(languageRef.current, "toast.mixerReadSourceFailed", { error: String(error) }), "error", 4000)
      );
    loadMixerState();

    const unlistenError = listen<string>("mixer-error", (event) => showToast(event.payload, "error", 8000));
    const unlistenDevice = listen("device-update", loadMixerState);
    return () => {
      unlistenError.then((unlisten) => unlisten());
      unlistenDevice.then((unlisten) => unlisten());
    };
  }, []);

  const setRecordingSource = async (source: RecordingSource) => {
    try {
      const updated = await invoke<AppSettings>("set_recording_source", { source });
      setRecordingSourceState(updated.recording_source);
    } catch (error) {
      console.error("Failed to set the recording source:", error);
      showToast(translate(language, "toast.mixerSetSourceFailed", { error: String(error) }), "error", 4000);
    }
  };

  const setMicLevel = async (levelDb: number) => {
    try {
      setMicLevelState(await invoke<MicLevel>("set_mic_level", { levelDb }));
    } catch (error) {
      console.error("Failed to set the mic level:", error);
      showToast(translate(language, "toast.mixerSetMicLevelFailed", { error: String(error) }), "error", 4000);
    }
  };

  const setMicMonitoring = async (enabled: boolean, levelDb: number) => {
    try {
      setMicMonitoringState(
        await invoke<MicMonitoring>("set_mic_monitoring", { choice: { enabled, level_db: levelDb } })
      );
    } catch (error) {
      console.error("Failed to set mic monitoring:", error);
      showToast(translate(language, "toast.mixerSetMonitoringFailed", { error: String(error) }), "error", 4000);
    }
  };

  return { recordingSource, setRecordingSource, micLevel, setMicLevel, micMonitoring, setMicMonitoring };
}
