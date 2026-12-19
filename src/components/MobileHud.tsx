import React from 'react';
import {
  BookOpen,
  ChevronDown,
  Compass,
  Crosshair,
  Dog,
  Download,
  Eye,
  Footprints,
  HelpCircle,
  MapPin,
  Menu,
  Monitor,
  Pause,
  Play,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { LayoutPreference } from '../hooks/useDeviceMode';
import { LanguageSwitcher, useI18n } from '../i18n';
import {
  formatDurationLoc,
  getCompassAtLoc,
  getMoveDirectionLoc,
  getPassAssessmentLoc,
  getPassNameLoc,
  getSnowConditionLoc,
  getTrackInspectionLoc,
  getTrialPhaseLoc,
  translateSimText,
} from '../i18n/simTranslator';
import { SimulationEngine } from '../sim/engine';
import { computeTrialLoosenessPenalties } from '../sim/trial';
import {
  SimulationParams,
  TestScenarioId,
  TimeSpeedOption,
  TrackInspectionResult,
} from '../sim/types';
import { formatClockTime } from '../sim/weather';
import { BarkTimeline } from './BarkTimeline';
import { DeveloperPanel } from './DeveloperPanel';

export type MapToolMode = 'LIIKU' | 'PASSI' | 'MERKINTA';
export type MobilePopoverId = 'SPEED' | 'MENU' | 'DOG' | 'TOOL' | 'FIELD' | null;
export type MobileSheetTab = 'TUTKA' | 'LOKI' | 'AJOKOE' | 'KEHITYS';

const SPEED_OPTIONS: TimeSpeedOption[] = [0, 1, 2, 5, 10, 20];

const formatMmSs = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

interface MobileTopBarProps {
  engine: SimulationEngine | null;
  speed: TimeSpeedOption;
  onSelectSpeed: (opt: TimeSpeedOption) => void;
  activePopover: MobilePopoverId;
  onTogglePopover: (id: MobilePopoverId) => void;
  dogGpsDistM: number;
  latestBarkRate: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  devMode: boolean;
  onToggleDevMode: () => void;
  isTrial: boolean;
  autoShoot: boolean;
  onToggleAutoShoot: (val: boolean) => void;
  onOpenKennel: () => void;
  onOpenGuide: () => void;
  onExportHunt: () => void;
  onNewDay: () => void;
  onEndDay: () => void;
  detectedMobile: boolean;
  layoutPreference: LayoutPreference;
  onChangeLayoutPreference: (next: LayoutPreference) => void;
}

export const MobileTopBar: React.FC<MobileTopBarProps> = ({
  engine,
  speed,
  onSelectSpeed,
  activePopover,
  onTogglePopover,
  dogGpsDistM,
  latestBarkRate,
  soundEnabled,
  onToggleSound,
  devMode,
  onToggleDevMode,
  isTrial,
  autoShoot,
  onToggleAutoShoot,
  onOpenKennel,
  onOpenGuide,
  onExportHunt,
  onNewDay,
  onEndDay,
  detectedMobile,
  layoutPreference,
  onChangeLayoutPreference,
}) => {
  const { t } = useI18n();
  const dog = engine?.dog;

  const dogSummaryText = !dog
    ? ''
    : dog.mode === 'KYTKETTYNA'
    ? t.dogLeashed
    : `${dogGpsDistM >= 1000 ? `${(dogGpsDistM / 1000).toFixed(1)} km` : `${Math.round(dogGpsDistM)} m`}${
        latestBarkRate > 0 ? ` · ${latestBarkRate} ${t.barkRateUnit}` : ''
      }`;

  return (
    <header className="relative z-40 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[#D4D9D2] bg-[#FAFBF9] px-2.5">
      {/* Vasen: Nimi + kello + kompakti koirastatus */}
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="font-display text-base font-bold tracking-tight text-[#1A201C] whitespace-nowrap shrink-0">
          Ajossa
        </span>
        <span className="font-mono text-sm font-semibold tabular-nums text-[#1A201C] whitespace-nowrap shrink-0">
          {engine ? formatClockTime(engine.timeSec) : '07:45'}
        </span>
        {dog && (
          <span className="truncate font-mono text-[11px] font-medium tabular-nums text-[#4C5850]">
            · {dogSummaryText}
          </span>
        )}
      </div>

      {/* Oikea: Nopeus-nappi + Valikko-nappi */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onTogglePopover(activePopover === 'SPEED' ? null : 'SPEED')}
          title={t.mobileSpeedBtnTitle}
          className={`flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            speed === 0
              ? 'border-[#D97706]/50 bg-[#FFFBEB] text-[#92400E]'
              : activePopover === 'SPEED'
              ? 'border-[#2F5233] bg-[#2F5233] text-white'
              : 'border-[#D4D9D2] bg-white text-[#1A201C]'
          }`}
        >
          {speed === 0 ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3 w-3" />}
          <span>{speed === 0 ? t.pauseLabel : `${speed}×`}</span>
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>

        <button
          type="button"
          onClick={() => onTogglePopover(activePopover === 'MENU' ? null : 'MENU')}
          className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activePopover === 'MENU'
              ? 'border-[#1A201C] bg-[#1A201C] text-white'
              : 'border-[#D4D9D2] bg-white text-[#1A201C]'
          }`}
        >
          <Menu className="h-4 w-4" />
          <span>{t.mobileMenuBtn}</span>
        </button>
      </div>

      {/* Nopeusvalikko-pudotus */}
      {activePopover === 'SPEED' && (
        <div className="absolute right-2.5 top-[calc(100%+6px)] z-50 w-60 rounded-xl border border-[#C8CEC6] bg-[#FAFBF9] p-2.5 shadow-xl">
          <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-semibold text-[#5A655E]">
            <span>{t.mobileSpeedBtnTitle}</span>
            <button
              type="button"
              onClick={() => onTogglePopover(null)}
              className="rounded p-1 text-[#5A655E] hover:bg-black/5"
              title={t.mobileCloseMenu}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {SPEED_OPTIONS.map((opt) => {
              const active = speed === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onSelectSpeed(opt);
                    onTogglePopover(null);
                  }}
                  className={`flex min-h-[44px] items-center justify-center gap-1 rounded-lg border font-mono text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#2F5233] bg-[#2F5233] text-white'
                      : 'border-[#D4D9D2] bg-white text-[#1A201C] active:bg-[#EFF2ED]'
                  }`}
                >
                  {opt === 0 ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>{t.pauseLabel}</span>
                    </>
                  ) : (
                    <span>{opt}×</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Päävalikko-pudotus */}
      {activePopover === 'MENU' && (
        <div className="absolute right-2.5 top-[calc(100%+6px)] z-50 max-h-[calc(100dvh-5.5rem)] w-[min(92vw,310px)] overflow-y-auto rounded-xl border border-[#C8CEC6] bg-[#FAFBF9] p-3 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#E3E7E1] pb-2">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={() => onTogglePopover(null)}
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#5A655E] hover:bg-black/5"
              title={t.mobileCloseMenu}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onTogglePopover(null);
                onOpenKennel();
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border border-[#E1E5DF] bg-white px-3 text-left text-xs font-semibold text-[#1A201C] active:bg-[#EFF2ED]"
            >
              <BookOpen className="h-4 w-4 shrink-0 text-[#2F5233]" />
              <span>{t.kennelDiaryHeaderBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onTogglePopover(null);
                onOpenGuide();
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border border-[#E1E5DF] bg-white px-3 text-left text-xs font-semibold text-[#1A201C] active:bg-[#EFF2ED]"
            >
              <HelpCircle className="h-4 w-4 shrink-0 text-[#2F5233]" />
              <span>{t.guideBtn}</span>
            </button>

            {engine && (
              <button
                type="button"
                onClick={() => {
                  onTogglePopover(null);
                  onExportHunt();
                }}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border border-[#E1E5DF] bg-white px-3 text-left text-xs font-semibold text-[#1A201C] active:bg-[#EFF2ED]"
              >
                <Download className="h-4 w-4 shrink-0 text-[#2F5233]" />
                <span>{t.saveHuntFileBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSound}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-[#E1E5DF] bg-white px-3 text-left text-xs font-semibold text-[#1A201C] active:bg-[#EFF2ED]"
            >
              <span className="flex items-center gap-2.5">
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4 shrink-0 text-[#2F5233]" />
                ) : (
                  <VolumeX className="h-4 w-4 shrink-0 text-[#7A847D]" />
                )}
                <span>{soundEnabled ? t.soundOn : t.soundMuted}</span>
              </span>
              <span className={`font-mono text-[11px] ${soundEnabled ? 'text-[#2F5233]' : 'text-[#7A847D]'}`}>
                {soundEnabled ? t.yes : t.no}
              </span>
            </button>

            {!isTrial && (
              <button
                type="button"
                onClick={() => onToggleAutoShoot(!autoShoot)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-[#E1E5DF] bg-white px-3 text-left text-xs font-semibold text-[#1A201C] active:bg-[#EFF2ED]"
              >
                <span className="flex items-center gap-2.5">
                  <Crosshair className="h-4 w-4 shrink-0 text-[#2F5233]" />
                  <span>{t.autoShootLabel}</span>
                </span>
                <span className={`font-mono text-[11px] ${autoShoot ? 'text-[#2F5233]' : 'text-[#7A847D]'}`}>
                  {autoShoot ? t.yes : t.no}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleDevMode}
              className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-xs font-semibold ${
                devMode
                  ? 'border-[#1E40AF] bg-[#EFF6FF] text-[#1E3A8A]'
                  : 'border-[#E1E5DF] bg-white text-[#1A201C] active:bg-[#EFF2ED]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Wrench className="h-4 w-4 shrink-0" />
                <span>{t.devModeBtn}</span>
              </span>
              <span className="font-mono text-[11px]">{devMode ? t.yes : t.no}</span>
            </button>
          </div>

          {/* Näkymätila: Automaattinen / Mobiili / Työpöytä */}
          <div className="rounded-lg border border-[#E1E5DF] bg-white p-2">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#5A655E]">
              <Smartphone className="h-3.5 w-3.5" />
              <span>{t.mobileLayoutSectionTitle}</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => onChangeLayoutPreference('AUTO')}
                className={`min-h-[36px] rounded-md px-1.5 text-[11px] font-semibold transition-colors ${
                  layoutPreference === 'AUTO'
                    ? 'bg-[#2F5233] text-white'
                    : 'bg-[#EFF2ED] text-[#434D46]'
                }`}
              >
                {detectedMobile ? 'Auto (Mob)' : 'Auto (Web)'}
              </button>
              <button
                type="button"
                onClick={() => onChangeLayoutPreference('MOBILE')}
                className={`min-h-[36px] rounded-md px-1.5 text-[11px] font-semibold transition-colors ${
                  layoutPreference === 'MOBILE'
                    ? 'bg-[#2F5233] text-white'
                    : 'bg-[#EFF2ED] text-[#434D46]'
                }`}
              >
                {t.mobileLayoutMobile}
              </button>
              <button
                type="button"
                onClick={() => {
                  onTogglePopover(null);
                  onChangeLayoutPreference('DESKTOP');
                }}
                className={`flex min-h-[36px] items-center justify-center gap-1 rounded-md px-1.5 text-[11px] font-semibold transition-colors ${
                  layoutPreference === 'DESKTOP'
                    ? 'bg-[#2F5233] text-white'
                    : 'bg-[#EFF2ED] text-[#434D46]'
                }`}
              >
                <Monitor className="h-3 w-3" />
                <span>{t.mobileLayoutDesktop}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-[#E3E7E1] pt-2">
            <button
              type="button"
              onClick={() => {
                onTogglePopover(null);
                onNewDay();
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#C6CDC4] bg-white px-3 text-xs font-semibold text-[#1A201C] active:bg-[#EFF2ED] whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.newDayBtn}</span>
            </button>
            {engine && (
              <button
                type="button"
                onClick={() => {
                  onTogglePopover(null);
                  onEndDay();
                }}
                className="flex min-h-[44px] items-center justify-center rounded-lg bg-[#28312B] px-3 text-xs font-semibold text-white active:bg-[#1A201C] whitespace-nowrap"
              >
                {isTrial ? t.endTrialBtn : t.endDayBtn}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

interface MobileBottomDockProps {
  engine: SimulationEngine | null;
  mapTool: MapToolMode;
  onChangeMapTool: (next: MapToolMode) => void;
  activePopover: MobilePopoverId;
  onTogglePopover: (id: MobilePopoverId) => void;
  sheetOpen: boolean;
  onOpenSheet: (tab?: MobileSheetTab) => void;
  canLeash: boolean;
  onReleaseDog: () => void;
  onRecallDog: () => void;
  onLeashDog: () => void;
  onCenterDogGps: () => void;
  onStopHunter: () => void;
  onInspectTracks: () => void;
  lastInspection: TrackInspectionResult | null;
  onSelectPass: (id: string) => void;
  onRemovePass: (id: string) => void;
  onMoveToHeat2: () => void;
  dogGpsDistM: number;
  dogCompassFi: string;
  dogMoveSummaryFi: string;
  gpsPingAgeSec: number;
  latestBarkRate: number;
  lastHeardBarkSec: number | null;
}

export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  engine,
  mapTool,
  onChangeMapTool,
  activePopover,
  onTogglePopover,
  sheetOpen,
  onOpenSheet,
  canLeash,
  onReleaseDog,
  onRecallDog,
  onLeashDog,
  onCenterDogGps,
  onStopHunter,
  onInspectTracks,
  lastInspection,
  onSelectPass,
  onRemovePass,
  onMoveToHeat2,
  dogGpsDistM,
  dogCompassFi,
  dogMoveSummaryFi,
  gpsPingAgeSec,
  latestBarkRate,
  lastHeardBarkSec,
}) => {
  const { lang, t } = useI18n();
  const dog = engine?.dog;
  const hunter = engine?.hunter;
  const isTrial = engine?.mode === 'AJOKOE';
  const trial = isTrial ? engine?.trial ?? null : null;
  const canMoveHeat2 = trial?.phase === 'ODOTTAA_2_ERAA' && dog?.mode === 'KYTKETTYNA';

  const activeToolLabel =
    mapTool === 'PASSI' ? t.toolPass : mapTool === 'MERKINTA' ? t.toolMarker : t.toolMove;

  return (
    <div className="relative z-40 shrink-0 border-t border-[#D4D9D2] bg-[#FAFBF9]/96 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      {/* 1. Koirapudotusvalikko */}
      {activePopover === 'DOG' && engine && dog && (
        <div className="absolute bottom-[calc(100%+8px)] left-2.5 right-2.5 z-50 mx-auto max-w-md rounded-2xl border border-[#C8CEC6] bg-[#FAFBF9] p-3.5 shadow-xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-display text-sm font-bold text-[#1A201C]">
                {t.dogRadarTitle(dog.traits.name)}
              </div>
              <div className="text-[11px] font-medium text-[#4C5850]">
                {dog.mode === 'SEISONTAHAUKKU'
                  ? t.bayedAlertBadge
                  : dog.mode === 'KYTKETTYNA'
                  ? t.dogLeashed
                  : t.dogLoose}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onTogglePopover(null)}
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#5A655E] hover:bg-black/5"
              title={t.mobileCloseMenu}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E1E5DF] bg-white p-2.5 text-xs">
            <div>
              <div className="text-[10px] text-[#5A655E]">{t.gpsDistance}</div>
              <div className="font-mono font-semibold tabular-nums text-[#1A201C]">
                {dogGpsDistM >= 1000 ? `${(dogGpsDistM / 1000).toFixed(2)} km` : `${Math.round(dogGpsDistM)} m`}
              </div>
              <div className="truncate text-[10px] text-[#66726A]">{getCompassAtLoc(dogCompassFi, lang)}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#5A655E]">{t.gpsSpeed}</div>
              <div className="font-mono font-semibold tabular-nums text-[#1A201C]">
                {(dog.gpsSpeedMs * 3.6).toFixed(1)} km/h
              </div>
              <div className="truncate text-[10px] text-[#66726A]">
                {getMoveDirectionLoc(dogMoveSummaryFi, lang)} · {gpsPingAgeSec} s
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#5A655E]">{t.barkInfo}</div>
              <div className="font-mono font-semibold tabular-nums text-[#1A201C]">
                {latestBarkRate > 0 ? `${latestBarkRate} ${t.barkRateUnit}` : t.silent}
              </div>
              <div className="truncate text-[10px] text-[#66726A]">
                {lastHeardBarkSec !== null ? t.lastBarkAgo(lastHeardBarkSec) : t.noBarks}
              </div>
            </div>
          </div>

          {canMoveHeat2 && (
            <button
              type="button"
              onClick={() => {
                onMoveToHeat2();
                onTogglePopover(null);
              }}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#2F5233] px-3 text-xs font-semibold text-white active:bg-[#254229]"
            >
              {t.trialMoveToHeat2Btn}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            {dog.mode === 'KYTKETTYNA' ? (
              <button
                type="button"
                onClick={() => {
                  onReleaseDog();
                  onTogglePopover(null);
                }}
                className="col-span-2 flex min-h-[44px] items-center justify-center rounded-xl bg-[#2F5233] px-3 text-xs font-semibold text-white active:bg-[#254229]"
              >
                {t.releaseDogBtn}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onRecallDog();
                    onTogglePopover(null);
                  }}
                  className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#C6CDC4] bg-white px-3 text-xs font-semibold text-[#1A201C] active:bg-[#EFF2ED]"
                >
                  {dog.recallOrdered ? t.recallAgainBtn : t.recallDogBtn}
                </button>
                <button
                  type="button"
                  disabled={!canLeash}
                  onClick={() => {
                    onLeashDog();
                    onTogglePopover(null);
                  }}
                  className={`flex min-h-[44px] items-center justify-center rounded-xl px-2.5 text-xs font-semibold ${
                    canLeash
                      ? 'bg-[#2F5233] text-white active:bg-[#254229]'
                      : 'border border-[#E3E7E1] bg-[#F4F5F2] text-[#9AA49D]'
                  }`}
                >
                  {t.leashDogBtn(canLeash)}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                onCenterDogGps();
                onTogglePopover(null);
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#C6CDC4] bg-white px-3 text-xs font-semibold text-[#DC2626] active:bg-[#EFF2ED]"
            >
              <Radio className="h-4 w-4" />
              <span>{t.centerDogGpsTitle}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onTogglePopover(null);
                onOpenSheet('TUTKA');
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#C6CDC4] bg-white px-3 text-xs font-semibold text-[#1A201C] active:bg-[#EFF2ED]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#2F5233]" />
              <span>{t.mobileRadarBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Kartan kosketustyökalu-pudotusvalikko */}
      {activePopover === 'TOOL' && (
        <div className="absolute bottom-[calc(100%+8px)] left-2.5 right-2.5 z-50 mx-auto max-w-md rounded-2xl border border-[#C8CEC6] bg-[#FAFBF9] p-3.5 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-bold text-[#1A201C]">
              {t.mapClickActionLabel}
            </span>
            <button
              type="button"
              onClick={() => onTogglePopover(null)}
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#5A655E] hover:bg-black/5"
              title={t.mobileCloseMenu}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { mode: 'LIIKU' as MapToolMode, label: t.toolMove, icon: Compass },
                { mode: 'PASSI' as MapToolMode, label: t.toolPass, icon: Eye },
                { mode: 'MERKINTA' as MapToolMode, label: t.toolMarker, icon: MapPin },
              ] as const
            ).map(({ mode, label, icon: Icon }) => {
              const active = mapTool === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    onChangeMapTool(mode);
                    onTogglePopover(null);
                  }}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#2F5233] bg-[#2F5233] text-white'
                      : 'border-[#D4D9D2] bg-white text-[#1A201C] active:bg-[#EFF2ED]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!hunter?.targetPos}
            onClick={() => {
              onStopHunter();
              onTogglePopover(null);
            }}
            className={`flex min-h-[44px] w-full items-center justify-center rounded-xl px-3 text-xs font-semibold ${
              hunter?.targetPos
                ? 'border border-[#C6CDC4] bg-white text-[#1A201C] active:bg-[#EFF2ED]'
                : 'border border-[#E3E7E1] bg-[#F4F5F2] text-[#9AA49D]'
            }`}
          >
            {t.holdStillBtn}
          </button>
        </div>
      )}

      {/* 3. Maastotoimet (Jälkien tutkinta + Passipaikat) */}
      {activePopover === 'FIELD' && engine && (
        <div className="absolute bottom-[calc(100%+8px)] left-2.5 right-2.5 z-50 mx-auto max-h-[62dvh] max-w-md overflow-y-auto rounded-2xl border border-[#C8CEC6] bg-[#FAFBF9] p-3.5 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-bold text-[#1A201C]">
              {t.fieldActionsTitle}
            </span>
            <button
              type="button"
              onClick={() => onTogglePopover(null)}
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#5A655E] hover:bg-black/5"
              title={t.mobileCloseMenu}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onInspectTracks}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#2F5233]/40 bg-[#EDF3EE] px-3 text-xs font-semibold text-[#1A201C] active:bg-[#DFEBE1] whitespace-nowrap"
            >
              <Footprints className="h-4 w-4 text-[#0F766E]" />
              <span>{t.inspectTracksBtn}</span>
            </button>

            <button
              type="button"
              disabled={!hunter?.targetPos}
              onClick={() => {
                onStopHunter();
                onTogglePopover(null);
              }}
              className={`flex min-h-[44px] items-center justify-center rounded-xl px-3 text-xs font-semibold whitespace-nowrap ${
                hunter?.targetPos
                  ? 'border border-[#C6CDC4] bg-white text-[#1A201C] active:bg-[#EFF2ED]'
                  : 'border border-[#E3E7E1] bg-[#F4F5F2] text-[#9AA49D]'
              }`}
            >
              {t.holdStillBtn}
            </button>
          </div>

          {lastInspection && (() => {
            const inspLoc = getTrackInspectionLoc(lastInspection, lang);
            return (
              <div className="rounded-xl border border-[#E1E5DF] bg-white p-2.5 text-xs">
                <div className="font-semibold text-[#1A201C]">
                  {t.trackSightingTitle} · {formatClockTime(lastInspection.timeSec)}
                </div>
                <p className="mt-0.5 text-[#434D46]">{inspLoc.summary}</p>
                {lastInspection.found && (
                  <>
                    <p className="mt-0.5 font-medium text-[#0F766E]">
                      {inspLoc.freshnessLabel} · {inspLoc.directionHint}
                    </p>
                    {inspLoc.speciesHint && (
                      <p className="mt-0.5 text-[#434D46]">{inspLoc.speciesHint}</p>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {engine.passSpots.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#3C463F]">
                {t.passSpotsTitle(engine.passSpots.length)}
              </div>
              <div className="space-y-1.5">
                {engine.passSpots.map((p) => {
                  const dist = hunter
                    ? Math.round(Math.hypot(p.pos.x - hunter.pos.x, p.pos.y - hunter.pos.y))
                    : 0;
                  const active = hunter?.activePassId === p.id;
                  const assLoc = getPassAssessmentLoc(p.assessment, lang);
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${
                        active
                          ? 'border-[#D97706] bg-[#FFFBEB] text-[#78350F]'
                          : 'border-[#E1E5DF] bg-white text-[#28312B]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectPass(p.id);
                          onTogglePopover(null);
                        }}
                        className="min-h-[38px] min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold">{getPassNameLoc(p.name, lang)}</span>
                          <span className="font-mono text-[11px] tabular-nums text-[#5A655E]">
                            {dist} m
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5A655E]">
                          {assLoc.terrainName} · {t.passSightApprox(p.assessment.visibilityRangeM)}
                        </div>
                      </button>
                      <button
                        type="button"
                        title={t.removePassTitle}
                        onClick={() => onRemovePass(p.id)}
                        className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg text-[#7A847D] hover:bg-black/5 hover:text-[#1A201C]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Kiinteä alapalkki: 4 peukalokokoista toimintovalikkopainiketta */}
      <div className="grid grid-cols-4 gap-1 px-1.5 py-1">
        <button
          type="button"
          onClick={() => onTogglePopover(activePopover === 'DOG' ? null : 'DOG')}
          className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
            activePopover === 'DOG'
              ? 'bg-[#2F5233] text-white'
              : dog?.mode === 'KYTKETTYNA' || canLeash || canMoveHeat2
              ? 'bg-[#EDF3EE] text-[#234127]'
              : 'text-[#28312B] active:bg-[#EFF2ED]'
          }`}
        >
          {(canLeash || canMoveHeat2 || dog?.mode === 'SEISONTAHAUKKU') && activePopover !== 'DOG' && (
            <span
              className={`absolute right-2 top-1.5 h-2 w-2 rounded-full ${
                dog?.mode === 'SEISONTAHAUKKU' ? 'bg-[#D97706]' : 'bg-[#2F5233]'
              }`}
            />
          )}
          <Dog className="h-4 w-4 shrink-0" />
          <span className="truncate max-w-full">{t.mobileDogBtn}</span>
        </button>

        <button
          type="button"
          onClick={() => onTogglePopover(activePopover === 'TOOL' ? null : 'TOOL')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
            activePopover === 'TOOL'
              ? 'bg-[#2F5233] text-white'
              : mapTool !== 'LIIKU'
              ? 'bg-[#FFFBEB] text-[#92400E]'
              : 'text-[#28312B] active:bg-[#EFF2ED]'
          }`}
        >
          {mapTool === 'PASSI' ? (
            <Eye className="h-4 w-4 shrink-0" />
          ) : mapTool === 'MERKINTA' ? (
            <MapPin className="h-4 w-4 shrink-0" />
          ) : (
            <Compass className="h-4 w-4 shrink-0" />
          )}
          <span className="truncate max-w-full">{activeToolLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => onTogglePopover(activePopover === 'FIELD' ? null : 'FIELD')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
            activePopover === 'FIELD'
              ? 'bg-[#2F5233] text-white'
              : 'text-[#28312B] active:bg-[#EFF2ED]'
          }`}
        >
          <Footprints className="h-4 w-4 shrink-0" />
          <span className="truncate max-w-full">{t.mobileFieldBtn}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onTogglePopover(null);
            onOpenSheet(isTrial && canMoveHeat2 ? 'AJOKOE' : undefined);
          }}
          className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
            sheetOpen ? 'bg-[#2F5233] text-white' : 'text-[#28312B] active:bg-[#EFF2ED]'
          }`}
        >
          {devModeBadge(engine?.mode === 'AJOKOE' && canMoveHeat2)}
          <Radio className="h-4 w-4 shrink-0" />
          <span className="truncate max-w-full">{t.mobileRadarBtn}</span>
        </button>
      </div>
    </div>
  );
};

function devModeBadge(show: boolean) {
  if (!show) return null;
  return <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-[#2F5233]" />;
}

interface MobileRadarSheetProps {
  open: boolean;
  onClose: () => void;
  activeTab: MobileSheetTab;
  onChangeTab: (tab: MobileSheetTab) => void;
  engine: SimulationEngine | null;
  devMode: boolean;
  params: SimulationParams;
  onUpdateParams: (next: SimulationParams) => void;
  showScentOverlay: boolean;
  onToggleScentOverlay: (val: boolean) => void;
  showHareRanges: boolean;
  onToggleHareRanges: (val: boolean) => void;
  onLoadScenario: (id: TestScenarioId) => void;
  onMoveToHeat2: () => void;
  onSelectPass: (id: string) => void;
  onRemovePass: (id: string) => void;
  onNewDay: () => void;
  dogGpsDistM: number;
  dogCompassFi: string;
  dogMoveSummaryFi: string;
  gpsPingAgeSec: number;
  latestBarkRate: number;
  lastHeardBarkSec: number | null;
}

export const MobileRadarSheet: React.FC<MobileRadarSheetProps> = ({
  open,
  onClose,
  activeTab,
  onChangeTab,
  engine,
  devMode,
  params,
  onUpdateParams,
  showScentOverlay,
  onToggleScentOverlay,
  showHareRanges,
  onToggleHareRanges,
  onLoadScenario,
  onMoveToHeat2,
  onSelectPass,
  onRemovePass,
  onNewDay,
  dogGpsDistM,
  dogCompassFi,
  dogMoveSummaryFi,
  gpsPingAgeSec,
  latestBarkRate,
  lastHeardBarkSec,
}) => {
  const { lang, t } = useI18n();
  if (!open) return null;

  const dog = engine?.dog;
  const hunter = engine?.hunter;
  const isTrial = engine?.mode === 'AJOKOE';
  const trial = isTrial ? engine?.trial ?? null : null;
  const publicLogs = engine ? engine.logs.filter((l) => !l.devOnly).slice(0, 25) : [];

  const availableTabs: { id: MobileSheetTab; label: string }[] = [
    { id: 'TUTKA', label: t.mobileTabRadar },
    { id: 'LOKI', label: t.mobileTabField },
    ...(isTrial ? [{ id: 'AJOKOE' as MobileSheetTab, label: t.mobileTabTrial }] : []),
    ...(devMode ? [{ id: 'KEHITYS' as MobileSheetTab, label: t.mobileTabDev }] : []),
  ];

  const currentTab = availableTabs.some((tb) => tb.id === activeTab) ? activeTab : 'TUTKA';

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/45 backdrop-blur-[1px]">
      <div className="flex-1" onClick={onClose} />
      <div className="flex max-h-[80dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-[#C8CEC6] bg-[#F7F8F5] shadow-2xl">
        {/* Vetokahva + otsikko */}
        <div className="shrink-0 px-4 pb-2 pt-2.5">
          <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-[#CBD1C9]" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-xl bg-[#E8ECE6] p-1">
              {availableTabs.map((tb) => {
                const active = tb.id === currentTab;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => onChangeTab(tb.id)}
                    className={`min-h-[38px] flex-1 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#1A201C] shadow-xs'
                        : 'text-[#5A655E] hover:text-[#1A201C]'
                    }`}
                  >
                    {tb.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#D4D9D2] bg-white text-[#434D46]"
              title={t.closeBtn}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Rullattava sisältö */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-1">
          {currentTab === 'TUTKA' && (
            <section className="rounded-xl border border-[#D4D9D2] bg-white p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#1A201C]">
                  {t.dogRadarTitle(dog?.traits.name ?? 'Reki')}
                </h2>
                <span className="text-xs font-medium text-[#4C5850]">
                  {dog?.mode === 'SEISONTAHAUKKU'
                    ? t.bayedAlertBadge
                    : dog?.mode === 'KYTKETTYNA'
                    ? t.dogLeashed
                    : t.dogLoose}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-[#ECEFE9] pt-3 text-xs">
                <div>
                  <div className="text-[#5A655E]">{t.gpsDistance}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[#1A201C]">
                    {dogGpsDistM >= 1000
                      ? `${(dogGpsDistM / 1000).toFixed(2)} km`
                      : `${Math.round(dogGpsDistM)} m`}
                  </div>
                  <div className="text-[11px] text-[#66726A]">{getCompassAtLoc(dogCompassFi, lang)}</div>
                </div>

                <div>
                  <div className="text-[#5A655E]">{t.gpsSpeed}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#1A201C]">
                    {dog ? (dog.gpsSpeedMs * 3.6).toFixed(1) : '0.0'} km/h
                  </div>
                  <div className="text-[11px] text-[#66726A]">
                    {getMoveDirectionLoc(dogMoveSummaryFi, lang)} · {gpsPingAgeSec} s
                  </div>
                </div>

                <div>
                  <div className="text-[#5A655E]">{t.barkInfo}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#1A201C]">
                    {latestBarkRate > 0 ? `${latestBarkRate} ${t.barkRateUnit}` : t.silent}
                  </div>
                  <div className="text-[11px] text-[#66726A]">
                    {lastHeardBarkSec !== null ? t.lastBarkAgo(lastHeardBarkSec) : t.noBarks}
                  </div>
                </div>

                <div>
                  <div className="text-[#5A655E]">{t.dogDistanceTraveled}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#1A201C]">
                    {engine ? (engine.getLiveMetrics().dogDistanceM / 1000).toFixed(2) : '0.00'} km
                  </div>
                  <div className="text-[11px] text-[#66726A]">
                    {t.hunterDistance(hunter ? (hunter.totalDistanceM / 1000).toFixed(2) : '0.00')}
                  </div>
                </div>

                <div>
                  <div className="text-[#5A655E]">{t.barkingDriveMinutes}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#2F5233]">
                    {engine ? formatDurationLoc(engine.getLiveMetrics().barkingDriveTimeSec, lang) : '0 min'}
                  </div>
                  <div className="text-[11px] text-[#66726A]">
                    {t.jumpsCountSub(engine ? engine.getLiveMetrics().jumpsCount : 0)}
                  </div>
                </div>

                <div>
                  <div className="text-[#5A655E]">{t.dogBarksTotal}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#1A201C]">
                    {t.barksUnit(dog ? dog.barksTotal : 0)}
                  </div>
                  <div className="text-[11px] text-[#66726A]">{t.accumulatedBarkTime}</div>
                </div>
              </div>

              {engine && dog && (
                <BarkTimeline gpsTrack={dog.gpsTrack} currentTimeSec={engine.timeSec} />
              )}
            </section>
          )}

          {currentTab === 'LOKI' && (
            <>
              {engine && engine.passSpots.length > 0 && (
                <section className="rounded-xl border border-[#D4D9D2] bg-white p-3.5">
                  <h2 className="font-display text-sm font-bold text-[#1A201C]">
                    {t.passSpotsTitle(engine.passSpots.length)}
                  </h2>
                  <div className="mt-2 space-y-1.5">
                    {engine.passSpots.map((p) => {
                      const dist = hunter
                        ? Math.round(Math.hypot(p.pos.x - hunter.pos.x, p.pos.y - hunter.pos.y))
                        : 0;
                      const active = hunter?.activePassId === p.id;
                      const assLoc = getPassAssessmentLoc(p.assessment, lang);
                      return (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                            active
                              ? 'border-[#D97706] bg-[#FFFBEB] text-[#78350F]'
                              : 'border-[#E1E5DF] bg-[#FAFBF9] text-[#28312B]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectPass(p.id);
                              onClose();
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-semibold">{getPassNameLoc(p.name, lang)}</span>
                              <span className="font-mono text-[11px] tabular-nums text-[#5A655E]">
                                {dist} m
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#5A655E]">
                              {assLoc.terrainName} · {t.passSightApprox(p.assessment.visibilityRangeM)}
                            </div>
                          </button>
                          <button
                            type="button"
                            title={t.removePassTitle}
                            onClick={() => onRemovePass(p.id)}
                            className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-[#7A847D] hover:bg-black/5"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="rounded-xl border border-[#D4D9D2] bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#1A201C]">{t.observationsTitle}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNewDay();
                    }}
                    className="flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[#5A655E] hover:bg-[#F2F4F0]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t.newDayBtn}</span>
                  </button>
                </div>
                <div className="mt-2 space-y-2 text-xs">
                  {publicLogs.length === 0 ? (
                    <p className="text-[#66726A]">{t.noObservationsYet}</p>
                  ) : (
                    publicLogs.map((l) => (
                      <div key={l.id} className="border-b border-[#F1F3F0] pb-1.5 last:border-0 last:pb-0">
                        <span className="font-mono text-[11px] text-[#66726A]">
                          {formatClockTime(l.timeSec)}
                        </span>{' '}
                        <span className="text-[#28312B]">{translateSimText(l.messageFi, lang)}</span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}

          {currentTab === 'AJOKOE' && isTrial && trial && (() => {
            const remainingSearchSec = Math.max(0, trial.totalSearchBudgetSec - trial.searchUsedSec);
            const { hakuloisyysPenalty: liveHakuPen, ajoloisyysPenalty: liveAjoPen } =
              computeTrialLoosenessPenalties(trial);
            const canMoveHeat2 = trial.phase === 'ODOTTAA_2_ERAA' && dog?.mode === 'KYTKETTYNA';
            return (
              <section className="space-y-2.5 rounded-xl border border-[#2F5233]/35 bg-white p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-[#1A201C]">{t.trialPanelTitle}</h2>
                  <span className="font-mono text-[11px] font-medium text-[#5A655E]">
                    {getSnowConditionLoc(trial.snowCondition, lang)}
                  </span>
                </div>

                <div className="rounded-lg border border-[#E1E5DF] bg-[#FAFBF9] px-3 py-2 text-xs">
                  <div className="font-semibold text-[#2F5233]">{getTrialPhaseLoc(trial.phase, lang)}</div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#4C5850]">
                    <span>{t.trialSearchBudget}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#1A201C]">
                      {formatMmSs(remainingSearchSec)} / 240:00
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {trial.heats.map((h, idx) => {
                    const active =
                      (idx === 0 &&
                        (trial.phase === 'HAKU_1' || trial.phase === 'AJO_1' || trial.phase === 'KYTKEMINEN_1')) ||
                      (idx === 1 && (trial.phase === 'HAKU_2' || trial.phase === 'AJO_2'));
                    return (
                      <div
                        key={h.heatNumber}
                        className={`rounded-lg border px-2.5 py-2 ${
                          active ? 'border-[#2F5233]/45 bg-[#EDF3EE]' : 'border-[#E1E5DF] bg-[#FAFBF9]'
                        }`}
                      >
                        <div className="text-[11px] font-medium text-[#5A655E]">
                          {t.trialHeatLabel(h.heatNumber)}
                        </div>
                        <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#1A201C]">
                          {formatMmSs(Math.min(120 * 60, h.approvedDriveSec))} / 120:00
                        </div>
                      </div>
                    );
                  })}
                </div>

                {(trial.phase === 'AJO_1' || trial.phase === 'AJO_2') && trial.currentGapSec > 0 && (
                  <div
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                      trial.currentGapSec > 300
                        ? 'border-[#DC2626]/40 bg-[#FEF2F2] text-[#991B1B]'
                        : 'border-[#D97706]/40 bg-[#FFFBEB] text-[#78350F]'
                    }`}
                  >
                    <span className="font-medium">{t.trialActiveGap}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatMmSs(trial.currentGapSec)} / 05:00
                    </span>
                  </div>
                )}

                {trial.supiPauseActive && (
                  <div className="rounded-lg border border-[#D97706]/45 bg-[#FFFBEB] px-3 py-2 text-xs text-[#78350F]">
                    <div className="font-semibold">{t.trialSupiPausedTitle}</div>
                    <p className="mt-0.5 text-[11px] leading-snug opacity-90">{t.trialSupiPausedDesc}</p>
                  </div>
                )}

                {(liveHakuPen > 0 || liveAjoPen > 0 || trial.foxDriveSec >= 30) && (
                  <div className="space-y-1 rounded-lg border border-[#E6D5A9] bg-[#FFFDF7] px-3 py-2 text-[11px] font-medium text-[#92400E]">
                    {(liveHakuPen > 0 || liveAjoPen > 0) && (
                      <div>{t.trialFaultPenaltyLive(liveHakuPen, liveAjoPen)}</div>
                    )}
                    {trial.foxDriveSec >= 30 && (
                      <div>{t.trialFoxWarning(Math.floor(trial.foxDriveSec / 60))}</div>
                    )}
                  </div>
                )}

                {canMoveHeat2 && (
                  <div className="space-y-2 border-t border-[#ECEFE9] pt-2">
                    <p className="text-[11px] leading-snug text-[#434D46]">{t.trialMoveToHeat2Hint}</p>
                    <button
                      type="button"
                      onClick={() => {
                        onMoveToHeat2();
                        onClose();
                      }}
                      className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#2F5233] px-3 text-xs font-semibold text-white active:bg-[#254229]"
                    >
                      {t.trialMoveToHeat2Btn}
                    </button>
                  </div>
                )}
              </section>
            );
          })()}

          {currentTab === 'KEHITYS' && devMode && engine && (
            <DeveloperPanel
              engine={engine}
              params={params}
              onUpdateParams={onUpdateParams}
              showScentOverlay={showScentOverlay}
              onToggleScentOverlay={onToggleScentOverlay}
              showHareRanges={showHareRanges}
              onToggleHareRanges={onToggleHareRanges}
              onLoadScenario={(id) => {
                onLoadScenario(id);
                onClose();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
