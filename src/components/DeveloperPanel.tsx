import React from 'react';
import { useI18n } from '../i18n';
import {
  getDogModeNameLoc,
  getHareBehaviorLoc,
  getHareNameLoc,
  getHareSpeciesLoc,
  getLossReasonLoc,
  getScenarioLoc,
  LOG_CATEGORY_EN,
  translateSimText,
} from '../i18n/simTranslator';
import { getDogModeNameFi } from '../sim/dogAi';
import { SimulationEngine } from '../sim/engine';
import { TEST_SCENARIOS } from '../sim/scenarios';
import { SimulationParams, TestScenarioId } from '../sim/types';
import { formatClockTime } from '../sim/weather';

interface DeveloperPanelProps {
  engine: SimulationEngine;
  params: SimulationParams;
  onUpdateParams: (next: SimulationParams) => void;
  showScentOverlay: boolean;
  onToggleScentOverlay: (val: boolean) => void;
  showHareRanges: boolean;
  onToggleHareRanges: (val: boolean) => void;
  onLoadScenario: (id: TestScenarioId) => void;
}

export const DeveloperPanel: React.FC<DeveloperPanelProps> = ({
  engine,
  params,
  onUpdateParams,
  showScentOverlay,
  onToggleScentOverlay,
  showHareRanges,
  onToggleHareRanges,
  onLoadScenario,
}) => {
  const { lang, t } = useI18n();
  const dog = engine.dog;

  return (
    <div className="space-y-4 text-xs text-[#28312B]">
      {/* Koiran sisäinen tila ja väsymys */}
      <div className="rounded-lg border border-[#D4D9D2] bg-white p-3">
        <div className="flex items-center justify-between font-semibold text-[#1A201C]">
          <span>{t.devDogAiState}</span>
          <span className="font-mono text-[#047857]">
            {getDogModeNameLoc(dog.mode, lang, getDogModeNameFi(dog.mode))}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[#4C5850]">
          <div className="flex justify-between">
            <span>{t.devTrueSpeed}</span>
            <span className="font-mono text-[#1A201C]">{(dog.speedMs * 3.6).toFixed(1)} km/h</span>
          </div>
          <div className="flex justify-between">
            <span>{t.devFatigue}</span>
            <span className="font-mono text-[#1A201C]">{Math.round(dog.fatigue * 100)} %</span>
          </div>
          <div className="flex justify-between">
            <span>{t.devPerceivedScents}</span>
            <span className="font-mono text-[#1A201C]">{t.pcsUnit(dog.perceivedScents.length)}</span>
          </div>
          <div className="flex justify-between">
            <span>{t.devRecallActive}</span>
            <span className="font-mono text-[#1A201C]">{dog.recallOrdered ? t.yes : t.no}</span>
          </div>
        </div>
        {dog.lossReason && (dog.mode === 'HUKKA' || dog.mode === 'HUKKATYOSKENTELY') && (
          <div className="mt-2 rounded bg-[#FEF2F2] px-2.5 py-1.5 text-[11px] text-[#991B1B]">
            {t.devLossReason(getLossReasonLoc(dog.lossReason, lang), Math.round(dog.lossDurationSec))}
          </div>
        )}
      </div>

      {/* Kartan kehittäjätasot */}
      <div className="rounded-lg border border-[#D4D9D2] bg-white p-3 space-y-2">
        <div className="font-semibold text-[#1A201C]">{t.devMapLayers}</div>
        <label className="flex cursor-pointer items-center justify-between">
          <span>{t.devShowScent}</span>
          <input
            type="checkbox"
            checked={showScentOverlay}
            onChange={(e) => onToggleScentOverlay(e.target.checked)}
            className="h-4 w-4 accent-[#2F5233]"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between">
          <span>{t.devShowHareRanges}</span>
          <input
            type="checkbox"
            checked={showHareRanges}
            onChange={(e) => onToggleHareRanges(e.target.checked)}
            className="h-4 w-4 accent-[#2F5233]"
          />
        </label>
      </div>

      {/* Jänisten tilat */}
      <div className="rounded-lg border border-[#D4D9D2] bg-white p-3">
        <div className="font-semibold text-[#1A201C]">{t.devSimulatedHares(engine.hares.length)}</div>
        <div className="mt-2 space-y-1.5">
          {engine.hares.map((h) => (
            <div key={h.profile.id} className="flex items-center justify-between border-b border-[#F1F3F0] pb-1 last:border-0 last:pb-0 text-[11px]">
              <div>
                <span className="font-medium text-[#1A201C]">{getHareNameLoc(h.profile.nameFi, lang)}</span>
                <span
                  className={`ml-1.5 rounded px-1 py-0.5 text-[10px] font-medium ${
                    h.profile.species === 'RUSAKKO'
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : h.profile.species === 'KETTU'
                      ? 'bg-[#FFEDD5] text-[#9A3412]'
                      : h.profile.species === 'SUPIKOIRA'
                      ? 'bg-[#E2E8F0] text-[#334155]'
                      : 'bg-[#EDE9FE] text-[#5B21B6]'
                  }`}
                >
                  {getHareSpeciesLoc(h.profile.species, lang)}
                </span>
                <span className="ml-1.5 text-[#66726A]">· {getHareBehaviorLoc(h.behavior, lang)}</span>
              </div>
              <span className="font-mono text-[#4C5850]">
                {t.devStressSpeed(Math.round(h.stress * 100), (h.speedMs * 3.6).toFixed(1))}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Säädettävät parametrit */}
      <div className="rounded-lg border border-[#D4D9D2] bg-white p-3 space-y-2.5">
        <div className="font-semibold text-[#1A201C]">{t.devSimParams}</div>
        <div>
          <div className="flex justify-between text-[11px]">
            <span>{t.devScentDecay}</span>
            <span className="font-mono">{params.scentDecayRateMult.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.3}
            max={2.4}
            step={0.1}
            value={params.scentDecayRateMult}
            onChange={(e) => onUpdateParams({ ...params, scentDecayRateMult: Number(e.target.value) })}
            className="w-full accent-[#2F5233]"
          />
        </div>
        <div>
          <div className="flex justify-between text-[11px]">
            <span>{t.devDogNose}</span>
            <span className="font-mono">{params.dogNoseSensitivityMult.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.8}
            step={0.1}
            value={params.dogNoseSensitivityMult}
            onChange={(e) => onUpdateParams({ ...params, dogNoseSensitivityMult: Number(e.target.value) })}
            className="w-full accent-[#2F5233]"
          />
        </div>
        <div>
          <div className="flex justify-between text-[11px]">
            <span>{t.devBacktrackFreq}</span>
            <span className="font-mono">{params.hareBacktrackFreqMult.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0}
            max={2.5}
            step={0.1}
            value={params.hareBacktrackFreqMult}
            onChange={(e) => onUpdateParams({ ...params, hareBacktrackFreqMult: Number(e.target.value) })}
            className="w-full accent-[#2F5233]"
          />
        </div>
        <div>
          <div className="flex justify-between text-[11px]">
            <span>{t.devGpsInterval}</span>
            <span className="font-mono">{params.gpsIntervalSec} s</span>
          </div>
          <input
            type="range"
            min={3}
            max={25}
            step={1}
            value={params.gpsIntervalSec}
            onChange={(e) => onUpdateParams({ ...params, gpsIntervalSec: Number(e.target.value) })}
            className="w-full accent-[#2F5233]"
          />
        </div>
      </div>

      {/* Testitilanteet */}
      <div className="rounded-lg border border-[#D4D9D2] bg-white p-3">
        <div className="font-semibold text-[#1A201C]">{t.devTestScenarios}</div>
        <p className="mt-0.5 text-[11px] text-[#5A655E]">
          {t.devTestScenariosSub}
        </p>
        <div className="mt-2 grid grid-cols-1 gap-1.5">
          {TEST_SCENARIOS.map((sc) => {
            const scLoc = getScenarioLoc(sc.id, lang, sc.nameFi, sc.descriptionFi);
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onLoadScenario(sc.id)}
                className="rounded-md border border-[#E1E5DF] bg-[#FAFBF9] px-2.5 py-1.5 text-left hover:border-[#2F5233] hover:bg-[#EDF3EE] transition-colors"
              >
                <div className="flex items-center justify-between font-medium text-[#1A201C]">
                  <span>{scLoc.name}</span>
                  <span className="font-mono text-[10px] text-[#66726A]">#{sc.seed}</span>
                </div>
                <div className="text-[10px] text-[#5A655E]">{scLoc.description}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tekoälyloki */}
      <div className="rounded-lg border border-[#D4D9D2] bg-white p-3">
        <div className="font-semibold text-[#1A201C]">{t.devAiLog}</div>
        <div className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1 font-mono text-[10px]">
          {engine.logs.slice(0, 35).map((l) => (
            <div key={l.id} className="leading-snug text-[#3C463F]">
              <span className="text-[#66726A]">{formatClockTime(l.timeSec)}</span>{' '}
              <span className="font-semibold text-[#1A201C]">
                [{lang === 'en' ? LOG_CATEGORY_EN[l.category] : l.category}]
              </span>{' '}
              <span>{translateSimText(l.messageFi, lang)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
