import { ColorControl } from "../components/controls/ColorControl";
import { SelectControl } from "../components/controls/SelectControl";
import { ToggleControl } from "../components/controls/ToggleControl";
import { DeviceRequired } from "../components/ui/DeviceRequired";
import { SettingsPage } from "../components/ui/SettingsPage";
import { SettingsSection } from "../components/ui/SettingsSection";
import type { DeviceSettingsActions } from "../hooks/useDeviceSettings";
import { useI18n, type TranslationKey } from "../i18n";
import { DIGITAL_FILTERS, type G6Settings } from "../types/g6";

interface DevicePageProps {
  settings: G6Settings | null;
  actions: DeviceSettingsActions;
  onGoToStatus: () => void;
}

export function DevicePage({ settings, actions, onGoToStatus }: DevicePageProps) {
  const { t } = useI18n();
  return (
    <>
      <DeviceRequired settings={settings} onGoToStatus={onGoToStatus}>
        {settings && (
          <SettingsPage>
            <SettingsSection title={t("device.playback")}>
              <ToggleControl
                label={t("device.directMode")}
                description={t("device.directModeDesc")}
                checked={settings.direct_mode}
                onChange={(enabled) => actions.setDeviceFlag("direct_mode", enabled)}
              />
              <ToggleControl
                label={t("device.spdifDirect")}
                description={t("device.spdifDirectDesc")}
                checked={settings.spdif_out_direct}
                onChange={(enabled) => actions.setDeviceFlag("spdif_out_direct", enabled)}
              />
            </SettingsSection>

            <SettingsSection title={t("device.dac")}>
              <SelectControl
                label={t("device.filter")}
                description={t("device.filterDesc")}
                value={settings.digital_filter}
                options={DIGITAL_FILTERS.map(({ id }) => ({
                  id,
                  name: t(`device.filter.${id}.name` as TranslationKey),
                  description: t(`device.filter.${id}.desc` as TranslationKey),
                }))}
                onChange={actions.setDacFilter}
              />
            </SettingsSection>

            <SettingsSection title={t("device.lighting")}>
              <ToggleControl
                label={t("device.lightingToggle")}
                description={t("device.lightingDesc")}
                checked={settings.lighting.enabled}
                onChange={actions.setLightingEnabled}
              />
              <ColorControl
                label={t("device.colour")}
                color={settings.lighting.color}
                onChange={actions.setLightingColor}
                disabled={!settings.lighting.enabled}
              />
            </SettingsSection>
          </SettingsPage>
        )}
      </DeviceRequired>
    </>
  );
}
