import { SeededRandom } from './prng';
import { ScentGrid } from './scent';
import { WorldMap } from './terrain';
import { HareProfile, HareSpecies, HareState, TerrainType, Vec2, WeatherPreset } from './types';

const HARE_NAMES = [
  'Haapamäen jänis',
  'Korvensuon vanha uros',
  'Ristisalon naaras',
  'Kalliorinteen nuori jänis',
  'Sammalkorven jänis',
  'Alapellon kulkija',
  'Kuusiselän naaras',
  'Soidinsuon uros',
  'Takakankaan jänis',
  'Puronvarren poikajänis',
  'Kangaslaidan vaeltaja',
];
const RUSAKKO_NAMES = ['Alapellon rusakko', 'Rantapellon uros', 'Peltotien rusakko', 'Kyläaukean naaras', 'Ojanvarren kulkija', 'Kesantopellon rusakko'];
const FOX_NAMES = ['Kalliorinteen kettu', 'Alapellon punaturkki', 'Korvensuon kettu', 'Soidinmaan kettu'];
const RACCOON_DOG_NAMES = [
  'Ojanvarren supikoira',
  'Kuusikon tuhisija',
  'Ladonlaidan supi',
  'Rummun supikoira',
  'Purokorven supi',
  'Pajukon supikoira',
];

function buildInitialAnimalState(profile: HareProfile, startPos: Vec2, heading: number, targetPos: Vec2): HareState {
  return {
    profile,
    pos: { ...startPos },
    heading,
    speedMs: 0,
    behavior: 'YOLIKE',
    energy: 0.95,
    stress: 0,
    lastThreatPos: null,
    lastThreatTimeSec: -9999,
    targetPos: { ...targetPos },
    waypoints: [],
    backtrackRemainingSec: 0,
    backtrackDir: { x: 1, y: 0 },
    lastFlushTimeSec: -9999,
    lastBacktrackTimeSec: -9999,
    pauseRemainingSec: 0,
    trailRecordTimer: 0,
    truePath: [{ ...startPos }],
    nightPath: [{ ...startPos }],
    sightingsCount: 0,
    lastSightedSec: -9999,
    lastEncounterSec: -9999,
    isWounded: false,
    woundSeverity: 0,
    isCollapsed: false,
    isHarvested: false,
    dogVerifiedHarvest: false,
  };
}

export function createHares(
  map: WorldMap,
  rng: SeededRandom,
  count: number
): HareState[] {
  const hares: HareState[] = [];
  const areaRatio = Math.max(1, (map.widthM * map.heightM) / (3000 * 3000));
  const isLargeMap = areaRatio > 1.25;
  const effectiveCount = isLargeMap
    ? Math.min(14, Math.max(count + 2, Math.round(count * Math.min(2.8, areaRatio))))
    : count;

  const fieldPositions = map.sampleTerrainPositions('PELTO', 5);
  const europeanTargetCount =
    map.presetId === 'peltokyla'
      ? effectiveCount >= 2
        ? Math.max(1, Math.round(effectiveCount * 0.7))
        : 1
      : map.presetId === 'riihioja' || map.presetId === 'kangasmaki'
      ? isLargeMap && fieldPositions.length > 0
        ? Math.min(4, Math.max(2, Math.round(effectiveCount * 0.28)))
        : effectiveCount >= 3 && fieldPositions.length > 0
        ? 2
        : effectiveCount >= 2 && fieldPositions.length > 0
        ? 1
        : 0
      : map.presetId === 'poyrysjarvi'
      ? effectiveCount >= 2 && fieldPositions.length > 0
        ? 1
        : 0
      : effectiveCount >= 3 && fieldPositions.length > 0 && rng.next() < 0.35
      ? 1
      : 0;

  const minDim = Math.min(map.widthM, map.heightM);
  const chosenEuropeanCenters: Vec2[] = [];
  for (let i = 0; i < effectiveCount; i++) {
    const species: HareSpecies = i < europeanTargetCount && fieldPositions.length > 0 ? 'RUSAKKO' : 'METSAJANIS';
    const isEuropean = species === 'RUSAKKO';

    let homeCenter: Vec2;
    if (isEuropean && fieldPositions.length > 0) {
      let anchor =
        fieldPositions[
          Math.floor((i / Math.max(1, europeanTargetCount)) * fieldPositions.length + rng.range(0, 6)) %
            fieldPositions.length
        ];
      if (isLargeMap && chosenEuropeanCenters.length > 0) {
        for (let attempt = 0; attempt < 18; attempt++) {
          const cand = rng.pick(fieldPositions);
          if (chosenEuropeanCenters.every((c) => Math.hypot(c.x - cand.x, c.y - cand.y) >= 850)) {
            anchor = cand;
            break;
          }
        }
      }
      const offAngle = rng.angle();
      const offDist = rng.range(30, 180);
      homeCenter = map.clampToWorld(
        {
          x: anchor.x + Math.cos(offAngle) * offDist,
          y: anchor.y + Math.sin(offAngle) * offDist,
        },
        320
      );
      chosenEuropeanCenters.push(homeCenter);
    } else {
      // Sijoita metsäjänisten elinalueet eri puolille karttaa, vältä täyttä päällekkäisyyttä
      const forestCount = Math.max(1, effectiveCount - europeanTargetCount);
      const forestIdx = Math.max(0, i - europeanTargetCount);
      const angle = isLargeMap
        ? (forestIdx / forestCount) * Math.PI * 2 + rng.range(-0.28, 0.28)
        : (i / effectiveCount) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const distFromCenter = isLargeMap
        ? forestIdx % 3 === 0
          ? rng.range(minDim * 0.11, minDim * 0.22)
          : rng.range(minDim * 0.25, minDim * 0.41)
        : rng.range(minDim * 0.16, minDim * 0.34);
      homeCenter = map.clampToWorld(
        {
          x: map.widthM * 0.5 + Math.cos(angle) * distFromCenter,
          y: map.heightM * 0.5 + Math.sin(angle) * distFromCenter,
        },
        380
      );
      if (isLargeMap) {
        for (let attempt = 0; attempt < 10; attempt++) {
          const t = map.getTerrainAt(homeCenter.x, homeCenter.y);
          if (t !== 'VESI' && t !== 'RAKENNUS') break;
          const jitAngle = rng.angle();
          homeCenter = map.clampToWorld(
            {
              x: homeCenter.x + Math.cos(jitAngle) * rng.range(90, 220),
              y: homeCenter.y + Math.sin(jitAngle) * rng.range(90, 220),
            },
            380
          );
        }
      }
    }

    const feedingSpots = isEuropean
      ? findHabitatSpots(map, rng, homeCenter, 540, 4, (t) =>
          t === 'PELTO' || t === 'PELTOTIE' || t === 'OJA' || t === 'HAKKUU'
        )
      : findHabitatSpots(map, rng, homeCenter, 460, 4, (t) =>
          t === 'PELTO' || t === 'TAIMIKKO' || t === 'SEKAMETSA' || t === 'HAKKUU' || t === 'SOISTUMA'
        );

    const beddingSpots = isEuropean
      ? findHabitatSpots(map, rng, homeCenter, 440, 4, (t) =>
          t === 'OJA' || t === 'TAIMIKKO' || t === 'SEKAMETSA' || t === 'KUUSIKKO'
        )
      : findHabitatSpots(map, rng, homeCenter, 360, 4, (t) =>
          t === 'KUUSIKKO' || t === 'TAIMIKKO' || t === 'SEKAMETSA' || t === 'SOISTUMA'
        );

    let secondaryCenter: Vec2;
    if (isEuropean && fieldPositions.length > 1) {
      const otherField = rng.pick(fieldPositions);
      secondaryCenter = map.clampToWorld(otherField, 240);
    } else {
      const secAngle = rng.angle();
      secondaryCenter = map.clampToWorld(
        {
          x: homeCenter.x + Math.cos(secAngle) * rng.range(isEuropean ? 680 : 450, isEuropean ? 1050 : 750),
          y: homeCenter.y + Math.sin(secAngle) * rng.range(isEuropean ? 680 : 450, isEuropean ? 1050 : 750),
        },
        260
      );
    }

    const experience = rng.range(0.3, 0.92);
    const namePool = isEuropean ? RUSAKKO_NAMES : HARE_NAMES;
    const profile: HareProfile = {
      id: `hare-${i + 1}`,
      species,
      nameFi: namePool[i % namePool.length],
      ageYears: Number((1 + experience * 4.5).toFixed(1)),
      experience,
      boldness: isEuropean ? rng.range(0.22, 0.72) : rng.range(0.25, 0.8),
      roadAffinity: isEuropean ? rng.range(0.58, 0.94) : rng.range(0.2, 0.78),
      homeCenter,
      homeRadius: isEuropean ? rng.range(540, 760) : rng.range(360, 520),
      secondaryCenter,
      feedingSpots,
      beddingSpots,
    };

    hares.push(buildInitialAnimalState(profile, beddingSpots[0], rng.angle(), feedingSpots[0]));
  }

  // Kettu: harvinaisempi 3x3-kartalla; laajemmalla 5x5-kartalla 0–2 kettua eri alueille
  const foxCount = isLargeMap
    ? rng.next() < 0.35
      ? 2
      : rng.next() < 0.85
      ? 1
      : 0
    : rng.next() < 0.45
    ? 1
    : 0;
  const baseFoxAngle = rng.angle();
  for (let f = 0; f < foxCount; f++) {
    const foxAngle = f === 0 ? baseFoxAngle : baseFoxAngle + Math.PI + rng.range(-0.65, 0.65);
    const foxDist = rng.range(minDim * 0.17, minDim * 0.38);
    const foxHome = map.clampToWorld(
      {
        x: map.widthM * 0.5 + Math.cos(foxAngle) * foxDist,
        y: map.heightM * 0.5 + Math.sin(foxAngle) * foxDist,
      },
      380
    );
    const foxFeeding = findHabitatSpots(map, rng, foxHome, 720, 4, (t) =>
      t === 'PELTO' || t === 'HAKKUU' || t === 'OJA' || t === 'SEKAMETSA'
    );
    const foxBedding = findHabitatSpots(map, rng, foxHome, 520, 3, (t) =>
      t === 'KUUSIKKO' || t === 'MANNIKKO' || t === 'TAIMIKKO' || t === 'KALLIO'
    );
    const denSpots = [...map.denSites]
      .sort((a, b) => Math.hypot(a.pos.x - foxHome.x, a.pos.y - foxHome.y) - Math.hypot(b.pos.x - foxHome.x, b.pos.y - foxHome.y))
      .slice(0, 3)
      .map((d) => ({ ...d.pos }));
    if (denSpots.length === 0) {
      denSpots.push({ ...foxBedding[0] });
    }
    const foxExp = rng.range(0.55, 0.95);
    const foxProfile: HareProfile = {
      id: `fox-${f + 1}`,
      species: 'KETTU',
      nameFi: FOX_NAMES[(f + Math.floor(rng.next() * FOX_NAMES.length)) % FOX_NAMES.length],
      ageYears: Number((2 + foxExp * 4).toFixed(1)),
      experience: foxExp,
      boldness: rng.range(0.30, 0.65),
      roadAffinity: rng.range(0.32, 0.62),
      homeCenter: foxHome,
      homeRadius: rng.range(780, 1150),
      secondaryCenter: map.clampToWorld(
        {
          x: map.widthM - foxHome.x + rng.range(-250, 250),
          y: map.heightM - foxHome.y + rng.range(-250, 250),
        },
        300
      ),
      feedingSpots: foxFeeding,
      beddingSpots: foxBedding,
      denSpots,
    };
    hares.push(buildInitialAnimalState(foxProfile, foxBedding[0], rng.angle(), foxFeeding[0]));
  }

  // Supikoira: yleensä parina (2 yksilöä); 5x5-kartalla mahdollisuus kahteen eri pariin
  const supiPairsCount = isLargeMap
    ? rng.next() < 0.62
      ? 2
      : rng.next() < 0.92
      ? 1
      : 0
    : rng.next() < 0.72
    ? 1
    : 0;
  if (supiPairsCount > 0) {
    const ditchSpots = map.sampleTerrainPositions('OJA', 6);
    const spruceSpots = map.sampleTerrainPositions('KUUSIKKO', 6);
    const anchorPool = ditchSpots.length > 0 ? ditchSpots : spruceSpots;
    const usedPairAnchors: Vec2[] = [];
    let supiSeq = 0;

    for (let p = 0; p < supiPairsCount; p++) {
      let baseAnchor =
        anchorPool.length > 0
          ? rng.pick(anchorPool)
          : map.clampToWorld(
              {
                x: rng.range(450, Math.max(600, map.widthM - 450)),
                y: rng.range(450, Math.max(600, map.heightM - 450)),
              },
              350
            );
      if (usedPairAnchors.length > 0 && anchorPool.length > 1) {
        for (let attempt = 0; attempt < 20; attempt++) {
          const cand = rng.pick(anchorPool);
          if (usedPairAnchors.every((a) => Math.hypot(a.x - cand.x, a.y - cand.y) >= 1400)) {
            baseAnchor = cand;
            break;
          }
        }
      }
      usedPairAnchors.push(baseAnchor);

      for (let s = 0; s < 2; s++) {
        supiSeq++;
        const pairAngle = rng.angle();
        const pairDist = s === 0 ? rng.range(30, 110) : rng.range(110, 290);
        const supiHome = map.clampToWorld(
          {
            x: baseAnchor.x + Math.cos(pairAngle) * pairDist,
            y: baseAnchor.y + Math.sin(pairAngle) * pairDist,
          },
          260
        );
        const supiFeed = findHabitatSpots(map, rng, supiHome, 260, 3, (t) =>
          t === 'OJA' || t === 'PELTO' || t === 'KUUSIKKO' || t === 'SEKAMETSA'
        );
        const supiBed = findHabitatSpots(map, rng, supiHome, 220, 3, (t) =>
          t === 'KUUSIKKO' || t === 'TAIMIKKO' || t === 'OJA'
        );
        const supiProfile: HareProfile = {
          id: `supi-${supiSeq}`,
          species: 'SUPIKOIRA',
          nameFi: RACCOON_DOG_NAMES[(supiSeq - 1 + Math.floor(rng.next() * 2)) % RACCOON_DOG_NAMES.length],
          ageYears: Number(rng.range(1.5, 4.5).toFixed(1)),
          experience: rng.range(0.25, 0.60),
          boldness: rng.range(0.15, 0.40),
          roadAffinity: 0.08,
          homeCenter: supiHome,
          homeRadius: rng.range(240, 380),
          secondaryCenter: { ...supiHome },
          feedingSpots: supiFeed,
          beddingSpots: supiBed,
        };
        hares.push(buildInitialAnimalState(supiProfile, supiBed[0], rng.angle(), supiFeed[0]));
      }
    }
  }

  return hares;
}

function findHabitatSpots(
  map: WorldMap,
  rng: SeededRandom,
  center: Vec2,
  radius: number,
  needed: number,
  predicate: (t: TerrainType) => boolean
): Vec2[] {
  const spots: Vec2[] = [];
  for (let attempt = 0; attempt < 90 && spots.length < needed; attempt++) {
    const a = rng.angle();
    const r = rng.range(40, radius);
    const cand = map.clampToWorld({ x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r }, 90);
    if (predicate(map.getTerrainAt(cand.x, cand.y))) {
      spots.push(cand);
    }
  }
  let fallbackTries = 0;
  while (spots.length < needed && fallbackTries < 60) {
    fallbackTries++;
    const a = rng.angle();
    const r = rng.range(50, radius * 0.8);
    const cand = map.clampToWorld({ x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r }, 90);
    const ct = map.getTerrainAt(cand.x, cand.y);
    if ((ct !== 'VESI' && ct !== 'RAKENNUS') || fallbackTries > 45) {
      spots.push(cand);
    }
  }
  return spots;
}

export interface HareThreatInput {
  pos: Vec2;
  speedMs: number;
  isBarking: boolean;
  isDog: boolean;
}

export interface HareStepContext {
  dtSec: number;
  timeSec: number;
  isNightPhase: boolean;
  map: WorldMap;
  scent: ScentGrid;
  weather: WeatherPreset;
  rng: SeededRandom;
  threats: HareThreatInput[];
  backtrackFreqMult: number;
  onEvent?: (category: 'JANIS', msg: string, devOnly: boolean) => void;
}

export function stepHare(hare: HareState, ctx: HareStepContext): void {
  if (hare.isHarvested) {
    hare.speedMs = 0;
    return;
  }

  const { dtSec, timeSec, isNightPhase, map, scent, weather, rng, threats, backtrackFreqMult, onEvent } = ctx;
  if (map.isPosBlocked(hare.pos, weather.snowDepthCm)) {
    hare.pos = map.findNearestPassablePoint(hare.pos, weather.snowDepthCm, 45);
  }
  const curTerrain = map.getTerrainAt(hare.pos.x, hare.pos.y);
  const props = map.getPropertiesAt(hare.pos.x, hare.pos.y);
  const species = hare.profile.species ?? 'METSAJANIS';
  const isEuropean = species === 'RUSAKKO';
  const isFox = species === 'KETTU';
  const isRaccoonDog = species === 'SUPIKOIRA';
  let seekingDen = false;

  if (hare.behavior === 'LUOLASSA' || (hare.isWounded && hare.isCollapsed)) {
    hare.behavior = hare.behavior === 'LUOLASSA' ? 'LUOLASSA' : 'PIILOSSA';
    hare.speedMs = 0;
    return;
  }

  // 1. Havainnoi uhat rajallisten aistien perusteella (koira vs. passimies käyttäytyvät eri tavoin)
  let perceivedThreat: HareThreatInput | null = null;
  let closestPerceivedDist = Infinity;
  const isDriven = hare.behavior === 'PAKO_AJO' || hare.behavior === 'PALUUPERA';

  for (const t of threats) {
    const d = Math.hypot(t.pos.x - hare.pos.x, t.pos.y - hare.pos.y);
    const windToHare = Math.atan2(hare.pos.y - t.pos.y, hare.pos.x - t.pos.x);
    const windAlign = Math.cos(windToHare - weather.windDirRad);

    let effectiveDetectRange: number;
    if (t.isDog) {
      // Koira: haukku kuuluu kauas, hiljainen liike kohtuulliselta etäisyydeltä
      const soundReach = t.isBarking
        ? 360 * map.computeSoundPropagation(t.pos, hare.pos, weather.windDirRad, weather.windSpeedMs)
        : 22 + t.speedMs * 10;
      const sightReach = 28 * props.visibilityMult;
      const smellReach = windAlign > 0.35 ? 36 + weather.windSpeedMs * 4.5 : 10;
      effectiveDetectRange = Math.max(soundReach, sightReach, smellReach);
    } else {
      // Passimies: paikallaan pysyvä ja tuulen alapuolella oleva metsästäjä on lähes huomaamaton;
      // liike ja metsästäjästä jänikseen puhaltava tuuli sen sijaan paljastavat passin.
      const hunterProps = map.getPropertiesAt(t.pos.x, t.pos.y);
      const isHunterStill = t.speedMs < 0.15;
      const soundProp = map.computeSoundPropagation(t.pos, hare.pos, weather.windDirRad, weather.windSpeedMs);
      const soundReach = isHunterStill ? 6 : (14 + t.speedMs * 28) * soundProp;

      const combinedVis = Math.min(props.visibilityMult, (props.visibilityMult + hunterProps.visibilityMult) * 0.55);
      const openStandFactor = hunterProps.visibilityMult > 1.1 ? 1.25 : 1.0;
      const sightReach = isHunterStill
        ? (isDriven ? 13 : 20) * combinedVis * openStandFactor
        : (30 + Math.min(1.5, t.speedMs / 1.1) * 20) * combinedVis * openStandFactor;

      // Hajuhavainto toimii vain, kun tuuli käy metsästäjästä kohti jänistä (windAlign > 0.2)
      let smellReach = 4;
      if (windAlign > 0.2) {
        const coneStrength = (windAlign - 0.2) / 0.8; // 0..1 tuulikartion keskellä
        const stillFactor = isHunterStill ? 0.85 : 1.0;
        smellReach = (16 + weather.windSpeedMs * 6.5) * (0.35 + 0.65 * coneStrength) * stillFactor;
      }

      effectiveDetectRange = Math.max(soundReach, sightReach, smellReach);
    }

    if (d <= effectiveDetectRange && d < closestPerceivedDist) {
      closestPerceivedDist = d;
      perceivedThreat = t;
    }
  }

  // Stressin ja varautuneisuuden päivitys
  if (perceivedThreat) {
    hare.lastThreatPos = { ...perceivedThreat.pos };
    hare.lastThreatTimeSec = timeSec;
    const proximityUrgency = Math.max(0, 1 - closestPerceivedDist / 260);
    hare.stress = Math.min(1, hare.stress + dtSec * (0.04 + proximityUrgency * 0.25));
  } else {
    hare.stress = Math.max(0, hare.stress - dtSec * 0.018);
  }

  // 2. Käyttäytymistilan siirtymät
  const sunriseSec = weather.sunriseMinutes * 60;

  if (isNightPhase && timeSec < sunriseSec - 15 * 60) {
    hare.behavior = 'YOLIKE';
  } else if (hare.behavior === 'YOLIKE') {
    // Aamun valjetessa hakeutuu makuulle suojaan
    const nearBed = hare.profile.beddingSpots[0];
    if (Math.hypot(hare.pos.x - nearBed.x, hare.pos.y - nearBed.y) < 35 && timeSec >= sunriseSec - 25 * 60) {
      hare.behavior = 'MAKUULLA';
      hare.speedMs = 0;
    } else {
      hare.targetPos = nearBed;
    }
  }

  if (!isNightPhase) {
    if (hare.behavior === 'SEISONNASSA') {
      // Supikoira pysyy seisontahaukussa niin kauan kuin uhka on lähistöllä; muuten hiipii pois
      if (perceivedThreat && closestPerceivedDist < 80) {
        hare.speedMs = 0;
      } else if (timeSec - hare.lastThreatTimeSec > 120) {
        hare.behavior = 'MAKUULLA';
        hare.bayedByDog = false;
      }
      hare.speedMs = 0;
      return;
    }

    if (hare.behavior === 'MAKUULLA') {
      // Jänis tai peto voi päästää koiran/metsästäjän hyvinkin lähelle suojassa ennen liikkeellelähtöä
      const flushDist = isRaccoonDog
        ? 16
        : 26 + (1 - hare.profile.boldness) * 32 + (perceivedThreat?.isBarking ? 25 : 0);
      if (perceivedThreat && closestPerceivedDist < flushDist) {
        flushHare(hare, map, rng, perceivedThreat.pos, timeSec, weather.snowDepthCm);
        onEvent?.('JANIS', `${hare.profile.nameFi} karkottui makuulta (${Math.round(closestPerceivedDist)} m päästä).`, true);
      } else if (perceivedThreat && closestPerceivedDist < (isRaccoonDog ? 45 : 120)) {
        hare.behavior = 'VAROVAINEN';
      }
    } else if (hare.behavior === 'VAROVAINEN') {
      const flushDist = isRaccoonDog ? 20 : 34 + (1 - hare.profile.boldness) * 38;
      if (perceivedThreat && closestPerceivedDist < flushDist) {
        flushHare(hare, map, rng, perceivedThreat.pos, timeSec, weather.snowDepthCm);
        onEvent?.('JANIS', `${hare.profile.nameFi} lähti liikkeelle tiheiköstä.`, true);
      } else if (!perceivedThreat && timeSec - hare.lastThreatTimeSec > 90) {
        hare.behavior = 'MAKUULLA';
      }
    } else if (hare.behavior === 'PIILOSSA') {
      // Lähtee uudelleen jos uhka lähestyy, muuten rauhoittuu makuulle
      if (perceivedThreat && closestPerceivedDist < 85) {
        flushHare(hare, map, rng, perceivedThreat.pos, timeSec, weather.snowDepthCm);
        onEvent?.('JANIS', `${hare.profile.nameFi} lähti uudelleen liikkeelle piilosta.`, true);
      } else if (timeSec - hare.lastThreatTimeSec > 180 && hare.stress < 0.25) {
        hare.behavior = 'MAKUULLA';
      }
    } else if (hare.behavior === 'PALUUPERA') {
      // Keskeytä paluuperä välittömästi, jos koira tai uhka tulee vastaan edestä tai liian lähelle
      let threatAheadClose = false;
      if (perceivedThreat) {
        const toThreatX = perceivedThreat.pos.x - hare.pos.x;
        const toThreatY = perceivedThreat.pos.y - hare.pos.y;
        const tLen = Math.hypot(toThreatX, toThreatY) || 1;
        const align = (toThreatX / tLen) * hare.backtrackDir.x + (toThreatY / tLen) * hare.backtrackDir.y;
        if (closestPerceivedDist < 70 || (align > 0.35 && closestPerceivedDist < 105)) {
          threatAheadClose = true;
        }
      }

      hare.backtrackRemainingSec -= dtSec;
      if (threatAheadClose || hare.backtrackRemainingSec <= 0) {
        const threatRef = perceivedThreat?.pos ?? hare.lastThreatPos ?? hare.pos;
        const baseBackAngle = Math.atan2(hare.backtrackDir.y, hare.backtrackDir.x);
        const sidePlus = baseBackAngle + Math.PI / 2;
        const sideMinus = baseBackAngle - Math.PI / 2;
        const leapDist = threatAheadClose ? rng.range(16, 24) : rng.range(18, 32);

        // Valitse sivuloikan puoli poispäin uhasta
        const candPlus = map.clampToWorld({
          x: hare.pos.x + Math.cos(sidePlus) * leapDist,
          y: hare.pos.y + Math.sin(sidePlus) * leapDist,
        });
        const candMinus = map.clampToWorld({
          x: hare.pos.x + Math.cos(sideMinus) * leapDist,
          y: hare.pos.y + Math.sin(sideMinus) * leapDist,
        });
        const dPlus = Math.hypot(candPlus.x - threatRef.x, candPlus.y - threatRef.y);
        const dMinus = Math.hypot(candMinus.x - threatRef.x, candMinus.y - threatRef.y);
        const usePlus = Math.abs(dPlus - dMinus) < 3 ? rng.next() < 0.5 : dPlus >= dMinus;

        hare.pos = usePlus ? candPlus : candMinus;
        hare.heading = usePlus ? sidePlus : sideMinus;
        hare.behavior = 'PAKO_AJO';
        hare.lastBacktrackTimeSec = timeSec;
        pickEvasiveTarget(hare, map, rng, threatRef, true, weather.snowDepthCm);
        if (threatAheadClose) {
          hare.heading = Math.atan2(hare.targetPos.y - hare.pos.y, hare.targetPos.x - hare.pos.x);
          onEvent?.('JANIS', `${hare.profile.nameFi} väisti vastaan tulleen uhan sivuloikalla.`, true);
        } else {
          onEvent?.('JANIS', `${hare.profile.nameFi} teki paluuperän ja ${Math.round(leapDist)} m sivuloikan.`, true);
        }
      }
    } else if (hare.behavior === 'PAKO_AJO') {
      // Kettu: pitkän ajon tai haavoittumisen jälkeen pyrkii pesäluolaan, louhikkoon tai ladon alle
      if (isFox && hare.profile.denSpots && hare.profile.denSpots.length > 0) {
        const driveAge = timeSec - (hare.driveStartedSec ?? hare.lastFlushTimeSec);
        if (
          hare.isSeekingDen ||
          (driveAge >= 300 && (hare.stress > 0.45 || hare.energy < 0.65)) ||
          driveAge >= 450 ||
          (hare.isWounded && driveAge >= 75)
        ) {
          hare.isSeekingDen = true;
          let nearestDen = hare.profile.denSpots[0];
          let minDenDist = Math.hypot(nearestDen.x - hare.pos.x, nearestDen.y - hare.pos.y);
          for (const dPos of hare.profile.denSpots) {
            const dd = Math.hypot(dPos.x - hare.pos.x, dPos.y - hare.pos.y);
            if (dd < minDenDist) {
              minDenDist = dd;
              nearestDen = dPos;
            }
          }
          if (minDenDist <= 20) {
            hare.behavior = 'LUOLASSA';
            hare.speedMs = 0;
            hare.wentToDenAtSec = timeSec;
            onEvent?.('JANIS', `${hare.profile.nameFi} pujahti suojaan luolaan / louhikkoon.`, true);
            return;
          }
          hare.targetPos = { ...nearestDen };
          seekingDen = true;
        }
      }

      // Supikoira: ei jaksa paeta pitkään; kun koira tai uhka pääsee kohtuu lähelle tai kunto loppuu, jää paikalleen seisontaan
      if (isRaccoonDog && timeSec - hare.lastEncounterSec >= 180) {
        const elapsedFlight = timeSec - hare.lastFlushTimeSec;
        const closeStopDist =
          hare.energy < 0.42
            ? 52
            : props.coverValue >= 0.48
            ? 44
            : 36;
        const stopClose = perceivedThreat && closestPerceivedDist <= closeStopDist && (elapsedFlight >= 10 || hare.energy < 0.65);
        const stopExhausted =
          perceivedThreat?.isDog &&
          closestPerceivedDist <= 78 &&
          (hare.energy <= 0.25 || elapsedFlight >= 75);
        if (stopClose || stopExhausted) {
          hare.behavior = 'SEISONNASSA';
          hare.speedMs = 0;
          return;
        }
      }

      // Harkitse paluuperää vasta, kun jänis on juossut selvästi karkuun piilosta/edellisestä tempusta ja koira on takana etäällä
      const distToThreat = hare.lastThreatPos ? Math.hypot(hare.pos.x - hare.lastThreatPos.x, hare.pos.y - hare.lastThreatPos.y) : 300;
      const runAfterFlushSec = timeSec - hare.lastFlushTimeSec;
      const runAfterBacktrackSec = timeSec - hare.lastBacktrackTimeSec;
      const canBacktrack =
        !isFox &&
        !isRaccoonDog &&
        !hare.isWounded &&
        runAfterFlushSec >= 24 &&
        runAfterBacktrackSec >= 38 &&
        distToThreat >= 135 &&
        distToThreat < 360 &&
        hare.truePath.length > 7 &&
        props.coverValue > 0.28;

      const speciesBacktrackScale = isEuropean ? 0.68 : 1.0;
      const backtrackProbPerSec = 0.022 * (0.45 + hare.profile.experience) * backtrackFreqMult * speciesBacktrackScale;
      if (canBacktrack && rng.next() < backtrackProbPerSec * dtSec) {
        // Käänny takaisin tulosuuntaan ja varmista ettei paluu vie suoraan liian lähellä olevaa koiraa päin
        const prev = hare.truePath[Math.max(0, hare.truePath.length - 5)];
        const dx = prev.x - hare.pos.x;
        const dy = prev.y - hare.pos.y;
        const len = Math.hypot(dx, dy) || 1;
        const dirX = dx / len;
        const dirY = dy / len;

        let safeToBacktrack = true;
        if (hare.lastThreatPos && distToThreat < 175) {
          const tx = (hare.lastThreatPos.x - hare.pos.x) / distToThreat;
          const ty = (hare.lastThreatPos.y - hare.pos.y) / distToThreat;
          if (dirX * tx + dirY * ty > 0.55) {
            safeToBacktrack = false;
          }
        }

        if (safeToBacktrack) {
          hare.backtrackDir = { x: dirX, y: dirY };
          hare.backtrackRemainingSec = rng.range(5.5, 8.5);
          hare.behavior = 'PALUUPERA';
        }
      } else if (
        hare.isWounded &&
        !hare.isCollapsed &&
        hare.woundSeverity >= 0.65 &&
        ((props.coverValue >= 0.62 && timeSec - hare.lastEncounterSec >= 6 && rng.next() < 0.25 * dtSec) ||
          (timeSec - hare.lastEncounterSec >= 18 && rng.next() < 0.12 * dtSec))
      ) {
        // Haavakko lyyhistyy tiheikköön vakavan osuman jälkeen
        hare.isCollapsed = true;
        hare.behavior = 'PIILOSSA';
        hare.speedMs = 0;
        onEvent?.('JANIS', `${hare.profile.nameFi} (haavakko) lyyhistyi tiheikköön.`, true);
        return;
      } else if (
        !isFox &&
        !isRaccoonDog &&
        distToThreat > (hare.isWounded ? 130 : 210) &&
        props.coverValue >= (hare.isWounded ? 0.55 : 0.65) &&
        timeSec - hare.lastThreatTimeSec > (hare.isWounded ? 14 : 30) &&
        runAfterFlushSec >= (hare.isWounded ? 8 : 20) &&
        rng.next() < (hare.isWounded ? 0.12 : 0.05) * dtSec
      ) {
        // Pysähtyy kuuntelemaan ja piiloutumaan tiheikköön kun ajo on jäänyt jälkeen
        hare.behavior = 'PIILOSSA';
        hare.speedMs = 0;
        onEvent?.('JANIS', `${hare.profile.nameFi} pysähtyi kuuntelemaan tiheikköön.`, true);
      }
    }
  }

  // 3. Liikkumisnopeus ja suunta
  const isPackedSurface =
    curTerrain === 'TIE' ||
    curTerrain === 'METSATIE' ||
    curTerrain === 'PELTOTIE' ||
    curTerrain === 'POLKU' ||
    curTerrain === 'RAUTATIE';
  let snowSpeedMult = 1.0;
  if (weather.snowDepthCm > 0 && !isPackedSurface) {
    if (isEuropean) {
      snowSpeedMult = Math.max(0.56, 1.0 - weather.snowDepthCm * 0.025);
    } else if (isRaccoonDog) {
      snowSpeedMult = Math.max(0.42, 1.0 - weather.snowDepthCm * 0.038);
    } else if (isFox) {
      snowSpeedMult = Math.max(0.76, 1.0 - weather.snowDepthCm * 0.01);
    } else {
      snowSpeedMult = Math.max(0.88, 1.0 - weather.snowDepthCm * 0.005);
    }
  }
  const speciesFlatSpeedBonus =
    isEuropean && weather.snowDepthCm < 2 ? 1.06 : isFox ? 1.08 : 1.0;

  let desiredSpeed = 0;
  let moveDir = { x: Math.cos(hare.heading), y: Math.sin(hare.heading) };

  if (
    hare.behavior === 'MAKUULLA' ||
    hare.behavior === 'VAROVAINEN' ||
    hare.behavior === 'PIILOSSA' ||
    hare.behavior === 'SEISONNASSA'
  ) {
    desiredSpeed = 0;
    hare.energy = Math.min(1, hare.energy + dtSec * 0.008);
  } else if (hare.behavior === 'YOLIKE') {
    if (hare.pauseRemainingSec > 0) {
      hare.pauseRemainingSec -= dtSec;
      desiredSpeed = 0;
    } else {
      // Ruokaile ja liikuskele verkkaisesti
      const nightMin = isFox ? 1.5 : isRaccoonDog ? 0.75 : 1.1;
      const nightMax = isFox ? 3.1 : isRaccoonDog ? 1.45 : 2.4;
      desiredSpeed = rng.range(nightMin, nightMax) * props.hareSpeedMult * snowSpeedMult;
      const distTarget = Math.hypot(hare.targetPos.x - hare.pos.x, hare.targetPos.y - hare.pos.y);
      if (distTarget < 25) {
        if (rng.next() < (isFox ? 0.25 : 0.45)) {
          hare.pauseRemainingSec = rng.range(18, isRaccoonDog ? 90 : 65);
        }
        if (timeSec >= sunriseSec - 40 * 60) {
          hare.targetPos = rng.pick(hare.profile.beddingSpots);
        } else {
          const pool = rng.next() < 0.72 ? hare.profile.feedingSpots : hare.profile.beddingSpots;
          hare.targetPos = rng.pick(pool);
        }
      }
      moveDir = steerWithMeander(
        hare.pos,
        hare.targetPos,
        hare.heading,
        rng,
        isFox ? 0.16 : isEuropean ? 0.24 : 0.35
      );
    }
  } else if (hare.behavior === 'PALUUPERA') {
    desiredSpeed = 5.2 * props.hareSpeedMult * snowSpeedMult;
    moveDir = hare.backtrackDir;
  } else if (hare.behavior === 'PAKO_AJO') {
    const threatDist = perceivedThreat ? closestPerceivedDist : 280;
    const urgency = Math.max(0, Math.min(1.0, 1.15 - threatDist / 260));
    let baseRun: number;
    if (isRaccoonDog) {
      baseRun = 0.95 + Math.pow(urgency, 1.05) * 1.40; // Supikoira: lyhyt alkupyrähdys ~2.3 m/s, hyytyy nopeasti
    } else if (isFox) {
      baseRun = 3.1 + Math.pow(urgency, 1.35) * 6.4; // Kettu: nopea ja pitkäaskelinen pako
    } else {
      baseRun = 2.0 + Math.pow(urgency, 1.45) * 6.2; // Jänis: ~2.0 - 8.2 m/s
    }
    const energyScale = isRaccoonDog ? 0.42 + 0.58 * hare.energy : 0.78 + 0.22 * hare.energy;
    desiredSpeed = baseRun * props.hareSpeedMult * snowSpeedMult * speciesFlatSpeedBonus * energyScale;
    const speciesFatigue = isRaccoonDog
      ? 8.5
      : isEuropean && weather.snowDepthCm > 0 && !isPackedSurface
      ? 1.35
      : isFox
      ? 0.72
      : 1.0;
    hare.energy = Math.max(0.18, hare.energy - dtSec * 0.0018 * (isRaccoonDog ? 0.45 + urgency : urgency) * speciesFatigue);

    const targetingRoad = !isRaccoonDog && map.findNearestRoadPoint(hare.targetPos, 18, isEuropean || isFox) !== null;
    const arrivalDist = targetingRoad ? 14 : isFox ? 36 : 35;
    const distTarget = Math.hypot(hare.targetPos.x - hare.pos.x, hare.targetPos.y - hare.pos.y);
    const prevTerrain = hare.lastTerrain;
    hare.lastTerrain = curTerrain;
    const terrainChanged =
      isFox &&
      prevTerrain !== undefined &&
      prevTerrain !== curTerrain &&
      timeSec - (hare.lastTerrainTurnTimeSec ?? -9999) >= 9;

    if (!seekingDen && (terrainChanged || distTarget < arrivalDist || (perceivedThreat && closestPerceivedDist < 70))) {
      if (terrainChanged) {
        hare.lastTerrainTurnTimeSec = timeSec;
      }
      pickEvasiveTarget(
        hare,
        map,
        rng,
        hare.lastThreatPos ?? hare.pos,
        hare.isWounded,
        weather.snowDepthCm,
        terrainChanged
      );
    }
    if (map.isPosBlocked(hare.targetPos, weather.snowDepthCm)) {
      hare.targetPos = map.findNearestPassablePoint(hare.targetPos, weather.snowDepthCm, 45, hare.pos);
    }
    const steerTarget = map.getSteeredWaypoint(
      `hare-${hare.profile.id}`,
      hare.pos,
      hare.targetPos,
      weather.snowDepthCm,
      45
    );
    const baseWobble = seekingDen ? 0.02 : isPackedSurface ? 0.025 : isFox ? 0.04 : isEuropean ? 0.07 : 0.14;
    moveDir = steerWithMeander(hare.pos, steerTarget, hare.heading, rng, baseWobble);
  }

  if (hare.isWounded) {
    desiredSpeed *= Math.max(0.38, 1 - hare.woundSeverity * 0.55);
  }
  hare.speedMs = desiredSpeed;

  if (desiredSpeed > 0.05) {
    const prevPos = { ...hare.pos };
    const step = desiredSpeed * dtSec;
    const nx = hare.pos.x + moveDir.x * step;
    const ny = hare.pos.y + moveDir.y * step;
    let nextClamped = map.clampToWorld({ x: nx, y: ny }, 45);
    if (map.isPosBlocked(nextClamped, weather.snowDepthCm)) {
      const altA = map.clampToWorld({ x: nx, y: prevPos.y }, 45);
      const altB = map.clampToWorld({ x: prevPos.x, y: ny }, 45);
      if (Math.abs(moveDir.x) >= 0.3 && !map.isPosBlocked(altA, weather.snowDepthCm)) {
        nextClamped = altA;
      } else if (Math.abs(moveDir.y) >= 0.3 && !map.isPosBlocked(altB, weather.snowDepthCm)) {
        nextClamped = altB;
      } else {
        let resolved: Vec2 | null = null;
        for (const ang of [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, -(3 * Math.PI) / 4]) {
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const cand = map.clampToWorld(
            {
              x: prevPos.x + (moveDir.x * ca - moveDir.y * sa) * step * 0.85,
              y: prevPos.y + (moveDir.x * sa + moveDir.y * ca) * step * 0.85,
            },
            45
          );
          if (!map.isPosBlocked(cand, weather.snowDepthCm)) {
            resolved = cand;
            break;
          }
        }
        nextClamped = resolved ?? prevPos;
      }
    }
    hare.pos = nextClamped;
    const moved = Math.hypot(hare.pos.x - prevPos.x, hare.pos.y - prevPos.y);
    if (moved > 0.01) {
      hare.heading = Math.atan2(hare.pos.y - prevPos.y, hare.pos.x - prevPos.x);
    }
    hare.trailRecordTimer += moved;

    // Tallenna hajujälkisegmentti ~5 m välein
    if (hare.trailRecordTimer >= 5.0) {
      hare.trailRecordTimer = 0;
      const terrain = map.getTerrainAt(hare.pos.x, hare.pos.y);
      const isFlight = hare.behavior === 'PAKO_AJO' || hare.behavior === 'PALUUPERA';
      const speciesMult = isFox ? 1.15 : isRaccoonDog ? 1.75 : 1.0;
      scent.addNode(
        hare.profile.id,
        hare.pos.x,
        hare.pos.y,
        timeSec,
        terrain,
        isFlight,
        Math.cos(hare.heading),
        Math.sin(hare.heading),
        hare.behavior === 'PALUUPERA',
        (hare.isWounded ? 1.55 : 1.0) * speciesMult,
        species
      );

      // Tallenna polkuhistoriaa kehittäjätilaa ja jälkianalyysiä varten
      const pathArr = isNightPhase ? hare.nightPath : hare.truePath;
      const lastP = pathArr[pathArr.length - 1];
      if (!lastP || Math.hypot(hare.pos.x - lastP.x, hare.pos.y - lastP.y) >= 10) {
        pathArr.push({
          x: Math.round(hare.pos.x * 10) / 10,
          y: Math.round(hare.pos.y * 10) / 10,
        });
        if (isNightPhase && pathArr.length > 3000) pathArr.shift();
        if (!isNightPhase && pathArr.length > 25000) pathArr.shift();
      }
    }
  }
}

function steerWithMeander(pos: Vec2, target: Vec2, currentHeading: number, rng: SeededRandom, wobble: number): Vec2 {
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const targetAngle = Math.atan2(dy, dx);
  const delta = normalizeAngle(targetAngle - currentHeading);
  const newAngle = currentHeading + delta * 0.35 + rng.gaussian(0, wobble);
  return { x: Math.cos(newAngle), y: Math.sin(newAngle) };
}

function flushHare(
  hare: HareState,
  map: WorldMap,
  rng: SeededRandom,
  threatPos: Vec2,
  timeSec: number,
  snowDepthCm = 0
): void {
  if (!hare.driveStartedSec) {
    hare.driveStartedSec = timeSec;
  }
  hare.behavior = 'PAKO_AJO';
  hare.lastFlushTimeSec = timeSec;
  hare.stress = Math.max(hare.stress, 0.74);
  pickEvasiveTarget(hare, map, rng, threatPos, false, snowDepthCm);
  hare.heading = Math.atan2(hare.targetPos.y - hare.pos.y, hare.targetPos.x - hare.pos.x);
}

function pickEvasiveTarget(
  hare: HareState,
  map: WorldMap,
  rng: SeededRandom,
  threatPos: Vec2,
  preferCover = false,
  snowDepthCm = 0,
  terrainChanged = false
): void {
  // Lajiomainen pakosuunnan valinta
  const species = hare.profile.species ?? 'METSAJANIS';
  const isEuropean = species === 'RUSAKKO';
  const isFox = species === 'KETTU';
  const isRaccoonDog = species === 'SUPIKOIRA';
  const toThreatX = threatPos.x - hare.pos.x;
  const toThreatY = threatPos.y - hare.pos.y;
  const distToThreat = Math.hypot(toThreatX, toThreatY) || 1;
  const threatUx = toThreatX / distToThreat;
  const threatUy = toThreatY / distToThreat;
  const awayAngle = Math.atan2(-toThreatY, -toThreatX);
  const distFromHome = Math.hypot(hare.pos.x - hare.profile.homeCenter.x, hare.pos.y - hare.profile.homeCenter.y);

  const headsIntoCloseThreat = (pt: Vec2, maxDot = 0.35): boolean => {
    if (distToThreat > 200) return false;
    const dx = pt.x - hare.pos.x;
    const dy = pt.y - hare.pos.y;
    const d = Math.hypot(dx, dy) || 1;
    return (dx / d) * threatUx + (dy / d) * threatUy > maxDot;
  };

  // Jos kaukana kotoa, metsäjänis kääntyy herkästi takaisin kotilohkolleen; rusakko harvemmin ja kettu tuskin lainkaan
  const homeReturnMult = isFox ? 1.55 : isEuropean ? 1.3 : 1.15;
  const homeReturnProb = isFox ? 0.14 : isEuropean ? 0.34 : 0.75;
  if (!isRaccoonDog && distFromHome > hare.profile.homeRadius * homeReturnMult && rng.next() < homeReturnProb) {
    const homeAngle = Math.atan2(hare.profile.homeCenter.y - hare.pos.y, hare.profile.homeCenter.x - hare.pos.x);
    const arcPlus = homeAngle + 0.65;
    const arcMinus = homeAngle - 0.65;
    const d = rng.range(isFox ? 190 : isEuropean ? 180 : 140, isFox ? 300 : isEuropean ? 300 : 260);
    const ptPlus = map.clampToWorld({ x: hare.pos.x + Math.cos(arcPlus) * d, y: hare.pos.y + Math.sin(arcPlus) * d }, 65);
    const ptMinus = map.clampToWorld({ x: hare.pos.x + Math.cos(arcMinus) * d, y: hare.pos.y + Math.sin(arcMinus) * d }, 65);
    const dThreatPlus = Math.hypot(ptPlus.x - threatPos.x, ptPlus.y - threatPos.y);
    const dThreatMinus = Math.hypot(ptMinus.x - threatPos.x, ptMinus.y - threatPos.y);
    const chosenArc = dThreatPlus >= dThreatMinus ? ptPlus : ptMinus;
    if (!headsIntoCloseThreat(chosenArc, 0.25)) {
      hare.targetPos = chosenArc;
      return;
    }
  }

  // Kettu maastomuutoksen, ojan, pellon laidan tai tien kohdalla: suoraviivainen mutta maastonmuotoja seuraava reitti
  const curTerrain = map.getTerrainAt(hare.pos.x, hare.pos.y);
  if (isFox && !preferCover) {
    const nearDitch = curTerrain === 'OJA' || map.hasTerrainNearby(hare.pos, 'OJA', 20);
    if (nearDitch && rng.next() < (terrainChanged ? 0.62 : 0.42)) {
      const alongDitch = map.findDitchRunPoint(hare.pos, threatPos, 2, 4);
      if (alongDitch && !headsIntoCloseThreat(alongDitch, 0.35)) {
        hare.targetPos = alongDitch;
        return;
      }
    }

    const nearFieldEdge =
      (curTerrain === 'PELTO' &&
        (map.hasTerrainNearby(hare.pos, 'KUUSIKKO', 48) ||
          map.hasTerrainNearby(hare.pos, 'SEKAMETSA', 48) ||
          map.hasTerrainNearby(hare.pos, 'TAIMIKKO', 48))) ||
      (curTerrain !== 'PELTO' && map.hasTerrainNearby(hare.pos, 'PELTO', 32));
    if (nearFieldEdge && rng.next() < (terrainChanged ? 0.68 : 0.48)) {
      const alongEdge = map.findFieldEdgeRunPoint(hare.pos, threatPos, hare.heading, rng);
      if (alongEdge) {
        hare.targetPos = alongEdge;
        return;
      }
    }
  }

  // Tie- ja polkukäyttö: rusakolla lumikelillä erittäin voimakas taipumus juosta teitä; kettu seuraa teitä pätkiä
  const isOnRoad =
    !isRaccoonDog &&
    (curTerrain === 'TIE' ||
      curTerrain === 'METSATIE' ||
      curTerrain === 'PELTOTIE' ||
      ((isEuropean || isFox) && curTerrain === 'POLKU') ||
      map.hasTerrainNearby(hare.pos, 'TIE', 14) ||
      map.hasTerrainNearby(hare.pos, 'METSATIE', 14) ||
      map.hasTerrainNearby(hare.pos, 'PELTOTIE', 14) ||
      ((isEuropean || isFox) && map.hasTerrainNearby(hare.pos, 'POLKU', 14)));
  const stayOnRoadProb = isEuropean ? (snowDepthCm >= 2 ? 0.88 : 0.72) : isFox ? (terrainChanged ? 0.52 : 0.42) : 0.68;
  if (!preferCover && !isRaccoonDog && isOnRoad && rng.next() < stayOnRoadProb) {
    const alongRoad = map.findRoadRunPoint(
      hare.pos,
      threatPos,
      1,
      isFox ? 2 : isEuropean ? 3 : 2,
      isEuropean || isFox
    );
    if (alongRoad && !headsIntoCloseThreat(alongRoad, 0.4)) {
      hare.targetPos = alongRoad;
      return;
    }
  }
  const seekRoadProb = isRaccoonDog
    ? 0
    : isEuropean
    ? Math.min(0.84, hare.profile.roadAffinity * (snowDepthCm >= 2 ? 0.96 : 0.56))
    : isFox
    ? hare.profile.roadAffinity * 0.28
    : hare.profile.roadAffinity * 0.36;
  if (!preferCover && !isOnRoad && !terrainChanged && rng.next() < seekRoadProb) {
    const roadPt = map.findNearestRoadPoint(
      hare.pos,
      isEuropean ? 520 : isFox ? 240 : 380,
      isEuropean || isFox,
      (p) => !headsIntoCloseThreat(p, 0.3)
    );
    if (roadPt) {
      hare.targetPos = { ...roadPt };
      return;
    }
  }

  // Jos kettu vaihtoi juuri maastotyyppiä (eikä tarttunut ojaan/tiehen/pellonreunaan), käännä suuntaa maltillisesti
  if (isFox && terrainChanged) {
    const sign = rng.next() < 0.5 ? 1 : -1;
    const baseAngle = distToThreat < 160 ? awayAngle : hare.heading;
    const turnOffset = rng.range(0.32, 0.82) * sign;
    const newAngle = baseAngle + turnOffset;
    const stepDist = rng.range(135, 225);
    const turnedPt = map.clampToWorld(
      {
        x: hare.pos.x + Math.cos(newAngle) * stepDist,
        y: hare.pos.y + Math.sin(newAngle) * stepDist,
      },
      65
    );
    if (!headsIntoCloseThreat(turnedPt, 0.35)) {
      hare.targetPos = turnedPt;
      return;
    }
  }

  // Paineen alla alueen vaihto
  const shiftStressThreshold = isFox ? 0.55 : isEuropean ? 0.68 : 0.88;
  const shiftProb = isFox ? 0.34 : isEuropean ? 0.28 : 0.16;
  if (!isRaccoonDog && hare.stress > shiftStressThreshold && rng.next() < shiftProb && !headsIntoCloseThreat(hare.profile.secondaryCenter, 0.25)) {
    hare.targetPos = { ...hare.profile.secondaryCenter };
    return;
  }

  // Muutoin valitse paras piste pois uhasta (kettu juoksee melko suoraviivaisesti etappeina)
  let bestCandidate: Vec2 | null = null;
  let bestScore = -Infinity;

  const headX = Math.cos(hare.heading);
  const headY = Math.sin(hare.heading);

  for (let i = 0; i < 8; i++) {
    const spread = isFox ? 0.78 : isEuropean ? 1.05 : isRaccoonDog ? 1.15 : 1.35;
    const candidateAngle = awayAngle + rng.range(-spread, spread);
    const minDist = isRaccoonDog ? 55 : isFox ? 150 : isEuropean ? 155 : 110;
    const maxDist = isRaccoonDog ? 115 : isFox ? 265 : isEuropean ? 310 : 240;
    const dist = rng.range(minDist, maxDist);
    const cand = map.clampToWorld({
      x: hare.pos.x + Math.cos(candidateAngle) * dist,
      y: hare.pos.y + Math.sin(candidateAngle) * dist,
    }, 65);
    const candTerrain = map.getTerrainAt(cand.x, cand.y);
    if (candTerrain === 'RAKENNUS' || (snowDepthCm < 5 && candTerrain === 'VESI')) continue;
    const props = map.getPropertiesAt(cand.x, cand.y);
    const homeDist = Math.hypot(cand.x - hare.profile.homeCenter.x, cand.y - hare.profile.homeCenter.y);
    const homeBias = isFox
      ? 0
      : isEuropean
      ? homeDist < hare.profile.homeRadius
        ? 0.16
        : -0.05
      : homeDist < hare.profile.homeRadius
      ? 0.45
      : -0.25;

    // Vältä suuntaamista kohti lähellä olevaa uhkaa
    const cdx = cand.x - hare.pos.x;
    const cdy = cand.y - hare.pos.y;
    const cd = Math.hypot(cdx, cdy) || 1;
    const dirUx = cdx / cd;
    const dirUy = cdy / cd;
    const threatAlign = dirUx * threatUx + dirUy * threatUy;
    const threatPenalty = distToThreat < 220 && threatAlign > 0.15 ? threatAlign * 1.4 : 0;
    const momentumBonus = isFox ? (dirUx * headX + dirUy * headY) * 0.65 : 0;

    // Luontaiset maastourat ja lajiominaiset suojapaikat
    let corridorBonus = 0;
    if (isRaccoonDog) {
      if (candTerrain === 'KUUSIKKO' || candTerrain === 'TAIMIKKO' || candTerrain === 'OJA' || candTerrain === 'SOISTUMA') {
        corridorBonus += 0.65;
      }
    } else if (isFox) {
      if (
        candTerrain === 'HAKKUU' ||
        candTerrain === 'PELTO' ||
        candTerrain === 'PELTOTIE' ||
        candTerrain === 'METSATIE' ||
        candTerrain === 'KALLIO' ||
        candTerrain === 'RAUTATIE'
      ) {
        corridorBonus += 0.26;
      } else if (candTerrain === 'OJA' || map.hasTerrainNearby(cand, 'OJA', 35)) {
        corridorBonus += 0.22;
      }
    } else if (isEuropean) {
      if (candTerrain === 'METSATIE' || candTerrain === 'PELTOTIE' || candTerrain === 'POLKU') {
        corridorBonus += snowDepthCm >= 2 ? 0.95 : 0.42;
      } else if (candTerrain === 'TIE' || candTerrain === 'RAUTATIE') {
        corridorBonus += snowDepthCm >= 2 ? 0.45 : 0.18;
      } else if (candTerrain === 'PELTO') {
        corridorBonus += snowDepthCm >= 2 ? -0.18 : 0.35;
      } else if (candTerrain === 'OJA' || map.hasTerrainNearby(cand, 'OJA', 35)) {
        corridorBonus += 0.25;
      } else if (snowDepthCm >= 2 && (candTerrain === 'KUUSIKKO' || candTerrain === 'TAIMIKKO' || candTerrain === 'SUO' || candTerrain === 'SOISTUMA')) {
        // Rusakko välttää syvää umpihankea metsässä ja suolla lumikelillä
        corridorBonus -= 0.35;
      }
    } else {
      if (candTerrain === 'POLKU') {
        corridorBonus += 0.22 * hare.profile.experience;
      } else if (candTerrain === 'SOISTUMA') {
        corridorBonus += 0.18;
      } else if (candTerrain === 'TIE' || candTerrain === 'RAUTATIE') {
        corridorBonus -= 0.15;
      } else if (candTerrain === 'OJA' || map.hasTerrainNearby(cand, 'OJA', 35)) {
        corridorBonus += 0.16 * hare.profile.experience;
      } else if (
        (candTerrain === 'KUUSIKKO' || candTerrain === 'TAIMIKKO') &&
        (map.hasTerrainNearby(cand, 'HAKKUU', 45) || map.hasTerrainNearby(cand, 'POLKU', 45))
      ) {
        corridorBonus += 0.14;
      }
    }

    const coverWeight = isFox ? 0.35 : isEuropean && !preferCover ? 0.55 : preferCover ? 1.8 : 1.0;
    const score =
      props.coverValue * coverWeight + homeBias + corridorBonus + momentumBonus - threatPenalty + rng.range(0, 0.24);
    if (score > bestScore) {
      bestScore = score;
      bestCandidate = cand;
    }
  }

  hare.targetPos = bestCandidate ?? map.clampToWorld({
    x: hare.pos.x + Math.cos(awayAngle) * (isFox ? 300 : isEuropean ? 220 : 160),
    y: hare.pos.y + Math.sin(awayAngle) * (isFox ? 300 : isEuropean ? 220 : 160),
  }, 65);
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
