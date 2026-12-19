import { EffectControl } from "../components/controls/EffectControl";
import { ProfileQuickBar } from "../components/controls/ProfileQuickBar";
import { SelectControl } from "../components/controls/SelectControl";
import { ToggleControl } from "../components/controls/ToggleControl";
import { DeviceRequired } from "../components/ui/DeviceRequired";
import { SettingsPage } from "../components/ui/SettingsPage";
import { SettingsSection } from "../components/ui/SettingsSection";
import { Tooltip } from "../components/ui/Tooltip";
import type { DeviceSettingsActions } from "../hooks/useDeviceSettings";
import type { ProfilesActions } from "../hooks/useProfiles";
import { useI18n, type TranslationKey } from "../i18n";
import { DECODER_MODES, SBX_EFFECTS, type G6Settings } from "../types/g6";

interface SoundPageProps {
  settings: G6Settings | null;
  actions: DeviceSettingsActions;
  profiles: ProfilesActions;
  onGoToStatus: () => void;
  onGoToProfiles: () => void;
}

export function SoundPage({ settings, actions, profiles, onGoToStatus, onGoToProfiles }: SoundPageProps) {
  const { t } = useI18n();
  return (
    <>
      <DeviceRequired settings={settings} onGoToStatus={onGoToStatus}>
        {settings && (
          <SettingsPage>
            <ProfileQuickBar profiles={profiles} mode="sbx" onManage={onGoToProfiles} />
            <SettingsSection title={t("sound.output")}>
              <div class="control-row">
                <span class="control-label">{t("sound.playingOn")}</span>
                <span class="control-value">
                  {t(settings.output === "Speakers" ? "common.speakers" : "common.headphones")}
                </span>
                <Tooltip
                  text={t(
                    settings.output === "Speakers" ? "sound.switchToHeadphonesTip" : "sound.switchToSpeakersTip"
                  )}
                >
                  <button onClick={actions.toggleOutput} class="btn-compact">
                    {t("common.switch")}
                  </button>
                </Tooltip>
              </div>
            </SettingsSection>

            <SettingsSection title={t("sound.decoder")}>
              <SelectControl
                label={t("sound.dynamicRange")}
                description={t("sound.dynamicRangeDesc")}
                value={settings.decoder_mode}
                options={DECODER_MODES.map(({ id }) => ({
                  id,
                  name: t(`sound.decoder.${id}` as TranslationKey),
                }))}
                onChange={actions.setDecoderMode}
              />
            </SettingsSection>

            <SettingsSection title={t("sound.sbx")}>
              <ToggleControl
                label={t("sound.sbx")}
                checked={settings.sbx_enabled}
                description={t("sound.sbxDesc")}
                onChange={actions.setSbxEnabled}
              />
              <ToggleControl
                label={t("sound.scoutMode")}
                checked={settings.scout_mode_enabled}
                description={t("sound.scoutModeDesc")}
                onChange={actions.setScoutModeEnabled}
              />
              {SBX_EFFECTS.map((effect) => (
                <EffectControl
                  key={effect.id}
                  name={t(`sound.effect.${effect.id}.name` as TranslationKey)}
                  description={t(`sound.effect.${effect.id}.desc` as TranslationKey)}
                  enabled={settings.effects[effect.id].enabled}
                  level={settings.effects[effect.id].level}
                  onToggle={(enabled) => actions.setEffectEnabled(effect.id, enabled)}
                  onLevelChange={(level) => actions.setEffectLevel(effect.id, level)}
                  disabled={!settings.sbx_enabled}
                />
              ))}
            </SettingsSection>
          </SettingsPage>
        )}
      </DeviceRequired>
    </>
  );
}
