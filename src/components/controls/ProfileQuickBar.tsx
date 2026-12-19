import { useState } from "preact/hooks";
import type { ProfilesActions } from "../../hooks/useProfiles";
import { useI18n } from "../../i18n";
import { profileSourceLabel } from "../../types/profiles";
import { Dropdown } from "./Dropdown";

interface ProfileQuickBarProps {
  profiles: ProfilesActions;
  mode: "sbx" | "eq";
  onManage: () => void;
}

export function ProfileQuickBar({ profiles, mode, onManage }: ProfileQuickBarProps) {
  const { language, t } = useI18n();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const { store, applyingId } = profiles;

  const filtered = store.profiles.filter((p) => (mode === "sbx" ? p.include_sbx : p.include_eq));
  const options = filtered.map((p) => ({
    id: p.id,
    name: p.name,
    description: profileSourceLabel(p.source, language),
  }));

  const activeInList = filtered.some((p) => p.id === store.active_profile_id)
    ? store.active_profile_id
    : null;

  const handleSave = async (event: Event) => {
    event.preventDefault();
    if (!name.trim()) {
      return;
    }
    const ok = await profiles.saveCurrent(name, mode === "sbx", mode === "eq");
    if (ok) {
      setName("");
      setSaving(false);
    }
  };

  return (
    <div class="profile-quick-bar">
      <div class="profile-quick-row">
        <span class="control-label">{t("profiles.quickLabel")}</span>
        <div class="profile-quick-select">
          <Dropdown
            value={activeInList}
            placeholder={options.length > 0 ? t("profiles.quickPlaceholder") : t("profiles.quickEmpty")}
            options={options}
            onChange={(id) => void profiles.applyProfile(id)}
            disabled={options.length === 0 || applyingId !== null}
            ariaLabel={t("profiles.quickPlaceholder")}
          />
        </div>
        <button class="btn-compact" onClick={() => setSaving((prev) => !prev)}>
          {t(saving ? "common.cancel" : "common.save")}
        </button>
        <button class="btn-compact btn-ghost" onClick={onManage}>
          {t("profiles.quickManage")}
        </button>
      </div>
      {saving && (
        <form class="profile-quick-save" onSubmit={(e) => void handleSave(e)}>
          <input
            type="text"
            class="profile-input"
            value={name}
            placeholder={t(mode === "sbx" ? "profiles.quickSaveSbxPlaceholder" : "profiles.quickSaveEqPlaceholder")}
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
          />
          <button type="submit" class="btn-compact" disabled={!name.trim()}>
            {t("profiles.saveCurrent")}
          </button>
        </form>
      )}
    </div>
  );
}
