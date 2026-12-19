import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/shell.css";
import "./styles/sections.css";
import "./styles/controls.css";
import "./styles/profiles.css";
import "./styles/responsive.css";
import { AppShell } from "./components/shell/AppShell";
import { ToastHost } from "./components/toast/ToastHost";
import { UpdateModal } from "./components/shell/UpdateModal";
import { useAppPreferences } from "./hooks/useAppPreferences";
import { useDeviceConnection } from "./hooks/useDeviceConnection";
import { useDeviceSettings } from "./hooks/useDeviceSettings";
import { useMixer } from "./hooks/useMixer";
import { useProfiles } from "./hooks/useProfiles";
import { useRoute } from "./hooks/useRoute";
import { useUiInteractionLogger } from "./hooks/useUiInteractionLogger";
import { useToastManager } from "./hooks/useToastManager";
import { useUpdates } from "./hooks/useUpdates";
import { useWindowControls } from "./hooks/useWindowControls";
import { I18nProvider } from "./i18n";
import { AppSettingsPage } from "./pages/AppSettingsPage";
import { DevicePage } from "./pages/DevicePage";
import { EqPage } from "./pages/EqPage";
import { MicPage } from "./pages/MicPage";
import { ProfilesPage } from "./pages/ProfilesPage";
import { SoundPage } from "./pages/SoundPage";
import { StatusPage } from "./pages/StatusPage";

function App() {
  const { toast, showToast, dismissToast, pauseToast, resumeToast } = useToastManager();
  const { activeTab, navigate } = useRoute();
  const preferences = useAppPreferences(showToast);
  const { language } = preferences;
  const connection = useDeviceConnection(showToast, language);
  const deviceSettings = useDeviceSettings({ showToast, language });
  const mixer = useMixer(showToast, language);
  const profiles = useProfiles(showToast, language);
  const updates = useUpdates(showToast, language);
  const windowControls = useWindowControls(showToast);
  useUiInteractionLogger();

  const { connected, settings } = connection;
  const goToStatus = () => navigate("status");
  const goToProfiles = () => navigate("profiles");

  return (
    <I18nProvider language={language}>
      <AppShell
        activeTab={activeTab}
        isMaximized={windowControls.isMaximized}
        onNavigate={navigate}
        onMinimize={windowControls.handleMinimize}
        onToggleMaximize={windowControls.handleToggleMaximize}
        onClose={windowControls.handleClose}
        onTitleBarMouseDown={windowControls.handleTitleBarMouseDown}
        onTitleBarDoubleClick={windowControls.handleTitleBarDoubleClick}
        onResizeMouseDown={windowControls.handleResizeMouseDown}
      >
        <main class="container">
          {activeTab === "status" && (
            <StatusPage
              connected={connected}
              status={connection.status}
              appVersion={preferences.appVersion}
              permissionError={connection.permissionError}
              settings={settings}
              onSetupPermissions={connection.setupUsbPermissions}
              showUpdatePill={updates.updateAvailable}
              onOpenUpdateModal={() => updates.setShowUpdateModal(true)}
            />
          )}

          {activeTab === "profiles" && (
            <ProfilesPage settings={settings} profiles={profiles} />
          )}

          {activeTab === "sound" && (
            <SoundPage
              settings={settings}
              actions={deviceSettings}
              profiles={profiles}
              onGoToStatus={goToStatus}
              onGoToProfiles={goToProfiles}
            />
          )}

          {activeTab === "eq" && (
            <EqPage
              settings={settings}
              actions={deviceSettings}
              profiles={profiles}
              onGoToStatus={goToStatus}
              onGoToProfiles={goToProfiles}
            />
          )}

          {activeTab === "mic" && (
            <MicPage
              settings={settings}
              mixer={mixer}
              actions={deviceSettings}
              onGoToStatus={goToStatus}
            />
          )}

          {activeTab === "device" && (
            <DevicePage settings={settings} actions={deviceSettings} onGoToStatus={goToStatus} />
          )}

          {activeTab === "settings" && (
            <AppSettingsPage
              preferences={preferences}
              updates={updates}
              connection={connection}
              showToast={showToast}
            />
          )}
        </main>

        {updates.showUpdateModal && <UpdateModal updates={updates} />}

        <ToastHost toast={toast} onDismiss={dismissToast} onPause={pauseToast} onResume={resumeToast} />
      </AppShell>
    </I18nProvider>
  );
}

export default App;
