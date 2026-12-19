import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "preact/hooks";
import { logUiEvent } from "../app/uiLog";
import { translate, type Language } from "../i18n";
import type { ToastType, UpdateCheckResult } from "../types/g6";

const LATEST_RELEASE_URL = "https://github.com/jackbrumley/rusty-g6/releases/latest";

export type Updates = ReturnType<typeof useUpdates>;

export function useUpdates(
  showToast: (message: string, type: ToastType, durationMs?: number) => void,
  language: Language
) {
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const languageRef = useRef(language);
  languageRef.current = language;

  const checkForUpdates = async (showUpToDateToast: boolean) => {
    if (checkingUpdates) {
      return;
    }
    setCheckingUpdates(true);
    setUpdateError(null);
    try {
      const result = await invoke<UpdateCheckResult>("check_for_updates");
      setUpdateResult(result);
      setLastCheckedAt(Date.now());
      await logUiEvent(
        `Update check completed: current=${result.currentVersion} latest=${result.latestVersion} available=${result.updateAvailable}`
      );
      if (result.updateAvailable) {
        setShowUpdateModal(true);
      } else if (showUpToDateToast) {
        showToast(translate(languageRef.current, "toast.upToDate"), "info");
      }
    } catch (error) {
      const message = String(error);
      setUpdateError(message);
      await logUiEvent(`Update check failed: ${message}`);
      if (showUpToDateToast) {
        showToast(translate(languageRef.current, "toast.checkUpdatesFailed", { error: message }), "error");
      }
    } finally {
      setCheckingUpdates(false);
    }
  };

  useEffect(() => {
    void checkForUpdates(false);
  }, []);

  const openLatestReleasePage = async () => {
    const releaseUrl = updateResult?.releaseUrl || LATEST_RELEASE_URL;
    try {
      await openUrl(releaseUrl);
      await logUiEvent(`Opened release page: ${releaseUrl}`);
    } catch (error) {
      showToast(translate(languageRef.current, "toast.openReleaseFailed", { error: String(error) }), "error");
    }
  };

  const installUpdate = async () => {
    if (installingUpdate) {
      return;
    }
    setInstallingUpdate(true);
    try {
      showToast(translate(languageRef.current, "toast.startingUpdate"), "info");
      await logUiEvent(`Installing update to v${updateResult?.latestVersion ?? "latest"}`);
      await invoke("install_update");
    } catch (error) {
      setInstallingUpdate(false);
      showToast(translate(languageRef.current, "toast.startUpdateFailed", { error: String(error) }), "error");
      await logUiEvent(`Failed to start update: ${error}`);
    }
  };

  return {
    checkingUpdates,
    installingUpdate,
    updateResult,
    updateAvailable: Boolean(updateResult?.updateAvailable),
    showUpdateModal,
    updateError,
    lastCheckedLabel: formatLastChecked(lastCheckedAt, language),
    checkForUpdates,
    setShowUpdateModal,
    openLatestReleasePage,
    installUpdate,
  };
}

function formatLastChecked(lastCheckedAt: number | null, language: Language): string {
  if (!lastCheckedAt) {
    return translate(language, "update.notChecked");
  }
  const elapsedMinutes = Math.floor((Date.now() - lastCheckedAt) / 60_000);
  if (elapsedMinutes < 1) {
    return translate(language, "update.justNow");
  }
  if (elapsedMinutes < 60) {
    return translate(language, "update.minAgo", { count: elapsedMinutes });
  }
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) {
    return translate(language, "update.hrAgo", { count: elapsedHours });
  }
  const elapsedDays = Math.floor(elapsedHours / 24);
  return translate(language, elapsedDays === 1 ? "update.dayAgo" : "update.daysAgo", { count: elapsedDays });
}
