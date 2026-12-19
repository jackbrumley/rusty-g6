import { SelectControl } from "../components/controls/SelectControl";
import { ToggleControl } from "../components/controls/ToggleControl";
import { LogsBlock } from "../components/debug/LogsBlock";
import { InfoRow } from "../components/ui/InfoRow";
import { SettingsPage } from "../components/ui/SettingsPage";
import { SettingsSection } from "../components/ui/SettingsSection";
import type { AppPreferences } from "../hooks/useAppPreferences";
import type { DeviceConnection } from "../hooks/useDeviceConnection";
import type { Updates } from "../hooks/useUpdates";
import { LANGUAGE_OPTIONS, useI18n } from "../i18n";
import type { ToastType } from "../types/g6";

interface AppSettingsPageProps {
  preferences: AppPreferences;
  updates: Updates;
  connection: DeviceConnection;
  showToast: (message: string, type: ToastType) => void;
}

export function AppSettingsPage({ preferences, updates, connection, showToast }: AppSettingsPageProps) {
  const { t } = useI18n();
  return (
    <SettingsPage>
      <SettingsSection title={t("settings.general")}>
        <SelectControl
          label={t("settings.language")}
          description={t("settings.languageDesc")}
          value={preferences.language}
          options={LANGUAGE_OPTIONS}
          onChange={preferences.setLanguage}
        />
        <ToggleControl
          label={t("settings.autostart")}
          checked={preferences.autostartEnabled}
          onChange={preferences.toggleAutostart}
        />
        <ToggleControl
          label={t("settings.closeToTray")}
          checked={preferences.closeToTray}
          onChange={preferences.toggleCloseToTray}
          description={t("settings.closeToTrayDesc")}
        />
      </SettingsSection>

      <SettingsSection title={t("settings.updates")}>
        <InfoRow
          label={`v${preferences.appVersion || "1.0.x"}`}
          value={t("settings.checked", { label: updates.lastCheckedLabel })}
          muted
        >
          {updates.updateAvailable && updates.updateResult && (
            <button onClick={() => updates.setShowUpdateModal(true)} class="btn-compact">
              {t("settings.getVersion", { version: updates.updateResult.latestVersion })}
            </button>
          )}
          <button
            onClick={() => updates.checkForUpdates(true)}
            class="btn-compact"
            disabled={updates.checkingUpdates}
          >
            {t(updates.checkingUpdates ? "settings.checking" : "settings.check")}
          </button>
        </InfoRow>
      </SettingsSection>

      <LogsBlock showToast={showToast} />

      <SettingsSection title={t("settings.device")}>
        <InfoRow label={t("settings.connection")}>
          <button onClick={connection.resetConnection} class="btn-compact">
            {t("settings.reconnect")}
          </button>
        </InfoRow>
      </SettingsSection>
    </SettingsPage>
  );
}
