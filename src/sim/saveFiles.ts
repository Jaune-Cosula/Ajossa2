import { CameraState } from '../render/mapRenderer';
import {
  CareerState,
  CareerWeekAdvanceInfo,
  sanitizeCareerState,
} from './career';
import { normalizeDogTraits } from './dogAi';
import { EngineSnapshot } from './engine';
import { KennelState } from './kennel';
import { DogBreedId, DogTraits, HuntLogEntry, KennelDog, PlayStyle, TimeSpeedOption } from './types';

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
    .filter((entry): entry is HuntLogEntry => Boolean(entry && typeof entry === 'object' && 'id' in entry))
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
    const sess = obj.session as SavedSession;
    if (
      sess.version === 1 &&
      sess.engineSnapshot &&
      typeof sess.engineSnapshot === 'object' &&
      sess.engineSnapshot.dog &&
      Array.isArray(sess.engineSnapshot.hares)
    ) {
      const activeDog = obj.activeDog ? sanitizeKennelDog(obj.activeDog) ?? undefined : undefined;
      return { kind: 'SESSION', session: sess, activeDog };
    }
    return { error: 'UNRECOGNIZED_FORMAT' };
  }

  // Joustava varapolku, jos käyttäjä tuo suoran SavedSession- tai KennelState-JSONin
  if (
    obj.version === 1 &&
    obj.engineSnapshot &&
    typeof obj.engineSnapshot === 'object' &&
    'dog' in (obj.engineSnapshot as Record<string, unknown>)
  ) {
    return { kind: 'SESSION', session: obj as unknown as SavedSession };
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

export function mergeImportedDogs(
  current: KennelState,
  importedDogs: KennelDog[],
  preferredSelectId?: string
): { nextKennel: KennelState; addedCount: number; updatedCount: number } {
  const nextDogs = [...current.dogs];
  let addedCount = 0;
  let updatedCount = 0;

  for (const imp of importedDogs) {
    const existingIdx = nextDogs.findIndex((d) => d.id === imp.id);
    if (existingIdx >= 0) {
      nextDogs[existingIdx] = imp;
      updatedCount++;
    } else {
      nextDogs.push(imp);
      addedCount++;
    }
  }

  const nextSelectedId =
    preferredSelectId && nextDogs.some((d) => d.id === preferredSelectId)
      ? preferredSelectId
      : importedDogs[0] && nextDogs.some((d) => d.id === importedDogs[0].id)
      ? importedDogs[0].id
      : current.selectedDogId;

  return {
    nextKennel: {
      dogs: nextDogs,
      selectedDogId: nextSelectedId,
    },
    addedCount,
    updatedCount,
  };
}
