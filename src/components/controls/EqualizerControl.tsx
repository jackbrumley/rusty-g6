import { useI18n, type TranslationKey } from "../../i18n";
import { EQ_GAIN_STEP_DB, EQ_PREAMP_LIMIT_DB, type EqualizerSettings } from "../../types/g6";
import { EqualizerGraph } from "./EqualizerGraph";
import { EQ_PRESETS, matchingPreset } from "./eqPresets";
import { SettingsPage } from "../ui/SettingsPage";
import { SettingsSection } from "../ui/SettingsSection";
import { SelectControl } from "./SelectControl";
import { SliderControl } from "./SliderControl";
import { ToggleControl } from "./ToggleControl";

interface EqualizerControlProps {
  equalizer: EqualizerSettings;
  onSetEnabled: (enabled: boolean) => void;
  onSetPreamp: (gainDb: number) => void;
  onSetBand: (band: number, gainDb: number) => void;
  onSetBands: (gainsDb: number[]) => void;
}

const formatDb = (gainDb: number) => `${gainDb > 0 ? "+" : ""}${gainDb.toFixed(1)} dB`;

export function EqualizerControl({
  equalizer,
  onSetEnabled,
  onSetPreamp,
  onSetBand,
  onSetBands,
}: EqualizerControlProps) {
  const { t } = useI18n();
  const enabled = equalizer.enabled;
  const preset = matchingPreset(equalizer.band_gains_db);

  const choosePreset = (id: string) => {
    const chosen = EQ_PRESETS.find((candidate) => candidate.id === id);
    if (chosen) {
      onSetBands(chosen.gainsDb);
    }
  };

  return (
    <SettingsPage>
      <SettingsSection title={t("eq.title")}>
        <ToggleControl
          label={t("eq.title")}
          checked={enabled}
          onChange={onSetEnabled}
        />
        <SelectControl
          label={t("eq.preset")}
          value={preset?.id ?? null}
          placeholder={t("common.custom")}
          options={EQ_PRESETS.map(({ id }) => ({ id, name: t(`eq.preset.${id}` as TranslationKey) }))}
          onChange={choosePreset}
        />
        <SliderControl
          label={t("eq.preamp")}
          value={equalizer.preamp_db}
          min={-EQ_PREAMP_LIMIT_DB}
          max={EQ_PREAMP_LIMIT_DB}
          step={EQ_GAIN_STEP_DB}
          formatValue={formatDb}
          description={t("eq.preampDesc")}
          onChange={onSetPreamp}
        />
      </SettingsSection>

      <SettingsSection title={t("eq.curve")}>
        <EqualizerGraph gainsDb={equalizer.band_gains_db} onSetBand={onSetBand} />
        <p class="info-note eq-hint">{t("eq.hint")}</p>
      </SettingsSection>
    </SettingsPage>
  );
}
