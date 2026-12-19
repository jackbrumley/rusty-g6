import { invoke } from "@tauri-apps/api/core";
import {
  disable as disableAutostart,
  enable as enableAutostart,
  isEnabled as isAutostartEnabled,
} from "@tauri-apps/plugin-autostart";
import { useEffect, useState } from "preact/hooks";
import { logUiEvent } from "../app/uiLog";
import {
  LANGUAGE_STORAGE_KEY,
  normalizeLanguage,
  translate,
  type Language,
} from "../i18n";
import type { AppSettings, ToastType } from "../types/g6";

export type AppPreferences = ReturnType<typeof useAppPreferences>;

function initialLanguage(): Language {
  try {
    return normalizeLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return "en";
  }
}

/// App-level preferences in Settings: language, auto-start, close to tray
/// and the app version.
export function useAppPreferences(showToast: (message: string, type: ToastType, durationMs?: number) => void) {
  const [appVersion, setAppVersion] = useState("");
  const [autostartEnabled, setAutostartEnabled] = useState(false);
  const [closeToTray, setCloseToTray] = useState(true);
  const [language, setLanguageState] = useState<Language>(initialLanguage);

  useEffect(() => {
    invoke<string>("get_app_version")
      .then((version) => {
        setAppVersion(version);
        void logUiEvent(`Session metadata: app_version=${version}`);
      })
      .catch((error) => console.error("Failed to get app version:", error));
    isAutostartEnabled()
      .then(setAutostartEnabled)
      .catch((error) => console.error("Failed to read the auto-start state:", error));
    invoke<AppSettings>("get_app_settings")
      .then((appSettings) => {
        setCloseToTray(appSettings.close_to_tray);
        const lang = normalizeLanguage(appSettings.language);
        setLanguageState(lang);
        try {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
        } catch {
          // ignore storage errors
        }
      })
      .catch((error) => console.error("Failed to read app settings:", error));
  }, []);

  const setLanguage = async (next: Language) => {
    try {
      const updated = await invoke<AppSettings>("set_language", { language: next });
      const lang = normalizeLanguage(updated.language);
      setLanguageState(lang);
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
      } catch {
        // ignore storage errors
      }
      showToast(translate(lang, "toast.languageUpdated"), "success");
    } catch (error) {
      console.error("Failed to change language:", error);
      showToast(translate(language, "toast.languageFailed", { error: String(error) }), "error");
    }
  };

  const toggleAutostart = async (enabled: boolean) => {
    try {
      await (enabled ? enableAutostart() : disableAutostart());
      setAutostartEnabled(enabled);
      showToast(translate(language, enabled ? "toast.autostartOn" : "toast.autostartOff"), "success");
    } catch (error) {
      console.error("Failed to toggle autostart:", error);
      showToast(translate(language, "toast.autostartFailed", { error: String(error) }), "error");
    }
  };

  const toggleCloseToTray = async (enabled: boolean) => {
    try {
      const updated = await invoke<AppSettings>("set_close_to_tray", { enabled });
      setCloseToTray(updated.close_to_tray);
      showToast(translate(language, enabled ? "toast.closeToTrayOn" : "toast.closeToTrayOff"), "success");
    } catch (error) {
      console.error("Failed to change close to tray:", error);
      showToast(translate(language, "toast.closeToTrayFailed", { error: String(error) }), "error");
    }
  };

  return {
    appVersion,
    autostartEnabled,
    closeToTray,
    language,
    setLanguage,
    toggleAutostart,
    toggleCloseToTray,
  };
}
