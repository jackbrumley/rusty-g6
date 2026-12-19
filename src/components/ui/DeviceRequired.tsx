import type { ComponentChildren } from "preact";
import { useI18n } from "../../i18n";
import type { G6Settings } from "../../types/g6";

interface DeviceRequiredProps {
  settings: G6Settings | null;
  onGoToStatus: () => void;
  children: ComponentChildren;
}

export function DeviceRequired({ settings, onGoToStatus, children }: DeviceRequiredProps) {
  const { t } = useI18n();
  if (settings === null) {
    return (
      <div class="info-panel">
        <p>{t("deviceRequired.connect")}</p>
        <button class="btn-compact" onClick={onGoToStatus}>
          {t("deviceRequired.goToStatus")}
        </button>
      </div>
    );
  }
  if (settings.last_read_time === null) {
    return (
      <div class="info-panel">
        <p>{t("deviceRequired.reading")}</p>
      </div>
    );
  }
  return <>{children}</>;
}
