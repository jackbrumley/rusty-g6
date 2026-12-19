import { EqualizerControl } from "../components/controls/EqualizerControl";
import { ProfileQuickBar } from "../components/controls/ProfileQuickBar";
import { DeviceRequired } from "../components/ui/DeviceRequired";
import type { DeviceSettingsActions } from "../hooks/useDeviceSettings";
import type { ProfilesActions } from "../hooks/useProfiles";
import type { G6Settings } from "../types/g6";

interface EqPageProps {
  settings: G6Settings | null;
  actions: DeviceSettingsActions;
  profiles: ProfilesActions;
  onGoToStatus: () => void;
  onGoToProfiles: () => void;
}

export function EqPage({ settings, actions, profiles, onGoToStatus, onGoToProfiles }: EqPageProps) {
  return (
    <>
      <DeviceRequired settings={settings} onGoToStatus={onGoToStatus}>
        {settings && (
          <>
            <ProfileQuickBar profiles={profiles} mode="eq" onManage={onGoToProfiles} />
            <EqualizerControl
              equalizer={settings.equalizer}
              onSetEnabled={actions.setEqEnabled}
              onSetPreamp={actions.setEqPreamp}
              onSetBand={actions.setEqBand}
              onSetBands={actions.setEqBands}
            />
          </>
        )}
      </DeviceRequired>
    </>
  );
}
