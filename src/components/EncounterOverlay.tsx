import React from 'react';
import { AlertTriangle, Crosshair } from 'lucide-react';
import { useI18n } from '../i18n';
import { getShotQualityLoc, TERRAIN_EN } from '../i18n/simTranslator';
import { HuntingEncounter, TerrainType } from '../sim/types';
import { TERRAIN_TABLE } from '../sim/weather';

interface EncounterOverlayProps {
  encounter: HuntingEncounter;
  currentTimeSec: number;
  onShoot: () => void;
  onLetPass: () => void;
}

const ENCOUNTER_WINDOW_SEC = 6.5;

export const EncounterOverlay: React.FC<EncounterOverlayProps> = ({
  encounter,
  currentTimeSec,
  onShoot,
  onLetPass,
}) => {
  const { lang, t } = useI18n();
  const elapsed = Math.max(0, currentTimeSec - encounter.startedAtSec);
  const remaining = Math.max(0, ENCOUNTER_WINDOW_SEC - elapsed);
  const progressPct = Math.max(0, Math.min(100, (remaining / ENCOUNTER_WINDOW_SEC) * 100));

  const coverLabel =
    encounter.coverFactor < 0.35
      ? t.coverOpen
      : encounter.coverFactor < 0.65
      ? t.coverHalf
      : t.coverDense;

  let terrainName = encounter.terrainNameFi;
  if (lang === 'en') {
    const matchedKey = (Object.keys(TERRAIN_TABLE) as TerrainType[]).find(
      (k) => TERRAIN_TABLE[k].nameFi === encounter.terrainNameFi
    );
    if (matchedKey) terrainName = TERRAIN_EN[matchedKey];
  }

  return (
    <div className="absolute left-1/2 top-4 z-20 w-[min(92vw,390px)] -translate-x-1/2 rounded-xl border border-[#B9C2B6] bg-[#FAFBF9]/96 p-4 shadow-lg backdrop-blur-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Crosshair className="h-4 w-4 text-[#B45309]" />
          <h3 className="font-display text-sm font-bold text-[#1A201C]">
            {t.encounterTitle}
          </h3>
        </div>
        <span className="font-mono text-xs font-semibold tabular-nums text-[#78350F]">
          {remaining.toFixed(1)} s
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E8E2]">
        <div
          className="h-full bg-[#B45309] transition-all duration-100"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <div>
          <span className="text-[#5A655E]">{t.distanceLabel}</span>
          <div className="font-mono font-semibold tabular-nums text-[#1A201C]">
            {Math.round(encounter.distanceM)} m
          </div>
        </div>
        <div>
          <span className="text-[#5A655E]">{t.terrainLabel}</span>
          <div className="font-medium text-[#1A201C]">
            {terrainName} ({coverLabel.toLowerCase()})
          </div>
        </div>
        <div>
          <span className="text-[#5A655E]">{t.shooterLabel}</span>
          <div className="font-medium text-[#1A201C]">
            {encounter.hunterSteady ? t.shooterSteady : t.shooterMoving}
          </div>
        </div>
        <div>
          <span className="text-[#5A655E]">{t.assessmentLabel}</span>
          <div className="font-semibold text-[#1A201C]">
            {getShotQualityLoc(encounter.shotQualityLabelFi, lang)}
          </div>
        </div>
      </div>

      {encounter.dogBehindLineDanger && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#DC2626]/35 bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {t.dogInLineWarning(Math.round(encounter.dogDistToHareM))}
          </span>
        </div>
      )}

      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onShoot}
          className={`rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
            encounter.dogBehindLineDanger
              ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
              : 'bg-[#2F5233] hover:bg-[#254229]'
          }`}
        >
          {t.shootBtn}
        </button>
        <button
          type="button"
          onClick={onLetPass}
          className="rounded-lg border border-[#C6CDC4] bg-white px-3 py-2 text-xs font-semibold text-[#1A201C] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap"
        >
          {t.letPassBtn}
        </button>
      </div>
    </div>
  );
};
