import { TerrainProperties, TerrainType, WeatherPreset } from './types';

export const WEATHER_PRESETS: WeatherPreset[] = [
  {
    id: 'kuulas_syysaamu',
    nameFi: 'Kuulas syysaamu',
    descriptionFi: 'Kosteaa sammalta ja tyyntä +2 °C. Erinomainen hajukeli yöjäljelle ja ajolle.',
    temperatureC: 2,
    humidity: 0.86,
    windSpeedMs: 1.8,
    windDirRad: Math.PI * 0.35,
    rainIntensity: 0,
    snowDepthCm: 0,
    sunriseMinutes: 7 * 60 + 35,
    sunsetMinutes: 17 * 60 + 15,
  },
  {
    id: 'ensilumi',
    nameFi: 'Ensilumi ja pikkupakkanen',
    descriptionFi: 'Ohut 4 cm lumikerros ja -3 °C. Jäljet erottuvat maastossa ja haju säilyy vakaana.',
    temperatureC: -3,
    humidity: 0.72,
    windSpeedMs: 2.6,
    windDirRad: Math.PI * 1.15,
    rainIntensity: 0,
    snowDepthCm: 4,
    sunriseMinutes: 8 * 60 + 15,
    sunsetMinutes: 16 * 60 + 10,
  },
  {
    id: 'sateinen_lokakuu',
    nameFi: 'Sateinen lokakuu',
    descriptionFi: 'Harmaa tihkusade +5 °C ja puuskittainen tuuli. Sade huuhtoo yöjälkiä nopeasti.',
    temperatureC: 5,
    humidity: 0.94,
    windSpeedMs: 5.4,
    windDirRad: Math.PI * 0.75,
    rainIntensity: 0.55,
    snowDepthCm: 0,
    sunriseMinutes: 7 * 60 + 50,
    sunsetMinutes: 16 * 60 + 45,
  },
  {
    id: 'kirea_pakkanen',
    nameFi: 'Kireä pakkasaamu',
    descriptionFi: 'Kuiva -11 °C pakkanen ja 14 cm lunta. Kuiva ilma vaikeuttaa koiran hajutyöskentelyä.',
    temperatureC: -11,
    humidity: 0.48,
    windSpeedMs: 1.4,
    windDirRad: Math.PI * 1.7,
    rainIntensity: 0,
    snowDepthCm: 14,
    sunriseMinutes: 8 * 60 + 45,
    sunsetMinutes: 15 * 60 + 35,
  },
  {
    id: 'tuulinen_marraskuu',
    nameFi: 'Tuulinen marraskuu',
    descriptionFi: 'Kylmä +1 °C ja navakka 7 m/s tuuli. Haju ajautuu sivutuuleen ja haukku kantaa huonommin vastatuuleen.',
    temperatureC: 1,
    humidity: 0.65,
    windSpeedMs: 7.0,
    windDirRad: Math.PI * 0.1,
    rainIntensity: 0.1,
    snowDepthCm: 0,
    sunriseMinutes: 8 * 60 + 25,
    sunsetMinutes: 15 * 60 + 50,
  },
];

export const TERRAIN_TABLE: Record<TerrainType, TerrainProperties> = {
  KUUSIKKO: {
    id: 'KUUSIKKO',
    nameFi: 'Kuusikko',
    hunterSpeedMult: 0.78,
    dogSpeedMult: 0.88,
    hareSpeedMult: 0.95,
    scentInitialMult: 1.18,
    scentDecayMult: 0.78,
    visibilityMult: 0.45,
    soundAttenuation: 1.2,
    coverValue: 0.86,
    foodValue: 0.4,
    beddingValue: 0.88,
    trackVisibility: 0.55,
  },
  MANNIKKO: {
    id: 'MANNIKKO',
    nameFi: 'Männikkö',
    hunterSpeedMult: 1.0,
    dogSpeedMult: 1.05,
    hareSpeedMult: 1.05,
    scentInitialMult: 0.92,
    scentDecayMult: 1.05,
    visibilityMult: 0.95,
    soundAttenuation: 0.95,
    coverValue: 0.42,
    foodValue: 0.45,
    beddingValue: 0.4,
    trackVisibility: 0.75,
  },
  SEKAMETSA: {
    id: 'SEKAMETSA',
    nameFi: 'Sekametsä',
    hunterSpeedMult: 0.88,
    dogSpeedMult: 0.96,
    hareSpeedMult: 1.0,
    scentInitialMult: 1.05,
    scentDecayMult: 0.92,
    visibilityMult: 0.68,
    soundAttenuation: 1.05,
    coverValue: 0.65,
    foodValue: 0.78,
    beddingValue: 0.64,
    trackVisibility: 0.68,
  },
  TAIMIKKO: {
    id: 'TAIMIKKO',
    nameFi: 'Tiheä taimikko',
    hunterSpeedMult: 0.52,
    dogSpeedMult: 0.72,
    hareSpeedMult: 0.92,
    scentInitialMult: 1.25,
    scentDecayMult: 0.75,
    visibilityMult: 0.28,
    soundAttenuation: 1.25,
    coverValue: 0.96,
    foodValue: 0.88,
    beddingValue: 0.94,
    trackVisibility: 0.48,
  },
  HAKKUU: {
    id: 'HAKKUU',
    nameFi: 'Hakkuuaukea',
    hunterSpeedMult: 0.72,
    dogSpeedMult: 0.9,
    hareSpeedMult: 1.0,
    scentInitialMult: 0.72,
    scentDecayMult: 1.55,
    visibilityMult: 1.35,
    soundAttenuation: 0.82,
    coverValue: 0.22,
    foodValue: 0.62,
    beddingValue: 0.25,
    trackVisibility: 0.8,
  },
  PELTO: {
    id: 'PELTO',
    nameFi: 'Pelto',
    hunterSpeedMult: 1.05,
    dogSpeedMult: 1.15,
    hareSpeedMult: 1.18,
    scentInitialMult: 0.75,
    scentDecayMult: 1.45,
    visibilityMult: 1.6,
    soundAttenuation: 0.76,
    coverValue: 0.08,
    foodValue: 0.95,
    beddingValue: 0.05,
    trackVisibility: 0.88,
  },
  SUO: {
    id: 'SUO',
    nameFi: 'Suo',
    hunterSpeedMult: 0.56,
    dogSpeedMult: 0.75,
    hareSpeedMult: 0.84,
    scentInitialMult: 1.08,
    scentDecayMult: 0.9,
    visibilityMult: 1.15,
    soundAttenuation: 0.88,
    coverValue: 0.35,
    foodValue: 0.35,
    beddingValue: 0.28,
    trackVisibility: 0.85,
  },
  SOISTUMA: {
    id: 'SOISTUMA',
    nameFi: 'Soistuma',
    hunterSpeedMult: 0.68,
    dogSpeedMult: 0.82,
    hareSpeedMult: 0.90,
    scentInitialMult: 1.16,
    scentDecayMult: 0.82,
    visibilityMult: 0.56,
    soundAttenuation: 1.12,
    coverValue: 0.70,
    foodValue: 0.60,
    beddingValue: 0.68,
    trackVisibility: 0.76,
  },
  KALLIO: {
    id: 'KALLIO',
    nameFi: 'Kallio',
    hunterSpeedMult: 0.95,
    dogSpeedMult: 1.05,
    hareSpeedMult: 1.08,
    scentInitialMult: 0.45,
    scentDecayMult: 1.95,
    visibilityMult: 1.25,
    soundAttenuation: 0.86,
    coverValue: 0.30,
    foodValue: 0.22,
    beddingValue: 0.32,
    trackVisibility: 0.45,
  },
  TIE: {
    id: 'TIE',
    nameFi: 'Maantie',
    hunterSpeedMult: 1.42,
    dogSpeedMult: 1.32,
    hareSpeedMult: 1.38,
    scentInitialMult: 0.08,
    scentDecayMult: 4.2,
    visibilityMult: 1.65,
    soundAttenuation: 0.82,
    coverValue: 0.02,
    foodValue: 0.02,
    beddingValue: 0.01,
    trackVisibility: 0.90,
  },
  METSATIE: {
    id: 'METSATIE',
    nameFi: 'Metsätie',
    hunterSpeedMult: 1.35,
    dogSpeedMult: 1.28,
    hareSpeedMult: 1.32,
    scentInitialMult: 0.11,
    scentDecayMult: 3.4,
    visibilityMult: 1.45,
    soundAttenuation: 0.85,
    coverValue: 0.04,
    foodValue: 0.05,
    beddingValue: 0.02,
    trackVisibility: 0.92,
  },
  PELTOTIE: {
    id: 'PELTOTIE',
    nameFi: 'Peltotie',
    hunterSpeedMult: 1.30,
    dogSpeedMult: 1.25,
    hareSpeedMult: 1.30,
    scentInitialMult: 0.16,
    scentDecayMult: 2.85,
    visibilityMult: 1.55,
    soundAttenuation: 0.80,
    coverValue: 0.04,
    foodValue: 0.08,
    beddingValue: 0.02,
    trackVisibility: 0.94,
  },
  POLKU: {
    id: 'POLKU',
    nameFi: 'Polku',
    hunterSpeedMult: 1.2,
    dogSpeedMult: 1.15,
    hareSpeedMult: 1.15,
    scentInitialMult: 0.55,
    scentDecayMult: 1.45,
    visibilityMult: 1.1,
    soundAttenuation: 0.92,
    coverValue: 0.15,
    foodValue: 0.12,
    beddingValue: 0.1,
    trackVisibility: 0.9,
  },
  OJA: {
    id: 'OJA',
    nameFi: 'Oja',
    hunterSpeedMult: 0.55,
    dogSpeedMult: 0.72,
    hareSpeedMult: 0.82,
    scentInitialMult: 0.14,
    scentDecayMult: 2.8,
    visibilityMult: 0.9,
    soundAttenuation: 1.0,
    coverValue: 0.3,
    foodValue: 0.2,
    beddingValue: 0.18,
    trackVisibility: 0.78,
  },
  VESI: {
    id: 'VESI',
    nameFi: 'Järvi / lampi',
    hunterSpeedMult: 0.25,
    dogSpeedMult: 0.42,
    hareSpeedMult: 0.30,
    scentInitialMult: 0.08,
    scentDecayMult: 4.5,
    visibilityMult: 1.80,
    soundAttenuation: 0.72,
    coverValue: 0.0,
    foodValue: 0.0,
    beddingValue: 0.0,
    trackVisibility: 0.25,
  },
  RAKENNUS: {
    id: 'RAKENNUS',
    nameFi: 'Rakennus',
    hunterSpeedMult: 0.20,
    dogSpeedMult: 0.25,
    hareSpeedMult: 0.25,
    scentInitialMult: 0.10,
    scentDecayMult: 3.5,
    visibilityMult: 0.35,
    soundAttenuation: 1.30,
    coverValue: 0.0,
    foodValue: 0.0,
    beddingValue: 0.0,
    trackVisibility: 0.30,
  },
  RAUTATIE: {
    id: 'RAUTATIE',
    nameFi: 'Rautatie',
    hunterSpeedMult: 1.10,
    dogSpeedMult: 1.15,
    hareSpeedMult: 1.22,
    scentInitialMult: 0.12,
    scentDecayMult: 3.6,
    visibilityMult: 1.55,
    soundAttenuation: 0.84,
    coverValue: 0.03,
    foodValue: 0.02,
    beddingValue: 0.01,
    trackVisibility: 0.72,
  },
};

/**
 * Laskee sään aiheuttaman globaalin hajun haihtumiskertoimen.
 * Pienempi arvo = haju säilyy paremmin.
 */
export function computeWeatherScentDecayMultiplier(weather: WeatherPreset): number {
  let mult = 1.0;

  // Kosteus auttaa hajua pysymään maastossa; hyvin kuiva ilma heikentää
  if (weather.humidity >= 0.75) {
    mult *= 0.82;
  } else if (weather.humidity < 0.55) {
    mult *= 1.38;
  }

  // Kova pakkanen kuivattaa ja jäätää hajumolekyylit nopeammin
  if (weather.temperatureC < -5) {
    mult *= 1.0 + Math.min(0.65, (-5 - weather.temperatureC) * 0.07);
  } else if (weather.temperatureC > 10) {
    mult *= 1.22;
  }

  // Tuuli hajottaa ja siirtää hajua
  mult *= 1.0 + Math.max(0, weather.windSpeedMs - 2) * 0.12;

  // Sade huuhtoo jälkiä voimakkaasti
  mult *= 1.0 + weather.rainIntensity * 1.4;

  // Pieni lumipeite sitoo jäljen tasaisesti, syvä pakkaslumi voi upottaa hieman
  if (weather.snowDepthCm > 0 && weather.temperatureC >= -5) {
    mult *= 0.88;
  }

  return Math.max(0.45, Math.min(3.5, mult));
}

export function formatClockTime(timeSec: number): string {
  const totalMinutes = Math.floor(timeSec / 60) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h} t ${m} min`;
  }
  if (m > 0) {
    return `${m} min ${sec} s`;
  }
  return `${sec} s`;
}

export function getWindDirectionNameFi(rad: number): string {
  // Tuulen puhaltama suunta -> meteorologinen "mistä tuulee"
  const fromDeg = (((rad + Math.PI) * 180) / Math.PI + 360) % 360;
  const dirs = ['Pohjoisesta', 'Koillisesta', 'Idästä', 'Kaakosta', 'Etelästä', 'Lounaasta', 'Lännestä', 'Luoteesta'];
  return dirs[Math.round(fromDeg / 45) % 8];
}
