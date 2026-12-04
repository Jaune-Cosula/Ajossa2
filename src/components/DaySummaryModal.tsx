import React from 'react';
import { useI18n } from '../i18n';
import { formatDurationLoc, getWeatherNameFromFi, translateSimText } from '../i18n/simTranslator';
import { DaySummary } from '../sim/types';
import { formatClockTime } from '../sim/weather';

interface DaySummaryModalProps {
  summary: DaySummary;
  dogName: string;
  improvementsFi?: string[];
  tooShortForProgression?: boolean;
  isTestScenario?: boolean;
  isUnofficial?: boolean;
  onInspectRoutes: () => void;
  onNewDay: () => void;
}

export const DaySummaryModal: React.FC<DaySummaryModalProps> = ({
  summary,
  dogName,
  improvementsFi = [],
  tooShortForProgression = false,
  isTestScenario = false,
  isUnofficial = false,
  onInspectRoutes,
  onNewDay,
}) => {
  const { lang, t } = useI18n();
  const weatherLabel = getWeatherNameFromFi(summary.weatherNameFi, lang);

  const rows: { label: string; value: string }[] = [
    { label: t.summaryHuntingTime, value: `${formatClockTime(summary.startTimeSec)} – ${formatClockTime(summary.endTimeSec)}` },
    {
      label: t.summaryMapWeatherSeed,
      value: `${summary.mapNameFi ? `${summary.mapNameFi} · ` : ''}${weatherLabel} · #${summary.seed}`,
    },
    { label: t.summaryDogDist, value: `${(summary.dogDistanceM / 1000).toFixed(2)} km` },
    { label: t.summaryHunterDist, value: `${(summary.hunterDistanceM / 1000).toFixed(2)} km` },
    { label: t.summaryFreeSearch, value: formatDurationLoc(summary.searchTimeSec, lang) },
    { label: t.summaryNightTrail, value: formatDurationLoc(summary.nightTrailTimeSec, lang) },
    { label: t.summaryJumps, value: t.pcsUnit(summary.jumpsCount) },
    { label: t.summaryDriveTime, value: formatDurationLoc(summary.driveTimeSec, lang) },
    { label: t.summaryBarkingDriveTime, value: formatDurationLoc(summary.barkingDriveTimeSec, lang) },
    {
      label: t.summaryLosses,
      value: `${summary.solvedLossesCount} / ${summary.lossesCount} (${formatDurationLoc(summary.lossTimeSec, lang)})`,
    },
    { label: t.summarySightings, value: t.pcsUnit(summary.hareSightingsCount) },
    { label: t.summaryShots, value: t.pcsUnit(summary.shotsFired) },
    {
      label: t.summaryHarvests,
      value: (() => {
        const mtn = summary.mountainHaresHarvested ?? 0;
        const eur = summary.europeanHaresHarvested ?? 0;
        const fox = summary.foxesHarvested ?? 0;
        const supi = summary.raccoonDogsDispatched ?? 0;
        const base =
          summary.woundedCount > 0
            ? t.summaryHarvestBreakdown(summary.harvestedCount, summary.cleanKillsCount, summary.woundedCount)
            : t.pcsUnit(summary.harvestedCount);
        const withSpecies =
          summary.harvestedCount > 0 && (mtn > 0 || eur > 0 || fox > 0 || supi > 0)
            ? `${base} · ${t.summarySpeciesBreakdown(mtn, eur, fox, supi)}`
            : base;
        return isUnofficial && summary.harvestedCount > 0
          ? `${withSpecies} (${t.unofficialBadge.toLowerCase()})`
          : withSpecies;
      })(),
    },
    { label: t.summaryTotalBarks, value: t.summaryTotalBarksVal(summary.totalBarks) },
    { label: t.summaryFatigue, value: `${Math.round(summary.dogFinalFatigue * 100)} %` },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#141A16]/65 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#D4D9D2] bg-[#FAFBF9] shadow-xl">
        <div className="shrink-0 border-b border-[#E3E7E1] px-6 py-4">
          <h2 className="font-display text-xl font-bold text-[#1A201C]">
            {t.summaryTitle}
          </h2>
          <p className="mt-1 text-xs text-[#5A655E]">
            {t.summarySubtitle}
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-3">
          <div className="divide-y divide-[#ECEFE9]">
            {rows.map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-4 py-2 text-sm">
                <span className="text-[#4C5850]">{r.label}</span>
                <span className="font-mono font-medium tabular-nums text-[#1A201C] text-right">{r.value}</span>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-lg border border-[#DCE2D9] bg-white p-3.5 text-xs">
            <div className="font-display font-bold text-[#1A201C]">
              {t.progressionTitle(dogName)}
            </div>
            {isTestScenario ? (
              <p className="mt-1 text-[#5A655E]">
                {t.progressionTestNotice}
              </p>
            ) : isUnofficial ? (
              <p className="mt-1 text-[#92400E]">
                {t.progressionUnofficialNotice}
              </p>
            ) : tooShortForProgression ? (
              <p className="mt-1 text-[#5A655E]">
                {t.progressionTooShortNotice}
              </p>
            ) : improvementsFi.length > 0 ? (
              <ul className="mt-1.5 space-y-1 font-medium text-[#2F5233]">
                {improvementsFi.map((imp, idx) => (
                  <li key={idx}>• {translateSimText(imp, lang)}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[#5A655E]">
                {t.progressionNoBreakthrough}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-[#E3E7E1] bg-[#FAFBF9] px-6 py-4">
          <button
            type="button"
            onClick={onInspectRoutes}
            className="rounded-lg border border-[#C6CDC4] bg-white px-4 py-2 text-sm font-semibold text-[#1A201C] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap"
          >
            {t.inspectRoutesBtn}
          </button>
          <button
            type="button"
            onClick={onNewDay}
            className="rounded-lg bg-[#2F5233] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#254229] whitespace-nowrap"
          >
            {t.newHuntingDayBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
