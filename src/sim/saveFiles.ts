import { CameraState } from '../render/mapRenderer';
import {
  CareerState,
  CareerWeekAdvanceInfo,
  sanitizeCareerState,
} from './career';
import { normalizeDogTraits } from './dogAi';
import { DEFAULT_SIM_PARAMS, EngineSnapshot } from './engine';
import { getKnownMapDimensions } from './hirvijahtiMapLoader';
import { KennelState } from './kennel';
import { WORLD_SIZE_M } from './terrain';
import {
  DogBreedId,
  DogState,
  DogStateMode,
  DogTraits,
  EventLogEntry,
  HareBehaviorState,
  HareSpecies,
  HareState,
  HuntLogEntry,
  HuntMode,
  HunterState,
  KennelDog,
  MapMarker,
  MapPresetId,
  PassSpot,
  PlayStyle,
  ShotOutcomeKind,
  ShotRecord,
  SimulationParams,
  TerrainType,
  TimeSpeedOption,
  TrackInspectionResult,
  TrialLiveState,
  Vec2,
  WeatherPreset,
} from './types';
import { WEATHER_PRESETS } from './weather';

export interface SavedSession {
  version: 1;
  savedAtMs: number;
  speed: TimeSpeedOption;
  devMode: boolean;
  rightTab: 'TUTKA' | 'KEHITYS';
  replayMode: boolean;
  showSummaryModal: boolean;
  playStyle?: PlayStyle;
  careerSeasonNumber?: number;
  careerDateText?: string;
  lastCareerAdvance?: CareerWeekAdvanceInfo | null;
  activeHuntDogId?: string;
  dayRecordedToKennel?: boolean;
  lastDayImprovements?: string[];
  lastDayTooShort?: boolean;
  isTestScenario?: boolean;
  devModeUsedInHunt?: boolean;
  camera: CameraState;
  engineSnapshot: EngineSnapshot;
}

export interface DogSaveFile {
  kind: 'ajossa-dog-v1';
  exportedAtMs: number;
  dog: KennelDog;
}

export interface KennelSaveFile {
  kind: 'ajossa-kennel-v1';
  exportedAtMs: number;
  kennel: KennelState;
}

export interface SessionSaveFile {
  kind: 'ajossa-session-v1';
  exportedAtMs: number;
  session: SavedSession;
  activeDog?: KennelDog;
}

export interface CareerSaveFile {
  kind: 'ajossa-career-v1';
  exportedAtMs: number;
  career: CareerState;
}

export type ParsedSaveFile =
  | { kind: 'DOG'; dog: KennelDog }
  | { kind: 'KENNEL'; kennel: KennelState }
  | { kind: 'SESSION'; session: SavedSession; activeDog?: KennelDog }
  | { kind: 'CAREER'; career: CareerState };

function slugifyFilePart(str: string): string {
  const normalized = str
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/å/g, 'a')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'koira';
}

function getIsoDateStamp(): string {
  try {
    return new Date().toISOString().slice(0, 10);
  } catch {
    return 'save';
  }
}

function downloadJsonFile(filename: string, payload: unknown): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportDogToFile(dog: KennelDog): void {
  const payload: DogSaveFile = {
    kind: 'ajossa-dog-v1',
    exportedAtMs: Date.now(),
    dog,
  };
  const slug = slugifyFilePart(dog.traits.name);
  downloadJsonFile(`ajossa-koira-${slug}-${getIsoDateStamp()}.json`, payload);
}

export function exportKennelToFile(kennel: KennelState): void {
  const payload: KennelSaveFile = {
    kind: 'ajossa-kennel-v1',
    exportedAtMs: Date.now(),
    kennel,
  };
  downloadJsonFile(`ajossa-tarha-${getIsoDateStamp()}.json`, payload);
}

export function exportSessionToFile(session: SavedSession, activeDog?: KennelDog): void {
  const payload: SessionSaveFile = {
    kind: 'ajossa-session-v1',
    exportedAtMs: Date.now(),
    session,
    activeDog,
  };
  const dogSlug = slugifyFilePart(activeDog?.traits.name ?? session.engineSnapshot.dog.traits.name ?? 'jahti');
  downloadJsonFile(`ajossa-jahti-${dogSlug}-${getIsoDateStamp()}.json`, payload);
}

export function exportCareerToFile(career: CareerState): void {
  const payload: CareerSaveFile = {
    kind: 'ajossa-career-v1',
    exportedAtMs: Date.now(),
    career,
  };
  downloadJsonFile(`ajossa-ura-kausi${career.seasonNumber}-${getIsoDateStamp()}.json`, payload);
}

function clamp01(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function nonNegNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function finiteNum(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

interface MapExtent {
  widthM: number;
  heightM: number;
}

const DEFAULT_EXTENT: MapExtent = { widthM: WORLD_SIZE_M, heightM: WORLD_SIZE_M };

function sanitizeVec2(
  raw: unknown,
  fallback: Vec2 = { x: 1500, y: 1500 },
  extent: MapExtent = DEFAULT_EXTENT
): Vec2 {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const r = raw as Record<string, unknown>;
  const x = Number(r.x);
  const y = Number(r.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { ...fallback };
  return {
    x: Math.max(0, Math.min(extent.widthM, x)),
    y: Math.max(0, Math.min(extent.heightM, y)),
  };
}

function sanitizeVec2Array(raw: unknown, maxLen: number, extent: MapExtent = DEFAULT_EXTENT): Vec2[] {
  if (!Array.isArray(raw)) return [];
  const start = raw.length > maxLen ? raw.length - maxLen : 0;
  const out: Vec2[] = [];
  for (let i = start; i < raw.length; i++) {
    const pt = raw[i];
    if (!pt || typeof pt !== 'object') continue;
    const x = Number((pt as Record<string, unknown>).x);
    const y = Number((pt as Record<string, unknown>).y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      out.push({
        x: Math.max(0, Math.min(extent.widthM, x)),
        y: Math.max(0, Math.min(extent.heightM, y)),
      });
    }
  }
  return out;
}

const VALID_MAP_IDS = new Set<MapPresetId>(['salokangas', 'peltokyla', 'poyrysjarvi', 'riihioja', 'kangasmaki']);
const VALID_TERRAINS = new Set<TerrainType>([
  'KUUSIKKO', 'MANNIKKO', 'SEKAMETSA', 'TAIMIKKO', 'HAKKUU', 'PELTO',
  'SUO', 'SOISTUMA', 'KALLIO', 'TIE', 'METSATIE', 'PELTOTIE', 'POLKU',
  'OJA', 'VESI', 'RAKENNUS', 'RAUTATIE',
]);
const VALID_DOG_MODES = new Set<DogStateMode>([
  'KYTKETTYNA', 'VAPAA_HAKU', 'YOJALJEN_SELVITYS', 'YLOSOTTO', 'AJO',
  'HUKKA', 'HUKKATYOSKENTELY', 'HAUN_JATKAMINEN', 'PALUU', 'SEISONTAHAUKKU',
]);
const VALID_HARE_BEHAVIORS = new Set<HareBehaviorState>([
  'YOLIKE', 'MAKUULLA', 'VAROVAINEN', 'PAKO_AJO', 'PALUUPERA', 'PIILOSSA', 'SEISONNASSA', 'LUOLASSA',
]);
const VALID_SPECIES = new Set<HareSpecies>(['METSAJANIS', 'RUSAKKO', 'KETTU', 'SUPIKOIRA']);
const VALID_SPEEDS = new Set<TimeSpeedOption>([0, 1, 2, 5, 10, 20]);

function sanitizeMapId(raw: unknown): MapPresetId {
  return typeof raw === 'string' && VALID_MAP_IDS.has(raw as MapPresetId) ? (raw as MapPresetId) : 'salokangas';
}

function sanitizeSpecies(raw: unknown): HareSpecies {
  return typeof raw === 'string' && VALID_SPECIES.has(raw as HareSpecies) ? (raw as HareSpecies) : 'METSAJANIS';
}

function sanitizeBreedId(raw: unknown): DogBreedId {
  if (raw === 'venajanajokoira' || raw === 'beagle' || raw === 'mayrakoira') {
    return raw;
  }
  return 'suomenajokoira';
}

function sanitizeTraits(raw: unknown, id: string): DogTraits | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim() : null;
  if (!name) return null;

  const baseTraits: DogTraits = {
    id,
    breedId: sanitizeBreedId(r.breedId),
    name,
    breed: typeof r.breed === 'string' && r.breed.trim() ? r.breed.trim() : 'Suomenajokoira',
    ageYears: Math.max(0.5, Number(r.ageYears) || 2.0),
    descriptionFi: typeof r.descriptionFi === 'string' ? r.descriptionFi : undefined,
    experience: clamp01(r.experience, 0.35),
    haunLaajuus: clamp01(r.haunLaajuus, 0.5),
    haunTehokkuus: clamp01(r.haunTehokkuus, 0.5),
    jaljenvainu: clamp01(r.jaljenvainu, 0.55),
    ilmavainu: clamp01(r.ilmavainu, 0.5),
    yojaljenSelvitys: clamp01(r.yojaljenSelvitys, 0.5),
    ajonopeus: clamp01(r.ajonopeus, 0.6),
    ajovarmuus: clamp01(r.ajovarmuus, 0.5),
    hukkatyoskentely: clamp01(r.hukkatyoskentely, 0.5),
    tietyoskentely: r.tietyoskentely !== undefined ? clamp01(r.tietyoskentely, 0.65) : undefined,
    haukkuherkkyys: clamp01(r.haukkuherkkyys, 0.55),
    haukunKuuluvuus: clamp01(r.haukunKuuluvuus, 0.75),
    haukunSointu: r.haukunSointu !== undefined ? clamp01(r.haukunSointu, 0.72) : undefined,
    haukunKertovuus: r.haukunKertovuus !== undefined ? clamp01(r.haukunKertovuus, 0.68) : undefined,
    rehellisyys: r.rehellisyys !== undefined ? clamp01(r.rehellisyys, 0.72) : undefined,
    metsastysinto: clamp01(r.metsastysinto, 0.75),
    sitkeys: clamp01(r.sitkeys, 0.55),
    tottelevaisuus: clamp01(r.tottelevaisuus, 0.5),
    yhteydenpito: clamp01(r.yhteydenpito, 0.5),
    kestavyys: clamp01(r.kestavyys, 0.7),
    pakkasenKestavyys:
      r.pakkasenKestavyys !== undefined
        ? clamp01(r.pakkasenKestavyys, sanitizeBreedId(r.breedId) === 'venajanajokoira' ? 0.88 : 0.56)
        : undefined,
    petoverisyys: clamp01(
      r.petoverisyys,
      sanitizeBreedId(r.breedId) === 'venajanajokoira' ? 0.78 : 0.45
    ),
  };

  return normalizeDogTraits(baseTraits);
}

export function sanitizeHuntLogEntry(raw: unknown, fallbackDogId: string, fallbackDogName: string): HuntLogEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id.trim()) return null;

  const createdAtMs = nonNegNum(r.createdAtMs, 0);
  const startTimeSec = nonNegNum(r.startTimeSec, 7.75 * 3600);
  const endTimeSec = Math.max(startTimeSec, nonNegNum(r.endTimeSec, startTimeSec));

  return {
    id: r.id,
    mode: r.mode === 'AJOKOE' ? 'AJOKOE' : 'METSASTYS',
    careerSeason: typeof r.careerSeason === 'number' && Number.isFinite(r.careerSeason) ? Math.max(1, Math.round(r.careerSeason)) : undefined,
    careerDateText: typeof r.careerDateText === 'string' ? r.careerDateText : undefined,
    createdAtMs: createdAtMs > 0 ? createdAtMs : Date.now(),
    dogId: typeof r.dogId === 'string' && r.dogId.trim() ? r.dogId : fallbackDogId,
    dogName: typeof r.dogName === 'string' && r.dogName.trim() ? r.dogName : fallbackDogName,
    seed: Math.round(finiteNum(r.seed, 194501)),
    mapId: r.mapId ? sanitizeMapId(r.mapId) : undefined,
    mapNameFi: typeof r.mapNameFi === 'string' ? r.mapNameFi : undefined,
    weatherNameFi: typeof r.weatherNameFi === 'string' && r.weatherNameFi.trim() ? r.weatherNameFi : WEATHER_PRESETS[0].nameFi,
    startTimeSec,
    endTimeSec,
    dogDistanceM: nonNegNum(r.dogDistanceM, 0),
    hunterDistanceM: nonNegNum(r.hunterDistanceM, 0),
    searchTimeSec: nonNegNum(r.searchTimeSec, 0),
    nightTrailTimeSec: nonNegNum(r.nightTrailTimeSec, 0),
    driveTimeSec: nonNegNum(r.driveTimeSec, 0),
    barkingDriveTimeSec: nonNegNum(r.barkingDriveTimeSec, 0),
    lossTimeSec: nonNegNum(r.lossTimeSec, 0),
    jumpsCount: Math.round(nonNegNum(r.jumpsCount, 0)),
    lossesCount: Math.round(nonNegNum(r.lossesCount, 0)),
    solvedLossesCount: Math.round(nonNegNum(r.solvedLossesCount, 0)),
    shotsFired: Math.round(nonNegNum(r.shotsFired, 0)),
    harvestedCount: Math.round(nonNegNum(r.harvestedCount, 0)),
    cleanKillsCount: Math.round(nonNegNum(r.cleanKillsCount, 0)),
    woundedCount: Math.round(nonNegNum(r.woundedCount, 0)),
    foxesHarvested: r.foxesHarvested !== undefined ? Math.round(nonNegNum(r.foxesHarvested, 0)) : undefined,
    raccoonDogsDispatched: r.raccoonDogsDispatched !== undefined ? Math.round(nonNegNum(r.raccoonDogsDispatched, 0)) : undefined,
    totalBarks: Math.round(nonNegNum(r.totalBarks, 0)),
    improvementsFi: Array.isArray(r.improvementsFi)
      ? r.improvementsFi.filter((x): x is string => typeof x === 'string')
      : [],
    isUnofficial: typeof r.isUnofficial === 'boolean' ? r.isUnofficial : undefined,
    trialResult: r.trialResult && typeof r.trialResult === 'object' ? (r.trialResult as HuntLogEntry['trialResult']) : undefined,
  };
}

export function sanitizeKennelDog(raw: unknown): KennelDog | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id =
    typeof r.id === 'string' && r.id.trim()
      ? r.id.trim()
      : `dog-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const traits = sanitizeTraits(r.traits, id);
  if (!traits) return null;

  const rawHistory = Array.isArray(r.history) ? r.history : [];
  const history: HuntLogEntry[] = rawHistory
    .map((entry) => sanitizeHuntLogEntry(entry, id, traits.name))
    .filter((entry): entry is HuntLogEntry => entry !== null)
    .slice(0, 60);

  return {
    id,
    traits,
    huntsCount: Math.round(nonNegNum(r.huntsCount, 0)),
    totalDriveTimeSec: nonNegNum(r.totalDriveTimeSec, 0),
    totalBarkingDriveTimeSec: nonNegNum(r.totalBarkingDriveTimeSec, 0),
    totalHarvested: Math.round(nonNegNum(r.totalHarvested, 0)),
    totalDistanceM: nonNegNum(r.totalDistanceM, 0),
    history,
  };
}

function sanitizeWeatherPreset(raw: unknown): WeatherPreset {
  if (!raw || typeof raw !== 'object') return { ...WEATHER_PRESETS[0] };
  const r = raw as Record<string, unknown>;
  const fallback = WEATHER_PRESETS[0];
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id : fallback.id,
    nameFi: typeof r.nameFi === 'string' && r.nameFi.trim() ? r.nameFi : fallback.nameFi,
    descriptionFi: typeof r.descriptionFi === 'string' ? r.descriptionFi : fallback.descriptionFi,
    temperatureC: Math.max(-40, Math.min(35, finiteNum(r.temperatureC, fallback.temperatureC))),
    humidity: clamp01(r.humidity, fallback.humidity),
    windSpeedMs: Math.max(0, Math.min(30, nonNegNum(r.windSpeedMs, fallback.windSpeedMs))),
    windDirRad: finiteNum(r.windDirRad, fallback.windDirRad),
    rainIntensity: clamp01(r.rainIntensity, fallback.rainIntensity),
    snowDepthCm: Math.max(0, Math.min(150, nonNegNum(r.snowDepthCm, fallback.snowDepthCm))),
    sunriseMinutes: Math.max(180, Math.min(720, nonNegNum(r.sunriseMinutes, fallback.sunriseMinutes))),
    sunsetMinutes: Math.max(720, Math.min(1400, nonNegNum(r.sunsetMinutes, fallback.sunsetMinutes))),
  };
}

function sanitizeParams(raw: unknown): SimulationParams {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SIM_PARAMS };
  const r = raw as Record<string, unknown>;
  return {
    scentDecayRateMult: Math.max(0.3, Math.min(2.5, finiteNum(r.scentDecayRateMult, DEFAULT_SIM_PARAMS.scentDecayRateMult))),
    dogNoseSensitivityMult: Math.max(0.5, Math.min(2.0, finiteNum(r.dogNoseSensitivityMult, DEFAULT_SIM_PARAMS.dogNoseSensitivityMult))),
    hareBacktrackFreqMult: Math.max(0, Math.min(2.5, finiteNum(r.hareBacktrackFreqMult, DEFAULT_SIM_PARAMS.hareBacktrackFreqMult))),
    gpsIntervalSec: Math.max(3, Math.min(30, finiteNum(r.gpsIntervalSec, DEFAULT_SIM_PARAMS.gpsIntervalSec))),
    autoSlowdownOnDrive: typeof r.autoSlowdownOnDrive === 'boolean' ? r.autoSlowdownOnDrive : DEFAULT_SIM_PARAMS.autoSlowdownOnDrive,
    autoShoot: typeof r.autoShoot === 'boolean' ? r.autoShoot : DEFAULT_SIM_PARAMS.autoShoot,
    hareCount: Math.max(2, Math.min(6, Math.round(finiteNum(r.hareCount, DEFAULT_SIM_PARAMS.hareCount)))),
  };
}

function sanitizeHareState(raw: unknown, idx: number, extent: MapExtent): HareState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!r.profile || typeof r.profile !== 'object') return null;
  const p = r.profile as Record<string, unknown>;
  const id = typeof p.id === 'string' && p.id.trim() ? p.id : `hare-${idx + 1}`;
  const centerFallback = { x: extent.widthM * 0.5, y: extent.heightM * 0.5 };
  const pos = sanitizeVec2(r.pos, centerFallback, extent);
  const homeCenter = sanitizeVec2(p.homeCenter, pos, extent);
  const secondaryCenter = sanitizeVec2(p.secondaryCenter, homeCenter, extent);
  const behavior: HareBehaviorState =
    typeof r.behavior === 'string' && VALID_HARE_BEHAVIORS.has(r.behavior as HareBehaviorState)
      ? (r.behavior as HareBehaviorState)
      : 'MAKUULLA';

  return {
    profile: {
      id,
      species: sanitizeSpecies(p.species),
      nameFi: typeof p.nameFi === 'string' && p.nameFi.trim() ? p.nameFi : `Jänis ${idx + 1}`,
      ageYears: Math.max(0.5, finiteNum(p.ageYears, 2)),
      experience: clamp01(p.experience, 0.5),
      boldness: clamp01(p.boldness, 0.5),
      roadAffinity: clamp01(p.roadAffinity, 0.35),
      homeCenter,
      homeRadius: Math.max(80, Math.min(1400, nonNegNum(p.homeRadius, 340))),
      secondaryCenter,
      feedingSpots: sanitizeVec2Array(p.feedingSpots, 20, extent),
      beddingSpots: sanitizeVec2Array(p.beddingSpots, 20, extent),
      denSpots: p.denSpots ? sanitizeVec2Array(p.denSpots, 10, extent) : undefined,
    },
    pos,
    heading: finiteNum(r.heading, 0),
    speedMs: nonNegNum(r.speedMs, 0),
    behavior,
    energy: clamp01(r.energy, 1),
    stress: clamp01(r.stress, 0),
    lastThreatPos: r.lastThreatPos ? sanitizeVec2(r.lastThreatPos, pos, extent) : null,
    lastThreatTimeSec: finiteNum(r.lastThreatTimeSec, -9999),
    targetPos: sanitizeVec2(r.targetPos, pos, extent),
    waypoints: sanitizeVec2Array(r.waypoints, 40, extent),
    backtrackRemainingSec: nonNegNum(r.backtrackRemainingSec, 0),
    backtrackDir: r.backtrackDir && typeof r.backtrackDir === 'object'
      ? {
          x: finiteNum((r.backtrackDir as Record<string, unknown>).x, 0),
          y: finiteNum((r.backtrackDir as Record<string, unknown>).y, 0),
        }
      : { x: 0, y: 0 },
    lastFlushTimeSec: finiteNum(r.lastFlushTimeSec, -9999),
    lastBacktrackTimeSec: finiteNum(r.lastBacktrackTimeSec, -9999),
    pauseRemainingSec: nonNegNum(r.pauseRemainingSec, 0),
    trailRecordTimer: nonNegNum(r.trailRecordTimer, 0),
    truePath: sanitizeVec2Array(r.truePath, 25000, extent),
    nightPath: sanitizeVec2Array(r.nightPath, 3000, extent),
    sightingsCount: Math.round(nonNegNum(r.sightingsCount, 0)),
    lastSightedSec: finiteNum(r.lastSightedSec, -9999),
    lastEncounterSec: finiteNum(r.lastEncounterSec, -9999),
    isWounded: Boolean(r.isWounded),
    woundSeverity: clamp01(r.woundSeverity, 0),
    isCollapsed: Boolean(r.isCollapsed),
    isHarvested: Boolean(r.isHarvested),
    harvestedAtSec: r.harvestedAtSec !== undefined ? nonNegNum(r.harvestedAtSec, 0) : undefined,
    dogVerifiedHarvest: Boolean(r.dogVerifiedHarvest),
    driveStartedSec: r.driveStartedSec !== undefined ? nonNegNum(r.driveStartedSec, 0) : undefined,
    bayedByDog: typeof r.bayedByDog === 'boolean' ? r.bayedByDog : undefined,
    wentToDenAtSec: r.wentToDenAtSec !== undefined ? nonNegNum(r.wentToDenAtSec, 0) : undefined,
    lastTerrain:
      typeof r.lastTerrain === 'string' && VALID_TERRAINS.has(r.lastTerrain as TerrainType)
        ? (r.lastTerrain as TerrainType)
        : undefined,
    lastTerrainTurnTimeSec: r.lastTerrainTurnTimeSec !== undefined ? finiteNum(r.lastTerrainTurnTimeSec, 0) : undefined,
    isSeekingDen: typeof r.isSeekingDen === 'boolean' ? r.isSeekingDen : undefined,
  };
}

function sanitizeSnapshotDog(
  raw: unknown,
  extent: MapExtent
): (Omit<DogState, 'visitedNodeIds'> & { visitedNodeIds: number[] }) | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const traitsObj = r.traits && typeof r.traits === 'object' ? (r.traits as Record<string, unknown>) : null;
  const traitId =
    traitsObj && typeof traitsObj.id === 'string' && traitsObj.id.trim() ? traitsObj.id : 'dog-restored';
  const traits = sanitizeTraits(r.traits, traitId);
  if (!traits) return null;

  const pos = sanitizeVec2(r.pos, { x: extent.widthM * 0.5, y: extent.heightM * 0.5 }, extent);
  const gpsPos = sanitizeVec2(r.gpsPos, pos, extent);
  const mode: DogStateMode =
    typeof r.mode === 'string' && VALID_DOG_MODES.has(r.mode as DogStateMode)
      ? (r.mode as DogStateMode)
      : 'KYTKETTYNA';

  const rawGpsTrack = Array.isArray(r.gpsTrack) ? r.gpsTrack : [];
  const gpsTrack: DogState['gpsTrack'] = [];
  const gpsStart = rawGpsTrack.length > 30000 ? rawGpsTrack.length - 30000 : 0;
  for (let i = gpsStart; i < rawGpsTrack.length; i++) {
    const pt = rawGpsTrack[i];
    if (!pt || typeof pt !== 'object') continue;
    const p = pt as Record<string, unknown>;
    const x = Number(p.x);
    const y = Number(p.y);
    const timeSec = Number(p.timeSec);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(timeSec)) {
      gpsTrack.push({
        x: Math.max(0, Math.min(extent.widthM, x)),
        y: Math.max(0, Math.min(extent.heightM, y)),
        timeSec: Math.max(0, timeSec),
        barkRate: nonNegNum(p.barkRate, 0),
      });
    }
  }

  const visitedNodeIds = Array.isArray(r.visitedNodeIds)
    ? r.visitedNodeIds.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(-5000)
    : [];

  return {
    traits,
    mode,
    pos,
    heading: finiteNum(r.heading, 0),
    speedMs: nonNegNum(r.speedMs, 0),
    fatigue: clamp01(r.fatigue, 0),
    currentTarget: r.currentTarget ? sanitizeVec2(r.currentTarget, pos, extent) : null,
    lastStrongScentPos: r.lastStrongScentPos ? sanitizeVec2(r.lastStrongScentPos, pos, extent) : null,
    lastStrongScentTimeSec: finiteNum(r.lastStrongScentTimeSec, -9999),
    activeHareId: typeof r.activeHareId === 'string' ? r.activeHareId : null,
    visitedNodeIds,
    recentTrack: sanitizeVec2Array(r.recentTrack, 400, extent),
    truePath: sanitizeVec2Array(r.truePath, 30000, extent),
    searchCenter: sanitizeVec2(r.searchCenter, pos, extent),
    searchAngle: finiteNum(r.searchAngle, 0),
    searchRadius: Math.max(20, nonNegNum(r.searchRadius, 120)),
    lossStartTimeSec: finiteNum(r.lossStartTimeSec, 0),
    lossDurationSec: nonNegNum(r.lossDurationSec, 0),
    lossSearchRing: Math.round(nonNegNum(r.lossSearchRing, 0)),
    lossOriginPos: r.lossOriginPos ? sanitizeVec2(r.lossOriginPos, pos, extent) : null,
    lossReason: typeof r.lossReason === 'string' ? r.lossReason : '',
    recallOrdered: Boolean(r.recallOrdered),
    recallResistanceTimer: nonNegNum(r.recallResistanceTimer, 0),
    remuBurstRemainingSec: nonNegNum(r.remuBurstRemainingSec, 0),
    remuCooldownSec: nonNegNum(r.remuCooldownSec, 0),
    releasePoint: r.releasePoint ? sanitizeVec2(r.releasePoint, pos, extent) : null,
    perceivedScents: Array.isArray(r.perceivedScents) ? r.perceivedScents.slice(0, 12) : [],
    barkTimerSec: nonNegNum(r.barkTimerSec, 0),
    lastBarkTimeSec: finiteNum(r.lastBarkTimeSec, -9999),
    lastBarkIntensity: clamp01(r.lastBarkIntensity, 0),
    lastBarkAgeSec: r.lastBarkAgeSec !== undefined ? nonNegNum(r.lastBarkAgeSec, 0) : undefined,
    lastBarkMode:
      typeof r.lastBarkMode === 'string' && VALID_DOG_MODES.has(r.lastBarkMode as DogStateMode)
        ? (r.lastBarkMode as DogStateMode)
        : undefined,
    barksTotal: Math.round(nonNegNum(r.barksTotal, 0)),
    gpsLastPingSec: nonNegNum(r.gpsLastPingSec, 0),
    gpsPos,
    gpsSpeedMs: nonNegNum(r.gpsSpeedMs, 0),
    gpsTrack,
    gpsBarksInInterval: Math.round(nonNegNum(r.gpsBarksInInterval, 0)),
    bayedAnimalId: typeof r.bayedAnimalId === 'string' ? r.bayedAnimalId : null,
    bayStartTimeSec: r.bayStartTimeSec !== undefined ? nonNegNum(r.bayStartTimeSec, 0) : undefined,
    nightTrailStartTimeSec: r.nightTrailStartTimeSec !== undefined ? nonNegNum(r.nightTrailStartTimeSec, 0) : undefined,
    nightTrailProgressPos: r.nightTrailProgressPos ? sanitizeVec2(r.nightTrailProgressPos, pos, extent) : null,
    nightTrailProgressTimeSec:
      r.nightTrailProgressTimeSec !== undefined ? nonNegNum(r.nightTrailProgressTimeSec, 0) : undefined,
    nightTrailBreadcrumbs: r.nightTrailBreadcrumbs ? sanitizeVec2Array(r.nightTrailBreadcrumbs, 200, extent) : undefined,
    nightTrailCastPhase:
      r.nightTrailCastPhase === 'WIDEN_CAST' || r.nightTrailCastPhase === 'FOLLOW'
        ? r.nightTrailCastPhase
        : undefined,
    nightTrailCastStartTimeSec:
      r.nightTrailCastStartTimeSec !== undefined ? nonNegNum(r.nightTrailCastStartTimeSec, 0) : undefined,
    nightTrailCastOrigin: r.nightTrailCastOrigin ? sanitizeVec2(r.nightTrailCastOrigin, pos, extent) : null,
    nightTrailCastAttempts:
      r.nightTrailCastAttempts !== undefined ? Math.round(nonNegNum(r.nightTrailCastAttempts, 0)) : undefined,
    nightTrailLastAgeSec:
      r.nightTrailLastAgeSec !== undefined ? nonNegNum(r.nightTrailLastAgeSec, 0) : undefined,
    abandonedNightZones: Array.isArray(r.abandonedNightZones) ? r.abandonedNightZones.slice(0, 30) : undefined,
  };
}

function sanitizeHunterState(raw: unknown, fallbackPos: Vec2, extent: MapExtent): HunterState {
  if (!raw || typeof raw !== 'object') {
    return {
      pos: { ...fallbackPos },
      targetPos: null,
      heading: 0,
      speedMs: 0,
      isWaiting: true,
      totalDistanceM: 0,
      path: [{ ...fallbackPos }],
      activePassId: null,
    };
  }
  const r = raw as Record<string, unknown>;
  const pos = sanitizeVec2(r.pos, fallbackPos, extent);
  const path = sanitizeVec2Array(r.path, 20000, extent);
  if (path.length === 0) path.push({ ...pos });
  return {
    pos,
    targetPos: r.targetPos ? sanitizeVec2(r.targetPos, pos, extent) : null,
    heading: finiteNum(r.heading, 0),
    speedMs: nonNegNum(r.speedMs, 0),
    isWaiting: typeof r.isWaiting === 'boolean' ? r.isWaiting : true,
    totalDistanceM: nonNegNum(r.totalDistanceM, 0),
    path,
    activePassId: typeof r.activePassId === 'string' ? r.activePassId : null,
  };
}

function sanitizeScentSnapshot(raw: unknown, extent: MapExtent): { nextNodeId: number; nodes: unknown[][] } {
  if (!raw || typeof raw !== 'object') {
    return { nextNodeId: 1, nodes: [] };
  }
  const r = raw as Record<string, unknown>;
  const nextNodeId = Math.max(1, Math.round(nonNegNum(r.nextNodeId, 1)));
  const rawNodes = Array.isArray(r.nodes) ? r.nodes : [];
  const validNodes: unknown[][] = [];
  for (let i = 0; i < rawNodes.length && validNodes.length < 20000; i++) {
    const row = rawNodes[i];
    if (!Array.isArray(row) || row.length < 11) continue;
    const id = Number(row[0]);
    const x = Number(row[2]);
    const y = Number(row[3]);
    const createdAtSec = Number(row[4]);
    const baseStrength = Number(row[5]);
    const terrain = String(row[6]);
    const vx = Number(row[9]);
    const vy = Number(row[10]);
    if (
      !Number.isFinite(id) ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(createdAtSec) ||
      !Number.isFinite(baseStrength) ||
      !Number.isFinite(vx) ||
      !Number.isFinite(vy) ||
      !VALID_TERRAINS.has(terrain as TerrainType)
    ) {
      continue;
    }
    validNodes.push([
      id,
      String(row[1] ?? 'hare-1'),
      Math.max(0, Math.min(extent.widthM, x)),
      Math.max(0, Math.min(extent.heightM, y)),
      createdAtSec,
      Math.max(0, Math.min(5, baseStrength)),
      terrain,
      row[7] ? 1 : 0,
      row[8] ? 1 : 0,
      vx,
      vy,
      row.length >= 12 ? sanitizeSpecies(row[11]) : 'METSAJANIS',
    ]);
  }
  return { nextNodeId, nodes: validNodes };
}

export function sanitizeEngineSnapshot(raw: unknown): EngineSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const mapId = sanitizeMapId(r.mapId);
  const extent = getKnownMapDimensions(mapId);

  const dog = sanitizeSnapshotDog(r.dog, extent);
  if (!dog) return null;

  if (!Array.isArray(r.hares)) return null;
  const hares = r.hares
    .map((h, idx) => sanitizeHareState(h, idx, extent))
    .filter((h): h is HareState => h !== null);
  if (hares.length === 0) return null;

  const mode: HuntMode = r.mode === 'AJOKOE' ? 'AJOKOE' : 'METSASTYS';
  const weather = sanitizeWeatherPreset(r.weather);
  const params = sanitizeParams(r.params);
  const hunter = sanitizeHunterState(r.hunter, dog.pos, extent);
  const scent = sanitizeScentSnapshot(r.scent, extent);

  const rawStats = r.stats && typeof r.stats === 'object' ? (r.stats as Record<string, unknown>) : {};
  const stats: EngineSnapshot['stats'] = {
    dogDistanceM: nonNegNum(rawStats.dogDistanceM, 0),
    searchTimeSec: nonNegNum(rawStats.searchTimeSec, 0),
    nightTrailTimeSec: nonNegNum(rawStats.nightTrailTimeSec, 0),
    driveTimeSec: nonNegNum(rawStats.driveTimeSec, 0),
    barkingDriveTimeSec: nonNegNum(rawStats.barkingDriveTimeSec, 0),
    lossTimeSec: nonNegNum(rawStats.lossTimeSec, 0),
    jumpsCount: Math.round(nonNegNum(rawStats.jumpsCount, 0)),
    lossesCount: Math.round(nonNegNum(rawStats.lossesCount, 0)),
    solvedLossesCount: Math.round(nonNegNum(rawStats.solvedLossesCount, 0)),
    hareSightingsCount: Math.round(nonNegNum(rawStats.hareSightingsCount, 0)),
    shotsFired: Math.round(nonNegNum(rawStats.shotsFired, 0)),
    cleanKillsCount: Math.round(nonNegNum(rawStats.cleanKillsCount, 0)),
    woundedCount: Math.round(nonNegNum(rawStats.woundedCount, 0)),
    harvestedCount: Math.round(nonNegNum(rawStats.harvestedCount, 0)),
  };

  const passSpots: PassSpot[] = Array.isArray(r.passSpots)
    ? r.passSpots.filter((p): p is PassSpot => Boolean(p && typeof p === 'object' && 'id' in p && 'pos' in p))
    : [];
  const markers: MapMarker[] = Array.isArray(r.markers)
    ? r.markers.filter((m): m is MapMarker => Boolean(m && typeof m === 'object' && 'id' in m && 'pos' in m))
    : [];
  const inspections: TrackInspectionResult[] = Array.isArray(r.inspections)
    ? r.inspections.filter((i): i is TrackInspectionResult => Boolean(i && typeof i === 'object' && 'id' in i))
    : [];
  const logs: EventLogEntry[] = Array.isArray(r.logs)
    ? r.logs.filter((l): l is EventLogEntry => Boolean(l && typeof l === 'object' && 'messageFi' in l)).slice(0, 200)
    : [];
  const shotRecords: ShotRecord[] = Array.isArray(r.shotRecords)
    ? r.shotRecords.filter((s): s is ShotRecord => Boolean(s && typeof s === 'object' && 'id' in s && 'outcome' in s))
    : [];

  const startTimeSec = nonNegNum(r.startTimeSec, weather.sunriseMinutes * 60);
  const timeSec = Math.max(startTimeSec, nonNegNum(r.timeSec, startTimeSec));

  return {
    mode,
    seed: Math.round(finiteNum(r.seed, 194501)),
    mapId,
    rngState: (Math.round(finiteNum(r.rngState, 1)) >>> 0) || 1,
    weather,
    params,
    hares,
    dog,
    hunter,
    passSpots,
    markers,
    inspections,
    logs,
    activeEncounter:
      r.activeEncounter && typeof r.activeEncounter === 'object' && 'hareId' in r.activeEncounter
        ? (r.activeEncounter as EngineSnapshot['activeEncounter'])
        : null,
    shotRecords,
    trial: r.trial && typeof r.trial === 'object' ? (r.trial as TrialLiveState) : null,
    scent,
    timeSec,
    startTimeSec,
    isNightSimulated: typeof r.isNightSimulated === 'boolean' ? r.isNightSimulated : true,
    isDayEnded: Boolean(r.isDayEnded),
    nextLogId: Math.max(1, Math.round(nonNegNum(r.nextLogId, 1))),
    stepCount: Math.round(nonNegNum(r.stepCount, 0)),
    pruneTimerSec: nonNegNum(r.pruneTimerSec, 0),
    stepAudioTimerSec: nonNegNum(r.stepAudioTimerSec, 0),
    stats,
  };
}

export function sanitizeSavedSession(raw: unknown): SavedSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1) return null;

  const engineSnapshot = sanitizeEngineSnapshot(r.engineSnapshot);
  if (!engineSnapshot) return null;

  const extent = getKnownMapDimensions(engineSnapshot.mapId ?? 'salokangas');
  const rawCam = r.camera && typeof r.camera === 'object' ? (r.camera as Record<string, unknown>) : null;
  const camera: CameraState = rawCam
    ? {
        centerX: Math.max(0, Math.min(extent.widthM, finiteNum(rawCam.centerX, engineSnapshot.hunter.pos.x))),
        centerY: Math.max(0, Math.min(extent.heightM, finiteNum(rawCam.centerY, engineSnapshot.hunter.pos.y))),
        pxPerMeter: Math.max(0.15, Math.min(2.6, finiteNum(rawCam.pxPerMeter, 0.58))),
      }
    : {
        centerX: engineSnapshot.hunter.pos.x,
        centerY: engineSnapshot.hunter.pos.y,
        pxPerMeter: 0.58,
      };

  const rawSpeed = Number(r.speed) as TimeSpeedOption;
  const speed: TimeSpeedOption = VALID_SPEEDS.has(rawSpeed) ? rawSpeed : 1;

  return {
    version: 1,
    savedAtMs: nonNegNum(r.savedAtMs, Date.now()) || Date.now(),
    speed,
    devMode: Boolean(r.devMode),
    rightTab: r.rightTab === 'KEHITYS' ? 'KEHITYS' : 'TUTKA',
    replayMode: Boolean(r.replayMode),
    showSummaryModal: Boolean(r.showSummaryModal),
    playStyle: r.playStyle === 'CAREER' ? 'CAREER' : 'SINGLE',
    careerSeasonNumber:
      typeof r.careerSeasonNumber === 'number' && Number.isFinite(r.careerSeasonNumber)
        ? Math.max(1, Math.round(r.careerSeasonNumber))
        : undefined,
    careerDateText: typeof r.careerDateText === 'string' ? r.careerDateText : undefined,
    lastCareerAdvance:
      r.lastCareerAdvance && typeof r.lastCareerAdvance === 'object'
        ? (r.lastCareerAdvance as CareerWeekAdvanceInfo)
        : null,
    activeHuntDogId: typeof r.activeHuntDogId === 'string' ? r.activeHuntDogId : engineSnapshot.dog.traits.id,
    dayRecordedToKennel: Boolean(r.dayRecordedToKennel),
    lastDayImprovements: Array.isArray(r.lastDayImprovements)
      ? r.lastDayImprovements.filter((x): x is string => typeof x === 'string')
      : [],
    lastDayTooShort: Boolean(r.lastDayTooShort),
    isTestScenario: Boolean(r.isTestScenario),
    devModeUsedInHunt: Boolean(r.devModeUsedInHunt),
    camera,
    engineSnapshot,
  };
}

export function parseSaveFileText(
  rawText: string
): ParsedSaveFile | { error: 'INVALID_JSON' | 'UNRECOGNIZED_FORMAT' } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { error: 'INVALID_JSON' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { error: 'UNRECOGNIZED_FORMAT' };
  }
  const obj = parsed as Record<string, unknown>;

  if (obj.kind === 'ajossa-dog-v1') {
    const dog = sanitizeKennelDog(obj.dog);
    if (!dog) return { error: 'UNRECOGNIZED_FORMAT' };
    return { kind: 'DOG', dog };
  }

  if (obj.kind === 'ajossa-kennel-v1' && obj.kennel && typeof obj.kennel === 'object') {
    const k = obj.kennel as Record<string, unknown>;
    const rawDogs = Array.isArray(k.dogs) ? k.dogs : [];
    const dogs = rawDogs.map(sanitizeKennelDog).filter((d): d is KennelDog => d !== null);
    if (dogs.length === 0) return { error: 'UNRECOGNIZED_FORMAT' };
    const selectedDogId =
      typeof k.selectedDogId === 'string' && dogs.some((d) => d.id === k.selectedDogId)
        ? k.selectedDogId
        : dogs[0].id;
    return { kind: 'KENNEL', kennel: { dogs, selectedDogId } };
  }

  if (obj.kind === 'ajossa-career-v1' && obj.career && typeof obj.career === 'object') {
    const career = sanitizeCareerState(obj.career);
    if (!career) return { error: 'UNRECOGNIZED_FORMAT' };
    return { kind: 'CAREER', career };
  }

  if (obj.kind === 'ajossa-session-v1' && obj.session && typeof obj.session === 'object') {
    const session = sanitizeSavedSession(obj.session);
    if (session) {
      const activeDog = obj.activeDog ? sanitizeKennelDog(obj.activeDog) ?? undefined : undefined;
      return { kind: 'SESSION', session, activeDog };
    }
    return { error: 'UNRECOGNIZED_FORMAT' };
  }

  // Joustava varapolku, jos käyttäjä tuo suoran SavedSession- tai KennelState-JSONin
  if (obj.version === 1 && obj.engineSnapshot && typeof obj.engineSnapshot === 'object') {
    const session = sanitizeSavedSession(obj);
    if (session) {
      return { kind: 'SESSION', session };
    }
    return { error: 'UNRECOGNIZED_FORMAT' };
  }

  if (Array.isArray(obj.dogs)) {
    const dogs = obj.dogs.map(sanitizeKennelDog).filter((d): d is KennelDog => d !== null);
    if (dogs.length > 0) {
      const selectedDogId =
        typeof obj.selectedDogId === 'string' && dogs.some((d) => d.id === obj.selectedDogId)
          ? obj.selectedDogId
          : dogs[0].id;
      return { kind: 'KENNEL', kennel: { dogs, selectedDogId } };
    }
  }

  if (obj.traits && typeof obj.traits === 'object') {
    const dog = sanitizeKennelDog(obj);
    if (dog) return { kind: 'DOG', dog };
  }

  return { error: 'UNRECOGNIZED_FORMAT' };
}

export interface DogCollisionInfo {
  existing: KennelDog;
  imported: KennelDog;
}

export function findDogCollisions(current: KennelState, importedDogs: KennelDog[]): DogCollisionInfo[] {
  const collisions: DogCollisionInfo[] = [];
  for (const imp of importedDogs) {
    const existing = current.dogs.find((d) => d.id === imp.id);
    if (existing) {
      collisions.push({ existing, imported: imp });
    }
  }
  return collisions;
}

export function cloneDogWithNewId(dog: KennelDog, takenIds: Set<string>): KennelDog {
  const baseSlug = slugifyFilePart(dog.traits.name);
  let candidate = `${dog.id}-tuotu`;
  let counter = 2;
  while (takenIds.has(candidate)) {
    candidate = `${baseSlug}-${Date.now().toString(36)}-${counter}`;
    counter++;
  }
  takenIds.add(candidate);
  return {
    ...dog,
    id: candidate,
    traits: {
      ...dog.traits,
      id: candidate,
    },
    history: dog.history.map((h) => ({
      ...h,
      dogId: candidate,
    })),
  };
}

export function mergeImportedDogs(
  current: KennelState,
  importedDogs: KennelDog[],
  preferredSelectId?: string,
  collisionPolicy: 'OVERWRITE' | 'KEEP_BOTH' = 'OVERWRITE'
): { nextKennel: KennelState; addedCount: number; updatedCount: number; importedSelectedId: string } {
  const nextDogs = [...current.dogs];
  const takenIds = new Set(nextDogs.map((d) => d.id));
  let addedCount = 0;
  let updatedCount = 0;
  let firstImportedId = importedDogs[0]?.id ?? current.selectedDogId;
  let mappedPreferredId = preferredSelectId;

  for (let i = 0; i < importedDogs.length; i++) {
    const imp = importedDogs[i];
    const existingIdx = nextDogs.findIndex((d) => d.id === imp.id);
    if (existingIdx >= 0) {
      if (collisionPolicy === 'KEEP_BOTH') {
        const cloned = cloneDogWithNewId(imp, takenIds);
        nextDogs.push(cloned);
        addedCount++;
        if (i === 0) firstImportedId = cloned.id;
        if (preferredSelectId === imp.id) mappedPreferredId = cloned.id;
      } else {
        nextDogs[existingIdx] = imp;
        updatedCount++;
      }
    } else {
      nextDogs.push(imp);
      takenIds.add(imp.id);
      addedCount++;
    }
  }

  const nextSelectedId =
    mappedPreferredId && nextDogs.some((d) => d.id === mappedPreferredId)
      ? mappedPreferredId
      : firstImportedId && nextDogs.some((d) => d.id === firstImportedId)
      ? firstImportedId
      : current.selectedDogId;

  return {
    nextKennel: {
      dogs: nextDogs,
      selectedDogId: nextSelectedId,
    },
    addedCount,
    updatedCount,
    importedSelectedId: nextSelectedId,
  };
}

