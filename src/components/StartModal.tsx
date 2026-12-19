import React, { useRef, useState } from 'react';
import { BookOpen, Calendar, Download, HelpCircle, Map as MapIcon, RotateCcw, Upload } from 'lucide-react';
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
import {
  CareerState,
  estimateTotalSeasonWeeks,
  formatCareerDateLoc,
  getCareerSeasonProgressPct,
  getSeasonLabel,
} from '../sim/career';
import { KennelState } from '../sim/kennel';
import { exportCareerToFile, SavedSession } from '../sim/saveFiles';
import { MAP_PRESETS } from '../sim/terrain';
import { HuntMode, KennelDog, MapPresetId, PlayStyle, WeatherPreset } from '../sim/types';
import { WEATHER_PRESETS } from '../sim/weather';
import { KennelBoard } from './KennelModal';

interface StartModalProps {
  playStyle: PlayStyle;
  onPlayStyleChange: (style: PlayStyle) => void;
  career: CareerState;
  onResetCareer: () => void;
  onDismissSeasonEnd: () => void;
  onImportCareer?: (career: CareerState) => void;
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
  isStarting?: boolean;
  onStart: () => void;
  onResume?: () => void;
  onOpenGuide?: () => void;
}

function formatMinuteClock(totalMin: number): string {
  const hh = Math.floor(totalMin / 60) % 24;
  const mm = Math.round(totalMin % 60) % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export const StartModal: React.FC<StartModalProps> = ({
  playStyle,
  onPlayStyleChange,
  career,
  onResetCareer,
  onDismissSeasonEnd,
  onImportCareer,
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
  isStarting,
  onStart,
  onResume,
  onOpenGuide,
}) => {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'LAHTO' | 'TARHA'>('LAHTO');
  const [confirmResetCareer, setConfirmResetCareer] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isCareer = playStyle === 'CAREER';
  const activeWeather = isCareer
    ? career.currentWeekWeather
    : WEATHER_PRESETS.find((w) => w.id === selectedWeatherId) ?? WEATHER_PRESETS[0];
  const activeWeatherLoc = getWeatherLoc(
    activeWeather.id,
    lang,
    activeWeather.nameFi,
    activeWeather.descriptionFi
  );

  const selectedKennelDog =
    kennel.dogs.find((d) => d.id === kennel.selectedDogId) ?? kennel.dogs[0];
  const verbalSkills = getDogSkillsLoc(selectedKennelDog.traits, lang);
  const dogDesc = getDogDescriptionLoc(selectedKennelDog.traits, lang);

  const totalSeasonWeeks = isCareer ? estimateTotalSeasonWeeks(career.seasonStartYear) : 28;
  const seasonProgressPct = isCareer ? getCareerSeasonProgressPct(career) : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#141A16]/65 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#D4D9D2] bg-[#FAFBF9] shadow-xl">
        <div className="shrink-0 border-b border-[#E3E7E1] px-4 py-3 sm:px-6 sm:py-3.5">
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
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  title={t.guideBtnTitle}
                  className="flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#28312B] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-[#2F5233]" />
                  <span>{t.guideBtn}</span>
                </button>
              )}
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

          {/* Pelimuodon valitsin: Yksittäinen jahti | Uramoodi */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEFE9] pt-2.5">
            <span className="text-xs font-semibold text-[#3C463F]">{t.playStyleLabel}</span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#D4D9D2] bg-[#EFF2ED] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  onPlayStyleChange('SINGLE');
                  setConfirmResetCareer(false);
                }}
                className={`rounded-md px-3.5 py-1.5 transition-colors whitespace-nowrap ${
                  playStyle === 'SINGLE'
                    ? 'bg-white text-[#1A201C] shadow-xs'
                    : 'text-[#5A655E] hover:text-[#1A201C]'
                }`}
              >
                {t.playStyleSingle}
              </button>
              <button
                type="button"
                onClick={() => onPlayStyleChange('CAREER')}
                className={`flex items-center justify-center gap-1.5 rounded-md px-3.5 py-1.5 transition-colors whitespace-nowrap ${
                  playStyle === 'CAREER'
                    ? 'bg-white text-[#2F5233] shadow-xs'
                    : 'text-[#5A655E] hover:text-[#1A201C]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>{t.playStyleCareer}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'TARHA' ? (
            <KennelBoard
              kennel={kennel}
              onUpdateKennel={onUpdateKennel}
              onSelectForHunt={(dogId) => {
                onUpdateKennel({ ...kennel, selectedDogId: dogId });
              }}
              onImportSession={onImportSession}
              onImportCareer={onImportCareer}
              isCareerMode={isCareer}
              careerState={isCareer ? career : undefined}
              allowSelection
            />
          ) : (
            <div className="space-y-4">
              {/* Uramoodin kauden päättymisen ilmoitus ja yhteenveto */}
              {isCareer && career.pendingSeasonEnd && (
                <div className="rounded-xl border border-[#D97706]/45 bg-[#FFFBEB] p-4 text-xs text-[#78350F]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-[#78350F]">
                        {t.careerSeasonEndTitle(
                          career.pendingSeasonEnd.seasonNumber,
                          career.pendingSeasonEnd.seasonLabel
                        )}
                      </h2>
                      <p className="mt-1 leading-relaxed">
                        {t.careerSeasonEndDesc(
                          career.seasonNumber,
                          formatCareerDateLoc(career.currentDate, lang),
                          career.pendingSeasonEnd.dogsAgedCount
                        )}
                      </p>
                      <p className="mt-1.5 font-mono text-[11px] font-semibold">
                        {t.careerSeasonStatsLine(
                          career.pendingSeasonEnd.summary.huntsCount,
                          career.pendingSeasonEnd.summary.trialsCount,
                          career.pendingSeasonEnd.summary.harvestedCount,
                          career.pendingSeasonEnd.summary.ajok1Count
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onDismissSeasonEnd}
                      className="rounded-lg bg-[#B45309] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#92400E] whitespace-nowrap"
                    >
                      {t.careerContinueNewSeasonBtn(career.seasonNumber)}
                    </button>
                  </div>
                </div>
              )}

              {/* Uramoodin aktiivinen kausikortti */}
              {isCareer && (
                <div className="rounded-xl border border-[#2F5233]/35 bg-[#EDF3EE]/70 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#1A201C]">
                        {t.careerSeasonHeader(career.seasonNumber, getSeasonLabel(career.seasonStartYear))}
                      </span>
                      <span className="rounded-md border border-[#2F5233]/30 bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#2F5233]">
                        {formatCareerDateLoc(career.currentDate, lang)}
                      </span>
                      <span className="font-mono text-[11px] font-medium text-[#4C5850]">
                        {t.careerWeekLabel(career.weekInSeason, totalSeasonWeeks)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => exportCareerToFile(career)}
                        className="flex items-center gap-1 rounded-md border border-[#C6CDC4] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#28312B] hover:bg-[#F2F4F0] whitespace-nowrap"
                      >
                        <Download className="h-3 w-3 text-[#2F5233]" />
                        <span>{t.careerExportBtn}</span>
                      </button>

                      {confirmResetCareer ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onResetCareer();
                              setConfirmResetCareer(false);
                            }}
                            className="rounded-md bg-[#B91C1C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap"
                          >
                            {t.careerResetConfirmBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetCareer(false)}
                            className="rounded-md border border-[#C6CDC4] bg-white px-2.5 py-1 text-[11px] font-medium text-[#434D46] hover:bg-[#F2F4F0] whitespace-nowrap"
                          >
                            {t.careerResetCancelBtn}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmResetCareer(true)}
                          className="flex items-center gap-1 rounded-md border border-[#C6CDC4] bg-white px-2.5 py-1 text-[11px] font-medium text-[#5A655E] hover:bg-[#F2F4F0] hover:text-[#1A201C] whitespace-nowrap"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{t.careerResetBtn}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Kauden etenemispalkki (20.8. -> helmikuun loppu) */}
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                    <div
                      className="h-full rounded-full bg-[#2F5233] transition-all"
                      style={{ width: `${Math.max(4, seasonProgressPct)}%` }}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#355439]">
                    <span>
                      {t.careerSeasonStatsLine(
                        career.seasonSummary.huntsCount,
                        career.seasonSummary.trialsCount,
                        career.seasonSummary.harvestedCount,
                        career.seasonSummary.ajok1Count
                      )}
                    </span>
                    <span className="text-[#5A655E]">{t.careerSeasonWindowHint}</span>
                  </div>

                  {career.pastSeasons.length > 0 && (
                    <div className="mt-2 border-t border-[#2F5233]/15 pt-1.5 text-[11px] text-[#434D46]">
                      <span className="font-semibold text-[#234127]">
                        {t.careerPastSeasonsTitle(career.pastSeasons.length)}:
                      </span>{' '}
                      {career.pastSeasons
                        .slice(0, 3)
                        .map((ps) =>
                          t.careerPastSeasonRow(
                            ps.seasonNumber,
                            ps.seasonLabel,
                            ps.summary.huntsCount,
                            ps.summary.trialsCount,
                            ps.summary.ajok1Count,
                            ps.summary.harvestedCount
                          )
                        )
                        .join(' · ')}
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-5 md:grid-cols-2">
                {/* Vasen sarake: Päivän muoto, kartta, sääolosuhteet */}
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
                    {isCareer && career.currentDate.month === 8 && (
                      <p className="mt-1 text-[11px] text-[#5A655E]">
                        {t.careerAugustTrainingHint}
                      </p>
                    )}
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

                  {isCareer ? (
                    <div className="rounded-lg border border-[#2F5233]/30 bg-white p-3.5 text-xs text-[#434D46]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-[#1A201C]">{t.careerWeekForecastTitle}</span>
                        <span className="font-mono text-[11px] text-[#5A655E]">
                          {t.careerDaylightRange(
                            formatMinuteClock(activeWeather.sunriseMinutes),
                            formatMinuteClock(activeWeather.sunsetMinutes)
                          )}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-[#2F5233]">{activeWeatherLoc.name}</span>
                        <span className="font-mono text-xs font-semibold text-[#1A201C]">
                          {activeWeather.temperatureC > 0
                            ? `+${activeWeather.temperatureC}`
                            : activeWeather.temperatureC}{' '}
                          °C
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#5A655E]">
                        {activeWeatherLoc.description}
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-y-1 border-t border-[#ECEFE9] pt-2">
                        <span>{t.humidity}: {Math.round(activeWeather.humidity * 100)} %</span>
                        <span>{t.snowDepth}: {activeWeather.snowDepthCm} cm</span>
                        <span>
                          {t.wind}: {getWindDirectionLoc(activeWeather.windDirRad, lang)}{' '}
                          {activeWeather.windSpeedMs.toFixed(1)} m/s
                        </span>
                        <span>{t.rain}: {activeWeather.rainIntensity > 0 ? t.rainYes : t.rainNo}</span>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#3C463F]">
                          {t.selectWeatherLabel}
                        </label>
                        <div className="mt-2 space-y-1.5">
                          {WEATHER_PRESETS.map((w) => {
                            const active = w.id === activeWeather.id;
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
                          <span>{t.humidity}: {Math.round(activeWeather.humidity * 100)} %</span>
                          <span>{t.snowDepth}: {activeWeather.snowDepthCm} cm</span>
                          <span>
                            {t.wind}: {getWindDirectionLoc(activeWeather.windDirRad, lang)} {activeWeather.windSpeedMs.toFixed(1)} m/s
                          </span>
                          <span>{t.rain}: {activeWeather.rainIntensity > 0 ? t.rainYes : t.rainNo}</span>
                        </div>
                      </div>
                    </>
                  )}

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
                    <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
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
                              {getDogBreedLoc(kDog.traits.breed, lang)} · {getExperienceLevelLoc(kDog.traits.experience, lang)}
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
                        {t.ageYearsShort(selectedKennelDog.traits.ageYears)} · {getExperienceLevelLoc(selectedKennelDog.traits.experience, lang)}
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
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-[#E3E7E1] bg-[#FAFBF9] px-4 py-3 sm:px-6 sm:py-3.5">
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
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#C6CDC4] bg-white px-3.5 py-2 text-xs font-semibold text-[#28312B] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap"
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

          <div className="flex w-full flex-wrap items-center justify-end gap-2.5 sm:w-auto sm:gap-3">
            {onResume && (
              <button
                type="button"
                onClick={onResume}
                className="min-h-[44px] w-full rounded-lg border border-[#C6CDC4] bg-white px-5 py-2.5 text-sm font-semibold text-[#1A201C] transition-colors hover:bg-[#F2F4F0] sm:w-auto whitespace-nowrap"
              >
                {t.resumeHuntBtn}
              </button>
            )}
            <button
              type="button"
              disabled={isStarting}
              onClick={onStart}
              className="min-h-[44px] w-full rounded-lg bg-[#2F5233] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#254229] disabled:opacity-60 sm:w-auto whitespace-nowrap"
            >
              {isStarting
                ? lang === 'en'
                  ? 'Loading map...'
                  : 'Ladataan karttaa...'
                : selectedMode === 'AJOKOE'
                ? t.startTrialBtn(selectedKennelDog.traits.name)
                : t.startHuntBtn(selectedKennelDog.traits.name)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
