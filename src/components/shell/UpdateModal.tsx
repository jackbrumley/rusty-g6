import type { Updates } from "../../hooks/useUpdates";
import { useI18n } from "../../i18n";

export function UpdateModal({ updates }: { updates: Updates }) {
  const { t } = useI18n();
  const { updateResult, updateError, lastCheckedLabel, installingUpdate } = updates;
  const close = () => updates.setShowUpdateModal(false);

  return (
    <div class="modal-overlay" onClick={close}>
      <section class="update-modal" onClick={(event) => event.stopPropagation()}>
        <h2>{t(updates.updateAvailable ? "update.availableTitle" : "update.upToDateTitle")}</h2>
        <p>
          {updateResult?.updateAvailable
            ? t("update.availableBody", {
                current: updateResult.currentVersion,
                latest: updateResult.latestVersion,
              })
            : t("update.upToDateBody")}
        </p>
        {updateError && <p class="info-note">{t("update.lastError", { error: updateError })}</p>}
        <p class="update-last-checked">{t("update.lastChecked", { label: lastCheckedLabel })}</p>
        <div class="update-modal-actions">
          <button class="btn-compact" onClick={close}>
            {t("update.later")}
          </button>
          {updates.updateAvailable ? (
            <>
              <button class="btn-compact" onClick={updates.openLatestReleasePage}>
                {t("update.viewNotes")}
              </button>
              <button class="btn-compact" onClick={updates.installUpdate} disabled={installingUpdate}>
                {t(installingUpdate ? "update.updating" : "update.updateNow")}
              </button>
            </>
          ) : (
            <button class="btn-compact" onClick={close}>
              {t("common.close")}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
