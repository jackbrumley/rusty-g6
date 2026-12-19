import { Tooltip } from "../components/ui/Tooltip";
import { useI18n } from "../i18n";
import type { G6Settings } from "../types/g6";

interface StatusPageProps {
  connected: boolean;
  status: string;
  appVersion: string;
  permissionError: boolean;
  settings: G6Settings | null;
  onSetupPermissions: () => void;
  showUpdatePill: boolean;
  onOpenUpdateModal: () => void;
}

export function StatusPage({
  connected,
  status,
  appVersion,
  permissionError,
  settings,
  onSetupPermissions,
  showUpdatePill,
  onOpenUpdateModal,
}: StatusPageProps) {
  const { t } = useI18n();
  const onOff = (enabled: boolean | undefined) =>
    enabled === undefined ? t("common.unknown") : t(enabled ? "common.on" : "common.off");
  const outputText =
    settings?.output === "Speakers"
      ? t("common.speakers")
      : settings?.output === "Headphones"
        ? t("common.headphones")
        : t("common.unknown");

  return (
    <>
      <header class="status-header">
        <h1>Rusty G6</h1>
        <p class="subtitle">{t("status.subtitle")}</p>
        <p class="version-text">v{appVersion || "1.0.x"}</p>
        {showUpdatePill && (
          <button class="update-pill" onClick={onOpenUpdateModal}>
            <span class="update-pill-icon" aria-hidden="true">
              !
            </span>
            <span>{t("status.updateAvailable")}</span>
          </button>
        )}
      </header>

      <div class="status-line status-line-centered">
        <span class={`status-indicator ${connected ? "connected" : "disconnected"}`}>
          {connected ? "●" : "○"}
        </span>
        <span class="status-text">{status}</span>
        {permissionError && (
          <Tooltip text={t("status.fixPermissionsTip")}>
            <button onClick={onSetupPermissions} class="btn-compact btn-warning">
              {t("status.fixPermissions")}
            </button>
          </Tooltip>
        )}
      </div>

      <dl class="status-details">
        <div class="status-detail">
          <dt>{t("status.firmware")}</dt>
          <dd>{settings?.firmware_version ?? t("common.unknown")}</dd>
        </div>
        <div class="status-detail">
          <dt>{t("status.output")}</dt>
          <dd>{outputText}</dd>
        </div>
        <div class="status-detail">
          <dt>{t("status.sbx")}</dt>
          <dd>{onOff(settings?.sbx_enabled)}</dd>
        </div>
        <div class="status-detail">
          <dt>{t("status.scoutMode")}</dt>
          <dd>{onOff(settings?.scout_mode_enabled)}</dd>
        </div>
        <div class="status-detail">
          <dt>{t("status.lastRead")}</dt>
          <dd>
            {settings?.last_read_time
              ? new Date(settings.last_read_time * 1000).toLocaleTimeString()
              : t("status.notYet")}
          </dd>
        </div>
      </dl>
    </>
  );
}
