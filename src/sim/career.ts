import { createDefaultKennel, KennelState, recordHuntDayForKennelDog } from './kennel';
import { SeededRandom } from './prng';
import { sanitizeKennelDog } from './saveFiles';
import { DaySummary, HuntLogEntry, KennelDog, PlayStyle, WeatherPreset } from './types';

export const CAREER_STORAGE_KEY = 'ajossa_career_v1';
export const PLAY_STYLE_STORAGE_KEY = 'ajossa_play_style_v1';

export interface CareerDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface CareerSeasonSummary {
  huntsCount: number;
  trialsCount: number;
  ajok1Count: number;
  harvestedCount: number;
  mountainHares: number;
  europeanHares: number;
  foxes: number;
  raccoonDogs: number;
  dogDistanceM: number;
  barkingDriveTimeSec: number;
  bestTrialScore: number;
}

export interface CareerSeasonArchive {
  seasonNumber: number;
  seasonLabel: string;
  summary: CareerSeasonSummary;
  dogsAgedCount: number;
}

export interface CareerWeekAdvanceInfo {
  previousDate: CareerDate;
  newDate: CareerDate;
  previousSeasonNumber: number;
  newSeasonNumber: number;
  seasonEnded: boolean;
  archivedSeason?: CareerSeasonArchive;
}

export interface CareerState {
  version: 1;
  seasonNumber: number;
  seasonStartYear: number;
  currentDate: CareerDate;
  weekInSeason: number;
  currentWeekWeather: WeatherPreset;
  currentWeekSeed: number;
  kennel: KennelState;
  seasonSummary: CareerSeasonSummary;
  pastSeasons: CareerSeasonArchive[];
  pendingSeasonEnd: CareerSeasonArchive | null;
}

export function createEmptySeasonSummary(): CareerSeasonSummary {
  return {
    huntsCount: 0,
    trialsCount: 0,
    ajok1Count: 0,
    harvestedCount: 0,
    mountainHares: 0,
    europeanHares: 0,
    foxes: 0,
    raccoonDogs: 0,
    dogDistanceM: 0,
    barkingDriveTimeSec: 0,
    bestTrialScore: 0,
  };
}

export function addDaysToCareerDate(date: CareerDate, days: number): CareerDate {
  const dt = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

export function formatCareerDateFi(date: CareerDate): string {
  return `${date.day}.${date.month}.${date.year}`;
}

export function formatCareerDateShort(date: CareerDate): string {
  return `${date.day}.${date.month}.`;
}

export function formatCareerDateLoc(date: CareerDate, lang: 'fi' | 'en'): string {
  if (lang === 'fi') {
    return `${date.day}.${date.month}.${date.year}`;
  }
  const monthsEn = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const mName = monthsEn[(date.month - 1 + 12) % 12] ?? String(date.month);
  return `${date.day} ${mName} ${date.year}`;
}

export function getSeasonLabel(startYear: number): string {
  return `${startYear}–${startYear + 1}`;
}

export function estimateTotalSeasonWeeks(startYear: number): number {
  let d: CareerDate = { year: startYear, month: 8, day: 20 };
  let weeks = 0;
  while (!(d.month >= 3 && d.month < 8)) {
    weeks++;
    d = addDaysToCareerDate(d, 7);
    if (weeks > 40) break;
  }
  return weeks;
}

function getSeasonProgressRatio(date: CareerDate, seasonStartYear: number): number {
  const startUtc = Date.UTC(seasonStartYear, 7, 20); // 20.8.
  const endUtc = Date.UTC(seasonStartYear + 1, 1, 28); // 28.2.
  const curUtc = Date.UTC(date.year, date.month - 1, date.day);
  return Math.max(0, Math.min(1, (curUtc - startUtc) / Math.max(1, endUtc - startUtc)));
}

function computeFinnishDaylight(date: CareerDate): { sunriseMinutes: number; sunsetMinutes: number } {
  // Keski-Suomen (~62°N) realistinen päivänvalokäyrä elokuun lopusta helmikuun loppuun
  const anchors: { doy: number; rise: number; set: number }[] = [
    { doy: 232, rise: 5 * 60 + 42, set: 21 * 60 + 5 },   // 20.8.
    { doy: 244, rise: 6 * 60 + 14, set: 20 * 60 + 22 },  // 1.9.
    { doy: 264, rise: 7 * 60 + 4, set: 19 * 60 + 18 },   // 21.9.
    { doy: 284, rise: 7 * 60 + 55, set: 18 * 60 + 14 },  // 11.10.
    { doy: 305, rise: 8 * 60 + 46, set: 17 * 60 + 14 },  // 1.11.
    { doy: 325, rise: 9 * 60 + 30, set: 16 * 60 + 25 },  // 21.11.
    { doy: 355, rise: 9 * 60 + 56, set: 15 * 60 + 32 },  // 21.12.
    { doy: 366 + 15, rise: 9 * 60 + 34, set: 16 * 60 + 4 }, // 15.1.
    { doy: 366 + 32, rise: 8 * 60 + 55, set: 16 * 60 + 48 }, // 1.2.
    { doy: 366 + 59, rise: 7 * 60 + 42, set: 17 * 60 + 52 }, // 28.2.
  ];

  const jan1 = Date.UTC(date.month >= 8 ? date.year : date.year - 1, 0, 1);
  const cur = Date.UTC(date.year, date.month - 1, date.day);
  const doy = Math.round((cur - jan1) / 86400000) + 1;

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (doy <= b.doy) {
      const t = Math.max(0, Math.min(1, (doy - a.doy) / Math.max(1, b.doy - a.doy)));
      return {
        sunriseMinutes: Math.round(a.rise + (b.rise - a.rise) * t),
        sunsetMinutes: Math.round(a.set + (b.set - a.set) * t),
      };
    }
  }
  const last = anchors[anchors.length - 1];
  return { sunriseMinutes: last.rise, sunsetMinutes: last.set };
}

export function rollCareerWeekConditions(
  date: CareerDate,
  seasonNumber: number,
  weekInSeason: number,
  entropy = Math.floor(Math.random() * 899999) + 100000
): { weather: WeatherPreset; seed: number } {
  const seed = Math.max(100000, (entropy ^ (seasonNumber * 7919 + weekInSeason * 3571 + date.day * 97)) % 900000 + 100000);
  const rng = new SeededRandom(seed);
  const { sunriseMinutes, sunsetMinutes } = computeFinnishDaylight(date);
  const m = date.month;
  const d = date.day;
  const windDirRad = rng.range(0, Math.PI * 2);

  type ArchetypeId =
    | 'career_aug_warm'
    | 'career_sep_crisp'
    | 'career_oct_rain'
    | 'career_nov_wind'
    | 'career_first_snow'
    | 'career_winter_crisp'
    | 'career_winter_frost'
    | 'career_late_winter';

  const pickWeighted = (opts: { id: ArchetypeId; w: number }[]): ArchetypeId => {
    const total = opts.reduce((s, o) => s + o.w, 0);
    let r = rng.range(0, total);
    for (const o of opts) {
      r -= o.w;
      if (r <= 0) return o.id;
    }
    return opts[opts.length - 1].id;
  };

  let archetype: ArchetypeId = 'career_sep_crisp';
  if (m === 8) {
    archetype = pickWeighted([
      { id: 'career_aug_warm', w: 0.72 },
      { id: 'career_sep_crisp', w: 0.16 },
      { id: 'career_oct_rain', w: 0.12 },
    ]);
  } else if (m === 9) {
    archetype = pickWeighted([
      { id: 'career_sep_crisp', w: 0.54 },
      { id: 'career_aug_warm', w: d <= 12 ? 0.24 : 0.06 },
      { id: 'career_oct_rain', w: 0.28 },
    ]);
  } else if (m === 10) {
    archetype = pickWeighted([
      { id: 'career_sep_crisp', w: 0.34 },
      { id: 'career_oct_rain', w: 0.38 },
      { id: 'career_nov_wind', w: 0.22 },
      { id: 'career_first_snow', w: d >= 22 ? 0.16 : 0.02 },
    ]);
  } else if (m === 11) {
    archetype = pickWeighted([
      { id: 'career_nov_wind', w: 0.34 },
      { id: 'career_oct_rain', w: d <= 15 ? 0.22 : 0.1 },
      { id: 'career_first_snow', w: d >= 10 ? 0.42 : 0.2 },
      { id: 'career_winter_crisp', w: d >= 20 ? 0.18 : 0.04 },
    ]);
  } else if (m === 12) {
    archetype = pickWeighted([
      { id: 'career_first_snow', w: 0.3 },
      { id: 'career_winter_crisp', w: 0.42 },
      { id: 'career_winter_frost', w: 0.22 },
      { id: 'career_nov_wind', w: d <= 10 ? 0.1 : 0.02 },
    ]);
  } else if (m === 1) {
    archetype = pickWeighted([
      { id: 'career_winter_crisp', w: 0.5 },
      { id: 'career_winter_frost', w: 0.42 },
      { id: 'career_first_snow', w: 0.08 },
    ]);
  } else {
    // Helmikuu
    archetype = pickWeighted([
      { id: 'career_late_winter', w: 0.46 },
      { id: 'career_winter_crisp', w: 0.34 },
      { id: 'career_winter_frost', w: 0.2 },
    ]);
  }

  let nameFi = 'Kuulas syysaamu';
  let descriptionFi = '';
  let temperatureC = 2;
  let humidity = 0.84;
  let windSpeedMs = 2.0;
  let rainIntensity = 0;
  let snowDepthCm = 0;

  switch (archetype) {
    case 'career_aug_warm':
      nameFi = 'Lämmin loppukesän aamu';
      temperatureC = rng.int(8, 14);
      humidity = Number(rng.range(0.76, 0.9).toFixed(2));
      windSpeedMs = Number(rng.range(1.2, 3.2).toFixed(1));
      rainIntensity = rng.next() < 0.18 ? 0.15 : 0;
      snowDepthCm = 0;
      descriptionFi = `Kasteinen aamu +${temperatureC} °C ja vihreä maasto. Lämmin ilma haihduttaa hajua hieman nopeammin keskipäivää kohti.`;
      break;
    case 'career_sep_crisp':
      nameFi = 'Kuulas syysaamu';
      temperatureC = rng.int(1, 8);
      humidity = Number(rng.range(0.8, 0.92).toFixed(2));
      windSpeedMs = Number(rng.range(1.2, 3.1).toFixed(1));
      rainIntensity = 0;
      snowDepthCm = 0;
      descriptionFi = `Kosteaa sammalta ja rauhallinen +${temperatureC} °C syyskeli. Erinomainen hajukeli yöjäljelle ja ajolle.`;
      break;
    case 'career_oct_rain':
      nameFi = 'Sateinen syyspäivä';
      temperatureC = rng.int(1, 7);
      humidity = Number(rng.range(0.9, 0.97).toFixed(2));
      windSpeedMs = Number(rng.range(3.5, 6.2).toFixed(1));
      rainIntensity = Number(rng.range(0.35, 0.7).toFixed(2));
      snowDepthCm = 0;
      descriptionFi = `Harmaa sadekeli +${temperatureC} °C ja tuulta ${windSpeedMs.toFixed(1)} m/s. Sade huuhtoo yöjälkiä nopeasti.`;
      break;
    case 'career_nov_wind':
      nameFi = 'Tuulinen loppusyksy';
      temperatureC = rng.int(-2, 4);
      humidity = Number(rng.range(0.62, 0.78).toFixed(2));
      windSpeedMs = Number(rng.range(5.5, 8.2).toFixed(1));
      rainIntensity = rng.next() < 0.35 ? 0.15 : 0;
      snowDepthCm = m >= 11 && temperatureC <= 0 && rng.next() < 0.35 ? rng.int(1, 3) : 0;
      descriptionFi = `Kylmä ${temperatureC > 0 ? `+${temperatureC}` : temperatureC} °C ja navakka ${windSpeedMs.toFixed(1)} m/s tuuli. Haju ajautuu sivutuuleen ja haukku kantaa heikommin vastatuuleen.`;
      break;
    case 'career_first_snow':
      nameFi = 'Ensilumi ja pikkupakkanen';
      temperatureC = rng.int(-5, -1);
      humidity = Number(rng.range(0.68, 0.82).toFixed(2));
      windSpeedMs = Number(rng.range(1.5, 3.6).toFixed(1));
      rainIntensity = 0;
      snowDepthCm = rng.int(3, 8);
      descriptionFi = `Tuore ${snowDepthCm} cm lumikerros ja ${temperatureC} °C. Jäljet erottuvat maastossa ja haju säilyy vakaana.`;
      break;
    case 'career_winter_crisp': {
      nameFi = 'Poutainen talviaamu';
      temperatureC = rng.int(-9, -2);
      humidity = Number(rng.range(0.58, 0.74).toFixed(2));
      windSpeedMs = Number(rng.range(1.4, 3.8).toFixed(1));
      rainIntensity = 0;
      const baseSnow = m === 12 ? 10 : m === 1 ? 18 : 24;
      snowDepthCm = rng.int(baseSnow - 3, baseSnow + 6);
      descriptionFi = `Talvinen ${temperatureC} °C poutakeli ja ${snowDepthCm} cm lunta. Keskisyvä lumi vaatii koiralta hyvää kestävyyttä.`;
      break;
    }
    case 'career_winter_frost': {
      nameFi = 'Kireä pakkasaamu';
      temperatureC = rng.int(-18, -10);
      humidity = Number(rng.range(0.42, 0.56).toFixed(2));
      windSpeedMs = Number(rng.range(0.9, 2.6).toFixed(1));
      rainIntensity = 0;
      const baseSnow = m === 12 ? 12 : m === 1 ? 20 : 26;
      snowDepthCm = rng.int(baseSnow - 2, baseSnow + 6);
      descriptionFi = `Kuiva ${temperatureC} °C pakkanen ja ${snowDepthCm} cm lunta. Kuiva pakkasilma tekee jäljestämisestä vaativaa.`;
      break;
    }
    case 'career_late_winter':
      nameFi = 'Kevättalven hankikeli';
      temperatureC = rng.int(-7, 0);
      humidity = Number(rng.range(0.6, 0.76).toFixed(2));
      windSpeedMs = Number(rng.range(2.0, 4.4).toFixed(1));
      rainIntensity = 0;
      snowDepthCm = rng.int(20, 32);
      descriptionFi = `Kevättalven aamu ${temperatureC > 0 ? `+${temperatureC}` : temperatureC} °C ja ${snowDepthCm} cm lunta. Päivä pitenee ja metsäjänis kulkee tiukasti lumikantoisilla poluilla.`;
      break;
  }

  const weather: WeatherPreset = {
    id: archetype,
    nameFi,
    descriptionFi,
    temperatureC,
    humidity,
    windSpeedMs,
    windDirRad,
    rainIntensity,
    snowDepthCm,
    sunriseMinutes,
    sunsetMinutes,
  };

  return { weather, seed };
}

export function createInitialCareerState(startYear = 2026): CareerState {
  const currentDate: CareerDate = { year: startYear, month: 8, day: 20 };
  const rolled = rollCareerWeekConditions(currentDate, 1, 1);
  return {
    version: 1,
    seasonNumber: 1,
    seasonStartYear: startYear,
    currentDate,
    weekInSeason: 1,
    currentWeekWeather: rolled.weather,
    currentWeekSeed: rolled.seed,
    kennel: createDefaultKennel(),
    seasonSummary: createEmptySeasonSummary(),
    pastSeasons: [],
    pendingSeasonEnd: null,
  };
}

export function sanitizeCareerState(raw: unknown): CareerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const rawKennel = r.kennel as Record<string, unknown> | undefined;
  if (!rawKennel || !Array.isArray(rawKennel.dogs)) return null;

  const dogs = rawKennel.dogs.map(sanitizeKennelDog).filter((d): d is KennelDog => d !== null);
  if (dogs.length === 0) return null;

  const selectedDogId =
    typeof rawKennel.selectedDogId === 'string' && dogs.some((d) => d.id === rawKennel.selectedDogId)
      ? rawKennel.selectedDogId
      : dogs[0].id;

  const seasonNumber = Math.max(1, Math.round(Number(r.seasonNumber) || 1));
  const seasonStartYear = Math.max(1990, Math.round(Number(r.seasonStartYear) || 2026));
  const weekInSeason = Math.max(1, Math.round(Number(r.weekInSeason) || 1));

  const rawDate = r.currentDate as Record<string, unknown> | undefined;
  const currentDate: CareerDate =
    rawDate &&
    Number.isFinite(Number(rawDate.year)) &&
    Number.isFinite(Number(rawDate.month)) &&
    Number.isFinite(Number(rawDate.day))
      ? {
          year: Math.round(Number(rawDate.year)),
          month: Math.max(1, Math.min(12, Math.round(Number(rawDate.month)))),
          day: Math.max(1, Math.min(31, Math.round(Number(rawDate.day)))),
        }
      : { year: seasonStartYear, month: 8, day: 20 };

  const fallbackRolled = rollCareerWeekConditions(currentDate, seasonNumber, weekInSeason);
  const rawW = r.currentWeekWeather as Partial<WeatherPreset> | undefined;
  const currentWeekWeather: WeatherPreset =
    rawW && typeof rawW.id === 'string' && typeof rawW.nameFi === 'string' && typeof rawW.temperatureC === 'number'
      ? {
          id: rawW.id,
          nameFi: rawW.nameFi,
          descriptionFi: typeof rawW.descriptionFi === 'string' ? rawW.descriptionFi : fallbackRolled.weather.descriptionFi,
          temperatureC: rawW.temperatureC,
          humidity: typeof rawW.humidity === 'number' ? rawW.humidity : 0.75,
          windSpeedMs: typeof rawW.windSpeedMs === 'number' ? rawW.windSpeedMs : 2.5,
          windDirRad: typeof rawW.windDirRad === 'number' ? rawW.windDirRad : 1.0,
          rainIntensity: typeof rawW.rainIntensity === 'number' ? rawW.rainIntensity : 0,
          snowDepthCm: typeof rawW.snowDepthCm === 'number' ? rawW.snowDepthCm : 0,
          sunriseMinutes:
            typeof rawW.sunriseMinutes === 'number'
              ? rawW.sunriseMinutes
              : fallbackRolled.weather.sunriseMinutes,
          sunsetMinutes:
            typeof rawW.sunsetMinutes === 'number'
              ? rawW.sunsetMinutes
              : fallbackRolled.weather.sunsetMinutes,
        }
      : fallbackRolled.weather;

  const currentWeekSeed =
    typeof r.currentWeekSeed === 'number' && Number.isFinite(r.currentWeekSeed)
      ? Math.round(r.currentWeekSeed)
      : fallbackRolled.seed;

  const s = (r.seasonSummary ?? {}) as Partial<CareerSeasonSummary>;
  const seasonSummary: CareerSeasonSummary = {
    huntsCount: Math.max(0, Math.round(Number(s.huntsCount) || 0)),
    trialsCount: Math.max(0, Math.round(Number(s.trialsCount) || 0)),
    ajok1Count: Math.max(0, Math.round(Number(s.ajok1Count) || 0)),
    harvestedCount: Math.max(0, Math.round(Number(s.harvestedCount) || 0)),
    mountainHares: Math.max(0, Math.round(Number(s.mountainHares) || 0)),
    europeanHares: Math.max(0, Math.round(Number(s.europeanHares) || 0)),
    foxes: Math.max(0, Math.round(Number(s.foxes) || 0)),
    raccoonDogs: Math.max(0, Math.round(Number(s.raccoonDogs) || 0)),
    dogDistanceM: Math.max(0, Number(s.dogDistanceM) || 0),
    barkingDriveTimeSec: Math.max(0, Number(s.barkingDriveTimeSec) || 0),
    bestTrialScore: Math.max(0, Number(s.bestTrialScore) || 0),
  };

  const pastSeasons: CareerSeasonArchive[] = Array.isArray(r.pastSeasons)
    ? r.pastSeasons.filter(
        (ps): ps is CareerSeasonArchive =>
          Boolean(ps && typeof ps === 'object' && typeof (ps as CareerSeasonArchive).seasonNumber === 'number')
      )
    : [];

  const pendingSeasonEnd =
    r.pendingSeasonEnd &&
    typeof r.pendingSeasonEnd === 'object' &&
    typeof (r.pendingSeasonEnd as CareerSeasonArchive).seasonNumber === 'number'
      ? (r.pendingSeasonEnd as CareerSeasonArchive)
      : null;

  return {
    version: 1,
    seasonNumber,
    seasonStartYear,
    currentDate,
    weekInSeason,
    currentWeekWeather,
    currentWeekSeed,
    kennel: { dogs, selectedDogId },
    seasonSummary,
    pastSeasons,
    pendingSeasonEnd,
  };
}

export function loadCareerState(): CareerState {
  try {
    const raw = window.localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return createInitialCareerState();
    const parsed = sanitizeCareerState(JSON.parse(raw));
    return parsed ?? createInitialCareerState();
  } catch {
    return createInitialCareerState();
  }
}

export function saveCareerState(state: CareerState): void {
  try {
    window.localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function loadInitialPlayStyle(): PlayStyle {
  try {
    const saved = window.localStorage.getItem(PLAY_STYLE_STORAGE_KEY);
    if (saved === 'CAREER' || saved === 'SINGLE') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'SINGLE';
}

export function savePlayStyle(style: PlayStyle): void {
  try {
    window.localStorage.setItem(PLAY_STYLE_STORAGE_KEY, style);
  } catch {
    // Ignore storage errors
  }
}

export function advanceCareerWeekAndRecordDay(
  state: CareerState,
  targetDogId: string | undefined,
  summary: DaySummary,
  options: { isUnofficial?: boolean } = {}
): {
  nextState: CareerState;
  updatedDog: KennelDog | null;
  entry: HuntLogEntry | null;
  improvementsFi: string[];
  tooShortForProgression: boolean;
  advanceInfo: CareerWeekAdvanceInfo;
} {
  const isUnofficial = Boolean(options.isUnofficial);
  const dateText = formatCareerDateFi(state.currentDate);
  const targetDog =
    state.kennel.dogs.find((d) => d.id === targetDogId) ?? state.kennel.dogs[0] ?? null;

  let updatedDogs = state.kennel.dogs;
  let updatedDog: KennelDog | null = null;
  let entry: HuntLogEntry | null = null;
  let improvementsFi: string[] = [];
  let tooShortForProgression = false;

  if (targetDog) {
    const res = recordHuntDayForKennelDog(targetDog, summary, { isUnofficial });
    const taggedEntry: HuntLogEntry = {
      ...res.entry,
      careerSeason: state.seasonNumber,
      careerDateText: dateText,
    };
    const nextHistory = [taggedEntry, ...res.updatedDog.history.slice(1)].slice(0, 60);
    updatedDog = {
      ...res.updatedDog,
      history: nextHistory,
    };
    entry = taggedEntry;
    improvementsFi = res.improvementsFi;
    tooShortForProgression = res.tooShortForProgression;
    updatedDogs = state.kennel.dogs.map((d) => (d.id === targetDog.id ? updatedDog! : d));
  }

  // Päivitä käynnissä olevan kauden tilastot
  const prevSummary = state.seasonSummary;
  const isTrial = summary.mode === 'AJOKOE';
  const nextSummary: CareerSeasonSummary = isUnofficial
    ? prevSummary
    : {
        huntsCount: prevSummary.huntsCount + (isTrial ? 0 : 1),
        trialsCount: prevSummary.trialsCount + (isTrial ? 1 : 0),
        ajok1Count:
          prevSummary.ajok1Count + (isTrial && summary.trialResult?.prizeClass === 'AJOK-1' ? 1 : 0),
        harvestedCount: prevSummary.harvestedCount + summary.harvestedCount,
        mountainHares: prevSummary.mountainHares + (summary.mountainHaresHarvested ?? 0),
        europeanHares: prevSummary.europeanHares + (summary.europeanHaresHarvested ?? 0),
        foxes: prevSummary.foxes + (summary.foxesHarvested ?? 0),
        raccoonDogs: prevSummary.raccoonDogs + (summary.raccoonDogsDispatched ?? 0),
        dogDistanceM: prevSummary.dogDistanceM + summary.dogDistanceM,
        barkingDriveTimeSec: prevSummary.barkingDriveTimeSec + summary.barkingDriveTimeSec,
        bestTrialScore:
          isTrial && summary.trialResult
            ? Math.max(prevSummary.bestTrialScore, summary.trialResult.totalScore)
            : prevSummary.bestTrialScore,
      };

  // Edistä aikaa viikolla (+7 päivää)
  const candidateDate = addDaysToCareerDate(state.currentDate, 7);
  const seasonEnded = candidateDate.month >= 3 && candidateDate.month < 8;

  if (!seasonEnded) {
    const nextWeek = state.weekInSeason + 1;
    const rolled = rollCareerWeekConditions(candidateDate, state.seasonNumber, nextWeek);
    const nextState: CareerState = {
      ...state,
      currentDate: candidateDate,
      weekInSeason: nextWeek,
      currentWeekWeather: rolled.weather,
      currentWeekSeed: rolled.seed,
      kennel: {
        ...state.kennel,
        dogs: updatedDogs,
      },
      seasonSummary: nextSummary,
    };
    return {
      nextState,
      updatedDog,
      entry,
      improvementsFi,
      tooShortForProgression,
      advanceInfo: {
        previousDate: state.currentDate,
        newDate: candidateDate,
        previousSeasonNumber: state.seasonNumber,
        newSeasonNumber: state.seasonNumber,
        seasonEnded: false,
      },
    };
  }

  // Kausi päättyi helmikuun loppuun -> arkistoi kausi, vanhenna koiria +1 vuosi, aloita uusi kausi 20.8.
  const archivedSeason: CareerSeasonArchive = {
    seasonNumber: state.seasonNumber,
    seasonLabel: getSeasonLabel(state.seasonStartYear),
    summary: nextSummary,
    dogsAgedCount: updatedDogs.length,
  };

  const agedDogs: KennelDog[] = updatedDogs.map((d) => ({
    ...d,
    traits: {
      ...d.traits,
      ageYears: Math.round((d.traits.ageYears + 1) * 10) / 10,
    },
  }));
  if (updatedDog) {
    updatedDog = agedDogs.find((d) => d.id === updatedDog!.id) ?? updatedDog;
  }

  const nextSeasonNumber = state.seasonNumber + 1;
  const nextSeasonStartYear = state.seasonStartYear + 1;
  const nextDate: CareerDate = { year: nextSeasonStartYear, month: 8, day: 20 };
  const rolled = rollCareerWeekConditions(nextDate, nextSeasonNumber, 1);

  const nextState: CareerState = {
    ...state,
    seasonNumber: nextSeasonNumber,
    seasonStartYear: nextSeasonStartYear,
    currentDate: nextDate,
    weekInSeason: 1,
    currentWeekWeather: rolled.weather,
    currentWeekSeed: rolled.seed,
    kennel: {
      ...state.kennel,
      dogs: agedDogs,
    },
    seasonSummary: createEmptySeasonSummary(),
    pastSeasons: [archivedSeason, ...state.pastSeasons],
    pendingSeasonEnd: archivedSeason,
  };

  return {
    nextState,
    updatedDog,
    entry,
    improvementsFi,
    tooShortForProgression,
    advanceInfo: {
      previousDate: state.currentDate,
      newDate: nextDate,
      previousSeasonNumber: state.seasonNumber,
      newSeasonNumber: nextSeasonNumber,
      seasonEnded: true,
      archivedSeason,
    },
  };
}

export function getCareerSeasonProgressPct(state: CareerState): number {
  return Math.round(getSeasonProgressRatio(state.currentDate, state.seasonStartYear) * 100);
}
