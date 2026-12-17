import { WorldMap } from './terrain';
import {
  DogState,
  HareState,
  TrialExtraRatings,
  TrialHeatRecord,
  TrialLiveState,
  TrialPrizeClass,
  TrialResult,
  WeatherPreset,
} from './types';

export const TRIAL_SEARCH_BUDGET_SEC = 240 * 60; // 240 min kokonaishakuaika
export const TRIAL_HEAT_MAX_SEC = 120 * 60; // 120 min per ajoerä
export const TRIAL_SHORT_LOSS_SEC = 5 * 60; // Alle 5 min hukka lasketaan ajoaikaan
export const TRIAL_FOX_DQ_SEC = 30 * 60; // 30 min väärän riistan ajo -> sulku
export const TRIAL_HAKULOISYYS_STEP = 13;
export const TRIAL_HAKULOISYYS_DQ_SCORE = TRIAL_HAKULOISYYS_STEP * 10;
export const TRIAL_AJOLOISYYS_STEP = 18;
export const TRIAL_AJOLOISYYS_DQ_SCORE = TRIAL_AJOLOISYYS_STEP * 10;

export function computeTrialLoosenessPenalties(
  trial: Pick<TrialLiveState, 'hakuloisyysScoreSec' | 'ajoloisyysScoreSec'>
): { hakuloisyysPenalty: number; ajoloisyysPenalty: number } {
  return {
    hakuloisyysPenalty: Math.min(10, Math.floor(trial.hakuloisyysScoreSec / TRIAL_HAKULOISYYS_STEP)),
    ajoloisyysPenalty: Math.min(10, Math.floor(trial.ajoloisyysScoreSec / TRIAL_AJOLOISYYS_STEP)),
  };
}

function createEmptyHeat(heatNumber: 1 | 2): TrialHeatRecord {
  return {
    heatNumber,
    hareId: null,
    species: null,
    searchDurationSec: 0,
    jumpAtSec: null,
    startedAtSec: null,
    endedAtSec: null,
    totalHeatElapsedSec: 0,
    approvedDriveSec: 0,
    over5MinLossSec: 0,
    over5MinLossesCount: 0,
    shortLossesCount: 0,
    barksInHeat: 0,
    endReasonFi: '',
  };
}

export function createInitialTrialState(weather: WeatherPreset, initialBarksTotal = 0): TrialLiveState {
  return {
    phase: 'ODOTTAA_1_ERAA',
    snowCondition: weather.snowDepthCm >= 2 ? 'LUMIKELI' : 'PALJAS_MAA',
    totalSearchBudgetSec: TRIAL_SEARCH_BUDGET_SEC,
    searchUsedSec: 0,
    heats: [createEmptyHeat(1), createEmptyHeat(2)],
    activeHeatIndex: 0,
    currentGapSec: 0,
    currentGapIsLoss: false,
    inApprovedDrive: false,
    hakuloisyysScoreSec: 0,
    ajoloisyysScoreSec: 0,
    foxDriveSec: 0,
    supiDisturbanceSec: 0,
    supiPauseActive: false,
    disqualified: false,
    heat1HareId: null,
    heat1SitePos: null,
    heat1PromptedFull: false,
    heat2SameHareWarned: false,
    lastBarkCounted: initialBarksTotal,
    barksSinceLastStep: 0,
    driveVoiceQualitySamples: [],
    roadWorkSuccesses: 0,
    roadWorkLosses: 0,
  };
}

export interface TrialStepContext {
  dtSec: number;
  timeSec: number;
  dog: DogState;
  hares: HareState[];
  map: WorldMap;
  onLog: (category: 'KOIRA' | 'HUKKA' | 'HAVAINTO', msgFi: string, devOnly: boolean) => void;
  onTrialFinished: () => void;
}

export function stepTrial(trial: TrialLiveState, ctx: TrialStepContext): void {
  if (trial.phase === 'VALMIS' || trial.phase === 'SULJETTU') return;

  const { dtSec, timeSec, dog, hares, map, onLog, onTrialFinished } = ctx;
  const barksThisStep = Math.max(0, dog.barksTotal - trial.lastBarkCounted);
  trial.lastBarkCounted = dog.barksTotal;
  trial.barksSinceLastStep = barksThisStep;
  const barkMode = dog.lastBarkMode ?? dog.mode;

  const activeAnimal = dog.activeHareId ? hares.find((h) => h.profile.id === dog.activeHareId) : undefined;
  const activeSpecies = activeAnimal?.profile.species ?? 'METSAJANIS';
  const isDrivingMode = dog.mode === 'AJO' || dog.mode === 'YLOSOTTO';
  const isHareSpecies = activeSpecies === 'METSAJANIS' || activeSpecies === 'RUSAKKO';

  // 1. Väärän riistan seuranta (kettu & supikoira jäniskokeessa)
  if (isDrivingMode && activeAnimal && activeSpecies === 'KETTU') {
    const prevFox = trial.foxDriveSec;
    trial.foxDriveSec += dtSec;
    if (prevFox < 60 && trial.foxDriveSec >= 60) {
      onLog(
        'HAVAINTO',
        'Tuomari: Koira ajaa kettua jäniskokeessa! Kutsu koira pois ennen 30 minuutin sulkurajaa.',
        false
      );
    } else if (prevFox < 1200 && trial.foxDriveSec >= 1200) {
      onLog(
        'HAVAINTO',
        'Tuomari: Kettuajo lähestyy 20 minuuttia — kutsu koira heti pois tai koe suljetaan 30 minuutissa!',
        false
      );
    }
    if (trial.foxDriveSec >= TRIAL_FOX_DQ_SEC) {
      disqualifyTrial(
        trial,
        'Väärän riistan (ketun) ajo ylitti 30 minuuttia.',
        timeSec,
        onLog,
        onTrialFinished
      );
      return;
    }
  }

  // 1b. Supikoiran seisontahaukku pysäyttää kokeen ja hakuajan (keskeytys), kunnes supi on hoidettu
  if (dog.mode === 'SEISONTAHAUKKU') {
    if (!trial.supiPauseActive) {
      trial.supiPauseActive = true;
      if (trial.phase === 'ODOTTAA_1_ERAA') {
        trial.phase = 'HAKU_1';
        trial.activeHeatIndex = 0;
      } else if (trial.phase === 'ODOTTAA_2_ERAA') {
        trial.phase = 'HAKU_2';
        trial.activeHeatIndex = 1;
      }
      onLog(
        'HAVAINTO',
        'Tuomari: Koira jäi supikoiran seisontahaukkuun — hakuaika ja koe pysäytetty (keskeytys), kunnes supikoira on hoidettu.',
        false
      );
    }
    trial.supiDisturbanceSec += dtSec;
    return;
  }

  if (trial.supiPauseActive) {
    trial.supiPauseActive = false;
    onLog(
      'HAVAINTO',
      'Tuomari: Supikoira hoidettu — koe ja hakuaika jatkuvat.',
      false
    );
  }

  // 2. Koetilanteen vaihekone
  switch (trial.phase) {
    case 'ODOTTAA_1_ERAA': {
      if (dog.mode !== 'KYTKETTYNA') {
        trial.phase = 'HAKU_1';
        trial.activeHeatIndex = 0;
        onLog(
          'HAVAINTO',
          'Tuomari: 1. erän haku alkoi (kokonaishakuaika 240 min).',
          false
        );
      }
      break;
    }

    case 'HAKU_1':
    case 'HAKU_2': {
      const heatIdx: 0 | 1 = trial.phase === 'HAKU_1' ? 0 : 1;
      const heat = trial.heats[heatIdx];

      if (dog.mode !== 'KYTKETTYNA') {
        trial.searchUsedSec += dtSec;
        heat.searchDurationSec += dtSec;
      }

      // Hakulöysyyden arviointi: haukkuminen kylmällä yöjäljellä tai vapaassa haussa
      if (barksThisStep > 0) {
        const barkAge = dog.lastBarkAgeSec ?? 600;
        if (barkMode === 'VAPAA_HAKU' || barkMode === 'HAUN_JATKAMINEN') {
          trial.hakuloisyysScoreSec += barksThisStep * 5.0;
        } else if (barkMode === 'YOJALJEN_SELVITYS' && barkAge > 210) {
          const weight = barkAge > 750 ? 4.2 : barkAge > 420 ? 2.6 : 1.3;
          trial.hakuloisyysScoreSec += barksThisStep * weight;
        }
        if (trial.hakuloisyysScoreSec >= TRIAL_HAKULOISYYS_DQ_SCORE) {
          disqualifyTrial(
            trial,
            'Koira suljettiin vakavan hakulöysyyden vuoksi (10 tappiopistettä).',
            timeSec,
            onLog,
            onTrialFinished
          );
          return;
        }
      }

      if (trial.searchUsedSec >= trial.totalSearchBudgetSec) {
        trial.searchUsedSec = trial.totalSearchBudgetSec;
        trial.phase = 'VALMIS';
        heat.endReasonFi = 'Hakuaika (240 min) päättyi';
        onLog(
          'HAVAINTO',
          'Tuomari: 240 minuutin kokonaishakuaika kului umpeen. Koe päättyi.',
          false
        );
        onTrialFinished();
        return;
      }

      // Onko koira saanut jäniksen ylös?
      if (isDrivingMode && activeAnimal && isHareSpecies) {
        if (heatIdx === 1 && trial.heat1HareId && activeAnimal.profile.id === trial.heat1HareId) {
          if (!trial.heat2SameHareWarned) {
            trial.heat2SameHareWarned = true;
            onLog(
              'HAVAINTO',
              'Tuomari: Koira nosti 1. erässä jo ajetun saman jäniksen — kytke ja siirry uuteen maastonkohtaan toista erää varten.',
              false
            );
          }
          break;
        }

        heat.hareId = activeAnimal.profile.id;
        heat.species = activeSpecies;
        heat.jumpAtSec = timeSec;
        heat.startedAtSec = timeSec;
        trial.currentGapSec = 0;
        trial.currentGapIsLoss = false;
        trial.inApprovedDrive = true;
        if (heatIdx === 0) {
          trial.heat1HareId = activeAnimal.profile.id;
          trial.heat1SitePos = { ...activeAnimal.pos };
          trial.phase = 'AJO_1';
          onLog(
            'HAVAINTO',
            'Tuomari: 1. ajoerä alkoi! Erän enimmäisaika on 120 minuuttia.',
            false
          );
        } else {
          trial.phase = 'AJO_2';
          onLog(
            'HAVAINTO',
            'Tuomari: 2. ajoerä alkoi! Erän enimmäisaika on 120 minuuttia.',
            false
          );
        }
      }
      break;
    }

    case 'AJO_1':
    case 'AJO_2': {
      const heatIdx: 0 | 1 = trial.phase === 'AJO_1' ? 0 : 1;
      const heat = trial.heats[heatIdx];

      heat.totalHeatElapsedSec += dtSec;
      heat.barksInHeat += barksThisStep;

      const drivingTargetHare =
        isDrivingMode &&
        activeAnimal &&
        isHareSpecies &&
        (!heat.hareId || activeAnimal.profile.id === heat.hareId);

      if (drivingTargetHare) {
        trial.inApprovedDrive = true;

        // Sulje mahdollinen katkos
        if (trial.currentGapSec > 0) {
          if (trial.currentGapSec <= TRIAL_SHORT_LOSS_SEC) {
            heat.approvedDriveSec += trial.currentGapSec;
            heat.shortLossesCount++;
          } else {
            heat.over5MinLossSec += trial.currentGapSec;
            heat.over5MinLossesCount++;
          }
          trial.currentGapSec = 0;
          trial.currentGapIsLoss = false;
        }

        heat.approvedDriveSec += dtSec;

        // Tarkkaile tien/ojan/radan työskentelyä ajossa
        const terrain = map.getTerrainAt(dog.pos.x, dog.pos.y);
        if (
          terrain === 'TIE' ||
          terrain === 'METSATIE' ||
          terrain === 'PELTOTIE' ||
          terrain === 'RAUTATIE' ||
          terrain === 'OJA'
        ) {
          trial.roadWorkSuccesses += dtSec * 0.2;
        }

        // Kertovuus & haukun laatu
        if (barksThisStep > 0) {
          trial.driveVoiceQualitySamples.push(dog.lastBarkIntensity);
          if (trial.driveVoiceQualitySamples.length > 250) {
            trial.driveVoiceQualitySamples.shift();
          }
          // Jos koira haukkuu ajossa selvästi yli 6 min vanhalle jäljelle (> 360 s), kertyy ajolöysyyttä
          const barkAge = dog.lastBarkAgeSec ?? 0;
          if (barkMode === 'AJO' && barkAge > 360) {
            const weight = barkAge > 540 ? 2.6 : barkAge > 430 ? 1.6 : 0.8;
            trial.ajoloisyysScoreSec += barksThisStep * weight;
            if (trial.ajoloisyysScoreSec >= TRIAL_AJOLOISYYS_DQ_SCORE) {
              disqualifyTrial(
                trial,
                'Koira suljettiin vakavan ajolöysyyden vuoksi (10 tappiopistettä).',
                timeSec,
                onLog,
                onTrialFinished
              );
              return;
            }
          }
        }
      } else {
        trial.inApprovedDrive = false;

        // Ajolöysyys hukalla tai hukkatyöskentelyn aikana
        if (barksThisStep > 0 && (barkMode === 'HUKKA' || barkMode === 'HUKKATYOSKENTELY')) {
          trial.ajoloisyysScoreSec += barksThisStep * 3.5;
          if (trial.ajoloisyysScoreSec >= TRIAL_AJOLOISYYS_DQ_SCORE) {
            disqualifyTrial(
              trial,
              'Koira suljettiin vakavan ajolöysyyden vuoksi (10 tappiopistettä).',
              timeSec,
              onLog,
              onTrialFinished
            );
            return;
          }
        }

        const prevGap = trial.currentGapSec;
        trial.currentGapSec += dtSec;
        if (prevGap <= TRIAL_SHORT_LOSS_SEC && trial.currentGapSec > TRIAL_SHORT_LOSS_SEC) {
          trial.currentGapIsLoss = true;
          const terrain = map.getTerrainAt(dog.pos.x, dog.pos.y);
          if (
            terrain === 'TIE' ||
            terrain === 'METSATIE' ||
            terrain === 'PELTOTIE' ||
            terrain === 'RAUTATIE' ||
            terrain === 'OJA'
          ) {
            trial.roadWorkLosses++;
          }
        }

        // Jos koira luovutti täysin tai kytkettiin kesken erän
        if (
          dog.mode === 'KYTKETTYNA' ||
          dog.mode === 'HAUN_JATKAMINEN' ||
          (dog.mode === 'PALUU' && !dog.recallOrdered)
        ) {
          if (trial.currentGapSec > 0) {
            if (trial.currentGapSec <= TRIAL_SHORT_LOSS_SEC) {
              heat.approvedDriveSec += trial.currentGapSec;
              heat.shortLossesCount++;
            } else {
              heat.over5MinLossSec += trial.currentGapSec;
              heat.over5MinLossesCount++;
            }
            trial.currentGapSec = 0;
            trial.currentGapIsLoss = false;
          }
          heat.endedAtSec = timeSec;
          heat.approvedDriveSec = Math.min(TRIAL_HEAT_MAX_SEC, heat.approvedDriveSec);

          if (dog.mode === 'KYTKETTYNA') {
            heat.endReasonFi = 'Ohjaaja kytki koiran erältä';
            if (heatIdx === 0) {
              trial.phase = 'ODOTTAA_2_ERAA';
              onLog(
                'HAVAINTO',
                `Tuomari: 1. erä päätetty (${Math.round(heat.approvedDriveSec / 60)} min ajoa). Voit nyt siirtyä ja laskea 2. erään.`,
                false
              );
            } else {
              trial.phase = 'VALMIS';
              onLog('HAVAINTO', 'Tuomari: 2. erä päätetty. Koe on päättynyt.', false);
              onTrialFinished();
            }
          } else {
            heat.endReasonFi = 'Koira luopui hukalta ja siirtyi uuteen hakuun';
            if (heatIdx === 0) {
              trial.phase = 'HAKU_2';
              trial.activeHeatIndex = 1;
              onLog(
                'HAVAINTO',
                `Tuomari: 1. erä päättyi hukkaan (${Math.round(heat.approvedDriveSec / 60)} min hyväksyttyä ajoa). Koira siirtyi 2. erän hakuun.`,
                false
              );
            } else {
              trial.phase = 'VALMIS';
              onLog('HAVAINTO', 'Tuomari: 2. erä päättyi hukkaan. Koe on päättynyt.', false);
              onTrialFinished();
            }
          }
          return;
        }
      }

      // Tarkista 120 min maksimiaika
      if (heat.totalHeatElapsedSec >= TRIAL_HEAT_MAX_SEC || heat.approvedDriveSec >= TRIAL_HEAT_MAX_SEC) {
        if (trial.currentGapSec > 0) {
          if (trial.currentGapSec <= TRIAL_SHORT_LOSS_SEC) {
            heat.approvedDriveSec += trial.currentGapSec;
            if (!drivingTargetHare) heat.shortLossesCount++;
          } else {
            heat.over5MinLossSec += trial.currentGapSec;
            heat.over5MinLossesCount++;
          }
        }
        trial.currentGapSec = 0;
        trial.currentGapIsLoss = false;
        heat.approvedDriveSec = Math.min(TRIAL_HEAT_MAX_SEC, heat.approvedDriveSec);
        heat.endedAtSec = timeSec;
        heat.endReasonFi = '120 min eräaika täyttyi';

        if (heatIdx === 0) {
          trial.phase = 'KYTKEMINEN_1';
          onLog(
            'HAVAINTO',
            `Tuomari: 1. ajoerä täysi (${Math.round(heat.approvedDriveSec / 60)} / 120 min)! Kutsu koira kiinni siirtyäksesi 2. erään.`,
            false
          );
        } else {
          trial.phase = 'VALMIS';
          onLog(
            'HAVAINTO',
            `Tuomari: 2. ajoerä täysi (${Math.round(heat.approvedDriveSec / 60)} / 120 min)! Koe on päättynyt.`,
            false
          );
          onTrialFinished();
        }
      }
      break;
    }

    case 'KYTKEMINEN_1': {
      if (dog.mode === 'KYTKETTYNA') {
        trial.phase = 'ODOTTAA_2_ERAA';
        onLog(
          'HAVAINTO',
          'Tuomari: Koira kytketty 1. erän jälkeen. Siirry 2. erän maastoon ja laske koira irti.',
          false
        );
      }
      break;
    }

    case 'ODOTTAA_2_ERAA': {
      if (dog.mode !== 'KYTKETTYNA') {
        trial.phase = 'HAKU_2';
        trial.activeHeatIndex = 1;
        onLog(
          'HAVAINTO',
          `Tuomari: 2. erän haku alkoi (jäljellä olevaa hakuaikaa ${Math.round((trial.totalSearchBudgetSec - trial.searchUsedSec) / 60)} min).`,
          false
        );
      }
      break;
    }
  }
}

function disqualifyTrial(
  trial: TrialLiveState,
  reasonFi: string,
  timeSec: number,
  onLog: (category: 'KOIRA' | 'HUKKA' | 'HAVAINTO', msgFi: string, devOnly: boolean) => void,
  onTrialFinished: () => void
): void {
  const openIdx = trial.heats.findIndex((h) => h.startedAtSec !== null && h.endedAtSec === null);
  if (openIdx >= 0) {
    const h = trial.heats[openIdx];
    if (trial.currentGapSec > 0) {
      if (trial.currentGapSec <= TRIAL_SHORT_LOSS_SEC) {
        h.approvedDriveSec += trial.currentGapSec;
        h.shortLossesCount++;
      } else {
        h.over5MinLossSec += trial.currentGapSec;
        h.over5MinLossesCount++;
      }
      trial.currentGapSec = 0;
      trial.currentGapIsLoss = false;
    }
    h.approvedDriveSec = Math.min(TRIAL_HEAT_MAX_SEC, h.approvedDriveSec);
    h.endedAtSec = h.endedAtSec ?? timeSec;
    if (!h.endReasonFi) h.endReasonFi = 'Koe päätetty';
  }
  trial.disqualified = true;
  trial.disqualificationReasonFi = reasonFi;
  trial.phase = 'SULJETTU';
  onLog('HAVAINTO', `Tuomari (SULKU): ${reasonFi}`, false);
  onTrialFinished();
}

function clampScore(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function finalizeTrialResult(
  trial: TrialLiveState,
  dog: DogState,
  stats: {
    jumpsCount: number;
    lossesCount: number;
    solvedLossesCount: number;
    searchTimeSec: number;
    driveTimeSec: number;
    barkingDriveTimeSec: number;
    lossTimeSec: number;
  },
  timeSec: number
): TrialResult {
  // Sulje kesken oleva erä siististi yhteenvedon ajaksi
  const heats: [TrialHeatRecord, TrialHeatRecord] = [
    { ...trial.heats[0] },
    { ...trial.heats[1] },
  ];

  const openHeatIdx =
    trial.phase === 'AJO_1'
      ? 0
      : trial.phase === 'AJO_2'
      ? 1
      : heats.findIndex((h) => h.startedAtSec !== null && h.endedAtSec === null);

  if (openHeatIdx >= 0 && !trial.disqualified) {
    const h = heats[openHeatIdx];
    if (trial.currentGapSec > 0) {
      if (trial.currentGapSec <= TRIAL_SHORT_LOSS_SEC) {
        h.approvedDriveSec += trial.currentGapSec;
        h.shortLossesCount++;
      } else {
        h.over5MinLossSec += trial.currentGapSec;
        h.over5MinLossesCount++;
      }
    }
    h.approvedDriveSec = Math.min(TRIAL_HEAT_MAX_SEC, h.approvedDriveSec);
    h.endedAtSec = h.endedAtSec ?? timeSec;
    if (!h.endReasonFi) h.endReasonFi = 'Koe päätetty';
  }

  const heat1Min = Math.min(120, Math.round(heats[0].approvedDriveSec / 60));
  const heat2Min = Math.min(120, Math.round(heats[1].approvedDriveSec / 60));
  const totalApprovedDriveMin = Math.min(240, heat1Min + heat2Min);
  const driveTimePoints = Number(((70 * totalApprovedDriveMin) / 240).toFixed(2));

  // 1. Ominaisuus: Haku (1..10)
  const jumpsFound = (heats[0].startedAtSec !== null ? 1 : 0) + (heats[1].startedAtSec !== null ? 1 : 0);
  const avgSearchMin =
    jumpsFound > 0
      ? (heats[0].searchDurationSec + heats[1].searchDurationSec) / (60 * jumpsFound)
      : trial.searchUsedSec / 60;
  const searchSpeedScore =
    jumpsFound === 0
      ? Math.min(4, 1 + dog.traits.haunLaajuus * 2.5)
      : avgSearchMin <= 22
      ? 9.5
      : avgSearchMin <= 45
      ? 8.5
      : avgSearchMin <= 75
      ? 7.2
      : avgSearchMin <= 115
      ? 5.8
      : 4.5;
  const searchTraitBonus = (dog.traits.haunLaajuus + dog.traits.haunTehokkuus + dog.traits.yojaljenSelvitys) / 3;
  const hakuPoints =
    jumpsFound === 0 && trial.searchUsedSec < 120
      ? 2
      : clampScore(searchSpeedScore * 0.65 + (2 + searchTraitBonus * 8) * 0.35, 1, 10);

  // 2. Ominaisuus: Haukku (1..10)
  const kuuluvuus = dog.traits.haukunKuuluvuus;
  const sointu = dog.traits.haukunSointu ?? 0.72;
  const kertovuus = dog.traits.haukunKertovuus ?? 0.70;
  const avgDriveMinTotal = Math.max(1, totalApprovedDriveMin);
  const totalHeatBarks = heats[0].barksInHeat + heats[1].barksInHeat;
  const barksPerMin = totalApprovedDriveMin > 0 ? totalHeatBarks / avgDriveMinTotal : 0;
  const densityScore =
    totalApprovedDriveMin === 0
      ? 0.0
      : barksPerMin >= 26
      ? 1.0
      : barksPerMin >= 16
      ? 0.85
      : barksPerMin >= 8
      ? 0.68
      : 0.45;
  const haukkuRaw = 1.5 + (kuuluvuus * 0.38 + sointu * 0.24 + kertovuus * 0.20 + densityScore * 0.18) * 8.5;
  const haukkuPoints =
    totalApprovedDriveMin === 0
      ? dog.barksTotal === 0 && totalHeatBarks === 0
        ? 1
        : clampScore(1 + Math.min(2, (dog.barksTotal / 30) * 1.4 + kuuluvuus * 0.6), 1, 3)
      : clampScore(haukkuRaw, 1, 10);

  // 3. Ominaisuus: Ajotaito (1..10)
  const totalOver5 = heats[0].over5MinLossesCount + heats[1].over5MinLossesCount;
  const lossSolveRatio = stats.lossesCount > 0 ? stats.solvedLossesCount / stats.lossesCount : 0.8;
  const driveContinuity = totalApprovedDriveMin > 0 ? Math.min(1, totalApprovedDriveMin / 190) : 0;
  const roadSkill = dog.traits.tietyoskentely ?? 0.65;
  const ajotaitoPerf =
    driveContinuity * 0.48 +
    lossSolveRatio * 0.25 +
    Math.max(0, 1 - totalOver5 * 0.14) * 0.15 +
    ((dog.traits.ajovarmuus + dog.traits.hukkatyoskentely + roadSkill) / 3) * 0.12;
  const ajotaitoPoints =
    totalApprovedDriveMin === 0
      ? clampScore(1 + dog.traits.ajovarmuus * 3, 1, 5)
      : clampScore(2.0 + ajotaitoPerf * 8.0, 1, 10);

  const propertyPointsTotal = hakuPoints + haukkuPoints + ajotaitoPoints;

  // 4. Tappiopisteet (0..10)
  const { hakuloisyysPenalty, ajoloisyysPenalty } = computeTrialLoosenessPenalties(trial);
  const totalPenaltyPoints = hakuloisyysPenalty + ajoloisyysPenalty;

  const rawTotal = driveTimePoints + propertyPointsTotal - totalPenaltyPoints;
  const totalScore = trial.disqualified ? 0 : Number(Math.max(0, Math.min(100, rawTotal)).toFixed(2));

  // 5. Lisäarviot asteikolla 1..5
  const intoRaw =
    dog.traits.metsastysinto * 0.6 +
    (1 - dog.fatigue * 0.35) * 0.2 +
    Math.min(1, (trial.searchUsedSec + stats.driveTimeSec) / 3600) * 0.2;
  const extraRatings: TrialExtraRatings = {
    metsastysinto: clampScore(1 + intoRaw * 4, 1, 5),
    haukunKuuluvuus: clampScore(1 + kuuluvuus * 4, 1, 5),
    haukunSointu: clampScore(1 + sointu * 4, 1, 5),
    haukunKertovuus: clampScore(1 + kertovuus * 4, 1, 5),
    tietyoskentely: clampScore(1 + roadSkill * 4, 1, 5),
    hukkatyoskentely: clampScore(1 + (dog.traits.hukkatyoskentely * 0.65 + lossSolveRatio * 0.35) * 4, 1, 5),
    yleisvaikutus: clampScore(
      1 + ((dog.traits.tottelevaisuus * 0.4 + dog.traits.yhteydenpito * 0.2 + dog.traits.ajovarmuus * 0.4) * 4),
      1,
      5
    ),
  };

  // 6. Palkintosija
  let prizeClass: TrialPrizeClass = 'AJOK-0';
  if (trial.disqualified) {
    prizeClass = 'SULJETTU';
  } else if (totalScore >= 75 && extraRatings.metsastysinto >= 3) {
    prizeClass = 'AJOK-1';
  } else if (totalScore >= 60 && extraRatings.metsastysinto >= 2) {
    prizeClass = 'AJOK-2';
  } else if (totalScore >= 50 && extraRatings.metsastysinto >= 2) {
    prizeClass = 'AJOK-3';
  }

  // 7. Tuomarin lausunto (lyhyet tiiviit havainnot)
  const judgeNotesFi: string[] = [];
  if (trial.disqualified && trial.disqualificationReasonFi) {
    judgeNotesFi.push(`Koe suljettu: ${trial.disqualificationReasonFi}`);
  } else {
    if (jumpsFound === 2 && totalApprovedDriveMin >= 195) {
      judgeNotesFi.push('Kaksi täysipainoista ajoerää erinomaisella varmuudella.');
    } else if (jumpsFound === 2) {
      judgeNotesFi.push(`Kaksi ajettavaa löytyi; hyväksyttyä ajoaikaa kertyi yhteensä ${totalApprovedDriveMin} minuuttia.`);
    } else if (jumpsFound === 1) {
      judgeNotesFi.push(`Yksi ylösotto, hyväksyttyä ajoaikaa ${totalApprovedDriveMin} minuuttia.`);
    } else {
      judgeNotesFi.push('Kokeessa ei saavutettu hyväksyttyä jäniksen ajoerää.');
    }

    if (hakuloisyysPenalty > 0 || ajoloisyysPenalty > 0) {
      judgeNotesFi.push(
        `Äänenannossa huomauttamista: hakulöysyys -${hakuloisyysPenalty} p, ajolöysyys -${ajoloisyysPenalty} p.`
      );
    } else {
      judgeNotesFi.push('Äänenanto täysin rehellistä ilman löysyyshavaintoja.');
    }

    if (extraRatings.haukunKuuluvuus >= 4 && extraRatings.haukunSointu >= 4) {
      judgeNotesFi.push('Kuuluva ja soinnukas haukku kertoi ajon kulun selkeästi.');
    }
    if (trial.foxDriveSec >= 60 && !trial.disqualified) {
      judgeNotesFi.push('Koira osoitti kiinnostusta myös ketun jäljelle kokeen aikana.');
    }
  }

  return {
    snowCondition: trial.snowCondition,
    heats,
    totalSearchUsedSec: Math.round(trial.searchUsedSec),
    remainingSearchSec: Math.max(0, Math.round(trial.totalSearchBudgetSec - trial.searchUsedSec)),
    totalApprovedDriveMin,
    driveTimePoints,
    hakuPoints,
    haukkuPoints,
    ajotaitoPoints,
    propertyPointsTotal,
    hakuloisyysPenalty,
    ajoloisyysPenalty,
    totalPenaltyPoints,
    totalScore,
    prizeClass,
    extraRatings,
    disqualified: trial.disqualified,
    disqualificationReasonFi: trial.disqualificationReasonFi,
    judgeNotesFi,
  };
}
