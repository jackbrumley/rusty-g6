import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "preact/hooks";
import { translate, type Language } from "../i18n";
import type { ToastType } from "../types/g6";
import type { DetectedWindowsPath, ImportReport, ProfilesStore } from "../types/profiles";

export type ProfilesActions = ReturnType<typeof useProfiles>;

const EMPTY_STORE: ProfilesStore = {
  version: 1,
  active_profile_id: null,
  profiles: [],
};

export function useProfiles(
  showToast: (message: string, type: ToastType, durationMs?: number) => void,
  language: Language
) {
  const [store, setStore] = useState<ProfilesStore>(EMPTY_STORE);
  const [windowsPaths, setWindowsPaths] = useState<DetectedWindowsPath[]>([]);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const reload = useCallback(async () => {
    try {
      setStore(await invoke<ProfilesStore>("list_profiles"));
    } catch (error) {
      console.error("Failed to load profiles:", error);
    }
  }, []);

  const scanWindowsPaths = useCallback(async () => {
    try {
      setWindowsPaths(await invoke<DetectedWindowsPath[]>("detect_windows_presets"));
    } catch (error) {
      console.error("Failed to scan Windows presets:", error);
    }
  }, []);

  useEffect(() => {
    void reload();
    void scanWindowsPaths();
    let unlisten: (() => void) | undefined;
    void listen("profiles-updated", () => void reload()).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [reload, scanWindowsPaths]);

  const reportImport = useCallback(
    (report: ImportReport) => {
      setStore(report.store);
      if (report.errors.length > 0 && report.imported_count === 0) {
        showToast(translate(language, "toast.importFailed", { error: report.errors[0] }), "error", 5000);
      } else if (report.errors.length > 0) {
        showToast(
          translate(language, "toast.importPartial", {
            count: report.imported_count,
            errors: report.errors.length,
            skipped: report.skipped.length,
          }),
          "info",
          5000
        );
      } else if (report.imported_count > 0) {
        const key = report.skipped.length > 0 ? "toast.importSuccessSkipped" : "toast.importSuccess";
        showToast(
          translate(language, key, { count: report.imported_count, skipped: report.skipped.length }),
          "success",
          3500
        );
      } else {
        showToast(translate(language, "toast.importNone"), "info", 3500);
      }
    },
    [language, showToast]
  );

  const saveCurrent = useCallback(
    async (name: string, includeSbx: boolean, includeEq: boolean, targetId?: string): Promise<boolean> => {
      try {
        const next = await invoke<ProfilesStore>("save_current_profile", {
          name,
          includeSbx,
          includeEq,
          targetId: targetId ?? null,
        });
        setStore(next);
        const key = targetId ? "toast.profileUpdated" : "toast.profileSaved";
        showToast(translate(language, key, { name: name.trim() }), "success", 3000);
        return true;
      } catch (error) {
        showToast(translate(language, "toast.profileSaveFailed", { error: String(error) }), "error", 4500);
        return false;
      }
    },
    [language, showToast]
  );

  const applyProfile = useCallback(
    async (id: string): Promise<boolean> => {
      setApplyingId(id);
      try {
        const next = await invoke<ProfilesStore>("apply_profile", { id });
        setStore(next);
        const applied = next.profiles.find((p) => p.id === id);
        showToast(translate(language, "toast.profileApplied", { name: applied?.name ?? id }), "success", 2500);
        return true;
      } catch (error) {
        showToast(translate(language, "toast.profileApplyFailed", { error: String(error) }), "error", 4500);
        return false;
      } finally {
        setApplyingId(null);
      }
    },
    [language, showToast]
  );

  const renameProfile = useCallback(
    async (id: string, name: string): Promise<boolean> => {
      try {
        const next = await invoke<ProfilesStore>("rename_profile", { id, name });
        setStore(next);
        showToast(translate(language, "toast.profileRenamed", { name: name.trim() }), "success", 2500);
        return true;
      } catch (error) {
        showToast(translate(language, "toast.profileRenameFailed", { error: String(error) }), "error", 4000);
        return false;
      }
    },
    [language, showToast]
  );

  const deleteProfile = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        setStore(await invoke<ProfilesStore>("delete_profile", { id }));
        showToast(translate(language, "toast.profileDeleted"), "success", 2500);
        return true;
      } catch (error) {
        showToast(translate(language, "toast.profileDeleteFailed", { error: String(error) }), "error", 4000);
        return false;
      }
    },
    [language, showToast]
  );

  const importDialog = useCallback(
    async (mode: "files" | "folder") => {
      setImporting(true);
      try {
        const report = await invoke<ImportReport | null>("import_profiles_dialog", { mode });
        if (report) reportImport(report);
      } catch (error) {
        showToast(translate(language, "toast.importFailed", { error: String(error) }), "error", 5000);
      } finally {
        setImporting(false);
      }
    },
    [language, reportImport, showToast]
  );

  const importFromPath = useCallback(
    async (path: string) => {
      setImporting(true);
      try {
        reportImport(await invoke<ImportReport>("import_profiles_from_path", { path }));
      } catch (error) {
        showToast(translate(language, "toast.importFailed", { error: String(error) }), "error", 5000);
      } finally {
        setImporting(false);
      }
    },
    [language, reportImport, showToast]
  );

  const exportProfile = useCallback(
    async (id?: string) => {
      try {
        const savedPath = await invoke<string | null>("export_profile_dialog", { id: id ?? null });
        if (savedPath) {
          showToast(translate(language, "toast.profileExported", { path: savedPath }), "success", 3500);
        }
      } catch (error) {
        showToast(translate(language, "toast.profileExportFailed", { error: String(error) }), "error", 4500);
      }
    },
    [language, showToast]
  );

  return {
    store,
    windowsPaths,
    applyingId,
    importing,
    reload,
    scanWindowsPaths,
    saveCurrent,
    applyProfile,
    renameProfile,
    deleteProfile,
    importDialog,
    importFromPath,
    exportProfile,
  };
}
