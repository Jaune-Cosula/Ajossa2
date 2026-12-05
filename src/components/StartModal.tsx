import React, { useRef, useState } from 'react';
import { BookOpen, Map as MapIcon, Upload } from 'lucide-react';
import { LanguageSwitcher, useI18n } from '../i18n';
import {
  getDogBreedLoc,
  getDogDescriptionLoc,
  getDogSkillsLoc,
  getExperienceLevelLoc,
  getMapPresetLoc,
  getWeatherLoc,
  getWindDirectionLoc,
} from '../i18n/simTranslator';
import { KennelState } from '../sim/kennel';
import { SavedSession } from '../sim/saveFiles';
import { MAP_PRESETS } from '../sim/terrain';
import { HuntMode, KennelDog, MapPresetId, WeatherPreset } from '../sim/types';
import { WEATHER_PRESETS } from '../sim/weather';
import { KennelBoard } from './KennelModal';

interface StartModalProps {
  seed: number;
  onSeedChange: (seed: number) => void;
  selectedMode: HuntMode;
  onModeChange: (mode: HuntMode) => void;
  selectedMapId: MapPresetId;
  onMapChange: (mapId: MapPresetId) => void;
  selectedWeatherId: string;
  onWeatherChange: (weather: WeatherPreset) => void;
  kennel: KennelState;
  onUpdateKennel: (next: KennelState) => void;
  autoShoot: boolean;
  onAutoShootChange: (val: boolean) => void;
  onImportFile: (file: File) => void;
  onImportSession: (session: SavedSession, activeDog?: KennelDog) => void;
  importFeedback?: { ok: boolean; text: string } | null;
  onStart: () => void;
  onResume?: () => void;
}

export const StartModal: React.FC<StartModalProps> = ({
  seed,
  onSeedChange,
  selectedMode,
  onModeChange,
  selectedMapId,
  onMapChange,
  selectedWeatherId,
  onWeatherChange,
  kennel,
  onUpdateKennel,
  autoShoot,
  onAutoShootChange,
  onImportFile,
  onImportSession,
  importFeedback,
  onStart,
  onResume,
}) => {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'LAHTO' | 'TARHA'>('LAHTO');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectedWeather = WEATHER_PRESETS.find((w) => w.id === selectedWeatherId) ?? WEATHER_PRESETS[0];
  const selectedKennelDog =
    kennel.dogs.find((d) => d.id === kennel.selectedDogId) ?? kennel.dogs[0];
  const verbalSkills = getDogSkillsLoc(selectedKennelDog.traits, lang);
  const dogDesc = getDogDescriptionLoc(selectedKennelDog.traits, lang);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#141A16]/65 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#D4D9D2] bg-[#FAFBF9] shadow-xl">
        <div className="shrink-0 border-b border-[#E3E7E1] px-5 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-[#1A201C] sm:text-2xl">
                Ajossa
              </h1>
              <span className="text-xs font-medium text-[#5A655E]">
                {t.appSubtitle}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <LanguageSwitcher />
              <div className="flex rounded-lg border border-[#D4D9D2] bg-[#EFF2ED] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setTab('LAHTO')}
                  className={`rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                    tab === 'LAHTO' ? 'bg-white text-[#1A201C] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
                  }`}
                >
                  {t.tabLaunch}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('TARHA')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                    tab === 'TARHA' ? 'bg-white text-[#1A201C] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#2F5233]" />
                  <span>{t.tabKennel(kennel.dogs.length)}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {tab === 'TARHA' ? (
            <KennelBoard
              kennel={kennel}
              onUpdateKennel={onUpdateKennel}
              onSelectForHunt={(dogId) => {
                onUpdateKennel({ ...kennel, selectedDogId: dogId });
              }}
              onImportSession={onImportSession}
              allowSelection
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {/* Vasen sarake: Päivän muoto, kartta, sääolosuhteet ja siemenluku */}
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#3C463F]">
                    {t.huntModeLabel}
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-[#D4D9D2] bg-[#EFF2ED] p-1 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => onModeChange('METSASTYS')}
                      className={`rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                        selectedMode === 'METSASTYS'
                          ? 'bg-white text-[#1A201C] shadow-xs'
                          : 'text-[#5A655E] hover:text-[#1A201C]'
                      }`}
                    >
                      {t.modeHuntBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => onModeChange('AJOKOE')}
                      className={`rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                        selectedMode === 'AJOKOE'
                          ? 'bg-white text-[#2F5233] shadow-xs'
                          : 'text-[#5A655E] hover:text-[#1A201C]'
                      }`}
                    >
                      {t.modeTrialBtn}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#3C463F]">
                    <MapIcon className="h-3.5 w-3.5 text-[#2F5233]" />
                    <span>{t.selectMapLabel}</span>
                  </label>
                  <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {MAP_PRESETS.map((m, idx) => {
                      const active = m.id === selectedMapId;
                      const loc = getMapPresetLoc(m.id, lang, m.nameFi, m.subtitleFi, m.descriptionFi);
                      const spanFull = MAP_PRESETS.length % 2 === 1 && idx === MAP_PRESETS.length - 1;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onMapChange(m.id)}
                          className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                            spanFull ? 'sm:col-span-2' : ''
                          } ${
                            active
                              ? 'border-[#2F5233] bg-[#EDF3EE] text-[#1A201C]'
                              : 'border-[#E1E5DF] bg-white text-[#3C463F] hover:border-[#BFC7BD]'
                          }`}
                        >
                          <div className="text-xs font-semibold sm:text-sm">{loc.name}</div>
                          <div className="text-[11px] font-medium text-[#2F5233]">{loc.subtitle}</div>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#5A655E]">{loc.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3C463F]">
                    {t.selectWeatherLabel}
                  </label>
                  <div className="mt-2 space-y-1.5">
                    {WEATHER_PRESETS.map((w) => {
                      const active = w.id === selectedWeather.id;
                      const wLoc = getWeatherLoc(w.id, lang, w.nameFi, w.descriptionFi);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => onWeatherChange(w)}
                          className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#2F5233] bg-[#EDF3EE] text-[#1A201C]'
                              : 'border-[#E1E5DF] bg-white text-[#3C463F] hover:border-[#BFC7BD]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold sm:text-sm">
                            <span>{wLoc.name}</span>
                            <span className="font-mono text-xs text-[#4C5850]">
                              {w.temperatureC > 0 ? `+${w.temperatureC}` : w.temperatureC} °C
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#5A655E]">{wLoc.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-[#E1E5DF] bg-white p-3">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="seed-input" className="text-xs font-semibold text-[#3C463F]">
                      {t.seedLabel}
                    </label>
                    <button
                      type="button"
                      onClick={() => onSeedChange(Math.floor(100000 + Math.random() * 899999))}
                      className="text-xs font-medium text-[#2F5233] hover:underline"
                    >
                      {t.rollNewSeed}
                    </button>
                  </div>
                  <input
                    id="seed-input"
                    type="number"
                    value={seed}
                    onChange={(e) => onSeedChange(Number(e.target.value) || 194501)}
                    className="mt-1.5 w-full rounded-md border border-[#D4D9D2] bg-[#FAFBF9] px-3 py-1.5 font-mono text-sm text-[#1A201C] focus:border-[#2F5233] focus:outline-none"
                  />
                </div>

                <div className="rounded-lg border border-[#E1E5DF] bg-white p-3.5 text-xs text-[#434D46]">
                  <div className="font-semibold text-[#1A201C]">{t.dayConditionsTitle}</div>
                  <div className="mt-1.5 grid grid-cols-2 gap-y-1">
                    <span>{t.humidity}: {Math.round(selectedWeather.humidity * 100)} %</span>
                    <span>{t.snowDepth}: {selectedWeather.snowDepthCm} cm</span>
                    <span>
                      {t.wind}: {getWindDirectionLoc(selectedWeather.windDirRad, lang)} {selectedWeather.windSpeedMs.toFixed(1)} m/s
                    </span>
                    <span>{t.rain}: {selectedWeather.rainIntensity > 0 ? t.rainYes : t.rainNo}</span>
                  </div>
                </div>

                {selectedMode === 'AJOKOE' ? (
                  <div className="rounded-lg border border-[#2F5233]/35 bg-[#EDF3EE] p-3.5 text-xs leading-relaxed text-[#234127]">
                    {t.trialRulesSummary}
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#E1E5DF] bg-white p-3.5 text-xs transition-colors hover:border-[#BFC7BD]">
                    <input
                      type="checkbox"
                      checked={autoShoot}
                      onChange={(e) => onAutoShootChange(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#2F5233]"
                    />
                    <div>
                      <div className="font-semibold text-[#1A201C]">{t.autoShootLabel}</div>
                      <p className="mt-0.5 leading-snug text-[#5A655E]">{t.autoShootHint}</p>
                    </div>
                  </label>
                )}
              </div>

              {/* Oikea sarake: Koiran valinta tarhasta (sanalliset taidot) */}
              <div className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-[#3C463F]">
                      {t.chooseDogFromKennel}
                    </label>
                    <button
                      type="button"
                      onClick={() => setTab('TARHA')}
                      className="text-xs font-medium text-[#2F5233] hover:underline"
                    >
                      {t.manageKennel}
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {kennel.dogs.map((kDog) => {
                      const active = kDog.id === selectedKennelDog.id;
                      const barkMin = Math.round(kDog.totalBarkingDriveTimeSec / 60);
                      return (
                        <button
                          key={kDog.id}
                          type="button"
                          onClick={() => onUpdateKennel({ ...kennel, selectedDogId: kDog.id })}
                          className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#2F5233] bg-[#EDF3EE] text-[#1A201C]'
                              : 'border-[#E1E5DF] bg-white text-[#3C463F] hover:border-[#BFC7BD]'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-1">
                            <span className="text-xs font-semibold sm:text-sm">{kDog.traits.name}</span>
                            <span className="font-mono text-[11px] text-[#5A655E]">
                              {t.ageYearsShort(kDog.traits.ageYears)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5A655E]">
                            {getExperienceLevelLoc(kDog.traits.experience, lang)}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#66726A] tabular-nums">
                            {t.huntsAndDriveShort(kDog.huntsCount, barkMin)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-[#E1E5DF] bg-white p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-[#1A201C]">
                      {selectedKennelDog.traits.name} · {getDogBreedLoc(selectedKennelDog.traits.breed, lang)}
                    </h2>
                    <span className="text-xs text-[#5A655E]">
                      {getExperienceLevelLoc(selectedKennelDog.traits.experience, lang)}
                    </span>
                  </div>
                  {dogDesc && (
                    <p className="mt-1 text-xs leading-relaxed text-[#5A655E]">
                      {dogDesc}
                    </p>
                  )}

                  <div className="mt-2.5 grid grid-cols-1 gap-y-1.5 border-t border-[#ECEFE9] pt-2.5 text-xs sm:grid-cols-2 sm:gap-x-4">
                    {verbalSkills.map((sk) => (
                      <div key={sk.key}>
                        <div className="text-[11px] text-[#5A655E]">{sk.label}</div>
                        <div className="font-medium text-[#1A201C]">{sk.rating}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E3E7E1] bg-[#FAFBF9] px-5 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onImportFile(file);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-[#C6CDC4] bg-white px-3.5 py-2 text-xs font-semibold text-[#28312B] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-[#2F5233]" />
              <span>{t.loadGameFileBtn}</span>
            </button>
            {importFeedback && (
              <span
                className={`text-xs font-medium ${
                  importFeedback.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {importFeedback.text}
              </span>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto">
            {onResume && (
              <button
                type="button"
                onClick={onResume}
                className="w-full rounded-lg border border-[#C6CDC4] bg-white px-5 py-2.5 text-sm font-semibold text-[#1A201C] transition-colors hover:bg-[#F2F4F0] sm:w-auto whitespace-nowrap"
              >
                {t.resumeHuntBtn}
              </button>
            )}
            <button
              type="button"
              onClick={onStart}
              className="w-full rounded-lg bg-[#2F5233] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#254229] sm:w-auto whitespace-nowrap"
            >
              {selectedMode === 'AJOKOE'
                ? t.startTrialBtn(selectedKennelDog.traits.name)
                : t.startHuntBtn(selectedKennelDog.traits.name)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
