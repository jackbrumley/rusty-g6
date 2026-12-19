import { EffectControl } from "../components/controls/EffectControl";
import { MIC_EQ_PRESETS, matchingMicPreset } from "../components/controls/eqPresets";
import { SelectControl } from "../components/controls/SelectControl";
import { SliderControl } from "../components/controls/SliderControl";
import { ToggleControl } from "../components/controls/ToggleControl";
import { VOICE_MORPH_PRESETS, matchingVoiceMorphPreset } from "../components/controls/voiceMorphPresets";
import { DeviceRequired } from "../components/ui/DeviceRequired";
import { SettingsPage } from "../components/ui/SettingsPage";
import { SettingsSection } from "../components/ui/SettingsSection";
import { IS_LINUX } from "../app/platform";
import type { DeviceSettingsActions } from "../hooks/useDeviceSettings";
import type { Mixer } from "../hooks/useMixer";
import { useI18n, type TranslationKey } from "../i18n";
import { MIC_SWITCHES, RECORDING_SOURCES, type G6Settings, type VoiceMorph } from "../types/g6";

const VOICE_MORPH_OFF = "off";

function voiceMorphChoice(voiceMorph: VoiceMorph): string | null {
  if (!voiceMorph.enabled) {
    return VOICE_MORPH_OFF;
  }
  return matchingVoiceMorphPreset(voiceMorph.values)?.id ?? null;
}

interface MicPageProps {
  settings: G6Settings | null;
  mixer: Mixer;
  actions: DeviceSettingsActions;
  onGoToStatus: () => void;
}

export function MicPage({ settings, mixer, actions, onGoToStatus }: MicPageProps) {
  const { t } = useI18n();
  const voiceChoices = [
    { id: VOICE_MORPH_OFF, name: t("mic.voice.off.name"), description: t("mic.voice.off.desc") },
    ...VOICE_MORPH_PRESETS.map((preset) => ({
      id: preset.id,
      name: t(`mic.voice.${preset.id}.name` as TranslationKey),
      description: t(`mic.voice.${preset.id}.desc` as TranslationKey),
    })),
  ];

  return (
    <>
      <DeviceRequired settings={settings} onGoToStatus={onGoToStatus}>
        {settings && (
          <SettingsPage>
            <SettingsSection title={t("mic.input")}>
              {IS_LINUX ? (
                <SelectControl
                  label={t("mic.source")}
                  description={t("mic.sourceDesc")}
                  value={mixer.recordingSource}
                  placeholder={t("common.loading")}
                  options={RECORDING_SOURCES.map(({ id }) => ({
                    id,
                    name: t(`mic.source.${id}` as TranslationKey),
                  }))}
                  onChange={mixer.setRecordingSource}
                  disabled={mixer.recordingSource === null}
                />
              ) : (
                <p class="info-note">{t("mic.windowsSourceNote")}</p>
              )}
              {IS_LINUX && mixer.micLevel && (
                <SliderControl
                  label={t("mic.level")}
                  value={mixer.micLevel.level_db}
                  description={t("mic.levelDesc")}
                  min={mixer.micLevel.min_db}
                  max={mixer.micLevel.max_db}
                  step={1}
                  onChange={mixer.setMicLevel}
                  formatValue={(levelDb) => `${levelDb > 0 ? "+" : ""}${levelDb.toFixed(1)} dB`}
                />
              )}
              <SliderControl
                label={t("mic.boost")}
                value={settings.microphone_boost_db ?? 0}
                disabled={settings.microphone_boost_db === null}
                description={t("mic.boostDesc")}
                min={0}
                max={30}
                step={10}
                onChange={actions.setMicrophoneBoost}
                formatValue={(dbValue) =>
                  settings.microphone_boost_db === null ? t("common.unknown") : `+${dbValue} dB`
                }
              />
            </SettingsSection>

            {IS_LINUX && mixer.micMonitoring && (
              <SettingsSection title={t("mic.monitoring")}>
                <ToggleControl
                  label={t("mic.hearYourself")}
                  description={t("mic.hearYourselfDesc")}
                  checked={mixer.micMonitoring.enabled}
                  onChange={(enabled) => mixer.setMicMonitoring(enabled, mixer.micMonitoring!.level_db)}
                />
                <SliderControl
                  label={t("mic.monitoringLevel")}
                  value={mixer.micMonitoring.level_db}
                  min={mixer.micMonitoring.min_db}
                  max={mixer.micMonitoring.max_db}
                  step={1}
                  disabled={!mixer.micMonitoring.enabled}
                  onChange={(levelDb) => mixer.setMicMonitoring(true, levelDb)}
                  formatValue={(levelDb) => `${levelDb > 0 ? "+" : ""}${levelDb.toFixed(1)} dB`}
                />
              </SettingsSection>
            )}

            <SettingsSection title={t("mic.processing")}>
              <EffectControl
                name={t("mic.noiseReduction")}
                description={t("mic.noiseReductionDesc")}
                enabled={settings.mic_processing.noise_reduction}
                level={settings.mic_processing.noise_reduction_level}
                onToggle={(enabled) => actions.setMicSwitch("noise_reduction", enabled)}
                onLevelChange={actions.setNoiseReductionLevel}
              />
              {MIC_SWITCHES.map((micSwitch) => (
                <ToggleControl
                  key={micSwitch.id}
                  label={t(`mic.switch.${micSwitch.id}.name` as TranslationKey)}
                  description={t(`mic.switch.${micSwitch.id}.desc` as TranslationKey)}
                  checked={settings.mic_processing[micSwitch.id]}
                  onChange={(enabled) => actions.setMicSwitch(micSwitch.id, enabled)}
                />
              ))}
              <SelectControl
                label={t("mic.eqPreset")}
                description={t("mic.eqPresetDesc")}
                value={matchingMicPreset(settings.mic_processing.equalizer_gains_db)?.id ?? null}
                placeholder={t("common.custom")}
                options={MIC_EQ_PRESETS.map((preset) => ({
                  id: preset.id,
                  name: t(`mic.eqPreset.${preset.id}.name` as TranslationKey),
                  description: t(`mic.eqPreset.${preset.id}.desc` as TranslationKey),
                }))}
                onChange={(id) => {
                  const preset = MIC_EQ_PRESETS.find((candidate) => candidate.id === id);
                  if (preset) {
                    actions.setMicEqBands(preset.gainsDb);
                  }
                }}
                disabled={!settings.mic_processing.equalizer}
              />
            </SettingsSection>

            <SettingsSection title={t("mic.voiceMorph")}>
              <SelectControl
                label={t("mic.voice")}
                description={t("mic.voiceDesc")}
                value={voiceMorphChoice(settings.mic_processing.voice_morph)}
                placeholder={t("common.custom")}
                options={voiceChoices}
                onChange={async (id) => {
                  const preset = VOICE_MORPH_PRESETS.find((candidate) => candidate.id === id);
                  if (!preset) {
                    await actions.setVoiceMorphEnabled(false);
                    return;
                  }
                  if ((await actions.setVoiceMorphValues(preset.values)) && !settings.mic_processing.voice_morph.enabled) {
                    await actions.setVoiceMorphEnabled(true);
                  }
                }}
              />
            </SettingsSection>
          </SettingsPage>
        )}
      </DeviceRequired>
    </>
  );
}
