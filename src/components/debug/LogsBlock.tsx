import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "preact/hooks";
import { useI18n } from "../../i18n";
import { SelectControl } from "../controls/SelectControl";
import { InfoRow } from "../ui/InfoRow";
import { SettingsSection } from "../ui/SettingsSection";
import type { SystemInfo, ToastType } from "../../types/g6";

const LOG_LEVELS = ["error", "warn", "info", "debug", "trace"] as const;

interface LogsBlockProps {
  showToast: (message: string, type: ToastType) => void;
}

const systemInfoText = (info: SystemInfo) =>
  [
    `App: ${info.appName} ${info.appVersion} (${info.buildProfile})`,
    `OS: ${info.os} (${info.distribution})`,
    `Architecture: ${info.architecture}`,
    `Desktop: ${info.desktop}`,
    `Session: ${info.sessionType}`,
    `Executable: ${info.executable}`,
  ].join("\n");

export function LogsBlock({ showToast }: LogsBlockProps) {
  const { t } = useI18n();
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [logLevel, setLogLevel] = useState("info");

  useEffect(() => {
    invoke<SystemInfo>("get_system_info")
      .then(setSystemInfo)
      .catch((error) => showToast(t("toast.readSysInfoFailed", { error: String(error) }), "error"));
    invoke<string>("get_log_level")
      .then(setLogLevel)
      .catch((error) => showToast(t("toast.readLogLevelFailed", { error: String(error) }), "error"));
  }, []);

  const run = async (action: string, command: string, successKey?: "toast.logCopied") => {
    try {
      await invoke(command);
      if (successKey) {
        showToast(t(successKey), "success");
      }
    } catch (error) {
      showToast(t("toast.logsActionFailed", { action, error: String(error) }), "error");
    }
  };

  const copySystemInfo = async () => {
    if (!systemInfo) {
      return;
    }
    try {
      await invoke("plugin:clipboard-manager|write_text", { text: systemInfoText(systemInfo) });
      showToast(t("toast.sysInfoCopied"), "success");
    } catch (error) {
      showToast(t("toast.copySysInfoFailed", { error: String(error) }), "error");
    }
  };

  const changeLogLevel = async (level: string) => {
    try {
      setLogLevel(await invoke<string>("set_log_level", { level }));
    } catch (error) {
      showToast(t("toast.setLogLevelFailed", { error: String(error) }), "error");
    }
  };

  return (
    <>
      <SettingsSection title={t("logs.title")}>
        <SelectControl
          label={t("logs.level")}
          value={logLevel}
          options={LOG_LEVELS.map((level) => ({ id: level, name: level }))}
          onChange={changeLogLevel}
        />
        <InfoRow label={t("logs.sessionLog")}>
          <button
            onClick={() => run("copy the log", "copy_session_log", "toast.logCopied")}
            class="btn-compact"
          >
            {t("logs.copy")}
          </button>
          <button onClick={() => run("open the log", "open_session_log")} class="btn-compact">
            {t("logs.open")}
          </button>
          <button onClick={() => run("open the log folder", "open_log_folder")} class="btn-compact">
            {t("logs.folder")}
          </button>
        </InfoRow>
      </SettingsSection>

      <SettingsSection title={t("logs.systemInfo")}>
        <pre class="system-info-text">{systemInfo ? systemInfoText(systemInfo) : t("common.loading")}</pre>
        <InfoRow label={t("logs.forBugReports")}>
          <button onClick={copySystemInfo} class="btn-compact" disabled={!systemInfo}>
            {t("logs.copySystemInfo")}
          </button>
        </InfoRow>
      </SettingsSection>
    </>
  );
}
