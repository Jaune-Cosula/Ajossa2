import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Crosshair,
  Download,
  Eye,
  Footprints,
  HelpCircle,
  MapPin,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { SoundEngine } from './audio/soundEngine';
import { BarkTimeline } from './components/BarkTimeline';
import { DaySummaryModal } from './components/DaySummaryModal';
import { DeveloperPanel } from './components/DeveloperPanel';
import { EncounterOverlay } from './components/EncounterOverlay';
import { GuideModal } from './components/GuideModal';
import { KennelModal } from './components/KennelModal';
import {
  MapToolMode,
  MobileBottomDock,
  MobilePopoverId,
  MobileRadarSheet,
  MobileSheetTab,
  MobileTopBar,
} from './components/MobileHud';
import { StartModal } from './components/StartModal';
import { useDeviceMode } from './hooks/useDeviceMode';
import { LanguageSwitcher, useI18n } from './i18n';
import {
  formatDurationLoc,
  getCompassAtLoc,
  getMoveDirectionLoc,
  getPassAssessmentLoc,
  getPassNameLoc,
  getSnowConditionLoc,
  getTerrainNameLoc,
  getTrackInspectionLoc,
  getTrialPhaseLoc,
  getWeatherNameFromFi,
  getWindDirectionLoc,
  translateSimText,
} from './i18n/simTranslator';
import { CameraState, MapRenderer } from './render/mapRenderer';
import {
  advanceCareerWeekAndRecordDay,
  CareerState,
  CareerWeekAdvanceInfo,
  createInitialCareerState,
  formatCareerDateFi,
  formatCareerDateLoc,
  loadCareerState,
  loadInitialPlayStyle,
  saveCareerState,
  savePlayStyle,
} from './sim/career';
import { AudioCallbacks, DEFAULT_SIM_PARAMS, SimulationEngine } from './sim/engine';
import { KennelState, loadKennel, recordHuntDayForKennelDog, saveKennel } from './sim/kennel';
import {
  DogCollisionInfo,
  exportSessionToFile,
  findDogCollisions,
  mergeImportedDogs,
  parseSaveFileText,
  SavedSession,
} from './sim/saveFiles';
import { preloadMapPreset } from './sim/hirvijahtiMapLoader';
import { loadActiveSession, saveActiveSession } from './sim/sessionStorage';
import { computeTrialLoosenessPenalties } from './sim/trial';
import {
  DogTraits,
  HuntMode,
  KennelDog,
  MapPresetId,
  PassAssessment,
  PlayStyle,
  ShotRecord,
  SimulationParams,
  TestScenarioId,
  TimeSpeedOption,
  TrackInspectionResult,
  Vec2,
  WeatherPreset,
} from './sim/types';
import { formatClockTime, WEATHER_PRESETS } from './sim/weather';

const SPEED_OPTIONS: TimeSpeedOption[] = [0, 1, 2, 5, 10, 20];
const FIXED_SIM_DT = 0.5; // sekuntia simulaatioaikaa per fysiikka-askel
const AUTOSHOOT_PREF_KEY = 'ajossa_autoshoot_v1';

function loadInitialAutoShoot(): boolean {
  try {
    return window.localStorage.getItem(AUTOSHOOT_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const { lang, t } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const { detectedMobile, layoutPreference, setLayoutPreference, isMobileLayout } = useDeviceMode();

  // Aloitus- ja istuntotilat
  const [showStartModal, setShowStartModal] = useState(true);
  const [showKennelModal, setShowKennelModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [hasActiveHunt, setHasActiveHunt] = useState(false);
  const [playStyle, setPlayStyle] = useState<PlayStyle>(() => loadInitialPlayStyle());
  const [seed, setSeed] = useState(194501);
  const [selectedMode, setSelectedMode] = useState<HuntMode>('METSASTYS');
  const [selectedMapId, setSelectedMapId] = useState<MapPresetId>('salokangas');
  const [selectedWeather, setSelectedWeather] = useState<WeatherPreset>(WEATHER_PRESETS[0]);
  const [singleKennel, setSingleKennel] = useState<KennelState>(() => loadKennel());
  const [career, setCareer] = useState<CareerState>(() => loadCareerState());
  const [params, setParams] = useState<SimulationParams>(() => ({
    ...DEFAULT_SIM_PARAMS,
    autoShoot: loadInitialAutoShoot(),
  }));
  const [dayImprovementsFi, setDayImprovementsFi] = useState<string[]>([]);
  const [dayTooShortForProgression, setDayTooShortForProgression] = useState(false);
  const [lastCareerAdvance, setLastCareerAdvance] = useState<CareerWeekAdvanceInfo | null>(null);
  const [isTestScenario, setIsTestScenario] = useState(false);
  const [devModeUsedInHunt, setDevModeUsedInHunt] = useState(false);
  const [isPreparingMap, setIsPreparingMap] = useState(false);

  // Pelinäkymän tilat
  const [speed, setSpeed] = useState<TimeSpeedOption>(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [devMode, setDevMode] = useState(false);
  const [rightTab, setRightTab] = useState<'TUTKA' | 'KEHITYS'>('TUTKA');
  const [showScentOverlay, setShowScentOverlay] = useState(true);
  const [showHareRanges, setShowHareRanges] = useState(true);
  const [mapTool, setMapTool] = useState<MapToolMode>('LIIKU');
  const [mobilePopover, setMobilePopover] = useState<MobilePopoverId>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSheetTab, setMobileSheetTab] = useState<MobileSheetTab>('TUTKA');
  const [replayMode, setReplayMode] = useState(false);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [lastInspection, setLastInspection] = useState<TrackInspectionResult | null>(null);
  const [lastShotBanner, setLastShotBanner] = useState<ShotRecord | null>(null);
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [saveErrorBanner, setSaveErrorBanner] = useState<string | null>(null);
  const [pendingImportCollision, setPendingImportCollision] = useState<{
    kind: 'DOG' | 'KENNEL' | 'SESSION';
    dogs: KennelDog[];
    preferredSelectId?: string;
    session?: SavedSession;
    collisions: DogCollisionInfo[];
  } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    terrainFi: string;
    elevM: number;
    x: number;
    y: number;
    assessment: PassAssessment;
  } | null>(null);

  // Pakotettu kevyempi UI-päivitys ~10 kertaa sekunnissa
  const [, setTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const engineRef = useRef<SimulationEngine | null>(null);
  const userStartedHuntRef = useRef<boolean>(false);
  const saveInFlightRef = useRef<boolean>(false);
  const pendingSaveQueuedRef = useRef<boolean>(false);
  const hoverPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const hoverRafRef = useRef<number>(0);
  const lastHoverKeyRef = useRef<string>('');

  const cameraRef = useRef<CameraState>({
    centerX: 1500,
    centerY: 1500,
    pxPerMeter: 0.42,
  });

  const playStyleRef = useRef<PlayStyle>(playStyle);
  playStyleRef.current = playStyle;
  const singleKennelRef = useRef<KennelState>(singleKennel);
  singleKennelRef.current = singleKennel;
  const careerRef = useRef<CareerState>(career);
  careerRef.current = career;

  const activeHuntPlayStyleRef = useRef<PlayStyle>(playStyle);
  const activeHuntCareerSeasonRef = useRef<number | undefined>(
    playStyle === 'CAREER' ? career.seasonNumber : undefined
  );
  const activeHuntCareerDateTextRef = useRef<string | undefined>(
    playStyle === 'CAREER' ? formatCareerDateFi(career.currentDate) : undefined
  );
  const activeHuntDogIdRef = useRef<string>(
    playStyle === 'CAREER' ? career.kennel.selectedDogId : singleKennel.selectedDogId
  );
  const hasRecordedDayRef = useRef<boolean>(false);
  const dayImprovementsRef = useRef<string[]>(dayImprovementsFi);
  dayImprovementsRef.current = dayImprovementsFi;
  const dayTooShortRef = useRef<boolean>(dayTooShortForProgression);
  dayTooShortRef.current = dayTooShortForProgression;
  const lastCareerAdvanceRef = useRef<CareerWeekAdvanceInfo | null>(lastCareerAdvance);
  lastCareerAdvanceRef.current = lastCareerAdvance;
  const isTestScenarioRef = useRef<boolean>(isTestScenario);
  isTestScenarioRef.current = isTestScenario;
  const devModeUsedInHuntRef = useRef<boolean>(devModeUsedInHunt);
  devModeUsedInHuntRef.current = devModeUsedInHunt;

  const speedRef = useRef<TimeSpeedOption>(speed);
  speedRef.current = speed;
  const devModeRef = useRef(devMode);
  devModeRef.current = devMode;
  const rightTabRef = useRef(rightTab);
  rightTabRef.current = rightTab;
  const replayModeRef = useRef(replayMode);
  replayModeRef.current = replayMode;
  const showSummaryRef = useRef(showSummaryModal);
  showSummaryRef.current = showSummaryModal;
  const hasActiveHuntRef = useRef(hasActiveHunt);
  hasActiveHuntRef.current = hasActiveHunt;
  const showScentRef = useRef(showScentOverlay);
  showScentRef.current = showScentOverlay;
  const showRangesRef = useRef(showHareRanges);
  showRangesRef.current = showHareRanges;
  const passPreviewRef = useRef<{ pos: Vec2; visibilityRangeM: number } | null>(null);

  // Hiiren ja kosketusnäytön raahaus / nipistyszoomaus
  const activePointersRef = useRef<Map<number, { x: number; y: number; pointerType: string }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    lastDist: number;
    lastMidX: number;
    lastMidY: number;
  }>({
    active: false,
    lastDist: 0,
    lastMidX: 0,
    lastMidY: 0,
  });
  const gestureWasMultiTouchRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    moved: boolean;
    pointerType: string;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    camStartX: 1500,
    camStartY: 1500,
    moved: false,
    pointerType: 'mouse',
  });

  const buildAudioCallbacks = useCallback((sound: SoundEngine): AudioCallbacks => {
    return {
      onBark: (_pos, intensity, mode, distToHunterM, bearingRad, propagation) => {
        sound.playDogBark(distToHunterM, bearingRad, propagation, intensity, mode);
      },
      onHunterStep: (terrainMult) => {
        if (speedRef.current <= 2) {
          sound.playHunterStep(terrainMult);
        }
      },
      onShot: () => {
        sound.playShotgunBlast();
      },
    };
  }, []);

  const updateSingleKennel = useCallback((next: KennelState) => {
    setSingleKennel(next);
    singleKennelRef.current = next;
    saveKennel(next);
  }, []);

  const updateCareer = useCallback((next: CareerState) => {
    setCareer(next);
    careerRef.current = next;
    saveCareerState(next);
  }, []);

  const updateActiveKennel = useCallback(
    (next: KennelState) => {
      if (playStyleRef.current === 'CAREER') {
        const nextCareer: CareerState = { ...careerRef.current, kennel: next };
        updateCareer(nextCareer);
      } else {
        updateSingleKennel(next);
      }
    },
    [updateCareer, updateSingleKennel]
  );

  const handlePlayStyleChange = useCallback((next: PlayStyle) => {
    setPlayStyle(next);
    playStyleRef.current = next;
    savePlayStyle(next);
  }, []);

  const handleImportCareer = useCallback(
    (importedCareer: CareerState) => {
      updateCareer(importedCareer);
      handlePlayStyleChange('CAREER');
    },
    [handlePlayStyleChange, updateCareer]
  );

  const finalizeHuntDayInKennel = useCallback(
    (eng: SimulationEngine) => {
      if (hasRecordedDayRef.current) return;
      hasRecordedDayRef.current = true;

      if (isTestScenarioRef.current) {
        dayImprovementsRef.current = [];
        setDayImprovementsFi([]);
        dayTooShortRef.current = false;
        setDayTooShortForProgression(false);
        lastCareerAdvanceRef.current = null;
        setLastCareerAdvance(null);
        return;
      }

      const isUnofficial = devModeUsedInHuntRef.current || devModeRef.current;
      devModeUsedInHuntRef.current = isUnofficial;
      setDevModeUsedInHunt(isUnofficial);

      if (activeHuntPlayStyleRef.current === 'CAREER') {
        const curCareer = careerRef.current;
        const targetDog =
          curCareer.kennel.dogs.find((d) => d.id === activeHuntDogIdRef.current) ??
          curCareer.kennel.dogs.find((d) => d.id === eng.dog.traits.id || d.traits.name === eng.dog.traits.name);

        const res = advanceCareerWeekAndRecordDay(
          curCareer,
          targetDog?.id,
          eng.getDaySummary(),
          { isUnofficial }
        );
        updateCareer(res.nextState);
        dayImprovementsRef.current = res.improvementsFi;
        setDayImprovementsFi(res.improvementsFi);
        dayTooShortRef.current = res.tooShortForProgression;
        setDayTooShortForProgression(res.tooShortForProgression);
        lastCareerAdvanceRef.current = res.advanceInfo;
        setLastCareerAdvance(res.advanceInfo);
        return;
      }

      const curKennel = singleKennelRef.current;
      const targetDog =
        curKennel.dogs.find((d) => d.id === activeHuntDogIdRef.current) ??
        curKennel.dogs.find((d) => d.id === eng.dog.traits.id || d.traits.name === eng.dog.traits.name);

      if (!targetDog) {
        dayImprovementsRef.current = [];
        setDayImprovementsFi([]);
        dayTooShortRef.current = false;
        setDayTooShortForProgression(false);
        lastCareerAdvanceRef.current = null;
        setLastCareerAdvance(null);
        return;
      }

      const result = recordHuntDayForKennelDog(targetDog, eng.getDaySummary(), { isUnofficial });
      const nextKennel: KennelState = {
        ...curKennel,
        dogs: curKennel.dogs.map((d) => (d.id === targetDog.id ? result.updatedDog : d)),
      };
      updateSingleKennel(nextKennel);
      dayImprovementsRef.current = result.improvementsFi;
      setDayImprovementsFi(result.improvementsFi);
      dayTooShortRef.current = result.tooShortForProgression;
      setDayTooShortForProgression(result.tooShortForProgression);
      lastCareerAdvanceRef.current = null;
      setLastCareerAdvance(null);
    },
    [updateCareer, updateSingleKennel]
  );

  const buildSavedSession = useCallback((engine: SimulationEngine): SavedSession => {
    return {
      version: 1,
      savedAtMs: Date.now(),
      speed: speedRef.current,
      devMode: devModeRef.current,
      rightTab: rightTabRef.current,
      replayMode: replayModeRef.current,
      showSummaryModal: showSummaryRef.current,
      playStyle: activeHuntPlayStyleRef.current,
      careerSeasonNumber: activeHuntCareerSeasonRef.current,
      careerDateText: activeHuntCareerDateTextRef.current,
      lastCareerAdvance: lastCareerAdvanceRef.current,
      activeHuntDogId: activeHuntDogIdRef.current,
      dayRecordedToKennel: hasRecordedDayRef.current,
      lastDayImprovements: dayImprovementsRef.current,
      lastDayTooShort: dayTooShortRef.current,
      isTestScenario: isTestScenarioRef.current,
      devModeUsedInHunt: devModeUsedInHuntRef.current,
      camera: { ...cameraRef.current },
      engineSnapshot: engine.exportSnapshot(),
    };
  }, []);

  const persistSessionPayload = useCallback(async (payload: SavedSession) => {
    if (saveInFlightRef.current) {
      pendingSaveQueuedRef.current = true;
      return;
    }
    saveInFlightRef.current = true;
    try {
      const res = await saveActiveSession(payload);
      if (res.ok) {
        setSaveErrorBanner(null);
      } else {
        setSaveErrorBanner(t.saveSessionErrorNotice);
      }
    } finally {
      saveInFlightRef.current = false;
      if (pendingSaveQueuedRef.current) {
        pendingSaveQueuedRef.current = false;
        const latestEngine = engineRef.current;
        if (latestEngine && hasActiveHuntRef.current) {
          void persistSessionPayload(buildSavedSession(latestEngine));
        }
      }
    }
  }, [buildSavedSession, t.saveSessionErrorNotice]);

  const saveSession = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !hasActiveHuntRef.current) return;
    try {
      const payload = buildSavedSession(engine);
      void persistSessionPayload(payload);
    } catch {
      setSaveErrorBanner(t.saveSessionErrorNotice);
    }
  }, [buildSavedSession, persistSessionPayload, t.saveSessionErrorNotice]);

  const restoreSavedSession = useCallback(
    async (parsed: SavedSession, activeDog?: KennelDog) => {
      userStartedHuntRef.current = true;
      await preloadMapPreset(parsed.engineSnapshot.mapId ?? 'salokangas');
      if (!soundRef.current) {
        soundRef.current = new SoundEngine();
      }
      if (!rendererRef.current) {
        rendererRef.current = new MapRenderer();
      }
      const sound = soundRef.current;
      const eng = SimulationEngine.fromSnapshot(parsed.engineSnapshot, buildAudioCallbacks(sound));
      engineRef.current = eng;
      cameraRef.current = parsed.camera ?? {
        centerX: eng.hunter.pos.x,
        centerY: eng.hunter.pos.y,
        pxPerMeter: 0.58,
      };
      setSeed(eng.seed);
      setSelectedMode(eng.mode);
      setSelectedMapId(eng.map.presetId);
      setSelectedWeather(eng.weather);
      const restoredParams = {
        ...eng.params,
        autoShoot: eng.params.autoShoot ?? loadInitialAutoShoot(),
      };
      eng.params = restoredParams;
      setParams(restoredParams);
      const restoredSpeed = parsed.speed ?? 1;
      setSpeed(restoredSpeed);
      speedRef.current = restoredSpeed;
      const restoredDev = Boolean(parsed.devMode);
      setDevMode(restoredDev);
      devModeRef.current = restoredDev;
      const restoredTab = parsed.rightTab ?? 'TUTKA';
      setRightTab(restoredTab);
      rightTabRef.current = restoredTab;
      const restoredReplay = Boolean(parsed.replayMode);
      setReplayMode(restoredReplay);
      replayModeRef.current = restoredReplay;
      const restoredSummary = Boolean(parsed.showSummaryModal);
      setShowSummaryModal(restoredSummary);
      showSummaryRef.current = restoredSummary;

      const restoredStyle: PlayStyle = parsed.playStyle === 'CAREER' ? 'CAREER' : 'SINGLE';
      activeHuntPlayStyleRef.current = restoredStyle;
      activeHuntCareerSeasonRef.current = parsed.careerSeasonNumber;
      activeHuntCareerDateTextRef.current = parsed.careerDateText;
      handlePlayStyleChange(restoredStyle);

      const targetKennel = restoredStyle === 'CAREER' ? careerRef.current.kennel : singleKennelRef.current;
      const restoredDogId =
        parsed.activeHuntDogId ?? eng.dog.traits.id ?? targetKennel.selectedDogId;
      activeHuntDogIdRef.current = restoredDogId;
      if (activeDog) {
        const merged = mergeImportedDogs(targetKennel, [activeDog], activeDog.id);
        if (restoredStyle === 'CAREER') {
          updateCareer({ ...careerRef.current, kennel: merged.nextKennel });
        } else {
          updateSingleKennel(merged.nextKennel);
        }
        activeHuntDogIdRef.current = activeDog.id;
      }
      hasRecordedDayRef.current = Boolean(parsed.dayRecordedToKennel);
      const restoredImps = Array.isArray(parsed.lastDayImprovements)
        ? parsed.lastDayImprovements
        : [];
      dayImprovementsRef.current = restoredImps;
      setDayImprovementsFi(restoredImps);
      const restoredShort = Boolean(parsed.lastDayTooShort);
      dayTooShortRef.current = restoredShort;
      setDayTooShortForProgression(restoredShort);
      const restoredAdv = parsed.lastCareerAdvance ?? null;
      lastCareerAdvanceRef.current = restoredAdv;
      setLastCareerAdvance(restoredAdv);
      const restoredScenario = Boolean(parsed.isTestScenario);
      isTestScenarioRef.current = restoredScenario;
      setIsTestScenario(restoredScenario);
      const restoredDevUsed = Boolean(parsed.devModeUsedInHunt || parsed.devMode);
      devModeUsedInHuntRef.current = restoredDevUsed;
      setDevModeUsedInHunt(restoredDevUsed);

      setLastInspection(null);
      setLastShotBanner(null);
      setHasActiveHunt(true);
      hasActiveHuntRef.current = true;
      setShowStartModal(false);
      setShowKennelModal(false);
      sound.updateAmbience(eng.weather.windSpeedMs, eng.weather.rainIntensity);
      setTick((t) => t + 1);
      void persistSessionPayload(parsed);
    },
    [buildAudioCallbacks, handlePlayStyleChange, persistSessionPayload, updateCareer, updateSingleKennel]
  );

  const handleExportHuntFile = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const huntKennel =
      activeHuntPlayStyleRef.current === 'CAREER' ? careerRef.current.kennel : singleKennelRef.current;
    const activeDog = huntKennel.dogs.find(
      (d) => d.id === activeHuntDogIdRef.current || d.id === engine.dog.traits.id
    );
    const payload = buildSavedSession(engine);
    exportSessionToFile(payload, activeDog);
  }, [buildSavedSession]);

  const applyPendingImport = useCallback(
    async (policy: 'OVERWRITE' | 'KEEP_BOTH') => {
      if (!pendingImportCollision) return;
      const { kind, dogs, preferredSelectId, session } = pendingImportCollision;
      if (kind === 'SESSION' && session) {
        let activeDogToUse = dogs[0];
        let nextSession = session;
        if (policy === 'KEEP_BOTH' && activeDogToUse) {
          const baseKennel =
            (session.playStyle === 'CAREER' ? careerRef.current.kennel : singleKennelRef.current);
          const res = mergeImportedDogs(baseKennel, [activeDogToUse], activeDogToUse.id, 'KEEP_BOTH');
          const clonedDog = res.nextKennel.dogs.find((d) => d.id === res.importedSelectedId) ?? activeDogToUse;
          activeDogToUse = clonedDog;
          nextSession = {
            ...session,
            activeHuntDogId: clonedDog.id,
            engineSnapshot: {
              ...session.engineSnapshot,
              dog: {
                ...session.engineSnapshot.dog,
                traits: {
                  ...session.engineSnapshot.dog.traits,
                  id: clonedDog.id,
                },
              },
            },
          };
        }
        setPendingImportCollision(null);
        await restoreSavedSession(nextSession, activeDogToUse);
        setImportFeedback({
          ok: true,
          text: t.importedSessionNotice(
            nextSession.engineSnapshot.dog.traits.name,
            formatClockTime(nextSession.engineSnapshot.timeSec)
          ),
        });
        return;
      }

      const baseKennel =
        playStyleRef.current === 'CAREER' ? careerRef.current.kennel : singleKennelRef.current;
      const res = mergeImportedDogs(baseKennel, dogs, preferredSelectId, policy);
      updateActiveKennel(res.nextKennel);
      setPendingImportCollision(null);
      if (kind === 'DOG') {
        setImportFeedback({
          ok: true,
          text: t.importedDogNotice(dogs[0].traits.name, dogs[0].huntsCount, res.updatedCount > 0),
        });
      } else {
        setImportFeedback({
          ok: true,
          text: t.importedKennelNotice(res.addedCount, res.updatedCount),
        });
      }
    },
    [pendingImportCollision, restoreSavedSession, t, updateActiveKennel]
  );

  const handleImportFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = parseSaveFileText(text);
        if ('error' in parsed) {
          setImportFeedback({ ok: false, text: t.importInvalidFileError });
          return;
        }
        if (parsed.kind === 'DOG') {
          const baseKennel =
            playStyleRef.current === 'CAREER' ? careerRef.current.kennel : singleKennelRef.current;
          const collisions = findDogCollisions(baseKennel, [parsed.dog]);
          if (collisions.length > 0) {
            setPendingImportCollision({
              kind: 'DOG',
              dogs: [parsed.dog],
              preferredSelectId: parsed.dog.id,
              collisions,
            });
            return;
          }
          const res = mergeImportedDogs(baseKennel, [parsed.dog], parsed.dog.id);
          updateActiveKennel(res.nextKennel);
          setImportFeedback({
            ok: true,
            text: t.importedDogNotice(parsed.dog.traits.name, parsed.dog.huntsCount, res.updatedCount > 0),
          });
        } else if (parsed.kind === 'KENNEL') {
          const baseKennel =
            playStyleRef.current === 'CAREER' ? careerRef.current.kennel : singleKennelRef.current;
          const collisions = findDogCollisions(baseKennel, parsed.kennel.dogs);
          if (collisions.length > 0) {
            setPendingImportCollision({
              kind: 'KENNEL',
              dogs: parsed.kennel.dogs,
              preferredSelectId: parsed.kennel.selectedDogId,
              collisions,
            });
            return;
          }
          const res = mergeImportedDogs(
            baseKennel,
            parsed.kennel.dogs,
            parsed.kennel.selectedDogId
          );
          updateActiveKennel(res.nextKennel);
          setImportFeedback({
            ok: true,
            text: t.importedKennelNotice(res.addedCount, res.updatedCount),
          });
        } else if (parsed.kind === 'CAREER') {
          handleImportCareer(parsed.career);
          setImportFeedback({
            ok: true,
            text: t.importedCareerNotice(
              parsed.career.seasonNumber,
              formatCareerDateLoc(parsed.career.currentDate, lang),
              parsed.career.kennel.dogs.length
            ),
          });
        } else if (parsed.kind === 'SESSION') {
          if (parsed.activeDog) {
            const targetKennel =
              parsed.session.playStyle === 'CAREER' ? careerRef.current.kennel : singleKennelRef.current;
            const collisions = findDogCollisions(targetKennel, [parsed.activeDog]);
            if (collisions.length > 0) {
              setPendingImportCollision({
                kind: 'SESSION',
                dogs: [parsed.activeDog],
                preferredSelectId: parsed.activeDog.id,
                session: parsed.session,
                collisions,
              });
              return;
            }
          }
          await restoreSavedSession(parsed.session, parsed.activeDog);
          setImportFeedback({
            ok: true,
            text: t.importedSessionNotice(
              parsed.session.engineSnapshot.dog.traits.name,
              formatClockTime(parsed.session.engineSnapshot.timeSec)
            ),
          });
        }
      } catch {
        setImportFeedback({ ok: false, text: t.importInvalidFileError });
      }
    },
    [handleImportCareer, lang, restoreSavedSession, t, updateActiveKennel]
  );

  const createNewEngine = useCallback(
    (
      newSeed: number,
      weather: WeatherPreset,
      simParams: SimulationParams,
      dogTraits: DogTraits,
      mapId: MapPresetId = 'salokangas',
      mode: HuntMode = 'METSASTYS',
      skipNightPhase = false
    ) => {
      if (!soundRef.current) {
        soundRef.current = new SoundEngine();
      }
      if (!rendererRef.current) {
        rendererRef.current = new MapRenderer();
      }

      const sound = soundRef.current;
      const eng = new SimulationEngine(
        newSeed,
        weather,
        simParams,
        dogTraits,
        buildAudioCallbacks(sound),
        skipNightPhase,
        mapId,
        mode
      );

      engineRef.current = eng;
      cameraRef.current = {
        centerX: eng.hunter.pos.x,
        centerY: eng.hunter.pos.y,
        pxPerMeter: 0.58,
      };
      sound.updateAmbience(weather.windSpeedMs, weather.rainIntensity);
      setLastInspection(null);
      setLastShotBanner(null);
      setReplayMode(false);
      setShowSummaryModal(false);
      setTick((t) => t + 1);
    },
    [buildAudioCallbacks]
  );

  // Esilataa valittu MML-karttapaketti taustalla jo aloitusikkunassa
  useEffect(() => {
    void preloadMapPreset(selectedMapId);
  }, [selectedMapId]);

  // Palauta kesken jäänyt jahti automaattisesti IndexedDB:stä (tai vanhasta localStorage-tallennuksesta);
  // vältetään turha yösimulaation ajo käynnistyksessä ennen kuin käyttäjä aloittaa jahdin.
  useEffect(() => {
    if (!soundRef.current) {
      soundRef.current = new SoundEngine();
    }
    if (!rendererRef.current) {
      rendererRef.current = new MapRenderer();
    }

    let cancelled = false;
    void loadActiveSession().then(async ({ session }) => {
      if (cancelled || userStartedHuntRef.current || !session) return;
      await preloadMapPreset(session.engineSnapshot.mapId ?? 'salokangas');
      if (cancelled || userStartedHuntRef.current) return;
      await restoreSavedSession(session);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tallenna jahti automaattisesti ennen sivun sulkemista tai taustalle siirtymistä
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        saveSession();
      }
    };
    const handleUnload = () => {
      saveSession();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [saveSession]);

  // Pääsilmukka: riippumaton ruudunpäivitysnopeudesta kiinteällä aika-askeleella
  useEffect(() => {
    let rafId = 0;
    let lastPerf = performance.now();
    let simAccumulator = 0;
    let uiTimer = 0;
    let saveTimer = 0;

    const loop = (now: number) => {
      const frameDt = Math.min(0.1, Math.max(0, (now - lastPerf) / 1000));
      lastPerf = now;

      const engine = engineRef.current;
      const renderer = rendererRef.current;
      const canvas = canvasRef.current;

      try {
        if (engine && !showStartModal && !engine.isDayEnded && speedRef.current > 0) {
          simAccumulator += frameDt * speedRef.current;
          let steps = 0;
          const maxStepsPerFrame = 80;

          while (simAccumulator >= FIXED_SIM_DT && steps < maxStepsPerFrame) {
            engine.step(FIXED_SIM_DT);
            const autoShot = engine.consumeLastAutoShot();
            if (autoShot) {
              setLastShotBanner(autoShot);
              saveSession();
            }
            simAccumulator -= FIXED_SIM_DT;
            steps++;
          }

          if (engine.activeEncounter && speedRef.current > 1) {
            setSpeed(1);
            engine.consumeAutoSlowdownRequest();
          } else if (engine.consumeAutoSlowdownRequest() && speedRef.current > 2) {
            setSpeed(1);
          }

          if (engine.isDayEnded) {
            finalizeHuntDayInKennel(engine);
            setSpeed(0);
            speedRef.current = 0;
            setShowSummaryModal(true);
            showSummaryRef.current = true;
            saveSession();
          }
        }

        if (engine && renderer && canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const dpr = window.devicePixelRatio || 1;
            const rect = canvas.getBoundingClientRect();
            const targetW = Math.max(1, Math.floor(rect.width * dpr));
            const targetH = Math.max(1, Math.floor(rect.height * dpr));
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }
            ctx.save();
            ctx.scale(dpr, dpr);
            renderer.render(ctx, rect.width, rect.height, engine, cameraRef.current, {
              devMode: devModeRef.current,
              replayMode: replayModeRef.current,
              showScentOverlay: showScentRef.current,
              showHareRanges: showRangesRef.current,
              passPreview: passPreviewRef.current,
              activeEncounterHareId: engine.activeEncounter?.hareId ?? null,
              lang: langRef.current,
            });
            ctx.restore();
          }
        }
      } catch (err) {
        console.error('Simulaatiosilmukan virhe:', err);
      }

      uiTimer += frameDt;
      if (uiTimer >= 0.1) {
        uiTimer = 0;
        setTick((t) => (t + 1) % 1000000);
      }

      saveTimer += frameDt;
      if (saveTimer >= 30.0) {
        saveTimer = 0;
        saveSession();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [showStartModal, saveSession, finalizeHuntDayInKennel]);

  useEffect(() => {
    return () => {
      if (hoverRafRef.current) {
        cancelAnimationFrame(hoverRafRef.current);
      }
    };
  }, []);

  const screenToWorld = (clientX: number, clientY: number): Vec2 | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      x: cam.centerX + (sx - rect.width / 2) / cam.pxPerMeter,
      y: cam.centerY + (sy - rect.height / 2) / cam.pxPerMeter,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundRef.current?.init();
    if (mobilePopover) {
      setMobilePopover(null);
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }

    activePointersRef.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      pointerType: e.pointerType,
    });

    if (activePointersRef.current.size === 1) {
      gestureWasMultiTouchRef.current = false;
      pinchRef.current.active = false;
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        camStartX: cameraRef.current.centerX,
        camStartY: cameraRef.current.centerY,
        moved: false,
        pointerType: e.pointerType,
      };
    } else if (activePointersRef.current.size >= 2) {
      gestureWasMultiTouchRef.current = true;
      dragRef.current.active = false;
      const pts = Array.from(activePointersRef.current.values());
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      pinchRef.current = {
        active: true,
        lastDist: Math.hypot(dx, dy),
        lastMidX: (pts[0].x + pts[1].x) / 2 - rect.left,
        lastMidY: (pts[0].y + pts[1].y) / 2 - rect.top,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        pointerType: e.pointerType,
      });
    }

    if (activePointersRef.current.size >= 2 && pinchRef.current.active) {
      const pts = Array.from(activePointersRef.current.values());
      const rect = e.currentTarget.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);

      if (pinchRef.current.lastDist > 6 && dist > 6) {
        const cam = cameraRef.current;
        const maxW = engineRef.current?.map.widthM ?? 3000;
        const maxH = engineRef.current?.map.heightM ?? 3000;
        const worldMidX = cam.centerX + (pinchRef.current.lastMidX - rect.width / 2) / cam.pxPerMeter;
        const worldMidY = cam.centerY + (pinchRef.current.lastMidY - rect.height / 2) / cam.pxPerMeter;

        const nextZoom = Math.max(0.15, Math.min(2.6, cam.pxPerMeter * (dist / pinchRef.current.lastDist)));
        cam.pxPerMeter = nextZoom;
        cam.centerX = Math.max(0, Math.min(maxW, worldMidX - (midX - rect.width / 2) / nextZoom));
        cam.centerY = Math.max(0, Math.min(maxH, worldMidY - (midY - rect.height / 2) / nextZoom));
      }

      pinchRef.current.lastDist = dist;
      pinchRef.current.lastMidX = midX;
      pinchRef.current.lastMidY = midY;
      return;
    }

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const moveThreshold = dragRef.current.pointerType === 'touch' ? 9 : 5;
      if (Math.hypot(dx, dy) > moveThreshold) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        const cam = cameraRef.current;
        const maxW = engineRef.current?.map.widthM ?? 3000;
        const maxH = engineRef.current?.map.heightM ?? 3000;
        cam.centerX = Math.max(0, Math.min(maxW, dragRef.current.camStartX - dx / cam.pxPerMeter));
        cam.centerY = Math.max(0, Math.min(maxH, dragRef.current.camStartY - dy / cam.pxPerMeter));
        return;
      }
    }

    if (e.pointerType === 'touch') {
      return;
    }

    hoverPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
    if (hoverRafRef.current) return;

    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = 0;
      const ptr = hoverPointerRef.current;
      const engine = engineRef.current;
      if (!ptr || !engine) return;
      const worldPt = screenToWorld(ptr.clientX, ptr.clientY);
      if (
        worldPt &&
        worldPt.x >= 0 &&
        worldPt.x <= engine.map.widthM &&
        worldPt.y >= 0 &&
        worldPt.y <= engine.map.heightM
      ) {
        const rx = Math.round(worldPt.x);
        const ry = Math.round(worldPt.y);
        const key = `${rx}:${ry}:${mapTool}`;
        if (lastHoverKeyRef.current === key) return;
        lastHoverKeyRef.current = key;
        const assessment = engine.map.assessTerrainSpot(worldPt);
        setHoverInfo({
          terrainFi: assessment.terrainNameFi,
          elevM: assessment.elevationM,
          x: rx,
          y: ry,
          assessment,
        });
        passPreviewRef.current =
          mapTool === 'PASSI' ? { pos: worldPt, visibilityRangeM: assessment.visibilityRangeM } : null;
      } else if (lastHoverKeyRef.current !== '') {
        lastHoverKeyRef.current = '';
        setHoverInfo(null);
        passPreviewRef.current = null;
      }
    });
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (activePointersRef.current.size === 1) {
      pinchRef.current.active = false;
      const remaining = Array.from(activePointersRef.current.values())[0];
      dragRef.current = {
        active: true,
        startX: remaining.x,
        startY: remaining.y,
        camStartX: cameraRef.current.centerX,
        camStartY: cameraRef.current.centerY,
        moved: true,
        pointerType: remaining.pointerType,
      };
      return;
    }

    pinchRef.current.active = false;
    const wasMoved = dragRef.current.moved || gestureWasMultiTouchRef.current;
    dragRef.current.active = false;
    gestureWasMultiTouchRef.current = false;

    if (e.type === 'pointercancel' || wasMoved || showStartModal || replayMode) return;

    const engine = engineRef.current;
    if (!engine || engine.isDayEnded) return;
    const pt = screenToWorld(e.clientX, e.clientY);
    if (!pt || pt.x < 0 || pt.x > engine.map.widthM || pt.y < 0 || pt.y > engine.map.heightM) return;

    if (mapTool === 'LIIKU') {
      engine.moveHunterTo(pt);
    } else if (mapTool === 'PASSI') {
      engine.addPassSpot(pt);
      passPreviewRef.current = null;
      setMapTool('LIIKU');
    } else if (mapTool === 'MERKINTA') {
      engine.addCustomMarker(pt, 'Merkintä', `Karttapiste ${Math.round(pt.x)}, ${Math.round(pt.y)}`);
    }
    setTick((t) => t + 1);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = cameraRef.current;

    const worldBeforeX = cam.centerX + (sx - rect.width / 2) / cam.pxPerMeter;
    const worldBeforeY = cam.centerY + (sy - rect.height / 2) / cam.pxPerMeter;

    const factor = e.deltaY < 0 ? 1.16 : 0.86;
    const nextZoom = Math.max(0.15, Math.min(2.6, cam.pxPerMeter * factor));
    cam.pxPerMeter = nextZoom;

    cam.centerX = worldBeforeX - (sx - rect.width / 2) / nextZoom;
    cam.centerY = worldBeforeY - (sy - rect.height / 2) / nextZoom;
  };

  const zoomBy = (factor: number) => {
    const cam = cameraRef.current;
    cam.pxPerMeter = Math.max(0.15, Math.min(2.6, cam.pxPerMeter * factor));
  };

  const centerOnHunter = () => {
    const engine = engineRef.current;
    if (!engine) return;
    cameraRef.current.centerX = engine.hunter.pos.x;
    cameraRef.current.centerY = engine.hunter.pos.y;
  };

  const centerOnDogGps = () => {
    const engine = engineRef.current;
    if (!engine) return;
    cameraRef.current.centerX = engine.dog.gpsPos.x;
    cameraRef.current.centerY = engine.dog.gpsPos.y;
  };

  const handleStartGame = async () => {
    if (isPreparingMap) return;
    userStartedHuntRef.current = true;
    soundRef.current?.init();
    const isCareer = playStyleRef.current === 'CAREER';
    const curCareer = careerRef.current;
    const curKennel = isCareer ? curCareer.kennel : singleKennelRef.current;
    const selectedKennelDog =
      curKennel.dogs.find((d) => d.id === curKennel.selectedDogId) ?? curKennel.dogs[0];

    setIsPreparingMap(true);
    try {
      await preloadMapPreset(selectedMapId);
    } finally {
      setIsPreparingMap(false);
    }

    activeHuntPlayStyleRef.current = playStyleRef.current;
    activeHuntCareerSeasonRef.current = isCareer ? curCareer.seasonNumber : undefined;
    activeHuntCareerDateTextRef.current = isCareer ? formatCareerDateFi(curCareer.currentDate) : undefined;
    activeHuntDogIdRef.current = selectedKennelDog.id;
    hasRecordedDayRef.current = false;
    isTestScenarioRef.current = false;
    setIsTestScenario(false);
    dayImprovementsRef.current = [];
    setDayImprovementsFi([]);
    dayTooShortRef.current = false;
    setDayTooShortForProgression(false);
    lastCareerAdvanceRef.current = null;
    setLastCareerAdvance(null);
    const devAtStart = devModeRef.current;
    devModeUsedInHuntRef.current = devAtStart;
    setDevModeUsedInHunt(devAtStart);

    const launchSeed = isCareer ? curCareer.currentWeekSeed : seed;
    const launchWeather = isCareer ? curCareer.currentWeekWeather : selectedWeather;

    createNewEngine(
      launchSeed,
      launchWeather,
      params,
      selectedKennelDog.traits,
      selectedMapId,
      selectedMode
    );
    hasActiveHuntRef.current = true;
    setHasActiveHunt(true);
    setShowStartModal(false);
    setSpeed(1);
    speedRef.current = 1;
    window.setTimeout(() => saveSession(), 0);
  };

  const handleToggleSound = () => {
    soundRef.current?.init();
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundRef.current?.setEnabled(next);
  };

  const handleUpdateParams = (next: SimulationParams) => {
    setParams(next);
    try {
      window.localStorage.setItem(AUTOSHOOT_PREF_KEY, next.autoShoot ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    if (engineRef.current) {
      engineRef.current.params = { ...next };
      saveSession();
    }
  };

  const handleLoadScenario = async (id: TestScenarioId) => {
    userStartedHuntRef.current = true;
    if (!engineRef.current) {
      await preloadMapPreset(selectedMapId);
      const curKennel =
        playStyleRef.current === 'CAREER' ? careerRef.current.kennel : singleKennelRef.current;
      const selectedKennelDog =
        curKennel.dogs.find((d) => d.id === curKennel.selectedDogId) ?? curKennel.dogs[0];
      createNewEngine(seed, selectedWeather, params, selectedKennelDog.traits, selectedMapId, 'METSASTYS', true);
    }
    const engine = engineRef.current;
    if (!engine) return;
    soundRef.current?.init();
    hasRecordedDayRef.current = false;
    isTestScenarioRef.current = true;
    setIsTestScenario(true);
    dayImprovementsRef.current = [];
    setDayImprovementsFi([]);
    dayTooShortRef.current = false;
    setDayTooShortForProgression(false);

    engine.loadScenario(id);
    cameraRef.current.centerX = engine.dog.pos.x;
    cameraRef.current.centerY = engine.dog.pos.y;
    cameraRef.current.pxPerMeter = 1.05;
    setLastShotBanner(null);
    hasActiveHuntRef.current = true;
    setHasActiveHunt(true);
    setSpeed(1);
    speedRef.current = 1;
    setTick((t) => t + 1);
    window.setTimeout(() => saveSession(), 0);
  };

  useEffect(() => {
    if (!lastShotBanner) return;
    const timer = window.setTimeout(() => setLastShotBanner(null), 7000);
    return () => window.clearTimeout(timer);
  }, [lastShotBanner]);

  const engine = engineRef.current;
  const dog = engine?.dog;
  const hunter = engine?.hunter;

  // Laske GPS-suuntima, liikesuunta ja etäisyys koiraan (käyttää GPS-koordinaatteja, ei todellista sijaintia!)
  let dogGpsDistM = 0;
  let dogCompassFi = '—';
  let dogMoveSummaryFi = 'Paikallaan';
  let gpsPingAgeSec = 0;
  let lastHeardBarkSec: number | null = null;
  let latestBarkRate = 0;

  if (engine && dog && hunter) {
    const dx = dog.gpsPos.x - hunter.pos.x;
    const dy = dog.gpsPos.y - hunter.pos.y;
    dogGpsDistM = Math.hypot(dx, dy);
    const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const dirs = ['Idässä', 'Kaakossa', 'Etelässä', 'Lounaassa', 'Lännessä', 'Luoteessa', 'Pohjoisessa', 'Koillisessa'];
    dogCompassFi = dogGpsDistM < 15 ? 'Vieressä' : dirs[Math.round(deg / 45) % 8];
    gpsPingAgeSec = Math.max(0, Math.round(engine.timeSec - dog.gpsLastPingSec));
    if (dog.lastBarkTimeSec > 0) {
      lastHeardBarkSec = Math.max(0, Math.round(engine.timeSec - dog.lastBarkTimeSec));
    }
    const lastGpsPt = dog.gpsTrack[dog.gpsTrack.length - 1];
    latestBarkRate = lastGpsPt ? Math.round(lastGpsPt.barkRate) : 0;

    if (dog.mode === 'KYTKETTYNA') {
      dogMoveSummaryFi = 'Kytkettynä';
    } else if (dog.gpsTrack.length >= 2) {
      const refIdx = Math.max(0, dog.gpsTrack.length - 4);
      const refPt = dog.gpsTrack[refIdx];
      const curPt = dog.gpsTrack[dog.gpsTrack.length - 1];
      const moveDx = curPt.x - refPt.x;
      const moveDy = curPt.y - refPt.y;
      const moveDist = Math.hypot(moveDx, moveDy);
      if (moveDist < 10) {
        dogMoveSummaryFi = dog.gpsSpeedMs > 1.2 ? 'Pyörii paikallaan' : 'Paikallaan';
      } else {
        const mDeg = ((Math.atan2(moveDy, moveDx) * 180) / Math.PI + 360) % 360;
        const moveDirs = ['itään', 'kaakkoon', 'etelään', 'lounaaseen', 'länteen', 'luoteeseen', 'pohjoiseen', 'koilliseen'];
        dogMoveSummaryFi = `Suunta ${moveDirs[Math.round(mDeg / 45) % 8]}`;
      }
    }
  }

  const trueDogDistM = engine && dog && hunter ? Math.hypot(dog.pos.x - hunter.pos.x, dog.pos.y - hunter.pos.y) : 0;
  const canLeash = dog ? dog.mode !== 'KYTKETTYNA' && trueDogDistM <= 28 : false;
  const isTrial = engine?.mode === 'AJOKOE';
  const trial = isTrial ? engine?.trial ?? null : null;
  const bayedSupi =
    !replayMode && !engine?.isDayEnded && !engine?.activeEncounter
      ? engine?.getBayedRaccoonDogForHunter() ?? null
      : null;

  const publicLogs = engine ? engine.logs.filter((l) => !l.devOnly).slice(0, 20) : [];

  const formatMmSs = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  const handleEndDayNow = () => {
    const curEngine = engineRef.current;
    if (!curEngine) return;
    curEngine.endDay();
    finalizeHuntDayInKennel(curEngine);
    setSpeed(0);
    speedRef.current = 0;
    setShowSummaryModal(true);
    showSummaryRef.current = true;
    saveSession();
  };

  const handleToggleDevModeNow = () => {
    const next = !devMode;
    setDevMode(next);
    devModeRef.current = next;
    if (next) {
      devModeUsedInHuntRef.current = true;
      setDevModeUsedInHunt(true);
    }
    setRightTab(next ? 'KEHITYS' : 'TUTKA');
    setMobileSheetTab(next ? 'KEHITYS' : 'TUTKA');
    saveSession();
  };

  const handleSelectSpeedNow = (opt: TimeSpeedOption) => {
    soundRef.current?.init();
    setSpeed(opt);
    speedRef.current = opt;
    saveSession();
  };

  const canMoveHeat2 = Boolean(trial?.phase === 'ODOTTAA_2_ERAA' && dog?.mode === 'KYTKETTYNA');

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#ECEEE9] text-[#1A201C]">
      {isMobileLayout && mobilePopover !== null && (
        <div
          className="fixed inset-0 z-30 bg-black/10"
          onClick={() => setMobilePopover(null)}
          aria-hidden="true"
        />
      )}

      {isMobileLayout ? (
        <MobileTopBar
          engine={engine ?? null}
          speed={speed}
          onSelectSpeed={handleSelectSpeedNow}
          activePopover={mobilePopover}
          onTogglePopover={(id) => {
            setMobileSheetOpen(false);
            setMobilePopover(id);
          }}
          dogGpsDistM={dogGpsDistM}
          latestBarkRate={latestBarkRate}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          devMode={devMode}
          onToggleDevMode={handleToggleDevModeNow}
          isTrial={Boolean(isTrial)}
          autoShoot={Boolean(params.autoShoot)}
          onToggleAutoShoot={(val) => handleUpdateParams({ ...params, autoShoot: val })}
          onOpenKennel={() => setShowKennelModal(true)}
          onOpenGuide={() => setShowGuideModal(true)}
          onExportHunt={handleExportHuntFile}
          onNewDay={() => setShowStartModal(true)}
          onEndDay={handleEndDayNow}
          detectedMobile={detectedMobile}
          layoutPreference={layoutPreference}
          onChangeLayoutPreference={setLayoutPreference}
        />
      ) : (
        /* Ylätunniste: Rauhallinen 3-vyöhykkeinen hallintapalkki (työpöytä) */
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#D4D9D2] bg-[#FAFBF9] px-5">
          {/* Vyöhyke 1: Nimi + olosuhdetieto */}
          <div className="flex min-w-0 items-baseline gap-3">
            <span className="font-display text-lg font-bold tracking-tight text-[#1A201C] whitespace-nowrap shrink-0">
              Ajossa
            </span>
            {activeHuntPlayStyleRef.current === 'CAREER' && activeHuntCareerDateTextRef.current && (
              <span className="hidden sm:inline-block rounded-md border border-[#2F5233]/30 bg-[#EDF3EE] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#2F5233] whitespace-nowrap shrink-0">
                {(() => {
                  const parts = activeHuntCareerDateTextRef.current!.split('.').map(Number);
                  const dateFmt =
                    parts.length === 3 && parts.every(Number.isFinite)
                      ? formatCareerDateLoc({ day: parts[0], month: parts[1], year: parts[2] }, lang)
                      : activeHuntCareerDateTextRef.current!;
                  return lang === 'en'
                    ? `S${activeHuntCareerSeasonRef.current ?? career.seasonNumber} · ${dateFmt}`
                    : `Kausi ${activeHuntCareerSeasonRef.current ?? career.seasonNumber} · ${dateFmt}`;
                })()}
              </span>
            )}
            {engine && (
              <span className="hidden lg:inline-block truncate text-xs text-[#5A655E]">
                {t.headerConditions(
                  engine.map.presetNameFi,
                  getWeatherNameFromFi(engine.weather.nameFi, lang),
                  engine.weather.temperatureC > 0 ? `+${engine.weather.temperatureC}` : String(engine.weather.temperatureC),
                  getWindDirectionLoc(engine.weather.windDirRad, lang),
                  engine.weather.windSpeedMs.toFixed(1),
                  formatDurationLoc(engine.getRemainingDaylightSec(), lang)
                )}
              </span>
            )}
          </div>

          {/* Vyöhyke 2: Kello ja ajan nopeus */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="font-mono text-base font-semibold text-[#1A201C] whitespace-nowrap">
              {engine ? formatClockTime(engine.timeSec) : '07:45'}
            </div>
            <div className="flex items-center gap-0.5 rounded-lg border border-[#D4D9D2] bg-[#EFF2ED] p-0.5">
              {SPEED_OPTIONS.map((opt) => {
                const active = speed === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSelectSpeedNow(opt)}
                    className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#2F5233] text-white'
                        : 'text-[#434D46] hover:bg-white/70 hover:text-[#1A201C]'
                    }`}
                  >
                    {opt === 0 ? (
                      <>
                        <Pause className="h-3 w-3" />
                        <span>{t.pauseLabel}</span>
                      </>
                    ) : (
                      <>
                        {opt === 1 && <Play className="h-3 w-3" />}
                        <span>{opt}×</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vyöhyke 3: Kieli, koiratarha, ääni, kehittäjätila ja päivän lopetus */}
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher compact />

            {(detectedMobile || layoutPreference !== 'AUTO') && (
              <button
                type="button"
                onClick={() => setLayoutPreference('MOBILE')}
                title={t.mobileSwitchToMobileBtn}
                className="flex items-center gap-1 rounded-lg border border-[#D4D9D2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#28312B] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap shrink-0"
              >
                <Smartphone className="h-3.5 w-3.5 text-[#2F5233]" />
                <span className="hidden xl:inline">{t.mobileSwitchToMobileBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              title={t.guideBtnTitle}
              className="flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#28312B] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap shrink-0"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#2F5233]" />
              <span className="hidden md:inline">{t.guideBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowKennelModal(true)}
              title={t.kennelDiaryHeaderTitle}
              className="flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-3 py-1.5 text-xs font-medium text-[#28312B] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#2F5233]" />
              <span className="hidden md:inline">{t.kennelDiaryHeaderBtn}</span>
            </button>

            {engine && (
              <button
                type="button"
                onClick={handleExportHuntFile}
                title={t.saveHuntFileTitle}
                className="flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#28312B] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-[#2F5233]" />
                <span className="hidden xl:inline">{t.saveHuntFileBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleSound}
              title={soundEnabled ? t.muteTitle : t.unmuteTitle}
              className="flex items-center gap-1.5 rounded-lg border border-[#D4D9D2] bg-white px-3 py-1.5 text-xs font-medium text-[#28312B] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap shrink-0"
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#2F5233]" /> : <VolumeX className="h-3.5 w-3.5 text-[#7A847D]" />}
              <span className="hidden sm:inline">{soundEnabled ? t.soundOn : t.soundMuted}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleDevModeNow}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                devMode
                  ? 'border-[#1E40AF] bg-[#EFF6FF] text-[#1E3A8A]'
                  : 'border-[#D4D9D2] bg-white text-[#28312B] hover:bg-[#F2F4F0]'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>{t.devModeBtn}</span>
            </button>

            {engine && (
              <button
                type="button"
                onClick={handleEndDayNow}
                className="rounded-lg bg-[#28312B] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1A201C] whitespace-nowrap shrink-0"
              >
                {isTrial ? t.endTrialBtn : t.endDayBtn}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Päänäkymä: Maastokartta + Koiratutkapaneeli */}
      <div className={`flex min-h-0 flex-1 ${isMobileLayout ? 'flex-col' : 'flex-row'}`}>
        {/* Vasen: Topografinen kartta-canvas */}
        <div
          ref={containerRef}
          className={`relative flex-1 overflow-hidden bg-[#E5E8E2] ${isMobileLayout ? 'min-h-0' : 'min-h-[320px]'}`}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onPointerLeave={() => {
              if (activePointersRef.current.size === 0) {
                dragRef.current.active = false;
              }
              passPreviewRef.current = null;
              lastHoverKeyRef.current = '';
              setHoverInfo(null);
            }}
            onWheel={handleWheel}
            className="h-full w-full cursor-crosshair touch-none block"
          />

          {/* Kartan zoomaus- ja keskityspainikkeet */}
          <div
            className={`absolute flex flex-col gap-1.5 ${
              isMobileLayout ? 'bottom-3 right-2.5 z-10' : 'right-4 top-4'
            }`}
          >
            <button
              type="button"
              onClick={() => zoomBy(1.25)}
              title={t.zoomInTitle}
              className={`flex items-center justify-center rounded-xl border border-[#C8CEC6] bg-white/95 text-[#1A201C] shadow-xs hover:bg-white ${
                isMobileLayout ? 'h-11 w-11' : 'h-9 w-9 rounded-lg'
              }`}
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => zoomBy(0.8)}
              title={t.zoomOutTitle}
              className={`flex items-center justify-center rounded-xl border border-[#C8CEC6] bg-white/95 text-[#1A201C] shadow-xs hover:bg-white ${
                isMobileLayout ? 'h-11 w-11' : 'h-9 w-9 rounded-lg'
              }`}
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={centerOnHunter}
              title={t.centerHunterTitle}
              className={`flex items-center justify-center rounded-xl border border-[#C8CEC6] bg-white/95 text-[#1D4ED8] shadow-xs hover:bg-white ${
                isMobileLayout ? 'h-11 w-11' : 'h-9 w-9 rounded-lg'
              }`}
            >
              <Crosshair className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={centerOnDogGps}
              title={t.centerDogGpsTitle}
              className={`flex items-center justify-center rounded-xl border border-[#C8CEC6] bg-white/95 text-[#DC2626] shadow-xs hover:bg-white ${
                isMobileLayout ? 'h-11 w-11' : 'h-9 w-9 rounded-lg'
              }`}
            >
              <Radio className="h-4 w-4" />
            </button>
          </div>

          {/* Mobiilin aktiivisen kosketustyökalun vihje */}
          {isMobileLayout && mapTool !== 'LIIKU' && !replayMode && (
            <div className="absolute left-2.5 top-2.5 z-10 flex items-center gap-2 rounded-xl border border-[#D97706]/45 bg-[#FFFBEB]/95 px-3 py-1.5 text-xs font-semibold text-[#78350F] shadow-sm backdrop-blur-xs">
              <span>{t.mobileTapToolHint(mapTool === 'PASSI' ? t.toolPass : t.toolMarker)}</span>
              <button
                type="button"
                onClick={() => setMapTool('LIIKU')}
                className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-black/5"
                title={t.closeBtn}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Mobiilin 2. erään siirtymisen pikapainike kartalla */}
          {isMobileLayout && canMoveHeat2 && engine && (
            <button
              type="button"
              onClick={() => {
                if (engine.moveHunterToHeat2Sector()) {
                  cameraRef.current.centerX = engine.hunter.pos.x;
                  cameraRef.current.centerY = engine.hunter.pos.y;
                  setTick((tickVal) => tickVal + 1);
                  saveSession();
                }
              }}
              className="absolute bottom-3 left-2.5 z-10 flex min-h-[44px] items-center rounded-xl bg-[#2F5233] px-3.5 text-xs font-semibold text-white shadow-lg active:bg-[#254229]"
            >
              {t.mobileHeat2ReadyShort}
            </button>
          )}

          {/* Ampumatilanne ja laukauksen tulos (pois päältä ajokokeessa) */}
          {!isTrial && engine?.activeEncounter && !replayMode && !engine.isDayEnded && (
            <EncounterOverlay
              encounter={engine.activeEncounter}
              autoShootEnabled={Boolean(params.autoShoot)}
              onShoot={() => {
                soundRef.current?.init();
                const rec = engine.fireShot();
                if (rec) {
                  setLastShotBanner(rec);
                }
                setTick((t) => t + 1);
                saveSession();
              }}
              onLetPass={() => {
                engine.letHarePass();
                setTick((t) => t + 1);
                saveSession();
              }}
            />
          )}

          {bayedSupi && engine && hunter && (
            <div className="absolute left-1/2 top-2.5 sm:top-4 z-20 w-[min(94vw,396px)] -translate-x-1/2 rounded-xl border border-[#D97706]/55 bg-[#FFFBEB]/96 p-3.5 sm:p-4 shadow-lg backdrop-blur-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#78350F]">
                  {t.bayedBannerTitle}
                </h3>
                <span className="rounded bg-[#FEF3C7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#92400E]">
                  {Math.round(Math.hypot(bayedSupi.pos.x - hunter.pos.x, bayedSupi.pos.y - hunter.pos.y))} m
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#78350F]">
                {t.bayedBannerDesc(
                  dog?.traits.name ?? 'Reki',
                  Math.round(Math.hypot(bayedSupi.pos.x - hunter.pos.x, bayedSupi.pos.y - hunter.pos.y))
                )}
              </p>
              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundRef.current?.init();
                      const rec = engine.dispatchRaccoonDog(bayedSupi.profile.id);
                      if (rec) {
                        setLastShotBanner(rec);
                      }
                      setTick((tick) => tick + 1);
                      saveSession();
                    }}
                    className="min-h-[44px] rounded-lg bg-[#B45309] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#92400E]"
                  >
                    {isTrial ? t.dispatchRaccoonDogNoGunBtn : t.dispatchRaccoonDogBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msgFi = engine.releaseBayedRaccoonDog(bayedSupi.profile.id);
                      if (msgFi) {
                        setLastShotBanner({
                          id: `release-supi-${Math.round(engine.timeSec * 10)}`,
                          timeSec: engine.timeSec,
                          pos: { ...bayedSupi.pos },
                          distanceM: Math.round(Math.hypot(bayedSupi.pos.x - hunter.pos.x, bayedSupi.pos.y - hunter.pos.y)),
                          outcome: 'OHI',
                          messageFi: msgFi,
                        });
                      }
                      setTick((tick) => tick + 1);
                      saveSession();
                    }}
                    className="min-h-[44px] rounded-lg border border-[#D97706]/50 bg-white px-3 py-2 text-xs font-semibold text-[#78350F] transition-colors hover:bg-[#FEF3C7]"
                  >
                    {t.releaseRaccoonDogBtn}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    engine.recallDog();
                    setTick((tick) => tick + 1);
                    saveSession();
                  }}
                  className="min-h-[40px] w-full rounded-lg border border-[#D97706]/35 bg-white/80 px-3 py-1.5 text-xs font-medium text-[#78350F] transition-colors hover:bg-[#FEF3C7] whitespace-nowrap"
                >
                  {t.recallDogBtn}
                </button>
              </div>
            </div>
          )}

          {saveErrorBanner && (
            <div className="absolute bottom-3 left-2.5 right-16 sm:bottom-4 sm:left-4 sm:right-auto z-20 flex max-w-md items-start justify-between gap-3 rounded-lg border border-[#DC2626]/45 bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B] shadow-md">
              <span className="font-medium leading-relaxed">{saveErrorBanner}</span>
              <button
                type="button"
                onClick={() => setSaveErrorBanner(null)}
                className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
                title={t.closeBtn}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!engine?.activeEncounter && !bayedSupi && lastShotBanner && !replayMode && (
            <div
              className={`absolute left-1/2 top-2.5 sm:top-4 z-20 flex w-[min(94vw,390px)] -translate-x-1/2 items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs shadow-md ${
                lastShotBanner.outcome === 'KAATO'
                  ? 'border-[#15803D]/40 bg-[#F0FDF4] text-[#14532D]'
                  : lastShotBanner.outcome === 'HAAVAKKO'
                  ? 'border-[#D97706]/45 bg-[#FFFBEB] text-[#78350F]'
                  : 'border-[#C8CEC6] bg-white/95 text-[#28312B]'
              }`}
            >
              <span className="font-medium leading-relaxed">{translateSimText(lastShotBanner.messageFi, lang)}</span>
              <button
                type="button"
                onClick={() => setLastShotBanner(null)}
                className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
                title={t.closeBtn}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Jälkianalyysipalkki päivän päätyttyä */}
          {replayMode && (
            <div className="absolute left-2.5 right-2.5 top-2.5 sm:left-4 sm:right-auto sm:top-4 z-20 flex max-w-3xl flex-wrap items-center gap-2 sm:gap-3 rounded-lg border border-[#C8CEC6] bg-white/95 px-3 py-2 sm:px-4 sm:py-2.5 text-xs shadow-sm">
              <span className="font-semibold text-[#1A201C]">{t.replayBarTitle}</span>
              <span className="text-[#7C3AED] font-medium">{t.replayHares}</span>
              <span className="text-[#DC2626] font-medium">{t.replayDog}</span>
              <span className="text-[#1D4ED8] font-medium">{t.replayHunter}</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSummaryModal(true)}
                  className="min-h-[36px] rounded border border-[#D4D9D2] bg-[#FAFBF9] px-2.5 py-1 font-semibold text-[#1A201C] hover:bg-[#EFF2ED] whitespace-nowrap"
                >
                  {t.showSummaryBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setShowStartModal(true)}
                  className="min-h-[36px] rounded bg-[#2F5233] px-2.5 py-1 font-semibold text-white hover:bg-[#254229] whitespace-nowrap"
                >
                  {t.newDayBtn}
                </button>
              </div>
            </div>
          )}

          {/* Maastotieto ja passi-arvio kursorin alla (vain osoitinlaitteilla) */}
          {!isMobileLayout && hoverInfo && (() => {
            const locAss = getPassAssessmentLoc(hoverInfo.assessment, lang);
            return (
              <div className="pointer-events-none absolute bottom-4 right-4 max-w-xs rounded-md border border-[#C8CEC6] bg-white/92 px-3 py-1.5 text-xs text-[#28312B] shadow-xs">
                <div>
                  <span className="font-semibold">{getTerrainNameLoc(hoverInfo.assessment.terrain, lang)}</span>
                  <span className="mx-1.5 text-[#9AA49D]">·</span>
                  <span className="font-mono tabular-nums">{hoverInfo.elevM} {t.elevUnit}</span>
                </div>
                {mapTool === 'PASSI' && (
                  <div className="mt-0.5 text-[11px] text-[#78350F]">
                    {t.hoverPassPrefix} ~{hoverInfo.assessment.visibilityRangeM} m · {locAss.soundLabel.toLowerCase()}
                    {locAss.nearCorridorLabel ? ` · ${locAss.nearCorridorLabel.toLowerCase()}` : ''}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Mobiilissa alapalkin toimintopainikkeet, työpöydällä oikea sivupalkki */}
        {isMobileLayout ? (
          <MobileBottomDock
            engine={engine ?? null}
            mapTool={mapTool}
            onChangeMapTool={setMapTool}
            activePopover={mobilePopover}
            onTogglePopover={setMobilePopover}
            sheetOpen={mobileSheetOpen}
            onOpenSheet={(tab) => {
              if (tab) setMobileSheetTab(tab);
              setMobilePopover(null);
              setMobileSheetOpen(true);
            }}
            canLeash={canLeash}
            onReleaseDog={() => {
              soundRef.current?.init();
              engine?.releaseDog();
              setTick((tk) => tk + 1);
              saveSession();
            }}
            onRecallDog={() => {
              engine?.recallDog();
              setTick((tk) => tk + 1);
              saveSession();
            }}
            onLeashDog={() => {
              engine?.leashDog();
              setTick((tk) => tk + 1);
              saveSession();
            }}
            onCenterDogGps={centerOnDogGps}
            onStopHunter={() => {
              engine?.stopHunter();
              setTick((tk) => tk + 1);
            }}
            onInspectTracks={() => {
              if (!engine) return;
              const res = engine.inspectTracks();
              setLastInspection(res);
              setTick((tk) => tk + 1);
            }}
            lastInspection={lastInspection}
            onSelectPass={(passId) => {
              engine?.selectAndMoveToPass(passId);
              setTick((tk) => tk + 1);
            }}
            onRemovePass={(passId) => {
              engine?.removePassSpot(passId);
              setTick((tk) => tk + 1);
            }}
            onMoveToHeat2={() => {
              if (engine?.moveHunterToHeat2Sector()) {
                cameraRef.current.centerX = engine.hunter.pos.x;
                cameraRef.current.centerY = engine.hunter.pos.y;
                setTick((tickVal) => tickVal + 1);
                saveSession();
              }
            }}
            dogGpsDistM={dogGpsDistM}
            dogCompassFi={dogCompassFi}
            dogMoveSummaryFi={dogMoveSummaryFi}
            gpsPingAgeSec={gpsPingAgeSec}
            latestBarkRate={latestBarkRate}
            lastHeardBarkSec={lastHeardBarkSec}
          />
        ) : (
          <aside className="flex w-[376px] shrink-0 flex-col border-l border-[#D4D9D2] bg-[#F7F8F5]">
          {devMode && (
            <div className="grid grid-cols-2 border-b border-[#D4D9D2] bg-[#EFF2ED] p-1">
              <button
                type="button"
                onClick={() => setRightTab('TUTKA')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  rightTab === 'TUTKA' ? 'bg-white text-[#1A201C] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
                }`}
              >
                {t.tabRadarControls}
              </button>
              <button
                type="button"
                onClick={() => setRightTab('KEHITYS')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  rightTab === 'KEHITYS' ? 'bg-white text-[#1E3A8A] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
                }`}
              >
                {t.tabDevView}
              </button>
            </div>
          )}

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {devMode && rightTab === 'KEHITYS' && engine ? (
              <DeveloperPanel
                engine={engine}
                params={params}
                onUpdateParams={handleUpdateParams}
                showScentOverlay={showScentOverlay}
                onToggleScentOverlay={setShowScentOverlay}
                showHareRanges={showHareRanges}
                onToggleHareRanges={setShowHareRanges}
                onLoadScenario={handleLoadScenario}
              />
            ) : (
              <>
                {/* 0. Ajokokeen (AJOK) maastokortti */}
                {isTrial && trial && engine && (() => {
                  const remainingSearchSec = Math.max(0, trial.totalSearchBudgetSec - trial.searchUsedSec);
                  const { hakuloisyysPenalty: liveHakuPen, ajoloisyysPenalty: liveAjoPen } =
                    computeTrialLoosenessPenalties(trial);
                  const canMoveHeat2 = trial.phase === 'ODOTTAA_2_ERAA' && dog?.mode === 'KYTKETTYNA';
                  return (
                    <section className="rounded-lg border border-[#2F5233]/35 bg-white p-3.5 space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="font-display text-sm font-bold text-[#1A201C]">
                          {t.trialPanelTitle}
                        </h2>
                        <span className="font-mono text-[11px] font-medium text-[#5A655E]">
                          {getSnowConditionLoc(trial.snowCondition, lang)}
                        </span>
                      </div>

                      <div className="rounded-md border border-[#E1E5DF] bg-[#FAFBF9] px-2.5 py-2 text-xs">
                        <div className="font-semibold text-[#2F5233]">
                          {getTrialPhaseLoc(trial.phase, lang)}
                        </div>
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
                            (idx === 0 && (trial.phase === 'HAKU_1' || trial.phase === 'AJO_1' || trial.phase === 'KYTKEMINEN_1')) ||
                            (idx === 1 && (trial.phase === 'HAKU_2' || trial.phase === 'AJO_2'));
                          return (
                            <div
                              key={h.heatNumber}
                              className={`rounded-md border px-2.5 py-2 ${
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
                          className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs ${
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
                        <div className="rounded-md border border-[#D97706]/45 bg-[#FFFBEB] px-2.5 py-2 text-xs text-[#78350F]">
                          <div className="font-semibold">{t.trialSupiPausedTitle}</div>
                          <p className="mt-0.5 text-[11px] leading-snug opacity-90">
                            {t.trialSupiPausedDesc}
                          </p>
                        </div>
                      )}

                      {(liveHakuPen > 0 || liveAjoPen > 0 || trial.foxDriveSec >= 30) && (
                        <div className="space-y-1 rounded-md border border-[#E6D5A9] bg-[#FFFDF7] px-2.5 py-2 text-[11px] font-medium text-[#92400E]">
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
                          <p className="text-[11px] leading-snug text-[#434D46]">
                            {t.trialMoveToHeat2Hint}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (engine.moveHunterToHeat2Sector()) {
                                cameraRef.current.centerX = engine.hunter.pos.x;
                                cameraRef.current.centerY = engine.hunter.pos.y;
                                setTick((tickVal) => tickVal + 1);
                                saveSession();
                              }
                            }}
                            className="w-full rounded-lg bg-[#2F5233] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#254229]"
                          >
                            {t.trialMoveToHeat2Btn}
                          </button>
                        </div>
                      )}
                    </section>
                  );
                })()}

                {/* 1. GPS-koiratutka */}
                <section className="rounded-lg border border-[#D4D9D2] bg-white p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-[#1A201C]">
                      {t.dogRadarTitle(dog?.traits.name ?? 'Reki')}
                    </h2>
                    <div className="flex items-center gap-1.5">
                      {dog?.mode === 'SEISONTAHAUKKU' && (
                        <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#B45309]">
                          {t.bayedAlertBadge}
                        </span>
                      )}
                      <span className="text-xs font-medium text-[#4C5850]">
                        {dog?.mode === 'KYTKETTYNA' ? t.dogLeashed : t.dogLoose}
                      </span>
                    </div>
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
                      <div className="text-[11px] text-[#66726A]">
                        {t.accumulatedBarkTime}
                      </div>
                    </div>
                  </div>

                  {engine && dog && (
                    <BarkTimeline gpsTrack={dog.gpsTrack} currentTimeSec={engine.timeSec} />
                  )}
                </section>

                {/* 2. Koiran hallinta ja metsästäjän toimet */}
                <section className="rounded-lg border border-[#D4D9D2] bg-white p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#1A201C]">
                      {t.fieldActionsTitle}
                    </h2>
                    <span className="font-mono text-[11px] text-[#5A655E]">
                      {hunter?.targetPos ? t.hunterMoving : t.hunterStill}
                    </span>
                  </div>

                  {/* Kartan klikkaustyökalu */}
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium text-[#5A655E]">{t.mapClickActionLabel}</div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#EFF2ED] p-1">
                      <button
                        type="button"
                        onClick={() => setMapTool('LIIKU')}
                        className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          mapTool === 'LIIKU' ? 'bg-white text-[#1A201C] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
                        }`}
                      >
                        <Compass className="h-3.5 w-3.5" />
                        <span>{t.toolMove}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapTool('PASSI')}
                        className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          mapTool === 'PASSI' ? 'bg-white text-[#1A201C] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{t.toolPass}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapTool('MERKINTA')}
                        className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          mapTool === 'MERKINTA' ? 'bg-white text-[#1A201C] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
                        }`}
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>{t.toolMarker}</span>
                      </button>
                    </div>
                  </div>

                  {/* Koirakomennot */}
                  <div className="grid grid-cols-2 gap-2">
                    {dog?.mode === 'KYTKETTYNA' ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundRef.current?.init();
                          engine?.releaseDog();
                          setTick((t) => t + 1);
                          saveSession();
                        }}
                        className="col-span-2 rounded-lg bg-[#2F5233] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#254229] whitespace-nowrap"
                      >
                        {t.releaseDogBtn}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            engine?.recallDog();
                            setTick((t) => t + 1);
                            saveSession();
                          }}
                          className="rounded-lg border border-[#C6CDC4] bg-white px-3 py-2 text-xs font-semibold text-[#1A201C] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap"
                        >
                          {dog?.recallOrdered ? t.recallAgainBtn : t.recallDogBtn}
                        </button>
                        <button
                          type="button"
                          disabled={!canLeash}
                          onClick={() => {
                            engine?.leashDog();
                            setTick((t) => t + 1);
                            saveSession();
                          }}
                          className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            canLeash
                              ? 'bg-[#2F5233] text-white hover:bg-[#254229]'
                              : 'cursor-not-allowed border border-[#E3E7E1] bg-[#F4F5F2] text-[#9AA49D]'
                          }`}
                        >
                          {t.leashDogBtn(canLeash)}
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (!engine) return;
                        const res = engine.inspectTracks();
                        setLastInspection(res);
                        setTick((t) => t + 1);
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-[#C6CDC4] bg-white px-3 py-2 text-xs font-semibold text-[#1A201C] transition-colors hover:bg-[#F2F4F0] whitespace-nowrap"
                    >
                      <Footprints className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>{t.inspectTracksBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!hunter?.targetPos}
                      onClick={() => {
                        engine?.stopHunter();
                        setTick((t) => t + 1);
                      }}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        hunter?.targetPos
                          ? 'border border-[#C6CDC4] bg-white text-[#1A201C] hover:bg-[#F2F4F0]'
                          : 'cursor-not-allowed border border-[#E3E7E1] bg-[#F4F5F2] text-[#9AA49D]'
                      }`}
                    >
                      {t.holdStillBtn}
                    </button>
                  </div>

                  {/* Automaattiampumisen asetus (ei näytetä ajokokeessa) */}
                  {!isTrial && (
                    <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-[#E1E5DF] bg-[#FAFBF9] px-2.5 py-2 text-xs">
                      <span className="font-medium text-[#1A201C]">{t.autoShootLabel}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(params.autoShoot)}
                        onChange={(e) => handleUpdateParams({ ...params, autoShoot: e.target.checked })}
                        className="h-4 w-4 accent-[#2F5233]"
                      />
                    </label>
                  )}

                  {/* Viimeisin jälkitutkimus */}
                  {lastInspection && (() => {
                    const inspLoc = getTrackInspectionLoc(lastInspection, lang);
                    return (
                      <div className="rounded-md border border-[#E1E5DF] bg-[#FAFBF9] p-2.5 text-xs">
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
                </section>

                {/* 3. Passipaikat */}
                {engine && engine.passSpots.length > 0 && (
                  <section className="rounded-lg border border-[#D4D9D2] bg-white p-3.5">
                    <h2 className="font-display text-sm font-bold text-[#1A201C]">
                      {t.passSpotsTitle(engine.passSpots.length)}
                    </h2>
                    <div className="mt-2 space-y-1.5">
                      {engine.passSpots.map((p) => {
                        const dist = hunter ? Math.round(Math.hypot(p.pos.x - hunter.pos.x, p.pos.y - hunter.pos.y)) : 0;
                        const active = hunter?.activePassId === p.id;
                        const assLoc = getPassAssessmentLoc(p.assessment, lang);
                        return (
                          <div
                            key={p.id}
                            className={`flex items-start justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                              active
                                ? 'border-[#D97706] bg-[#FFFBEB] text-[#78350F]'
                                : 'border-[#E1E5DF] bg-[#FAFBF9] text-[#28312B] hover:border-[#BFC7BD]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                engine.selectAndMoveToPass(p.id);
                                setTick((t) => t + 1);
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
                                {assLoc.nearCorridorLabel
                                  ? ` · ${assLoc.nearCorridorLabel.toLowerCase()}`
                                  : ''}
                              </div>
                            </button>
                            <button
                              type="button"
                              title={t.removePassTitle}
                              onClick={() => {
                                engine.removePassSpot(p.id);
                                setTick((t) => t + 1);
                              }}
                              className="mt-0.5 shrink-0 rounded p-0.5 text-[#7A847D] hover:bg-black/5 hover:text-[#1A201C]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 4. Metsästäjän havaintoloki (ei paljasta piilotettuja tietoja) */}
                <section className="rounded-lg border border-[#D4D9D2] bg-white p-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#1A201C]">{t.observationsTitle}</h2>
                    <button
                      type="button"
                      onClick={() => setShowStartModal(true)}
                      className="flex items-center gap-1 text-[11px] font-medium text-[#5A655E] hover:text-[#1A201C]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{t.newDayBtn}</span>
                    </button>
                  </div>
                  <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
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
          </div>
          </aside>
        )}
      </div>

      {isMobileLayout && (
        <MobileRadarSheet
          open={mobileSheetOpen}
          onClose={() => setMobileSheetOpen(false)}
          activeTab={mobileSheetTab}
          onChangeTab={setMobileSheetTab}
          engine={engine ?? null}
          devMode={devMode}
          params={params}
          onUpdateParams={handleUpdateParams}
          showScentOverlay={showScentOverlay}
          onToggleScentOverlay={setShowScentOverlay}
          showHareRanges={showHareRanges}
          onToggleHareRanges={setShowHareRanges}
          onLoadScenario={handleLoadScenario}
          onMoveToHeat2={() => {
            if (engine?.moveHunterToHeat2Sector()) {
              cameraRef.current.centerX = engine.hunter.pos.x;
              cameraRef.current.centerY = engine.hunter.pos.y;
              setTick((tickVal) => tickVal + 1);
              saveSession();
            }
          }}
          onSelectPass={(passId) => {
            engine?.selectAndMoveToPass(passId);
            setTick((tk) => tk + 1);
          }}
          onRemovePass={(passId) => {
            engine?.removePassSpot(passId);
            setTick((tk) => tk + 1);
          }}
          onNewDay={() => setShowStartModal(true)}
          dogGpsDistM={dogGpsDistM}
          dogCompassFi={dogCompassFi}
          dogMoveSummaryFi={dogMoveSummaryFi}
          gpsPingAgeSec={gpsPingAgeSec}
          latestBarkRate={latestBarkRate}
          lastHeardBarkSec={lastHeardBarkSec}
        />
      )}

      {showStartModal && (
        <StartModal
          playStyle={playStyle}
          onPlayStyleChange={handlePlayStyleChange}
          career={career}
          onResetCareer={() => {
            const fresh = createInitialCareerState();
            updateCareer(fresh);
          }}
          onDismissSeasonEnd={() => {
            updateCareer({ ...careerRef.current, pendingSeasonEnd: null });
          }}
          onImportCareer={handleImportCareer}
          seed={seed}
          onSeedChange={setSeed}
          selectedMode={selectedMode}
          onModeChange={setSelectedMode}
          selectedMapId={selectedMapId}
          onMapChange={setSelectedMapId}
          selectedWeatherId={selectedWeather.id}
          onWeatherChange={setSelectedWeather}
          kennel={playStyle === 'CAREER' ? career.kennel : singleKennel}
          onUpdateKennel={updateActiveKennel}
          autoShoot={Boolean(params.autoShoot)}
          onAutoShootChange={(val) => handleUpdateParams({ ...params, autoShoot: val })}
          onImportFile={handleImportFile}
          onImportSession={restoreSavedSession}
          importFeedback={importFeedback}
          isStarting={isPreparingMap}
          onStart={handleStartGame}
          onResume={hasActiveHunt ? () => setShowStartModal(false) : undefined}
          onOpenGuide={() => setShowGuideModal(true)}
        />
      )}

      {showKennelModal && (
        <KennelModal
          kennel={playStyle === 'CAREER' ? career.kennel : singleKennel}
          onUpdateKennel={updateActiveKennel}
          onImportSession={restoreSavedSession}
          onImportCareer={handleImportCareer}
          isCareerMode={playStyle === 'CAREER'}
          careerState={career}
          onClose={() => setShowKennelModal(false)}
        />
      )}

      {showSummaryModal && engine && (
        <DaySummaryModal
          summary={engine.getDaySummary()}
          dogName={engine.dog.traits.name}
          improvementsFi={dayImprovementsFi}
          tooShortForProgression={dayTooShortForProgression}
          isTestScenario={isTestScenario}
          isUnofficial={devModeUsedInHunt}
          careerAdvanceInfo={lastCareerAdvance}
          onInspectRoutes={() => {
            setShowSummaryModal(false);
            setReplayMode(true);
          }}
          onNewDay={() => {
            setShowSummaryModal(false);
            setReplayMode(false);
            setShowStartModal(true);
          }}
        />
      )}

      {showGuideModal && <GuideModal onClose={() => setShowGuideModal(false)} />}

      {pendingImportCollision && (() => {
        const firstCol = pendingImportCollision.collisions[0];
        const formatShort = (d: KennelDog) => {
          const latest = d.history[0];
          let latestStr = '';
          if (latest) {
            if (latest.careerDateText) {
              latestStr = latest.careerDateText;
            } else {
              try {
                latestStr = new Date(latest.createdAtMs).toLocaleDateString(lang === 'en' ? 'en-US' : 'fi-FI');
              } catch {
                latestStr = '';
              }
            }
          }
          return t.importDogStatsShort(d.traits.name, d.huntsCount, latestStr);
        };
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141A16]/65 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-xl border border-[#D4D9D2] bg-[#FAFBF9] p-5 shadow-xl space-y-3">
              <h3 className="font-display text-base font-bold text-[#1A201C]">
                {t.importCollisionTitle}
              </h3>
              <p className="text-xs leading-relaxed text-[#434D46]">
                {t.importCollisionDesc(formatShort(firstCol.existing), formatShort(firstCol.imported))}
              </p>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingImportCollision(null)}
                  className="rounded-lg border border-[#D4D9D2] bg-white px-3.5 py-2 text-xs font-semibold text-[#28312B] hover:bg-[#F2F4F0]"
                >
                  {t.importCollisionCancelBtn}
                </button>
                <button
                  type="button"
                  onClick={() => applyPendingImport('OVERWRITE')}
                  className="rounded-lg border border-[#D97706]/60 bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                >
                  {t.importCollisionOverwriteBtn}
                </button>
                <button
                  type="button"
                  onClick={() => applyPendingImport('KEEP_BOTH')}
                  className="rounded-lg bg-[#2F5233] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#254229]"
                >
                  {t.importCollisionKeepBothBtn}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
