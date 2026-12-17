import { SeededRandom } from './prng';
import { EvaluatedScentNode, ScentGrid } from './scent';
import { WorldMap } from './terrain';
import {
  DogPerceivedScent,
  DogState,
  DogStateMode,
  DogTraits,
  HareState,
  TerrainType,
  Vec2,
  WeatherPreset,
} from './types';

export function normalizeDogTraits(traits: DogTraits): DogTraits {
  const exp = traits.experience ?? 0.5;
  const tight = Math.max(0.15, Math.min(0.95, 1 - (traits.haukkuherkkyys ?? 0.55) * 0.55 + exp * 0.25));
  const inferredBreedId =
    traits.breedId ??
    (traits.breed?.toLowerCase().includes('venäj') ? 'venajanajokoira' : 'suomenajokoira');
  return {
    ...traits,
    breedId: inferredBreedId,
    tietyoskentely: traits.tietyoskentely ?? Number(((traits.jaljenvainu * 0.5 + traits.hukkatyoskentely * 0.5)).toFixed(2)),
    haukunSointu: traits.haukunSointu ?? Number((0.62 + traits.haukunKuuluvuus * 0.24).toFixed(2)),
    haukunKertovuus: traits.haukunKertovuus ?? Number((0.45 + exp * 0.35 + traits.ajovarmuus * 0.15).toFixed(2)),
    rehellisyys: traits.rehellisyys ?? Number(tight.toFixed(2)),
    pakkasenKestavyys:
      traits.pakkasenKestavyys ?? (inferredBreedId === 'venajanajokoira' ? 0.88 : 0.56),
    petoverisyys: traits.petoverisyys ?? (inferredBreedId === 'venajanajokoira' ? 0.78 : 0.45),
  };
}

export const DEFAULT_FINNISH_HOUND: DogTraits = {
  id: 'reki',
  name: 'Reki',
  breed: 'Suomenajokoira',
  ageYears: 4.5,
  descriptionFi:
    'Tasapainoinen ja sitkeä perusajuri. Hakee rauhallisesti kuusikoista, herättelee maltilla yöjäljellä ja työskentelee hukalla varmasti.',
  experience: 0.72,
  haunLaajuus: 0.72,
  haunTehokkuus: 0.74,
  jaljenvainu: 0.78,
  ilmavainu: 0.48,
  yojaljenSelvitys: 0.74,
  ajonopeus: 0.68,
  ajovarmuus: 0.75,
  hukkatyoskentely: 0.76,
  tietyoskentely: 0.72,
  haukkuherkkyys: 0.68,
  haukunKuuluvuus: 0.78,
  haukunSointu: 0.74,
  haukunKertovuus: 0.72,
  rehellisyys: 0.80,
  metsastysinto: 0.82,
  sitkeys: 0.76,
  tottelevaisuus: 0.65,
  yhteydenpito: 0.58,
  kestavyys: 0.78,
  petoverisyys: 0.46,
};

export const DOG_PRESETS: DogTraits[] = [
  DEFAULT_FINNISH_HOUND,
  {
    id: 'tahti',
    name: 'Tähti',
    breed: 'Suomenajokoira',
    ageYears: 7.0,
    descriptionFi:
      'Erittäin jälkitarkka ja tiukka veteraaninarttu. Hakee ja selvittää yöjäljen rauhallisesti nenä maassa, hidastaa jäniksen etäisyyden kasvaessa ja pysyy varmasti uralla.',
    experience: 0.92,
    haunLaajuus: 0.64,
    haunTehokkuus: 0.84,
    jaljenvainu: 0.84,
    ilmavainu: 0.22,
    yojaljenSelvitys: 0.88,
    ajonopeus: 0.50,
    ajovarmuus: 0.92,
    hukkatyoskentely: 0.90,
    tietyoskentely: 0.88,
    haukkuherkkyys: 0.24,
    haukunKuuluvuus: 0.76,
    haukunSointu: 0.78,
    haukunKertovuus: 0.86,
    rehellisyys: 0.94,
    metsastysinto: 0.80,
    sitkeys: 0.86,
    tottelevaisuus: 0.84,
    yhteydenpito: 0.74,
    kestavyys: 0.72,
    petoverisyys: 0.12,
  },
  {
    id: 'vilkas',
    name: 'Vilkas',
    breed: 'Suomenajokoira',
    ageYears: 2.0,
    descriptionFi:
      'Ilmavainuinen ja vauhdikas nuori uros. Yöjäljen löytäessään tekee välillä vauhdikkaita remuamiskierroksia nostaakseen jäniksen, herättelee herkästi ja ajaa reippaasti.',
    experience: 0.36,
    haunLaajuus: 0.88,
    haunTehokkuus: 0.64,
    jaljenvainu: 0.72,
    ilmavainu: 0.86,
    yojaljenSelvitys: 0.58,
    ajonopeus: 0.88,
    ajovarmuus: 0.48,
    hukkatyoskentely: 0.52,
    tietyoskentely: 0.50,
    haukkuherkkyys: 0.88,
    haukunKuuluvuus: 0.86,
    haukunSointu: 0.82,
    haukunKertovuus: 0.56,
    rehellisyys: 0.52,
    metsastysinto: 0.90,
    sitkeys: 0.64,
    tottelevaisuus: 0.42,
    yhteydenpito: 0.36,
    kestavyys: 0.84,
    petoverisyys: 0.78,
  },
  {
    id: 'kajo',
    name: 'Kajo',
    breed: 'Suomenajokoira',
    ageYears: 5.5,
    descriptionFi:
      'Jälkitarkka ja huippuvainuinen yöjäljen selvittäjä. Seuraa kylmää ja haastavaa jälkeä maltillisen varmasti ennen jäniksen nostoa.',
    experience: 0.82,
    haunLaajuus: 0.76,
    haunTehokkuus: 0.80,
    jaljenvainu: 0.92,
    ilmavainu: 0.35,
    yojaljenSelvitys: 0.90,
    ajonopeus: 0.62,
    ajovarmuus: 0.84,
    hukkatyoskentely: 0.84,
    tietyoskentely: 0.80,
    haukkuherkkyys: 0.58,
    haukunKuuluvuus: 0.80,
    haukunSointu: 0.84,
    haukunKertovuus: 0.82,
    rehellisyys: 0.88,
    metsastysinto: 0.88,
    sitkeys: 0.92,
    tottelevaisuus: 0.68,
    yhteydenpito: 0.60,
    kestavyys: 0.90,
    petoverisyys: 0.34,
  },
  {
    id: 'tundra',
    breedId: 'venajanajokoira',
    name: 'Tundra',
    breed: 'Venäjänajokoira',
    ageYears: 4.5,
    descriptionFi:
      'Vauhdikas, ilmavainuinen, petoverinen ja erittäin pakkasenkestävä venäjänajokoira. Ajaa reipasta tahtia ja tottelee ohjaajaa hyvin, mutta pitkän ajon päätteeksi luovuttaa hukalla suomenajokoiraa herkemmin.',
    experience: 0.70,
    haunLaajuus: 0.74,
    haunTehokkuus: 0.72,
    jaljenvainu: 0.76,
    ilmavainu: 0.72,
    yojaljenSelvitys: 0.70,
    ajonopeus: 0.84,
    ajovarmuus: 0.70,
    hukkatyoskentely: 0.68,
    tietyoskentely: 0.68,
    haukkuherkkyys: 0.66,
    haukunKuuluvuus: 0.80,
    haukunSointu: 0.75,
    haukunKertovuus: 0.70,
    rehellisyys: 0.78,
    metsastysinto: 0.80,
    sitkeys: 0.52,
    tottelevaisuus: 0.82,
    yhteydenpito: 0.72,
    kestavyys: 0.76,
    pakkasenKestavyys: 0.92,
    petoverisyys: 0.74,
  },
  {
    id: 'burja',
    breedId: 'venajanajokoira',
    name: 'Burja',
    breed: 'Venäjänajokoira',
    ageYears: 6.0,
    descriptionFi:
      'Kokenut, ohjaajahakuinen ja äärimmäisen petoverinen pakkaskelien venäjänajokoira. Ottaa ajon vauhdilla, kestää kovat pakkaset väsymättä ja palaa kutsusta varmasti — mutta ketun tai supin haju pesee sillä jäniksen jäljen mennen tullen.',
    experience: 0.84,
    haunLaajuus: 0.76,
    haunTehokkuus: 0.78,
    jaljenvainu: 0.82,
    ilmavainu: 0.64,
    yojaljenSelvitys: 0.78,
    ajonopeus: 0.80,
    ajovarmuus: 0.77,
    hukkatyoskentely: 0.74,
    tietyoskentely: 0.74,
    haukkuherkkyys: 0.60,
    haukunKuuluvuus: 0.82,
    haukunSointu: 0.77,
    haukunKertovuus: 0.76,
    rehellisyys: 0.84,
    metsastysinto: 0.82,
    sitkeys: 0.56,
    tottelevaisuus: 0.86,
    yhteydenpito: 0.76,
    kestavyys: 0.78,
    pakkasenKestavyys: 0.94,
    petoverisyys: 0.90,
  },
];

export function createDog(startPos: Vec2, traits: DogTraits = DEFAULT_FINNISH_HOUND): DogState {
  return {
    traits: normalizeDogTraits(traits),
    mode: 'KYTKETTYNA',
    pos: { ...startPos },
    heading: 0,
    speedMs: 0,
    fatigue: 0,
    currentTarget: null,
    lastStrongScentPos: null,
    lastStrongScentTimeSec: -9999,
    activeHareId: null,
    visitedNodeIds: new Set<number>(),
    recentTrack: [],
    truePath: [{ ...startPos }],
    searchCenter: { ...startPos },
    searchAngle: 0,
    searchRadius: 90,
    lossStartTimeSec: 0,
    lossDurationSec: 0,
    lossSearchRing: 0,
    lossOriginPos: null,
    lossReason: '',
    recallOrdered: false,
    recallResistanceTimer: 0,
    remuBurstRemainingSec: 0,
    remuCooldownSec: 0,
    releasePoint: null,
    perceivedScents: [],
    barkTimerSec: 0,
    lastBarkTimeSec: -999,
    lastBarkIntensity: 0,
    barksTotal: 0,
    gpsLastPingSec: -999,
    gpsPos: { ...startPos },
    gpsSpeedMs: 0,
    gpsTrack: [{ x: startPos.x, y: startPos.y, timeSec: 0, barkRate: 0 }],
    gpsBarksInInterval: 0,
    bayedAnimalId: null,
    bayStartTimeSec: 0,
    nightTrailStartTimeSec: 0,
    nightTrailProgressPos: null,
    nightTrailProgressTimeSec: 0,
    nightTrailBreadcrumbs: [],
    nightTrailCastPhase: 'FOLLOW',
    nightTrailCastStartTimeSec: 0,
    nightTrailCastOrigin: null,
    nightTrailCastAttempts: 0,
    abandonedNightZones: [],
  };
}

export interface DogStepContext {
  dtSec: number;
  timeSec: number;
  map: WorldMap;
  scent: ScentGrid;
  hares: HareState[]; // Käytetään näköhavaintoon, supikoiran pysäytykseen ja luolavarmistukseen
  hunterPos: Vec2;
  weather: WeatherPreset;
  rng: SeededRandom;
  scentDecayMult: number;
  dogNoseMult: number;
  onBark?: (pos: Vec2, intensity: number, mode: DogStateMode) => void;
  onEvent?: (category: 'KOIRA' | 'HUKKA', msg: string, devOnly: boolean) => void;
  onStats?: (kind: 'JUMP' | 'LOSS_START' | 'LOSS_SOLVED', durationSec?: number) => void;
  onRaccoonDogGrabbed?: (animal: HareState, byArrival: boolean) => void;
}

export function stepDog(dog: DogState, ctx: DogStepContext): void {
  const {
    dtSec,
    timeSec,
    map,
    scent,
    hares,
    hunterPos,
    weather,
    rng,
    scentDecayMult,
    dogNoseMult,
    onBark,
    onEvent,
    onStats,
    onRaccoonDogGrabbed,
  } = ctx;

  // Pakkanen rasittaa vähemmän pakkasenkestävää koiraa (esim. venäjänajokoira)
  const frostSeverity = weather.temperatureC < -5 ? Math.min(1, (-5 - weather.temperatureC) / 14) : 0;
  const coldResistance =
    dog.traits.pakkasenKestavyys ?? (dog.traits.breedId === 'venajanajokoira' ? 0.88 : 0.56);
  const coldFatigueMult = 1.0 + frostSeverity * Math.max(0.02, 0.34 - coldResistance * 0.30);
  const coldWorkFactor = 1.0 - frostSeverity * Math.max(0, 0.14 - coldResistance * 0.13);

  // Väsymys kertyy työn rasittavuuden mukaan
  const fatigueCost =
    dog.mode === 'KYTKETTYNA'
      ? -0.00004
      : (dog.mode === 'AJO' || dog.mode === 'YLOSOTTO'
          ? 0.000055
          : 0.00003) * coldFatigueMult;
  const enduranceDiv = 0.7 + dog.traits.kestavyys * 0.65;
  dog.fatigue = Math.max(0, Math.min(0.95, dog.fatigue + (fatigueCost * dtSec) / enduranceDiv));
  const fatigueFactor = (1.0 - dog.fatigue * 0.35) * coldWorkFactor;

  if (dog.remuCooldownSec > 0) {
    dog.remuCooldownSec = Math.max(0, dog.remuCooldownSec - dtSec);
  }

  // 1. Kytkettynä seuraa metsästäjää
  if (dog.mode === 'KYTKETTYNA') {
    const dx = hunterPos.x - dog.pos.x;
    const dy = hunterPos.y - dog.pos.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      dog.heading = Math.atan2(dy, dx);
      dog.speedMs = Math.min(2.6, d * 1.1);
      const cand = {
        x: dog.pos.x + (dx / d) * dog.speedMs * dtSec,
        y: dog.pos.y + (dy / d) * dog.speedMs * dtSec,
      };
      dog.pos = map.isPosBlocked(cand, weather.snowDepthCm)
        ? map.findNearestPassablePoint(cand, weather.snowDepthCm, 12, hunterPos)
        : cand;
    } else {
      dog.speedMs = 0;
    }
    dog.perceivedScents = [];
    dog.currentTarget = null;
    return;
  }

  if (map.isPosBlocked(dog.pos, weather.snowDepthCm)) {
    dog.pos = map.findNearestPassablePoint(dog.pos, weather.snowDepthCm, 12);
  }

  // 2. Kutsuttu luokse (tottelevaisuus vs metsästysvietti)
  if (dog.recallOrdered && dog.mode !== 'PALUU') {
    dog.recallResistanceTimer -= dtSec;
    if (dog.recallResistanceTimer <= 0) {
      const obedienceFactor = dog.traits.tottelevaisuus * (1.0 - dog.fatigue * 0.25);
      // Ajossa oleva koira tottelee huonommin kuin vapaassa haussa oleva
      const resistance =
        dog.mode === 'AJO'
          ? 0.68
          : dog.mode === 'SEISONTAHAUKKU'
          ? 0.42
          : dog.mode === 'YOJALJEN_SELVITYS'
          ? 0.35
          : 0.12;
      if (rng.next() < Math.max(0.15, obedienceFactor - resistance + 0.35)) {
        if (dog.bayedAnimalId) {
          const bAnim = hares.find((h) => h.profile.id === dog.bayedAnimalId);
          if (bAnim) bAnim.bayedByDog = false;
        }
        dog.bayedAnimalId = null;
        transitionDogMode(dog, 'PALUU', timeSec, onEvent, 'Koira kuuli kutsun ja kääntyi palaamaan.');
      } else {
        dog.recallResistanceTimer = rng.range(18, 45);
        onEvent?.('KOIRA', `${dog.traits.name} jatkaa työskentelyä kutsusta huolimatta.`, true);
      }
    }
  }

  // 3. Hajuhavaintojen kerääminen (koira ei näe jäniksen todellista sijaintia!)
  const curTerrain = map.getTerrainAt(dog.pos.x, dog.pos.y);
  const props = map.getPropertiesAt(dog.pos.x, dog.pos.y);
  const openSurge = getOpenTerrainSpeedSurge(curTerrain);
  // Täydessä ajossa koiran nenä seuraa ~21 m uraa; yöjäljellä ~30 m ja hukalla haravoi ~35 m
  const noseBaseRadius =
    (dog.mode === 'AJO' ? 21 : dog.mode === 'YOJALJEN_SELVITYS' ? 30 : dog.mode === 'HUKKATYOSKENTELY' ? 35 : 28) *
    (0.8 + dog.traits.jaljenvainu * 0.4) *
    dogNoseMult *
    fatigueFactor;

  const baseThreshold = Math.max(0.02, (0.095 - dog.traits.jaljenvainu * 0.055) / dogNoseMult);
  // Tie- ja estetyöskentely helpottaa heikon jäljen poimimista tieltä, peltotieltä, ratapenkalla ja ojalta
  const roadSkill = dog.traits.tietyoskentely ?? (dog.traits.jaljenvainu + dog.traits.hukkatyoskentely) * 0.5;
  const isRoadOrDitch =
    curTerrain === 'TIE' ||
    curTerrain === 'METSATIE' ||
    curTerrain === 'PELTOTIE' ||
    curTerrain === 'OJA' ||
    curTerrain === 'RAUTATIE';
  const roadThresholdBonus = isRoadOrDitch ? 1.12 - roadSkill * 0.38 : 1.0;
  // Kovassa ajovauhdissa hyvin heikot hajut (kuten tie/oja) jäävät helpommin huomaamatta kuin hitaassa hukkatyössä
  const minDetectThreshold =
    (dog.mode === 'AJO'
      ? baseThreshold * 1.55
      : dog.mode === 'HUKKATYOSKENTELY'
      ? baseThreshold * 0.85
      : baseThreshold) * roadThresholdBonus;

  const rawScents = scent.queryScent(
    dog.pos.x,
    dog.pos.y,
    noseBaseRadius,
    timeSec,
    weather,
    scentDecayMult,
    minDetectThreshold
  );

  // Pisteytä havaitut jäljet koiran nenälle (tuoreus + voimakkuus + eteenpäin suuntautuvuus + petoverisyys)
  const peto = dog.traits.petoverisyys ?? 0.45;
  const animalById = new Map<string, HareState>();
  const completedHareIds = new Set<string>();
  for (const h of hares) {
    animalById.set(h.profile.id, h);
    if (h.isHarvested && h.dogVerifiedHarvest) {
      completedHareIds.add(h.profile.id);
    }
  }

  const forwardX = Math.cos(dog.heading);
  const forwardY = Math.sin(dog.heading);
  const perceived: DogPerceivedScent[] = [];

  for (const ev of rawScents) {
    if (completedHareIds.has(ev.node.hareId)) {
      continue;
    }

    const animal = animalById.get(ev.node.hareId);
    const sp = ev.node.species ?? animal?.profile.species ?? 'METSAJANIS';

    // Jos kettu on jo mennyt luolaan eikä ole juuri koiran ajossa, ohita vanha jälki
    if (animal && animal.behavior === 'LUOLASSA' && dog.activeHareId !== animal.profile.id) {
      continue;
    }

    // Petoverisyys määrää syttyykö koira supikoiralle tai ketulle
    if (sp === 'SUPIKOIRA') {
      if (peto < 0.16) continue;
      if (animal && timeSec - animal.lastEncounterSec < 180) continue;
      if (
        dog.mode === 'AJO' &&
        dog.activeHareId &&
        dog.activeHareId !== ev.node.hareId &&
        (peto < 0.62 || ev.ageSec > (peto >= 0.84 ? 220 : 120))
      ) {
        continue;
      }
    } else if (sp === 'KETTU') {
      if (peto < 0.30) continue;
      if (peto < 0.68) {
        if (ev.ageSec > 600) continue;
        if (dog.mode === 'AJO' && dog.activeHareId && dog.activeHareId !== ev.node.hareId) continue;
      }
    }

    const alreadyVisited = dog.visitedNodeIds.has(ev.node.id);
    const toNodeX = ev.driftedX - dog.pos.x;
    const toNodeY = ev.driftedY - dog.pos.y;
    const d = Math.hypot(toNodeX, toNodeY) || 1;
    const align = (toNodeX / d) * forwardX + (toNodeY / d) * forwardY;

    // Aktiivisessa ajossa koira ei vaihda ajosta vanhalle yön ruokailujäljelle (> 3 min vanha ei-pakojälki)
    if (dog.mode === 'AJO' && !ev.node.isFlight && ev.ageSec > 180) {
      continue;
    }

    // Hylätyllä yöjälkialueella koira ohittaa yli 5 min vanhat jäljet, jotta se ei palaa pyörimään samaan umpikujaan
    if (
      ev.ageSec >= 300 &&
      dog.abandonedNightZones &&
      dog.abandonedNightZones.length > 0 &&
      (dog.mode === 'VAPAA_HAKU' || dog.mode === 'HAUN_JATKAMINEN' || dog.mode === 'YOJALJEN_SELVITYS')
    ) {
      let inAbandoned = false;
      for (const z of dog.abandonedNightZones) {
        if (timeSec < z.untilSec && Math.hypot(ev.driftedX - z.x, ev.driftedY - z.y) <= z.radiusM) {
          inAbandoned = true;
          break;
        }
      }
      if (inAbandoned) continue;
    }

    // Laajennetussa haussa yöjäljeltä ohitetaan saman umpisolmun vanhat jäljet
    if (
      dog.mode === 'YOJALJEN_SELVITYS' &&
      dog.nightTrailCastPhase === 'WIDEN_CAST' &&
      ev.ageSec >= 300
    ) {
      const castOrigin = dog.nightTrailCastOrigin ?? dog.nightTrailProgressPos;
      if (castOrigin && Math.hypot(ev.driftedX - castOrigin.x, ev.driftedY - castOrigin.y) < 95) {
        continue;
      }
      if (dog.nightTrailBreadcrumbs) {
        let nearOldBreadcrumb = false;
        for (const bc of dog.nightTrailBreadcrumbs) {
          if (Math.hypot(ev.driftedX - bc.x, ev.driftedY - bc.y) < 65) {
            nearOldBreadcrumb = true;
            break;
          }
        }
        if (nearOldBreadcrumb) continue;
      }
    }

    // Yöjäljellä, ajossa, hukassa, hukkatyöskentelyssä ja haussa vältetään jo käytyjä kylmiä jälkiä
    if (
      alreadyVisited &&
      (dog.mode === 'YOJALJEN_SELVITYS' ||
        dog.mode === 'AJO' ||
        dog.mode === 'HUKKA' ||
        dog.mode === 'HUKKATYOSKENTELY' ||
        ((dog.mode === 'VAPAA_HAKU' || dog.mode === 'HAUN_JATKAMINEN') && ev.ageSec >= 120))
    ) {
      continue;
    }

    // Kovassa ajossa koira ei käänny suoraan 180° taaksepäin ilman yliheittoa ja hukan tarkistusta
    if (dog.mode === 'AJO' && d > 8 && align < -0.5 + (1 - dog.traits.ajovarmuus) * 0.25) {
      continue;
    }

    // Kuinka hyvin koira tunnistaa tuoreemman pään jäljessä (yöjäljen selvityskyky)
    const agePenalty =
      dog.mode === 'YOJALJEN_SELVITYS'
        ? ev.ageSec / (320 + dog.traits.yojaljenSelvitys * 480)
        : dog.mode === 'AJO'
        ? ev.ageSec / (340 + dog.traits.yojaljenSelvitys * 380)
        : ev.ageSec / (900 + dog.traits.yojaljenSelvitys * 1800);
    const dirBonus = dog.mode === 'AJO' || dog.mode === 'YOJALJEN_SELVITYS' ? Math.max(-0.2, align * 0.45) : 0;
    const flightBonus = ev.node.isFlight ? 0.85 : 0;
    const chasedHareBonus =
      dog.activeHareId && ev.node.hareId === dog.activeHareId ? 0.55 : 0;

    // Korkea petoverisyys: pedon haju voi viedä voiton jäniksestä jopa kesken jänisajon
    let predatorBonus = 0;
    if (sp === 'KETTU') {
      if (peto >= 0.84) {
        predatorBonus = 1.45 + peto * 1.25;
      } else if (
        dog.mode === 'AJO' &&
        dog.activeHareId &&
        dog.activeHareId !== ev.node.hareId &&
        peto >= 0.68 &&
        ev.ageSec < 160 &&
        ev.effectiveStrength > 0.30
      ) {
        predatorBonus = 0.85 + peto * 0.95;
      } else {
        predatorBonus = (peto - 0.35) * 0.7;
      }
    } else if (sp === 'SUPIKOIRA') {
      if (peto >= 0.84) {
        predatorBonus = 1.25 + peto * 1.1;
      } else if (dog.mode !== 'AJO') {
        predatorBonus = (peto - 0.15) * 0.65;
      } else if (peto >= 0.62 && dog.activeHareId && dog.activeHareId !== ev.node.hareId && ev.ageSec < 120) {
        predatorBonus = 0.75 + peto * 0.65;
      }
    }

    const score =
      ev.effectiveStrength * 1.4 +
      flightBonus +
      chasedHareBonus +
      predatorBonus -
      agePenalty * 0.45 +
      dirBonus -
      (alreadyVisited ? 0.95 : 0);

    perceived.push({
      nodeId: ev.node.id,
      hareId: ev.node.hareId,
      x: ev.driftedX,
      y: ev.driftedY,
      effectiveStrength: ev.effectiveStrength,
      ageSec: ev.ageSec,
      isFlight: ev.node.isFlight,
      score,
    });
  }

  perceived.sort((a, b) => b.score - a.score);
  dog.perceivedScents = perceived.slice(0, 12);

  // Lähinäköhavainto ja ilmavainu makuulla olevaan riistaan (petoverisyyden suodattamana)
  let visualFlushHare: HareState | null = null;
  let bestVisualDist = Infinity;
  let bestVisualIsPred = false;
  const dogSightRange = 22 * props.visibilityMult;
  const airScentBase = dog.remuBurstRemainingSec > 0 ? 32 + dog.traits.ilmavainu * 24 : 18 + dog.traits.ilmavainu * 14;
  for (const h of hares) {
    if (h.isHarvested || h.isCollapsed || h.behavior === 'LUOLASSA') continue;
    const hSp = h.profile.species ?? 'METSAJANIS';
    if (hSp === 'SUPIKOIRA' && (peto < 0.16 || timeSec - h.lastEncounterSec < 180)) continue;
    if (hSp === 'KETTU' && peto < 0.30) continue;
    const dx = h.pos.x - dog.pos.x;
    const dy = h.pos.y - dog.pos.y;
    const d = Math.hypot(dx, dy);
    let matched = false;
    if (d <= dogSightRange && (h.behavior === 'PAKO_AJO' || h.behavior === 'VAROVAINEN' || h.behavior === 'MAKUULLA' || h.behavior === 'SEISONNASSA')) {
      matched = true;
    } else if (d <= airScentBase * 1.35 && (h.behavior === 'MAKUULLA' || h.behavior === 'VAROVAINEN')) {
      // Ilmavainulla toimiva koira voi saada tuulen alta suoran hajun makuulla olevasta riistasta
      const windToDog = Math.atan2(dog.pos.y - h.pos.y, dog.pos.x - h.pos.x);
      const windAlign = Math.cos(windToDog - weather.windDirRad);
      const supiAirBonus = hSp === 'SUPIKOIRA' ? 1.3 : 1.0;
      const effectiveAirRange = airScentBase * (windAlign > 0.25 ? 1.15 : 0.65) * supiAirBonus;
      if (d <= effectiveAirRange) {
        matched = true;
      }
    }
    if (matched) {
      const isPred = hSp === 'KETTU' || hSp === 'SUPIKOIRA';
      const predPriorityOverride = peto >= 0.80 && isPred && !bestVisualIsPred;
      const predBlocksNonPred = peto >= 0.80 && bestVisualIsPred && !isPred;
      if (!predBlocksNonPred && (!visualFlushHare || predPriorityOverride || d < bestVisualDist)) {
        visualFlushHare = h;
        bestVisualDist = d;
        bestVisualIsPred = isPred;
      }
    }
  }

  // Merkitse lähin ylitetty solmu käydyksi (8.5 m säde)
  for (const ev of rawScents) {
    if (ev.distM <= 8.5) {
      dog.visitedNodeIds.add(ev.node.id);
    }
  }
  if (dog.visitedNodeIds.size > 4500) {
    // Pidä muistijoukko rajattuna
    const keep = Array.from(dog.visitedNodeIds).slice(-3000);
    dog.visitedNodeIds = new Set(keep);
  }

  // Supikoiran pysäyttäminen seisontahaukkuun (koira saavuttaa hitaan supin nopeasti)
  if (
    dog.mode !== 'SEISONTAHAUKKU' &&
    dog.mode !== 'PALUU' &&
    peto >= 0.16
  ) {
    for (const h of hares) {
      if (h.isHarvested || h.profile.species !== 'SUPIKOIRA' || timeSec - h.lastEncounterSec < 180) continue;
      const distSupi = Math.hypot(h.pos.x - dog.pos.x, h.pos.y - dog.pos.y);
      const bayTriggerDist = h.behavior === 'SEISONNASSA' ? 24 : 18;
      if (distSupi <= bayTriggerDist && (h.behavior === 'PAKO_AJO' || h.behavior === 'MAKUULLA' || h.behavior === 'VAROVAINEN' || h.behavior === 'SEISONNASSA')) {
        if (peto >= 0.88 && rng.next() < 0.08) {
          h.isHarvested = true;
          h.harvestedAtSec = timeSec;
          h.dogVerifiedHarvest = true;
          h.speedMs = 0;
          onRaccoonDogGrabbed?.(h, false);
          dog.activeHareId = null;
          dog.bayedAnimalId = null;
          transitionDogMode(dog, 'HAUN_JATKAMINEN', timeSec, onEvent, `${dog.traits.name} kävi supikoiraan kiinni ja jatkoi hakua.`);
        } else {
          h.behavior = 'SEISONNASSA';
          h.speedMs = 0;
          h.bayedByDog = true;
          h.lastThreatPos = { ...dog.pos };
          h.lastThreatTimeSec = timeSec;
          dog.bayedAnimalId = h.profile.id;
          dog.activeHareId = h.profile.id;
          dog.bayStartTimeSec = timeSec;
          dog.currentTarget = { ...h.pos };
          dog.barkTimerSec = 0;
          transitionDogMode(dog, 'SEISONTAHAUKKU', timeSec, onEvent);
          onEvent?.('KOIRA', `${dog.traits.name} jäi paikalleen tiheään seisontahaukkuun!`, false);
          onEvent?.('KOIRA', `${dog.traits.name} pysäytti supikoiran (${h.profile.nameFi}) seisontahaukkuun.`, true);
        }
        return;
      }
    }
  }

  // Jos koira ajaa kettua ja saavuttaa sen pesäluolan/louhikon suulle
  if (
    dog.activeHareId &&
    (dog.mode === 'AJO' ||
      dog.mode === 'YLOSOTTO' ||
      dog.mode === 'YOJALJEN_SELVITYS' ||
      dog.mode === 'HUKKA' ||
      dog.mode === 'HUKKATYOSKENTELY')
  ) {
    const chased = animalById.get(dog.activeHareId);
    if (chased && chased.profile.species === 'KETTU' && chased.behavior === 'LUOLASSA') {
      const distToDen = Math.hypot(chased.pos.x - dog.pos.x, chased.pos.y - dog.pos.y);
      if (distToDen <= 22) {
        const denAge = timeSec - (chased.wentToDenAtSec ?? timeSec);
        if (denAge < 22) {
          // Muutama luolahaukahdus luolan suulla ennen jättöä
          moveDogToward(dog, chased.pos, 1.5, dtSec, map, weather.snowDepthCm);
          dog.barkTimerSec -= dtSec;
          if (dog.barkTimerSec <= 0) {
            emitDogBark(dog, timeSec, 0.72, 0, onBark);
            dog.barkTimerSec = rng.range(1.2, 2.2);
          }
          return;
        }
        for (const ev of rawScents) {
          if (ev.node.hareId === chased.profile.id) {
            dog.visitedNodeIds.add(ev.node.id);
          }
        }
        dog.activeHareId = null;
        transitionDogMode(
          dog,
          dog.fatigue > 0.82 ? 'PALUU' : 'HAUN_JATKAMINEN',
          timeSec,
          onEvent,
          `${dog.traits.name} ajoi ketun luolaan / piiloon ja siirtyi uuteen hakuun.`
        );
        return;
      }
    }
  }

  const bestScent = perceived[0] ?? null;

  // 4. Tilakoneen logiikka
  switch (dog.mode) {
    case 'SEISONTAHAUKKU': {
      const bayed = dog.bayedAnimalId ? animalById.get(dog.bayedAnimalId) : null;
      if (!bayed || bayed.isHarvested || bayed.behavior === 'LUOLASSA') {
        dog.bayedAnimalId = null;
        dog.activeHareId = null;
        transitionDogMode(dog, 'HAUN_JATKAMINEN', timeSec, onEvent, `${dog.traits.name} vapautui seisontahaukusta ja jatkaa hakua.`);
        break;
      }

      bayed.behavior = 'SEISONNASSA';
      bayed.bayedByDog = true;
      bayed.speedMs = 0;
      bayed.lastThreatPos = { ...dog.pos };
      bayed.lastThreatTimeSec = timeSec;

      // Koiran liikehdintä 4–8 m etäisyydellä pysäytetyn supin ympärillä
      dog.searchAngle = (Number.isFinite(dog.searchAngle) ? dog.searchAngle : 0) + dtSec * 0.45;
      const orbitDist = 5.5;
      const targetPos = map.findNearestPassablePoint(
        {
          x: bayed.pos.x + Math.cos(dog.searchAngle) * orbitDist,
          y: bayed.pos.y + Math.sin(dog.searchAngle) * orbitDist,
        },
        weather.snowDepthCm,
        12,
        dog.pos
      );
      dog.currentTarget = targetPos;
      const distToOrbit = Math.hypot(targetPos.x - dog.pos.x, targetPos.y - dog.pos.y);
      moveDogToward(dog, targetPos, distToOrbit > 8 ? 3.4 : 1.35, dtSec, map, weather.snowDepthCm);
      dog.heading = Math.atan2(bayed.pos.y - dog.pos.y, bayed.pos.x - dog.pos.x);

      // Tiheä paikallaan pysyvä seisontahaukku
      dog.barkTimerSec -= dtSec;
      if (dog.barkTimerSec <= 0) {
        emitDogBark(dog, timeSec, 0.88, 0, onBark);
        dog.barkTimerSec = rng.range(0.75, 1.30);
      }

      // Kun ohjaaja saapuu lähelle, rohkeampi/petoverinen koira voi käydä supiin kiinni
      const hunterToBayed = Math.hypot(hunterPos.x - bayed.pos.x, hunterPos.y - bayed.pos.y);
      if (hunterToBayed <= 20 && peto >= 0.52 && rng.next() < (0.05 + (peto - 0.52) * 0.24) * dtSec) {
        bayed.isHarvested = true;
        bayed.harvestedAtSec = timeSec;
        bayed.dogVerifiedHarvest = true;
        bayed.speedMs = 0;
        onRaccoonDogGrabbed?.(bayed, true);
        dog.bayedAnimalId = null;
        dog.activeHareId = null;
        transitionDogMode(dog, 'HAUN_JATKAMINEN', timeSec, onEvent);
        onEvent?.('KOIRA', `${dog.traits.name} rohkaistui saapumisestasi ja lopetti supikoiran itse!`, false);
        break;
      }

      // Pitkän odotuksen jälkeen vähäpetoverinen tai väsynyt koira saattaa luovuttaa
      const bayElapsed = timeSec - (dog.bayStartTimeSec ?? timeSec);
      if (bayElapsed > 720 && (peto < 0.32 || dog.fatigue > 0.86)) {
        bayed.bayedByDog = false;
        dog.bayedAnimalId = null;
        dog.activeHareId = null;
        transitionDogMode(
          dog,
          dog.fatigue > 0.84 ? 'PALUU' : 'HAUN_JATKAMINEN',
          timeSec,
          onEvent,
          `${dog.traits.name} jätti pitkän seisontahaukun ja jatkoi hakua.`
        );
      }
      break;
    }

    case 'VAPAA_HAKU':
    case 'HAUN_JATKAMINEN': {
      // Tarkista näkö- tai hajuhavainto
      if (visualFlushHare) {
        dog.activeHareId = visualFlushHare.profile.id;
        dog.lastStrongScentPos = { ...visualFlushHare.pos };
        dog.lastStrongScentTimeSec = timeSec;
        transitionDogMode(dog, 'YLOSOTTO', timeSec, onEvent, `${dog.traits.name} sai näköhavainnon ja nosti riistan ylös!`);
        if (visualFlushHare.profile.species !== 'SUPIKOIRA') {
          onStats?.('JUMP');
        }
        break;
      }

      if (bestScent && bestScent.effectiveStrength > minDetectThreshold * 1.15) {
        dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentTimeSec = timeSec;
        if (bestScent.ageSec < 180) {
          dog.activeHareId = bestScent.hareId;
          transitionDogMode(dog, 'YLOSOTTO', timeSec, onEvent, `${dog.traits.name} osui aivan tuoreelle jäljelle.`);
          if (animalById.get(bestScent.hareId)?.profile.species !== 'SUPIKOIRA') {
            onStats?.('JUMP');
          }
        } else {
          dog.activeHareId = null;
          transitionDogMode(
            dog,
            'YOJALJEN_SELVITYS',
            timeSec,
            onEvent,
            `${dog.traits.name} löysi yöjäljen (ikä ~${Math.round(bestScent.ageSec / 60)} min).`
          );
        }
        break;
      }

      // Tarkoituksenmukainen haku: kiertää laajenevia kaarroksia, suosii suojaisia maastoja
      const searchMaxR = 160 + dog.traits.haunLaajuus * 480;
      const distToHunter = Math.hypot(dog.pos.x - hunterPos.x, dog.pos.y - hunterPos.y);

      // Yhteydenpito metsästäjään haun aikana
      if (
        !dog.currentTarget ||
        Math.hypot(dog.pos.x - dog.currentTarget.x, dog.pos.y - dog.currentTarget.y) < 28
      ) {
        if (distToHunter > searchMaxR * 0.85 && rng.next() < 0.35 + dog.traits.yhteydenpito * 0.45) {
          // Käy tarkistamassa ohjaajan suuntaa
          const toHunter = Math.atan2(hunterPos.y - dog.pos.y, hunterPos.x - dog.pos.x);
          const pullDist = Math.min(distToHunter * 0.6, 180);
          dog.currentTarget = map.findNearestPassablePoint(
            {
              x: dog.pos.x + Math.cos(toHunter + rng.range(-0.4, 0.4)) * pullDist,
              y: dog.pos.y + Math.sin(toHunter + rng.range(-0.4, 0.4)) * pullDist,
            },
            weather.snowDepthCm,
            12,
            dog.pos
          );
        } else {
          dog.currentTarget = pickPromisingSearchTarget(dog, hunterPos, searchMaxR, map, rng, weather.snowDepthCm);
        }
      }

      const searchBase = 1.55 + dog.traits.ilmavainu * 0.72 + dog.traits.haunTehokkuus * 0.35;
      const desiredSpeed = Math.min(5.2, searchBase * props.dogSpeedMult * openSurge * fatigueFactor);
      moveDogToward(dog, dog.currentTarget, desiredSpeed, dtSec, map, weather.snowDepthCm);
      break;
    }

    case 'YOJALJEN_SELVITYS': {
      if (!dog.nightTrailStartTimeSec) {
        dog.nightTrailStartTimeSec = timeSec;
        dog.nightTrailProgressPos = { ...dog.pos };
        dog.nightTrailProgressTimeSec = timeSec;
        dog.nightTrailBreadcrumbs = [{ ...dog.pos }];
        dog.nightTrailCastPhase = 'FOLLOW';
        dog.nightTrailCastAttempts = 0;
      }

      if (visualFlushHare) {
        dog.remuBurstRemainingSec = 0;
        dog.activeHareId = visualFlushHare.profile.id;
        dog.lastStrongScentPos = { ...visualFlushHare.pos };
        dog.lastStrongScentTimeSec = timeSec;
        transitionDogMode(dog, 'YLOSOTTO', timeSec, onEvent, `${dog.traits.name} nosti riistan makuulta!`);
        if (visualFlushHare.profile.species !== 'SUPIKOIRA') {
          onStats?.('JUMP');
        }
        break;
      }

      // Jos koira on jo aiemmin ajanut tätä jänistä ja pääsee takaisin sen <= 4.5 min vanhalle jäljelle, ajo ja haukku alkavat heti
      if (
        dog.activeHareId &&
        bestScent &&
        bestScent.hareId === dog.activeHareId &&
        bestScent.ageSec <= 270 &&
        timeSec - dog.nightTrailStartTimeSec >= 6
      ) {
        dog.remuBurstRemainingSec = 0;
        dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentTimeSec = timeSec;
        dog.currentTarget = { x: bestScent.x, y: bestScent.y };
        transitionDogMode(
          dog,
          'AJO',
          timeSec,
          onEvent,
          `${dog.traits.name} sai ajetun riistan jäljen alle 5 min iässä ja jatkoi ajohaukkua.`
        );
        dog.barkTimerSec = 0;
        break;
      }

      if (bestScent && bestScent.ageSec < 150 && bestScent.effectiveStrength > 0.42) {
        dog.remuBurstRemainingSec = 0;
        dog.activeHareId = bestScent.hareId;
        dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentTimeSec = timeSec;
        transitionDogMode(dog, 'YLOSOTTO', timeSec, onEvent, `${dog.traits.name} otti kuuman jäljen ja nosti riistan.`);
        if (animalById.get(bestScent.hareId)?.profile.species !== 'SUPIKOIRA') {
          onStats?.('JUMP');
        }
        break;
      }

      const stallLimitSec = (600 + dog.traits.sitkeys * 300 + dog.traits.yojaljenSelvitys * 150) * (1 - dog.fatigue * 0.25);
      const totalColdLimitSec = (960 + dog.traits.sitkeys * 300 + dog.traits.yojaljenSelvitys * 150) * (1 - dog.fatigue * 0.20);

      // Laajennettu haku yöjäljen jatkon löytämiseksi, kun jälki ei johda eteenpäin
      if (dog.nightTrailCastPhase === 'WIDEN_CAST') {
        const castOrigin = dog.nightTrailCastOrigin ?? dog.nightTrailProgressPos ?? dog.pos;
        const castElapsed = timeSec - (dog.nightTrailCastStartTimeSec ?? timeSec);
        const castMaxSec = 150 + dog.traits.haunTehokkuus * 60 + dog.traits.sitkeys * 60;

        if (bestScent) {
          const distFromOrigin = Math.hypot(bestScent.x - castOrigin.x, bestScent.y - castOrigin.y);
          const isNoticeablyFresher =
            bestScent.ageSec < 480 ||
            (dog.nightTrailLastAgeSec !== undefined && bestScent.ageSec < dog.nightTrailLastAgeSec * 0.72);
          if (distFromOrigin >= 95 || isNoticeablyFresher) {
            dog.nightTrailCastPhase = 'FOLLOW';
            dog.nightTrailProgressPos = { x: bestScent.x, y: bestScent.y };
            dog.nightTrailProgressTimeSec = timeSec;
            dog.nightTrailBreadcrumbs = [...(dog.nightTrailBreadcrumbs ?? []), { x: bestScent.x, y: bestScent.y }].slice(-14);
            // Jatkolla koiralle jää rajattu ~7 min aika nostaa jänis ennen uutta hakua
            dog.nightTrailStartTimeSec = Math.max(dog.nightTrailStartTimeSec, timeSec - Math.max(0, totalColdLimitSec - 420));
            dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
            dog.lastStrongScentTimeSec = timeSec;
            dog.currentTarget = { x: bestScent.x, y: bestScent.y };
            onEvent?.('KOIRA', `${dog.traits.name} löysi yöjäljelle jatkon ja jatkaa selvitystä.`, true);
            break;
          }
        }

        if (castElapsed >= castMaxSec) {
          abandonNightTrailToNewSearch(dog, timeSec, hunterPos, map, rng, rawScents, onEvent);
          break;
        }

        if (!dog.currentTarget || Math.hypot(dog.pos.x - dog.currentTarget.x, dog.pos.y - dog.currentTarget.y) < 22) {
          const ringRadii = [95, 145, 205, 260];
          const ringIdx = Math.min(ringRadii.length - 1, Math.floor((castElapsed / Math.max(1, castMaxSec)) * ringRadii.length));
          const rad = ringRadii[ringIdx];
          dog.searchAngle = (Number.isFinite(dog.searchAngle) ? dog.searchAngle : 0) + (Math.PI * 2) / 5 + rng.range(-0.25, 0.25);
          dog.currentTarget = map.findNearestPassablePoint(
            {
              x: castOrigin.x + Math.cos(dog.searchAngle) * rad,
              y: castOrigin.y + Math.sin(dog.searchAngle) * rad,
            },
            weather.snowDepthCm,
            12,
            dog.pos
          );
        }
        const widenSpeed = Math.min(
          5.2,
          (2.15 + dog.traits.ilmavainu * 0.55 + dog.traits.haunTehokkuus * 0.35) * props.dogSpeedMult * openSurge * fatigueFactor
        );
        moveDogToward(dog, dog.currentTarget, widenSpeed, dtSec, map, weather.snowDepthCm);
        break;
      }

      // Tarkista eteneekö yöjälki johonkin suuntaan vai pyöriikö koira paikallaan (~15-24 min)
      const progressPos = dog.nightTrailProgressPos ?? dog.pos;
      const distFromProgress = Math.hypot(dog.pos.x - progressPos.x, dog.pos.y - progressPos.y);
      if (distFromProgress >= 80) {
        const crumbs = dog.nightTrailBreadcrumbs ?? [];
        const revisited = crumbs.some((bc) => Math.hypot(dog.pos.x - bc.x, dog.pos.y - bc.y) < 68);
        if (!revisited) {
          dog.nightTrailProgressPos = { ...dog.pos };
          dog.nightTrailProgressTimeSec = timeSec;
          crumbs.push({ ...dog.pos });
          if (crumbs.length > 14) crumbs.shift();
          dog.nightTrailBreadcrumbs = crumbs;
        }
      }

      const stallTime = timeSec - (dog.nightTrailProgressTimeSec ?? timeSec);
      const totalTrailTime = timeSec - dog.nightTrailStartTimeSec;
      const isStillCold = !bestScent || bestScent.ageSec >= 420;

      if (stallTime >= stallLimitSec || (totalTrailTime >= totalColdLimitSec && isStillCold)) {
        if ((dog.nightTrailCastAttempts ?? 0) === 0) {
          enterNightTrailWidenCast(dog, timeSec, onEvent);
        } else {
          abandonNightTrailToNewSearch(dog, timeSec, hunterPos, map, rng, rawScents, onEvent);
        }
        break;
      }

      // Ilmavainuinen koira voi yöjäljen löytäessään tehdä vauhdikkaita remuamiskehiä makuun karkottamiseksi
      if (
        dog.remuBurstRemainingSec <= 0 &&
        dog.remuCooldownSec <= 0 &&
        dog.traits.ilmavainu >= 0.52 &&
        bestScent &&
        bestScent.ageSec < 5400 &&
        rng.next() < (dog.traits.ilmavainu - 0.42) * 0.16 * dtSec
      ) {
        dog.remuBurstRemainingSec = rng.range(18, 30);
        dog.remuCooldownSec = rng.range(38, 65);
        dog.searchAngle = rng.angle();
        dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
        onEvent?.('KOIRA', `${dog.traits.name} alkoi kiertää aluetta vauhdilla ilmavainulla ("remuaminen").`, true);
      }

      if (dog.remuBurstRemainingSec > 0) {
        dog.remuBurstRemainingSec -= dtSec;
        const center = dog.lastStrongScentPos ?? dog.pos;
        const remuRadius = 48 + dog.traits.ilmavainu * 48;
        dog.searchAngle += dtSec * (1.25 + dog.traits.ajonopeus * 0.45);
        dog.currentTarget = map.findNearestPassablePoint(
          {
            x: center.x + Math.cos(dog.searchAngle) * remuRadius,
            y: center.y + Math.sin(dog.searchAngle) * remuRadius,
          },
          weather.snowDepthCm,
          12,
          dog.pos
        );
        const remuSpeed = Math.min(
          5.3,
          (2.9 + dog.traits.ajonopeus * 0.9) * props.dogSpeedMult * openSurge * fatigueFactor
        );
        moveDogToward(dog, dog.currentTarget, remuSpeed, dtSec, map, weather.snowDepthCm);

        if (dog.remuBurstRemainingSec <= 0) {
          onEvent?.('KOIRA', `${dog.traits.name} palasi tarkempaan yöjäljen selvitykseen.`, true);
        }
        break;
      }

      if (bestScent) {
        // Suuntaa kohti tuoreinta käymätöntä jälkisegmenttiä
        dog.currentTarget = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentTimeSec = timeSec;
        dog.nightTrailLastAgeSec = bestScent.ageSec;

        // Jälkitarkka koira etenee yöjäljellä rauhallisemmin, mutta vahvahajuisella supin jäljellä vauhdikkaammin
        const isSupiNight = animalById.get(bestScent.hareId)?.profile.species === 'SUPIKOIRA';
        const trackBase = 1.25 + (1 - dog.traits.ajovarmuus) * 0.45 + dog.traits.ilmavainu * 0.42;
        const supiNightMult = isSupiNight ? 1.24 : 1.0;
        const workSpeed = Math.min(5.2, trackBase * supiNightMult * props.dogSpeedMult * openSurge * fatigueFactor);
        moveDogToward(dog, dog.currentTarget, workSpeed, dtSec, map, weather.snowDepthCm);

        // Herättelyhaukku yöjäljellä riippuu haukkuherkkyydestä, rehellisyydestä ja jäljen tuoreudesta
        const honesty = dog.traits.rehellisyys ?? 0.78;
        const nightCadence = computeBarkCadenceSec(
          dog.traits.haukkuherkkyys,
          bestScent.ageSec,
          bestScent.effectiveStrength,
          honesty,
          dog.traits.haukunKertovuus ?? 0.7
        );
        if (nightCadence !== null) {
          dog.barkTimerSec = Math.min(dog.barkTimerSec, nightCadence * 1.35) - dtSec;
          if (dog.barkTimerSec <= 0) {
            const intensity = Math.max(0.4, Math.min(0.82, 0.44 + bestScent.effectiveStrength * 0.38));
            emitDogBark(dog, timeSec, intensity, bestScent.ageSec, onBark);
            dog.barkTimerSec = rng.range(nightCadence * 0.8, nightCadence * 1.35);
          }
        }
      } else {
        // Kadotti yöjäljen hetkeksi: laajenna ensin hakua jatkon löytämiseksi, ennen kuin siirrytään uuteen hakuun
        const sinceLast = timeSec - dog.lastStrongScentTimeSec;
        if (sinceLast > 28 + dog.traits.sitkeys * 32) {
          if ((dog.nightTrailCastAttempts ?? 0) === 0) {
            enterNightTrailWidenCast(dog, timeSec, onEvent);
          } else {
            abandonNightTrailToNewSearch(dog, timeSec, hunterPos, map, rng, rawScents, onEvent);
          }
        } else {
          dog.searchAngle += dtSec * 1.5;
          const center = dog.lastStrongScentPos ?? dog.pos;
          const r = 24 + sinceLast * 1.1;
          dog.currentTarget = map.findNearestPassablePoint(
            {
              x: center.x + Math.cos(dog.searchAngle) * r,
              y: center.y + Math.sin(dog.searchAngle) * r,
            },
            weather.snowDepthCm,
            12,
            dog.pos
          );
          const castSpeed = Math.min(4.5, 1.85 * props.dogSpeedMult * openSurge * fatigueFactor);
          moveDogToward(dog, dog.currentTarget, castSpeed, dtSec, map, weather.snowDepthCm);
        }
      }
      break;
    }

    case 'YLOSOTTO': {
      // Intensiivinen ylösottovaihe muutaman sekunnin ajan
      if (bestScent) {
        dog.currentTarget = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentTimeSec = timeSec;
      } else if (visualFlushHare) {
        dog.currentTarget = { ...visualFlushHare.pos };
      }

      const jumpAnimal = dog.activeHareId ? animalById.get(dog.activeHareId) : undefined;
      const isSupiJump = jumpAnimal?.profile.species === 'SUPIKOIRA';
      const jumpSpeed = Math.min(
        isSupiJump ? 6.5 : 5.8,
        (2.65 + dog.traits.ajonopeus * 0.95) * (isSupiJump ? 1.22 : 1.0) * props.dogSpeedMult * openSurge * fatigueFactor
      );
      if (dog.currentTarget) {
        moveDogToward(dog, dog.currentTarget, jumpSpeed, dtSec, map, weather.snowDepthCm);
      }

      dog.barkTimerSec -= dtSec;
      if (dog.barkTimerSec <= 0) {
        emitDogBark(dog, timeSec, 0.95, 5, onBark);
        dog.barkTimerSec = rng.range(0.55, 1.1);
      }

      if (timeSec - dog.lastStrongScentTimeSec < 10 && timeSec - dog.lossStartTimeSec > 6) {
        transitionDogMode(dog, 'AJO', timeSec, onEvent, `${dog.traits.name} on täydessä ajossa!`);
      } else if (!bestScent && timeSec - dog.lastStrongScentTimeSec > 12) {
        startLoss(dog, timeSec, 'Ylösottopaikalta ei löytynyt jatkojälkeä', onEvent, onStats);
      }
      break;
    }

    case 'AJO': {
      if (visualFlushHare) {
        const flushSp = visualFlushHare.profile.species;
        if (
          dog.activeHareId &&
          dog.activeHareId !== visualFlushHare.profile.id &&
          ((flushSp === 'KETTU' && peto >= 0.68) || (flushSp === 'SUPIKOIRA' && peto >= 0.78))
        ) {
          onEvent?.(
            'KOIRA',
            flushSp === 'SUPIKOIRA'
              ? `${dog.traits.name} vaihtoi kesken ajon supikoiran jäljelle!`
              : `${dog.traits.name} vaihtoi kesken ajon ketun jäljelle!`,
            true
          );
          dog.activeHareId = visualFlushHare.profile.id;
        } else if (!dog.activeHareId) {
          dog.activeHareId = visualFlushHare.profile.id;
        }
        dog.lastStrongScentPos = { ...visualFlushHare.pos };
        dog.lastStrongScentTimeSec = timeSec;
      }

      if (bestScent && bestScent.effectiveStrength >= minDetectThreshold) {
        const bestAnimal = animalById.get(bestScent.hareId);
        const bestSpecies = bestAnimal?.profile.species;
        const maxSwitchAge = peto >= 0.84 ? 240 : 160;
        if (!dog.activeHareId) {
          dog.activeHareId = bestScent.hareId;
        } else if (
          dog.activeHareId !== bestScent.hareId &&
          ((bestSpecies === 'KETTU' && peto >= 0.68 && bestScent.ageSec < maxSwitchAge) ||
            (bestSpecies === 'SUPIKOIRA' && peto >= 0.75 && bestScent.ageSec < (peto >= 0.84 ? 200 : 120)))
        ) {
          dog.activeHareId = bestScent.hareId;
          onEvent?.(
            'KOIRA',
            bestSpecies === 'SUPIKOIRA'
              ? `${dog.traits.name} vaihtoi kesken ajon supikoiran jäljelle!`
              : `${dog.traits.name} vaihtoi kesken ajon ketun jäljelle!`,
            true
          );
        }
        dog.currentTarget = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
        dog.lastStrongScentTimeSec = timeSec;

        // Metsässä ajovauhti yleensä 5-10 km/h; alussa lähellä jänistä nopeampi, ja tiellä/aukealla jopa ~20 km/h.
        // Jälkitarkka koira hidastaa kun jänis saa etumatkaa, mutta vahvahajuista supikoiraa koira ajaa kovempaa ja huolettomammin.
        const isSupiTrail = bestAnimal?.profile.species === 'SUPIKOIRA';
        const freshness = Math.max(0, Math.min(1, 1 - bestScent.ageSec / 110));
        const cautionBrake = isSupiTrail ? 0 : dog.traits.ajovarmuus * 0.30;
        const supiPaceMult = isSupiTrail ? 1.32 : 1.0;
        const lagBase = 1.65 + dog.traits.ajonopeus * 0.65 - cautionBrake;
        const closeBoost = (0.75 + dog.traits.ajonopeus * 0.45) * Math.pow(freshness, 1.15);
        const maxDriveCap = isSupiTrail ? 6.6 : 5.8;
        const driveSpeed = Math.min(maxDriveCap, (lagBase + closeBoost) * supiPaceMult * props.dogSpeedMult * openSurge * fatigueFactor);
        moveDogToward(dog, dog.currentTarget, driveSpeed, dtSec, map, weather.snowDepthCm);

        // Ajohaukun tiheys riippuu jäljen tuoreudesta, haukkuherkkyydestä ja kertovuudesta.
        // Ajetun jäniksen <= 5 min (300 s) vanhalla jäljellä koira antaa ajohaukkua eikä putoa selvitystilaan.
        // Rehellinen koira vaikenee jäljen jäähtyessä yli ~5 minuuttiin; löysä koira voi jatkaa haukkua vanhemmallekin jäljelle.
        const isChasedHareTrail = Boolean(dog.activeHareId && bestScent.hareId === dog.activeHareId);
        const honesty = dog.traits.rehellisyys ?? 0.78;
        const expressiveness = dog.traits.haukunKertovuus ?? 0.70;
        const maxDriveBarkAgeSec = computeMaxDriveBarkAgeSec(dog.traits);
        let driveCadence =
          bestScent.ageSec <= maxDriveBarkAgeSec
            ? computeBarkCadenceSec(
                dog.traits.haukkuherkkyys,
                bestScent.ageSec,
                bestScent.effectiveStrength,
                honesty,
                expressiveness
              )
            : null;
        if (driveCadence === null && isChasedHareTrail && bestScent.ageSec <= 300) {
          driveCadence = Math.max(
            1.6,
            (3.4 - dog.traits.haukkuherkkyys * 1.4) * (0.85 + (bestScent.ageSec / 300) * 0.65)
          );
        }

        if (driveCadence !== null) {
          dog.barkTimerSec = Math.min(dog.barkTimerSec, driveCadence * 1.35) - dtSec;
          if (dog.barkTimerSec <= 0) {
            const expressScale = 0.75 + expressiveness * 0.5;
            const intensity = Math.max(0.32, Math.min(1, (0.55 + bestScent.effectiveStrength * 0.4) * (1 - (bestScent.ageSec / 280) * 0.25 * expressScale)));
            emitDogBark(dog, timeSec, intensity, bestScent.ageSec, onBark);
            dog.barkTimerSec = rng.range(driveCadence * 0.75, driveCadence * 1.35);
          }
        } else {
          // Jälki on yli 5 min vanhaa tai jäähtynyt liikaa: siirtyy äänettömään jäljitykseen
          transitionDogMode(
            dog,
            'YOJALJEN_SELVITYS',
            timeSec,
            onEvent,
            `${dog.traits.name} etenee nyt kylmenneellä jäljellä äänettä.`
          );
        }
      } else {
        // Jälki katkesi! Määritä luonnollinen syy hukalle kehittäjätilaan
        let reason = 'Jälki katkesi tai heikkeni yli koiran vainukynnyksen';
        if (curTerrain === 'TIE') {
          reason = 'Jälki katosi tiellä';
        } else if (curTerrain === 'METSATIE') {
          reason = 'Jälki katosi metsätiellä';
        } else if (curTerrain === 'PELTOTIE') {
          reason = 'Jälki katosi peltotiellä';
        } else if (curTerrain === 'RAUTATIE') {
          reason = 'Jälki katosi ratapenkalla';
        } else if (curTerrain === 'OJA') {
          reason = 'Jälki katkesi ojan ylityksessä';
        } else if (rawScents.some((r) => r.node.isBacktrack)) {
          reason = 'Jäniksen paluuperä ja sivuloikka katkaisivat jäljen';
        }

        // Hetkellinen lyhyt katkos ei vielä ole varsinainen hukka; koira ajautuu hieman yli vanhan suunnan mukana
        if (timeSec - dog.lastStrongScentTimeSec > 3.5 + dog.traits.ajovarmuus * 1.4) {
          startLoss(dog, timeSec, reason, onEvent, onStats);
        } else {
          // Juoksee hieman eteenpäin vanhan suunnan mukaisesti (luonnollinen yliheitto!)
          const overshootPt = map.clampToWorld({
            x: dog.pos.x + Math.cos(dog.heading) * 18,
            y: dog.pos.y + Math.sin(dog.heading) * 18,
          });
          const overshootSpeed = Math.min(5.0, (2.1 + dog.traits.ajonopeus * 0.8) * props.dogSpeedMult * openSurge * fatigueFactor);
          moveDogToward(dog, overshootPt, overshootSpeed, dtSec, map, weather.snowDepthCm);
        }
      }
      break;
    }

    case 'HUKKA': {
      // Lyhyt pysähdys ja tarkistus ennen hukkatyöskentelyyn siirtymistä
      dog.speedMs = 0;
      dog.lossDurationSec = timeSec - dog.lossStartTimeSec;
      if (dog.lossDurationSec >= 4.0) {
        dog.lossSearchRing = 0;
        dog.searchAngle = rng.angle();
        transitionDogMode(dog, 'HUKKATYOSKENTELY', timeSec, onEvent, `${dog.traits.name} aloitti hukkatyöskentelyn.`);
      }
      break;
    }

    case 'HUKKATYOSKENTELY': {
      dog.lossDurationSec = timeSec - dog.lossStartTimeSec;

      // Hukan selvitys vaatii, että koira menee fyysisesti löydetylle (käymättömälle) jäljelle (<= 14 m) ennen ajon jatkamista.
      // Ei "ratkaista" ajohukkaa palaamalla yli 15 min vanhaan yön ruokailujälkeen.
      const qualifyingPerceived = perceived.filter(
        (p) =>
          p.effectiveStrength > minDetectThreshold * 1.15 &&
          (p.isFlight || p.ageSec <= 900 || !dog.activeHareId)
      );
      let closestPerceived: DogPerceivedScent | null = null;
      let closestPerceivedDist = Infinity;
      for (const p of qualifyingPerceived) {
        const d = Math.hypot(p.x - dog.pos.x, p.y - dog.pos.y);
        if (d < closestPerceivedDist) {
          closestPerceivedDist = d;
          closestPerceived = p;
        }
      }

      if (bestScent && closestPerceived && bestScent.effectiveStrength > minDetectThreshold * 1.15) {
        if (closestPerceivedDist <= 14 && dog.lossDurationSec >= 6) {
          const solvedTime = Math.round(dog.lossDurationSec);
          onStats?.('LOSS_SOLVED', dog.lossDurationSec);
          dog.lastStrongScentPos = { x: bestScent.x, y: bestScent.y };
          dog.lastStrongScentTimeSec = timeSec;
          dog.currentTarget = { x: bestScent.x, y: bestScent.y };
          dog.heading = Math.atan2(bestScent.y - dog.pos.y, bestScent.x - dog.pos.x);

          // Käytä ajon jatkamiseen ajetun jäniksen jäljen ikää (lähin tai paras tuore solmu)
          const refScent =
            dog.activeHareId && closestPerceived.hareId === dog.activeHareId ? closestPerceived : bestScent;
          const isChasedHareTrail = Boolean(dog.activeHareId && refScent.hareId === dog.activeHareId);
          const maxDriveBarkAgeSec = computeMaxDriveBarkAgeSec(dog.traits);
          const canVoiceTrail =
            refScent.ageSec <= maxDriveBarkAgeSec &&
            computeBarkCadenceSec(
              dog.traits.haukkuherkkyys,
              refScent.ageSec,
              refScent.effectiveStrength,
              dog.traits.rehellisyys ?? 0.78,
              dog.traits.haukunKertovuus ?? 0.7
            ) !== null;
          const resumeDriveWithBark =
            (isChasedHareTrail && refScent.ageSec <= 300) ||
            ((refScent.isFlight || refScent.ageSec < 180) && canVoiceTrail);

          if (resumeDriveWithBark) {
            dog.activeHareId = refScent.hareId;
            transitionDogMode(
              dog,
              'AJO',
              timeSec,
              onEvent,
              `${dog.traits.name} selvitti hukan ${solvedTime} sekunnissa ja jatkaa ajoa haukulla!`
            );
            dog.barkTimerSec = 0;
          } else {
            transitionDogMode(
              dog,
              'YOJALJEN_SELVITYS',
              timeSec,
              onEvent,
              `${dog.traits.name} selvitti hukan ${solvedTime} sekunnissa ja seuraa kylmennyttä jälkeä.`
            );
          }
          break;
        } else {
          // Koira sai vainun sivummalta -> juokse ensin lähimmän jälkikohdan päälle ennen uutta ajoa!
          dog.currentTarget = { x: closestPerceived.x, y: closestPerceived.y };
          const approachSpeed = Math.min(4.6, (1.75 + dog.traits.hukkatyoskentely * 0.65) * props.dogSpeedMult * openSurge * fatigueFactor);
          moveDogToward(dog, dog.currentTarget, approachSpeed, dtSec, map, weather.snowDepthCm);
          break;
        }
      }

      if (visualFlushHare) {
        onStats?.('LOSS_SOLVED', dog.lossDurationSec);
        dog.activeHareId = visualFlushHare.profile.id;
        dog.lastStrongScentPos = { ...visualFlushHare.pos };
        dog.lastStrongScentTimeSec = timeSec;
        transitionDogMode(dog, 'AJO', timeSec, onEvent, `${dog.traits.name} nosti piilotelleen jäniksen uudelleen ajoon!`);
        dog.barkTimerSec = 0;
        break;
      }

      // Sitkeyden ja väsymyksen mukainen maksimiaika hukalla (venäjänajokoira luovuttaa pitkän ajon päätteeksi hieman herkemmin)
      const breedTiredQuitMult =
        dog.traits.breedId === 'venajanajokoira' && dog.fatigue > 0.32 ? 0.86 : 1.0;
      const maxLossSec =
        (150 + dog.traits.sitkeys * 340) * (1.0 - dog.fatigue * 0.45) * breedTiredQuitMult;
      if (dog.lossDurationSec > maxLossSec) {
        if (dog.traits.metsastysinto > 0.5 && dog.fatigue < 0.78) {
          transitionDogMode(dog, 'HAUN_JATKAMINEN', timeSec, onEvent, `${dog.traits.name} ei selvittänyt hukkaa ja jatkoi itsenäistä hakua.`);
        } else {
          transitionDogMode(dog, 'PALUU', timeSec, onEvent, `${dog.traits.name} luovutti pitkän hukan jälkeen ja lähti palaamaan.`);
        }
        break;
      }

      // Systemaattinen hukkatyöskentely:
      // 1) Aluksi tarkista viimeisin varma jälkipiste ja palaa hieman tulosuuntaan (paluuperän selvitys!)
      // 2) Laajenevat rengashaut hukkapaikan ympärillä
      const origin = dog.lossOriginPos ?? dog.lastStrongScentPos ?? dog.pos;
      const skill = dog.traits.hukkatyoskentely;

      if (!dog.currentTarget || Math.hypot(dog.pos.x - dog.currentTarget.x, dog.pos.y - dog.currentTarget.y) < 16) {
        if (dog.lossSearchRing === 0 && dog.recentTrack.length > 4) {
          // Palaa 35-60 m omia jälkiään taaksepäin (auttaa paluuperässä!)
          const backIdx = Math.max(0, dog.recentTrack.length - 6);
          dog.currentTarget = { ...dog.recentTrack[backIdx] };
          dog.lossSearchRing = 1;
        } else {
          // Kasvata hakukehää systemaattisesti (28 m -> 58 m -> 95 m -> 145 m)
          const ringRadii = [28, 55, 90, 135, 175];
          const ringIdx = Math.max(0, Math.min(ringRadii.length - 1, Math.floor(Math.max(0, dog.lossSearchRing - 1) / 5)));
          const rad = ringRadii[ringIdx] * (0.85 + (1 - skill) * 0.35);
          dog.searchAngle = (Number.isFinite(dog.searchAngle) ? dog.searchAngle : 0) + (Math.PI * 2) / 5 + rng.range(-0.25, 0.25);
          dog.lossSearchRing++;

          dog.currentTarget = map.findNearestPassablePoint(
            {
              x: origin.x + Math.cos(dog.searchAngle) * rad,
              y: origin.y + Math.sin(dog.searchAngle) * rad,
            },
            weather.snowDepthCm,
            12,
            dog.pos
          );
        }
      }

      const workSpeed = Math.min(4.6, (1.55 + dog.traits.ilmavainu * 0.55 + skill * 0.35) * props.dogSpeedMult * openSurge * fatigueFactor);
      moveDogToward(dog, dog.currentTarget, workSpeed, dtSec, map, weather.snowDepthCm);

      // Epärehellinen tai hyvin herkkä koira voi antaa hukalla yksittäisiä haukahduksia (ajolöysyysriski!)
      // Rehellinen koira (rehellisyys >= 0.74 ja haukkuherkkyys <= 0.80) työskentelee hukalla äänettömästi.
      const honesty = dog.traits.rehellisyys ?? 0.78;
      const lossBarkProb =
        Math.max(0, 0.74 - honesty) * 0.12 +
        Math.max(0, dog.traits.haukkuherkkyys - 0.80) * 0.09;
      if (lossBarkProb > 0.004 && rng.next() < lossBarkProb * dtSec) {
        emitDogBark(dog, timeSec, 0.35, 999, onBark);
      }
      break;
    }

    case 'PALUU': {
      const targetReturn = hunterPos;
      const dist = Math.hypot(targetReturn.x - dog.pos.x, targetReturn.y - dog.pos.y);
      if (dist < 14) {
        dog.speedMs = 0;
        dog.currentTarget = null;
        if (dog.recallOrdered) {
          dog.recallOrdered = false;
          onEvent?.('KOIRA', `${dog.traits.name} palasi metsästäjän luokse ja on otettavissa kiinni.`, false);
        }
      } else {
        dog.currentTarget = { ...targetReturn };
        const returnSpeed = Math.min(5.0, (2.3 + dog.traits.kestavyys * 0.5) * props.dogSpeedMult * openSurge * fatigueFactor);
        moveDogToward(dog, dog.currentTarget, returnSpeed, dtSec, map, weather.snowDepthCm);
      }
      break;
    }
  }

  // 5. Tallenna todellinen kuljettu reitti ja lähimuisti
  const lastTrue = dog.truePath[dog.truePath.length - 1];
  if (!lastTrue || Math.hypot(dog.pos.x - lastTrue.x, dog.pos.y - lastTrue.y) >= 8) {
    dog.truePath.push({
      x: Math.round(dog.pos.x * 10) / 10,
      y: Math.round(dog.pos.y * 10) / 10,
    });
    if (dog.truePath.length > 30000) dog.truePath.shift();
  }
  const lastRec = dog.recentTrack[dog.recentTrack.length - 1];
  if (!lastRec || Math.hypot(dog.pos.x - lastRec.x, dog.pos.y - lastRec.y) >= 12) {
    dog.recentTrack.push({ ...dog.pos });
    if (dog.recentTrack.length > 30) dog.recentTrack.shift();
  }
}

function enterNightTrailWidenCast(
  dog: DogState,
  timeSec: number,
  onEvent?: (category: 'KOIRA' | 'HUKKA', msg: string, devOnly: boolean) => void
): void {
  dog.nightTrailCastPhase = 'WIDEN_CAST';
  dog.nightTrailCastStartTimeSec = timeSec;
  dog.nightTrailCastOrigin = { ...(dog.nightTrailProgressPos ?? dog.lastStrongScentPos ?? dog.pos) };
  dog.nightTrailCastAttempts = (dog.nightTrailCastAttempts ?? 0) + 1;
  dog.searchAngle = dog.heading;
  dog.currentTarget = null;
  dog.remuBurstRemainingSec = 0;
  onEvent?.('KOIRA', `${dog.traits.name} ei päässyt yöjäljellä eteenpäin ja laajentaa hakua löytääkseen jatkon.`, true);
}

function abandonNightTrailToNewSearch(
  dog: DogState,
  timeSec: number,
  hunterPos: Vec2,
  map: WorldMap,
  rng: SeededRandom,
  rawScents: EvaluatedScentNode[],
  onEvent?: (category: 'KOIRA' | 'HUKKA', msg: string, devOnly: boolean) => void
): void {
  const origin = dog.nightTrailCastOrigin ?? dog.nightTrailProgressPos ?? dog.lastStrongScentPos ?? dog.pos;
  const activeZones = (dog.abandonedNightZones ?? []).filter((z) => z.untilSec > timeSec);
  activeZones.push({ x: origin.x, y: origin.y, radiusM: 165, untilSec: timeSec + 2400 });
  if (Math.hypot(dog.pos.x - origin.x, dog.pos.y - origin.y) > 95) {
    activeZones.push({ x: dog.pos.x, y: dog.pos.y, radiusM: 120, untilSec: timeSec + 2400 });
  }
  dog.abandonedNightZones = activeZones.slice(-12);

  for (const ev of rawScents) {
    dog.visitedNodeIds.add(ev.node.id);
  }

  const nextMode: DogStateMode = dog.activeHareId ? 'HAUN_JATKAMINEN' : 'VAPAA_HAKU';
  transitionDogMode(
    dog,
    nextMode,
    timeSec,
    onEvent,
    `${dog.traits.name} ei löytänyt yöjäljelle jatkoa laajennuksellakaan ja aloitti uuden haun.`
  );

  // Ohjaa koira selvästi pois vanhalta umpisolmulta uuteen hakuun
  const searchMaxR = 160 + dog.traits.haunLaajuus * 480;
  let bestOutward: Vec2 | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < 10; i++) {
    const angle = rng.angle();
    const dist = rng.range(210, Math.max(250, Math.min(440, searchMaxR * 0.85)));
    const cand = map.clampToWorld({
      x: origin.x + Math.cos(angle) * dist,
      y: origin.y + Math.sin(angle) * dist,
    });
    const candTerrain = map.getTerrainAt(cand.x, cand.y);
    if (candTerrain === 'VESI' || candTerrain === 'RAKENNUS' || candTerrain === 'RAUTATIE') continue;
    const distFromHunter = Math.hypot(cand.x - hunterPos.x, cand.y - hunterPos.y);
    const props = map.getPropertiesAt(cand.x, cand.y);
    const inRangeBonus = distFromHunter <= searchMaxR ? 1.2 : -0.8;
    const score = (props.coverValue + props.foodValue) * dog.traits.haunTehokkuus + inRangeBonus + rng.range(0, 0.4);
    if (score > bestScore) {
      bestScore = score;
      bestOutward = cand;
    }
  }
  if (bestOutward) {
    dog.currentTarget = bestOutward;
  }
}

function transitionDogMode(
  dog: DogState,
  newMode: DogStateMode,
  timeSec: number,
  onEvent?: (category: 'KOIRA' | 'HUKKA', msg: string, devOnly: boolean) => void,
  message?: string
): void {
  dog.mode = newMode;
  dog.remuBurstRemainingSec = 0;
  if (newMode === 'YOJALJEN_SELVITYS') {
    dog.nightTrailStartTimeSec = timeSec;
    dog.nightTrailProgressPos = { ...dog.pos };
    dog.nightTrailProgressTimeSec = timeSec;
    dog.nightTrailBreadcrumbs = [{ ...dog.pos }];
    dog.nightTrailCastPhase = 'FOLLOW';
    dog.nightTrailCastStartTimeSec = timeSec;
    dog.nightTrailCastOrigin = null;
    dog.nightTrailCastAttempts = 0;
    dog.nightTrailLastAgeSec = undefined;
  }
  if (newMode === 'YLOSOTTO') {
    dog.lossStartTimeSec = timeSec; // käytetään ylösoton aloituksen merkkinä
    dog.barkTimerSec = 0;
  }
  if (newMode === 'AJO') {
    dog.barkTimerSec = Math.min(dog.barkTimerSec, 0.4);
  }
  if (newMode === 'VAPAA_HAKU' || newMode === 'HAUN_JATKAMINEN' || newMode === 'PALUU' || newMode === 'KYTKETTYNA') {
    dog.currentTarget = null;
    dog.activeHareId = null;
  }
  if (message) {
    onEvent?.(newMode === 'HUKKA' ? 'HUKKA' : 'KOIRA', message, true);
  }
}

function getOpenTerrainSpeedSurge(terrain: TerrainType): number {
  switch (terrain) {
    case 'TIE':
      return 1.48;
    case 'METSATIE':
      return 1.45;
    case 'PELTOTIE':
      return 1.38;
    case 'RAUTATIE':
      return 1.28;
    case 'PELTO':
      return 1.25;
    case 'HAKKUU':
      return 1.22;
    case 'KALLIO':
      return 1.18;
    case 'POLKU':
      return 1.12;
    case 'SOISTUMA':
      return 0.95;
    default:
      return 1.0;
  }
}

function startLoss(
  dog: DogState,
  timeSec: number,
  reason: string,
  onEvent?: (category: 'KOIRA' | 'HUKKA', msg: string, devOnly: boolean) => void,
  onStats?: (kind: 'JUMP' | 'LOSS_START' | 'LOSS_SOLVED', durationSec?: number) => void
): void {
  dog.mode = 'HUKKA';
  dog.speedMs = 0;
  dog.lossStartTimeSec = timeSec;
  dog.lossDurationSec = 0;
  dog.lossOriginPos = { ...(dog.lastStrongScentPos ?? dog.pos) };
  dog.lossReason = reason;
  dog.currentTarget = null;
  onStats?.('LOSS_START');
  onEvent?.('HUKKA', `Hukka: ${reason}.`, true);
}

function pickPromisingSearchTarget(
  dog: DogState,
  hunterPos: Vec2,
  maxRadius: number,
  map: WorldMap,
  rng: SeededRandom,
  snowDepthCm = 0
): Vec2 {
  let bestTarget: Vec2 | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < 8; i++) {
    const angle = dog.heading + rng.range(-1.9, 1.9);
    const stepDist = rng.range(85, Math.min(220, maxRadius * 0.55));
    const cand = map.clampToWorld({
      x: dog.pos.x + Math.cos(angle) * stepDist,
      y: dog.pos.y + Math.sin(angle) * stepDist,
    });
    const distFromHunter = Math.hypot(cand.x - hunterPos.x, cand.y - hunterPos.y);
    if (distFromHunter > maxRadius) continue;
    const candTerrain = map.getTerrainAt(cand.x, cand.y);
    if (map.isTerrainBlocked(candTerrain, snowDepthCm) || candTerrain === 'RAUTATIE') continue;

    const props = map.getPropertiesAt(cand.x, cand.y);
    // Koira hakeutuu tehokkaammin kuusikoihin, taimikoihin ja sekametsiin
    const habitatScore = (props.coverValue + props.foodValue) * dog.traits.haunTehokkuus;
    const score = habitatScore + rng.range(0, 0.4);
    if (score > bestScore) {
      bestScore = score;
      bestTarget = cand;
    }
  }

  if (!bestTarget) {
    const backToHunter = Math.atan2(hunterPos.y - dog.pos.y, hunterPos.x - dog.pos.x);
    return map.findNearestPassablePoint(
      {
        x: dog.pos.x + Math.cos(backToHunter + rng.range(-0.5, 0.5)) * 120,
        y: dog.pos.y + Math.sin(backToHunter + rng.range(-0.5, 0.5)) * 120,
      },
      snowDepthCm,
      12,
      dog.pos
    );
  }
  return bestTarget;
}

function moveDogToward(
  dog: DogState,
  target: Vec2,
  speedMs: number,
  dtSec: number,
  map: WorldMap,
  snowDepthCm = 0
): void {
  if (map.isPosBlocked(dog.pos, snowDepthCm)) {
    dog.pos = map.findNearestPassablePoint(dog.pos, snowDepthCm, 12);
  }

  const safeTarget = map.findNearestPassablePoint(target, snowDepthCm, 12, dog.pos);
  const totalDist = Math.hypot(safeTarget.x - dog.pos.x, safeTarget.y - dog.pos.y);
  if (totalDist < 1.0) {
    dog.speedMs = 0;
    return;
  }

  const steerTarget = map.getSteeredWaypoint('dog', dog.pos, safeTarget, snowDepthCm, 12);
  const dx = steerTarget.x - dog.pos.x;
  const dy = steerTarget.y - dog.pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5) {
    if (!map.isPosBlocked(steerTarget, snowDepthCm)) {
      dog.pos = { ...steerTarget };
    }
    dog.speedMs = 0;
    return;
  }

  const targetHeading = Math.atan2(dy, dx);
  let diff = targetHeading - dog.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  // Sulava kääntyminen
  dog.heading += diff * Math.min(1, dtSec * 4.5);

  const step = Math.min(dist, speedMs * dtSec);
  const ux = dx / dist;
  const uy = dy / dist;

  let next = map.clampToWorld(
    {
      x: dog.pos.x + ux * step,
      y: dog.pos.y + uy * step,
    },
    12
  );

  if (map.isPosBlocked(next, snowDepthCm)) {
    const slideX = map.clampToWorld({ x: dog.pos.x + ux * step, y: dog.pos.y }, 12);
    const slideY = map.clampToWorld({ x: dog.pos.x, y: dog.pos.y + uy * step }, 12);
    if (Math.abs(ux) >= 0.3 && !map.isPosBlocked(slideX, snowDepthCm)) {
      next = slideX;
    } else if (Math.abs(uy) >= 0.3 && !map.isPosBlocked(slideY, snowDepthCm)) {
      next = slideY;
    } else {
      let resolved: Vec2 | null = null;
      for (const ang of [
        Math.PI / 4,
        -Math.PI / 4,
        Math.PI / 2,
        -Math.PI / 2,
        (3 * Math.PI) / 4,
        -(3 * Math.PI) / 4,
        Math.PI,
      ]) {
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const cand = map.clampToWorld(
          {
            x: dog.pos.x + (ux * ca - uy * sa) * step * 0.85,
            y: dog.pos.y + (ux * sa + uy * ca) * step * 0.85,
          },
          12
        );
        if (!map.isPosBlocked(cand, snowDepthCm)) {
          resolved = cand;
          break;
        }
      }
      if (!resolved) {
        dog.speedMs = 0;
        return;
      }
      next = resolved;
    }
  }

  dog.pos = next;
  dog.speedMs = speedMs;
}

function emitDogBark(
  dog: DogState,
  timeSec: number,
  intensity: number,
  ageSec: number,
  onBark?: (pos: Vec2, intensity: number, mode: DogStateMode) => void
): void {
  dog.lastBarkTimeSec = timeSec;
  dog.lastBarkIntensity = intensity;
  dog.lastBarkAgeSec = ageSec;
  dog.lastBarkMode = dog.mode;
  dog.barksTotal++;
  dog.gpsBarksInInterval++;
  onBark?.({ ...dog.pos }, intensity, dog.mode);
}

function computeMaxDriveBarkAgeSec(traits: DogTraits): number {
  const honesty = traits.rehellisyys ?? 0.78;
  const looseDrive =
    Math.max(0, 0.74 - honesty) * 1.35 +
    Math.max(0, traits.haukkuherkkyys - 0.80) * 0.55;
  return 312 + looseDrive * 480;
}

/**
 * Laskee haukkujen välisen ajan (sekunteina) koiran haukkuherkkyyden, rehellisyyden,
 * kertovuuden, jäljen iän ja vahvuuden perusteella.
 * Palauttaa null, jos jälki on koiran herkkyystasolle liian vanha tai kylmä haukuttavaksi.
 */
function computeBarkCadenceSec(
  haukkuherkkyys: number,
  ageSec: number,
  effectiveStrength: number,
  rehellisyys = 0.78,
  haukunKertovuus = 0.70
): number | null {
  // Rehellinen koira pysyy vaiti kylmällä yöjäljellä; matala rehellisyys kasvattaa hakulöysyyden riskiä
  const loosenessFactor = Math.max(0.35, 1.35 - rehellisyys * 0.65);
  const maxBarkAgeSec = (90 + Math.pow(haukkuherkkyys, 1.35) * 2100) * loosenessFactor;
  if (ageSec > maxBarkAgeSec) return null;

  // Tiheä perusajohaukku tuoreella jäljellä (0.85 - 1.7 s)
  const hotCadence = 1.7 - haukkuherkkyys * 0.85;

  if (ageSec <= 60) {
    return hotCadence;
  }

  // Kertova haukku harvenee selkeämmin jäljen jäähtyessä, tasapaksu vähemmän
  const expressMult = 0.75 + haukunKertovuus * 0.55;
  const ageMin = ageSec / 60;
  let cadence = hotCadence;
  if (ageMin <= 5) {
    cadence = hotCadence + ((ageMin - 1) / 4) * (2.6 - haukkuherkkyys * 0.9) * expressMult;
  } else if (ageMin <= 20) {
    const base5 = hotCadence + (2.6 - haukkuherkkyys * 0.9) * expressMult;
    cadence = base5 + ((ageMin - 5) / 15) * (6.5 - haukkuherkkyys * 2.5) * expressMult;
  } else {
    // Hyvin vanha yöjälki (> 20 min): harvakseltaan herättelyä
    cadence = (8.5 + (ageMin - 20) * 0.55 - haukkuherkkyys * 3.0) / Math.max(0.7, loosenessFactor);
  }

  // Heikko haju tiellä/ojalla harventaa haukkua hieman
  const strengthPenalty = effectiveStrength < 0.35 ? 1.35 : 1.0;
  return Math.max(0.75, cadence * strengthPenalty);
}

export function getDogModeNameFi(mode: DogStateMode): string {
  switch (mode) {
    case 'KYTKETTYNA':
      return 'Kytkettynä';
    case 'VAPAA_HAKU':
      return 'Vapaa haku';
    case 'YOJALJEN_SELVITYS':
      return 'Yöjäljen selvittäminen';
    case 'YLOSOTTO':
      return 'Jäniksen ylösotto';
    case 'AJO':
      return 'Ajo';
    case 'HUKKA':
      return 'Hukka';
    case 'HUKKATYOSKENTELY':
      return 'Hukkatyöskentely';
    case 'HAUN_JATKAMINEN':
      return 'Haun jatkaminen';
    case 'PALUU':
      return 'Paluu';
    case 'SEISONTAHAUKKU':
      return 'Seisontahaukku';
  }
}
