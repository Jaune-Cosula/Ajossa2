import React from 'react';
import { useI18n } from '../i18n';
import {
  formatDurationLoc,
  getSnowConditionLoc,
  getWeatherNameFromFi,
  translateSimText,
} from '../i18n/simTranslator';
import { CareerWeekAdvanceInfo, formatCareerDateLoc } from '../sim/career';
import { DaySummary } from '../sim/types';
import { formatClockTime } from '../sim/weather';

interface DaySummaryModalProps {
  summary: DaySummary;
  dogName: string;
  improvementsFi?: string[];
  tooShortForProgression?: boolean;
  isTestScenario?: boolean;
  isUnofficial?: boolean;
  careerAdvanceInfo?: CareerWeekAdvanceInfo | null;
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
  careerAdvanceInfo = null,
  onInspectRoutes,
  onNewDay,
}) => {
  const { lang, t } = useI18n();
  const weatherLabel = getWeatherNameFromFi(summary.weatherNameFi, lang);
  const trial = summary.mode === 'AJOKOE' ? summary.trialResult : undefined;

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

  const prizeColorClass = trial
    ? trial.prizeClass === 'SULJETTU'
      ? 'border-[#DC2626]/40 bg-[#FEF2F2] text-[#991B1B]'
      : trial.prizeClass === 'AJOK-1'
      ? 'border-[#2F5233]/40 bg-[#EDF3EE] text-[#1D3B21]'
      : trial.prizeClass === 'AJOK-2' || trial.prizeClass === 'AJOK-3'
      ? 'border-[#D97706]/40 bg-[#FFFBEB] text-[#78350F]'
      : 'border-[#D4D9D2] bg-[#F4F5F2] text-[#3C463F]'
    : '';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#141A16]/65 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#D4D9D2] bg-[#FAFBF9] shadow-xl">
        <div className="shrink-0 border-b border-[#E3E7E1] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#1A201C] sm:text-xl">
              {trial ? t.trialScorecardTitle : t.summaryTitle}
            </h2>
            {trial && (
              <span className="font-mono text-xs font-semibold text-[#5A655E]">
                {getSnowConditionLoc(trial.snowCondition, lang)}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#5A655E]">
            {trial
              ? `${dogName} · ${summary.mapNameFi ? `${summary.mapNameFi} · ` : ''}${weatherLabel} · ${formatClockTime(summary.startTimeSec)}–${formatClockTime(summary.endTimeSec)}`
              : t.summarySubtitle}
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-6">
          {trial ? (
            <div className="space-y-3.5">
              {/* Palkintosija & yhteispisteet */}
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5 ${prizeColorClass}`}>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                    {t.trialPrizeLabel}
                    {isUnofficial ? ` · ${t.unofficialBadge}` : ''}
                  </div>
                  <div className="font-display text-2xl font-bold tracking-tight">
                    {trial.prizeClass}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                    {t.trialTotalPoints}
                  </div>
                  <div className="font-mono text-2xl font-bold tabular-nums">
                    {trial.totalScore.toFixed(2)} <span className="text-sm font-normal opacity-75">/ 100.00</span>
                  </div>
                </div>
              </div>

              {isUnofficial && (
                <div className="rounded-lg border border-[#E6D5A9] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                  {t.trialUnofficialNotice}
                </div>
              )}

              {/* Erät 1 & 2 */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {trial.heats.map((h) => {
                  const approvedMin = Math.min(120, Math.round(h.approvedDriveSec / 60));
                  const searchMin = Math.round(h.searchDurationSec / 60);
                  const over5Min = Math.round(h.over5MinLossSec / 60);
                  return (
                    <div key={h.heatNumber} className="rounded-lg border border-[#E1E5DF] bg-white p-3 text-xs">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display font-bold text-[#1A201C]">{t.trialHeatLabel(h.heatNumber)}</span>
                        <span className="font-mono font-semibold tabular-nums text-[#2F5233]">
                          {approvedMin} / 120 min
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[11px] tabular-nums text-[#5A655E]">
                        {t.summaryFreeSearch}: {searchMin} min
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#5A655E]">
                        {t.trialOver5Losses(h.over5MinLossesCount, over5Min)}
                      </div>
                      {h.endReasonFi && (
                        <div className="mt-1 text-[11px] text-[#434D46]">
                          {translateSimText(h.endReasonFi, lang)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Pistetaulukko */}
              <div className="rounded-lg border border-[#E1E5DF] bg-white px-3.5 py-1 divide-y divide-[#ECEFE9] text-xs">
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#4C5850]">
                    {t.trialDrivePoints} ({trial.totalApprovedDriveMin} / 240 min)
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#1A201C]">
                    +{trial.driveTimePoints.toFixed(2)} p
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#4C5850]">{t.trialSearchPoints}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#1A201C]">
                    +{trial.hakuPoints}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#4C5850]">{t.trialVoicePoints}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#1A201C]">
                    +{trial.haukkuPoints}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#4C5850]">{t.trialDriveSkillPoints}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#1A201C]">
                    +{trial.ajotaitoPoints}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#4C5850]">{t.trialSearchLoosePenalty}</span>
                  <span className={`font-mono font-semibold tabular-nums ${trial.hakuloisyysPenalty > 0 ? 'text-[#B91C1C]' : 'text-[#5A655E]'}`}>
                    {trial.hakuloisyysPenalty > 0 ? `-${trial.hakuloisyysPenalty}` : '0'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#4C5850]">{t.trialDriveLoosePenalty}</span>
                  <span className={`font-mono font-semibold tabular-nums ${trial.ajoloisyysPenalty > 0 ? 'text-[#B91C1C]' : 'text-[#5A655E]'}`}>
                    {trial.ajoloisyysPenalty > 0 ? `-${trial.ajoloisyysPenalty}` : '0'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#4C5850]">{t.trialSearchBudget}</span>
                  <span className="font-mono tabular-nums text-[#1A201C]">
                    {Math.round(trial.remainingSearchSec / 60)} min
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-[#4C5850]">{t.summaryDogDist}</span>
                  <span className="font-mono tabular-nums text-[#1A201C]">
                    {(summary.dogDistanceM / 1000).toFixed(2)} km
                  </span>
                </div>
              </div>

              {/* Lisäominaisuudet 1–5 */}
              <div className="rounded-lg border border-[#E1E5DF] bg-white p-3.5 text-xs">
                <div className="font-display font-bold text-[#1A201C]">{t.trialExtraRatingsTitle}</div>
                <div className="mt-2 grid grid-cols-1 gap-x-5 gap-y-1.5 sm:grid-cols-2">
                  {[
                    [t.trialAttrInto, trial.extraRatings.metsastysinto],
                    [t.trialAttrAudibility, trial.extraRatings.haukunKuuluvuus],
                    [t.trialAttrTone, trial.extraRatings.haukunSointu],
                    [t.trialAttrExpressive, trial.extraRatings.haukunKertovuus],
                    [t.trialAttrRoad, trial.extraRatings.tietyoskentely],
                    [t.trialAttrLoss, trial.extraRatings.hukkatyoskentely],
                    [t.trialAttrGeneral, trial.extraRatings.yleisvaikutus],
                  ].map(([label, val]) => (
                    <div key={String(label)} className="flex items-center justify-between border-b border-[#F1F3F0] py-1">
                      <span className="text-[#4C5850]">{label}</span>
                      <span className="font-mono font-semibold tabular-nums text-[#1A201C]">{val} / 5</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tuomarin lausunto */}
              {trial.judgeNotesFi.length > 0 && (
                <div className="rounded-lg border border-[#E1E5DF] bg-white p-3.5 text-xs">
                  <div className="font-display font-bold text-[#1A201C]">{t.trialJudgeNotesTitle}</div>
                  <ul className="mt-1.5 space-y-1 text-[#3C463F]">
                    {trial.judgeNotesFi.map((note, idx) => (
                      <li key={idx}>• {translateSimText(note, lang)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#ECEFE9]">
              {rows.map((r) => (
                <div key={r.label} className="flex items-center justify-between gap-4 py-2 text-sm">
                  <span className="text-[#4C5850]">{r.label}</span>
                  <span className="font-mono font-medium tabular-nums text-[#1A201C] text-right">{r.value}</span>
                </div>
              ))}
            </div>
          )}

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

          {careerAdvanceInfo && !isTestScenario && (
            <div
              className={`mt-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                careerAdvanceInfo.seasonEnded
                  ? 'border-[#D97706]/45 bg-[#FFFBEB] text-[#78350F]'
                  : 'border-[#2F5233]/35 bg-[#EDF3EE] text-[#234127]'
              }`}
            >
              {careerAdvanceInfo.seasonEnded
                ? t.careerSeasonEndedNotice(
                    careerAdvanceInfo.previousSeasonNumber,
                    careerAdvanceInfo.newSeasonNumber,
                    formatCareerDateLoc(careerAdvanceInfo.newDate, lang)
                  )
                : t.careerWeekAdvancedNotice(formatCareerDateLoc(careerAdvanceInfo.newDate, lang))}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[#E3E7E1] bg-[#FAFBF9] px-4 py-3 sm:gap-3 sm:px-6 sm:py-4">
          <button
            type="button"
            onClick={onInspectRoutes}
            className="min-h-[44px] rounded-lg border border-[#C6CDC4] bg-white px-4 py-2 text-sm font-semibold text-[#1A201C] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap"
          >
            {t.inspectRoutesBtn}
          </button>
          <button
            type="button"
            onClick={onNewDay}
            className="min-h-[44px] rounded-lg bg-[#2F5233] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#254229] whitespace-nowrap"
          >
            {t.newHuntingDayBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
