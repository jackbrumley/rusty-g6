import { useMemo, useState } from "preact/hooks";
import { SettingsPage } from "../components/ui/SettingsPage";
import { SettingsSection } from "../components/ui/SettingsSection";
import type { ProfilesActions } from "../hooks/useProfiles";
import { useI18n, type TranslationKey } from "../i18n";
import type { G6Settings } from "../types/g6";
import {
  profileSourceLabel,
  summarizeProfile,
  type ProfileSource,
  type SoundProfile,
} from "../types/profiles";

type SourceFilter = "all" | ProfileSource;

interface ProfilesPageProps {
  settings: G6Settings | null;
  profiles: ProfilesActions;
}

const FILTER_OPTIONS: { id: SourceFilter; labelKey: TranslationKey }[] = [
  { id: "all", labelKey: "profiles.filter.all" },
  { id: "user", labelKey: "profiles.filter.user" },
  { id: "sbc_profile", labelKey: "profiles.filter.sbc_profile" },
  { id: "sbc_eq", labelKey: "profiles.filter.sbc_eq" },
];

export function ProfilesPage({ settings, profiles }: ProfilesPageProps) {
  const { language, t } = useI18n();
  const { store, windowsPaths, applyingId, importing } = profiles;
  const [newName, setNewName] = useState("");
  const [includeSbx, setIncludeSbx] = useState(true);
  const [includeEq, setIncludeEq] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<SourceFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const activeProfile = useMemo(
    () => store.profiles.find((p) => p.id === store.active_profile_id) ?? null,
    [store]
  );

  const visibleProfiles = useMemo(() => {
    const query = search.trim().toLowerCase();
    return store.profiles.filter((profile) => {
      if (filter !== "all" && profile.source !== filter) {
        return false;
      }
      if (query && !profile.name.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  }, [store.profiles, filter, search]);

  const handleSaveNew = async (event: Event) => {
    event.preventDefault();
    if (!newName.trim() || (!includeSbx && !includeEq)) {
      return;
    }
    const ok = await profiles.saveCurrent(newName, includeSbx, includeEq);
    if (ok) {
      setNewName("");
    }
  };

  const handleUpdate = async (profile: SoundProfile) => {
    await profiles.saveCurrent(profile.name, profile.include_sbx, profile.include_eq, profile.id);
  };

  const startRename = (profile: SoundProfile) => {
    setEditingId(profile.id);
    setEditingName(profile.name);
  };

  const commitRename = async (id: string) => {
    if (!editingName.trim()) {
      return;
    }
    const ok = await profiles.renameProfile(id, editingName);
    if (ok) {
      setEditingId(null);
    }
  };

  const connected = settings !== null;

  return (
    <SettingsPage>
      <SettingsSection title={t("profiles.saveSection")}>
        <form class="profile-save-form" onSubmit={(e) => void handleSaveNew(e)}>
          <div class="profile-save-row">
            <input
              type="text"
              class="profile-input"
              value={newName}
              placeholder={t("profiles.namePlaceholder")}
              onInput={(e) => setNewName((e.target as HTMLInputElement).value)}
            />
            <button
              type="submit"
              class="btn-compact"
              disabled={!connected || !newName.trim() || (!includeSbx && !includeEq)}
            >
              {t("profiles.saveNew")}
            </button>
          </div>
          <div class="profile-save-options">
            <label class="profile-check">
              <input
                type="checkbox"
                checked={includeSbx}
                onChange={(e) => setIncludeSbx((e.target as HTMLInputElement).checked)}
              />
              <span>{t("profiles.includeSbx")}</span>
            </label>
            <label class="profile-check">
              <input
                type="checkbox"
                checked={includeEq}
                onChange={(e) => setIncludeEq((e.target as HTMLInputElement).checked)}
              />
              <span>{t("profiles.includeEq")}</span>
            </label>
            {activeProfile && (
              <button
                type="button"
                class="btn-compact btn-ghost"
                disabled={!connected}
                onClick={() => void handleUpdate(activeProfile)}
              >
                {t("profiles.updateNamed", { name: activeProfile.name })}
              </button>
            )}
          </div>
          {!connected && <p class="control-description">{t("profiles.connectHint")}</p>}
        </form>
      </SettingsSection>

      <SettingsSection title={t("profiles.importSection")}>
        <div class="profile-import-actions">
          <button
            class="btn-compact"
            disabled={importing}
            onClick={() => void profiles.importDialog("files")}
          >
            {t(importing ? "profiles.importing" : "profiles.importFiles")}
          </button>
          <button
            class="btn-compact"
            disabled={importing}
            onClick={() => void profiles.importDialog("folder")}
          >
            {t("profiles.importFolder")}
          </button>
          <button class="btn-compact btn-ghost" onClick={() => void profiles.scanWindowsPaths()}>
            {t("profiles.rescan")}
          </button>
        </div>

        {windowsPaths.length > 0 && (
          <div class="profile-detected-list">
            {windowsPaths.map((entry) => (
              <div class="profile-detected-row" key={entry.path}>
                <div class="profile-detected-info">
                  <span class="profile-name">{entry.label}</span>
                  <span class="profile-meta">
                    {t("profiles.detectedCount", { count: entry.json_count, path: entry.path })}
                  </span>
                </div>
                <button
                  class="btn-compact"
                  disabled={importing}
                  onClick={() => void profiles.importFromPath(entry.path)}
                >
                  {t("profiles.importAll")}
                </button>
              </div>
            ))}
          </div>
        )}

        <p class="control-description">{t("profiles.importHint")}</p>
      </SettingsSection>

      <SettingsSection title={t("profiles.savedSection", { count: store.profiles.length })}>
        <div class="profile-toolbar">
          <input
            type="search"
            class="profile-input"
            value={search}
            placeholder={t("profiles.filterPlaceholder")}
            onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
          />
          <button
            class="btn-compact btn-ghost"
            disabled={store.profiles.length === 0}
            onClick={() => void profiles.exportProfile()}
          >
            {t("profiles.exportAll")}
          </button>
        </div>

        <div class="profile-filters">
          {FILTER_OPTIONS.map((option) => (
            <button
              key={option.id}
              class={`profile-filter-pill ${filter === option.id ? "active" : ""}`}
              onClick={() => setFilter(option.id)}
            >
              {t(option.labelKey)}
            </button>
          ))}
        </div>

        {visibleProfiles.length === 0 ? (
          <p class="control-description">
            {t(store.profiles.length === 0 ? "profiles.empty" : "profiles.noMatch")}
          </p>
        ) : (
          <div class="profile-list">
            {visibleProfiles.map((profile) => {
              const isActive = store.active_profile_id === profile.id;
              const isEditing = editingId === profile.id;
              const isApplying = applyingId === profile.id;
              return (
                <div class={`profile-row ${isActive ? "active" : ""}`} key={profile.id}>
                  <div class="profile-row-main">
                    {isEditing ? (
                      <div class="profile-rename-row">
                        <input
                          type="text"
                          class="profile-input"
                          value={editingName}
                          onInput={(e) => setEditingName((e.target as HTMLInputElement).value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void commitRename(profile.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                        />
                        <button class="btn-compact" onClick={() => void commitRename(profile.id)}>
                          {t("common.save")}
                        </button>
                        <button class="btn-compact btn-ghost" onClick={() => setEditingId(null)}>
                          {t("common.cancel")}
                        </button>
                      </div>
                    ) : (
                      <div class="profile-title-line">
                        <span class="profile-name">{profile.name}</span>
                        <span class={`profile-badge source-${profile.source}`}>
                          {profileSourceLabel(profile.source, language)}
                        </span>
                        {isActive && <span class="profile-badge badge-active">{t("profiles.active")}</span>}
                      </div>
                    )}
                    <div class="profile-meta">{summarizeProfile(profile, language)}</div>
                  </div>
                  <div class="profile-row-actions">
                    <button
                      class="btn-compact"
                      disabled={!connected || applyingId !== null}
                      onClick={() => void profiles.applyProfile(profile.id)}
                    >
                      {t(isApplying ? "common.applying" : "common.apply")}
                    </button>
                    <button
                      class="btn-compact btn-ghost"
                      disabled={!connected}
                      onClick={() => void handleUpdate(profile)}
                    >
                      {t("common.update")}
                    </button>
                    <button class="btn-compact btn-ghost" onClick={() => startRename(profile)}>
                      {t("common.rename")}
                    </button>
                    <button
                      class="btn-compact btn-ghost"
                      onClick={() => void profiles.exportProfile(profile.id)}
                    >
                      {t("common.export")}
                    </button>
                    <button
                      class="btn-compact btn-ghost btn-danger"
                      onClick={() => void profiles.deleteProfile(profile.id)}
                    >
                      {t("common.delete")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SettingsSection>
    </SettingsPage>
  );
}
