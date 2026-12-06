import { DOG_PRESETS, normalizeDogTraits } from './dogAi';
import { DaySummary, DogTraits, HuntLogEntry, KennelDog } from './types';

export const KENNEL_STORAGE_KEY = 'ajossa_kennel_v1';

export interface KennelState {
  dogs: KennelDog[];
  selectedDogId: string;
}

export interface VerbalSkillItem {
  key: string;
  labelFi: string;
  ratingFi: string;
}

const YOUNG_HOUND_NAMES = [
  'Sisu',
  'Pomo',
  'Nelli',
  'Halla',
  'Kippari',
  'Piki',
  'Aino',
  'Tessu',
  'Vappu',
  'Rymy',
];

export function createKennelDogFromTraits(traits: DogTraits, customId?: string): KennelDog {
  const id = customId ?? traits.id ?? `dog-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const norm = normalizeDogTraits(traits);
  return {
    id,
    traits: {
      ...norm,
      id,
      breedId: norm.breedId ?? 'suomenajokoira',
    },
    huntsCount: 0,
    totalDriveTimeSec: 0,
    totalBarkingDriveTimeSec: 0,
    totalHarvested: 0,
    totalDistanceM: 0,
    history: [],
  };
}

export function createDefaultKennel(): KennelState {
  // Aloitustarhaan tasapainoinen konkari (Reki) ja koulutettava nuori koira (Vilkas)
  const reki = createKennelDogFromTraits(DOG_PRESETS[0], 'reki');
  const vilkas = createKennelDogFromTraits(DOG_PRESETS[2], 'vilkas');
  return {
    dogs: [reki, vilkas],
    selectedDogId: reki.id,
  };
}

export function loadKennel(): KennelState {
  try {
    const raw = window.localStorage.getItem(KENNEL_STORAGE_KEY);
    if (!raw) return createDefaultKennel();
    const parsed = JSON.parse(raw) as KennelState;
    if (!parsed || !Array.isArray(parsed.dogs) || parsed.dogs.length === 0) {
      return createDefaultKennel();
    }
    const dogs = parsed.dogs.map((d) => {
      const norm = normalizeDogTraits(d.traits);
      return {
        ...d,
        traits: {
          ...norm,
          id: d.id,
          breedId: norm.breedId ?? 'suomenajokoira',
        },
        history: Array.isArray(d.history) ? d.history : [],
      };
    });
    const selectedExists = dogs.some((d) => d.id === parsed.selectedDogId);
    return {
      dogs,
      selectedDogId: selectedExists ? parsed.selectedDogId : dogs[0].id,
    };
  } catch {
    return createDefaultKennel();
  }
}

export function saveKennel(state: KennelState): void {
  try {
    window.localStorage.setItem(KENNEL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Sivuuta tallennustilan virhe
  }
}

const YOUNG_RUSSIAN_HOUND_NAMES = [
  'Volga',
  'Taiga',
  'Misha',
  'Kira',
  'Buran',
  'Zima',
  'Lada',
  'Raju',
];

export function createYoungTraineeDog(
  existingNames: readonly string[],
  breedId: 'suomenajokoira' | 'venajanajokoira' = 'suomenajokoira',
  customName?: string
): KennelDog {
  const isRussian = breedId === 'venajanajokoira';
  const namePool = isRussian ? YOUNG_RUSSIAN_HOUND_NAMES : YOUNG_HOUND_NAMES;
  const available = namePool.filter((n) => !existingNames.includes(n));
  const trimmedCustom = customName?.trim();
  const name =
    trimmedCustom ||
    (available.length > 0
      ? available[Math.floor(Math.random() * available.length)]
      : isRussian
      ? `Nuori venäjänajokoira ${existingNames.length + 1}`
      : `Nuori ajuri ${existingNames.length + 1}`);
  const r = (min: number, max: number) => Number((min + Math.random() * (max - min)).toFixed(2));
  const airScent = isRussian ? r(0.56, 0.80) : r(0.32, 0.78);
  const strictness = r(0.35, 0.82);

  const traits: DogTraits = {
    id: `pup-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    breedId,
    name,
    breed: isRussian ? 'Venäjänajokoira' : 'Suomenajokoira',
    ageYears: Number((1.2 + Math.random() * 1.1).toFixed(1)),
    descriptionFi: isRussian
      ? 'Nuori ja oppivainen venäjänajokoiran alku. Vauhdikas, ilmavainuinen ja pakkasenkestävä — kehittyy nopeasti ohjaajan käteen sopivaksi ajuriksi.'
      : 'Nuori ja lupaava ajokoiran alku. Taidot ovat vielä hiomattomat, mutta kokemus ja onnistumiset metsässä kehittävät siitä varman ajurin.',
    experience: r(0.20, 0.34),
    haunLaajuus: r(0.38, 0.56),
    haunTehokkuus: r(0.35, 0.54),
    jaljenvainu: r(0.44, 0.62),
    ilmavainu: airScent,
    yojaljenSelvitys: r(0.34, 0.52),
    ajonopeus: isRussian ? r(0.70, 0.86) : r(0.54, 0.78),
    ajovarmuus: r(0.34, 0.52),
    hukkatyoskentely: r(0.32, 0.50),
    tietyoskentely: r(0.30, 0.56),
    haukkuherkkyys: strictness,
    haukunKuuluvuus: isRussian ? r(0.72, 0.86) : r(0.68, 0.84),
    haukunSointu: r(0.55, 0.85),
    haukunKertovuus: r(0.40, 0.62),
    rehellisyys: r(0.45, 0.82),
    metsastysinto: r(0.68, 0.86),
    sitkeys: isRussian ? r(0.34, 0.52) : r(0.42, 0.62),
    tottelevaisuus: isRussian ? r(0.54, 0.74) : r(0.34, 0.54),
    yhteydenpito: isRussian ? r(0.48, 0.68) : r(0.38, 0.58),
    kestavyys: r(0.62, 0.78),
    pakkasenKestavyys: isRussian ? r(0.84, 0.95) : r(0.48, 0.64),
    petoverisyys: isRussian ? r(0.55, 0.96) : r(0.18, 0.85),
  };

  return createKennelDogFromTraits(traits, traits.id);
}

/**
 * Sanamuotoiset arviot koiran taidoista ilman tarkkoja numeerisia arvoja.
 */
export function describeExperienceLevelFi(exp: number): string {
  if (exp >= 0.85) return 'Kokenut konkari';
  if (exp >= 0.65) return 'Varma-otteinen aikuinen';
  if (exp >= 0.42) return 'Kehittyvä nuori koira';
  return 'Kokematon tulokas';
}

export function describeDogSkills(traits: DogTraits): VerbalSkillItem[] {
  const searchScore = (traits.haunLaajuus + traits.haunTehokkuus) * 0.5;
  const searchRating =
    searchScore >= 0.82
      ? 'Laaja ja erittäin järjestelmällinen'
      : searchScore >= 0.68
      ? 'Laaja ja määrätietoinen'
      : searchScore >= 0.52
      ? 'Kohtuullisen laaja'
      : 'Suppea, hakee vielä varmuutta';

  const noseScore = (traits.jaljenvainu + traits.yojaljenSelvitys) * 0.5;
  const noseRating =
    noseScore >= 0.84
      ? 'Huippuvainu, selvittää kylmätkin yöjäljet'
      : noseScore >= 0.70
      ? 'Varma ja jälkitarkka'
      : noseScore >= 0.54
      ? 'Selvittää tavalliset yöjäljet'
      : 'Epävarma vanhoilla jäljillä';

  const airRating =
    traits.ilmavainu >= 0.70
      ? 'Ilmavainuinen (kiertelee ja remuaa)'
      : traits.ilmavainu >= 0.45
      ? 'Tasapainoinen jälki- ja ilmavainu'
      : 'Erittäin jälkitarkka (nenä maassa)';

  const speedRating =
    traits.ajonopeus >= 0.80
      ? 'Vauhdikas'
      : traits.ajonopeus >= 0.62
      ? 'Reipas perusvauhti'
      : traits.ajonopeus >= 0.46
      ? 'Rauhallinen ja varma'
      : 'Verkkainen';

  const driveSureRating =
    traits.ajovarmuus >= 0.82
      ? 'Erittäin varma pysymään uralla'
      : traits.ajovarmuus >= 0.65
      ? 'Vakaa ja luotettava'
      : traits.ajovarmuus >= 0.48
      ? 'Kohtalainen, yliheittoja sattuu'
      : 'Hapuileva tiukoissa käännöksissä';

  const barkRating =
    traits.haukkuherkkyys >= 0.78
      ? 'Herkkähaukkuinen'
      : traits.haukkuherkkyys >= 0.52
      ? 'Maltillinen herättelijä'
      : traits.haukkuherkkyys >= 0.34
      ? 'Tiukahko, haukkuu vain tuoretta'
      : 'Erittäin tiukka';

  const lossRating =
    traits.hukkatyoskentely >= 0.82
      ? 'Erinomainen hukkien selvittäjä'
      : traits.hukkatyoskentely >= 0.66
      ? 'Varma ja järjestelmällinen'
      : traits.hukkatyoskentely >= 0.48
      ? 'Selvittää helpoimmat hukat'
      : 'Hakee vielä rutiinia hukilla';

  const gritScore = (traits.sitkeys + traits.metsastysinto) * 0.5;
  const gritRating =
    gritScore >= 0.82
      ? 'Periksiantamaton työmyyrä'
      : gritScore >= 0.68
      ? 'Sitkeä ja innokas'
      : gritScore >= 0.52
      ? 'Kelvollinen työinto'
      : 'Luovuttaa herkemmin pitkällä hukalla';

  const obedienceRating =
    traits.tottelevaisuus >= 0.78
      ? 'Erittäin ohjaajahakuinen'
      : traits.tottelevaisuus >= 0.60
      ? 'Tottelee kutsua hyvin'
      : traits.tottelevaisuus >= 0.44
      ? 'Kuulee kutsun hausta, ajossa itsepäinen'
      : 'Vahvatahtoinen ja itsepäinen';

  const nt = normalizeDogTraits(traits);
  const peto = nt.petoverisyys ?? (nt.breedId === 'venajanajokoira' ? 0.78 : 0.45);
  const predatorRating =
    peto >= 0.85
      ? 'Äärimmäisen korkea, pedon haju vie voiton jäniksestä'
      : peto >= 0.68
      ? 'Korkea, syttyy ketulle ja supille'
      : peto >= 0.40
      ? 'Kohtalainen, pysäyttää supin'
      : peto >= 0.18
      ? 'Vähäinen, keskittyy lähinnä jänikseen'
      : 'Erittäin pieni, ohittaa pedotkin';

  const roadVal = nt.tietyoskentely ?? 0.65;
  const roadRating =
    roadVal >= 0.80
      ? 'Erinomainen tie- ja ojatyöskentelijä'
      : roadVal >= 0.64
      ? 'Varma kovilla alustoilla'
      : roadVal >= 0.46
      ? 'Selvittää lyhyet tieosuudet'
      : 'Vaikeuksissa teillä ja ojissa';

  const voiceToneScore = (nt.haukunKuuluvuus + (nt.haukunSointu ?? 0.72)) * 0.5;
  const voiceToneRating =
    voiceToneScore >= 0.82
      ? 'Erittäin kuuluva ja sointuva haukku'
      : voiceToneScore >= 0.68
      ? 'Hyvin kuuluva ja miellyttävä ääni'
      : 'Kohtalainen kuuluvuus';

  const exprVal = nt.haukunKertovuus ?? 0.68;
  const voiceExprRating =
    exprVal >= 0.80
      ? 'Erittäin kertova, erottelee etäisyyden'
      : exprVal >= 0.62
      ? 'Kertova ja rytmikäs'
      : 'Yksitoikkoisempi äänenanto';

  const honestyVal = nt.rehellisyys ?? 0.72;
  const honestyRating =
    honestyVal >= 0.85
      ? 'Täysin rehellinen ilman löysyyttä'
      : honestyVal >= 0.65
      ? 'Luotettava, harvoin ylilyöntejä'
      : 'Alttiimpi haku- tai ajolöysyydelle';

  const coldVal = nt.pakkasenKestavyys ?? (nt.breedId === 'venajanajokoira' ? 0.88 : 0.56);
  const coldRating =
    coldVal >= 0.82
      ? 'Erinomainen, kestää kovat pakkaset'
      : coldVal >= 0.62
      ? 'Hyvä talvikestävyys'
      : 'Normaali, kova pakkanen rasittaa';

  return [
    { key: 'search', labelFi: 'Haku', ratingFi: searchRating },
    { key: 'nose', labelFi: 'Yöjälki ja vainu', ratingFi: noseRating },
    { key: 'style', labelFi: 'Vainutapa', ratingFi: airRating },
    { key: 'speed', labelFi: 'Ajonopeus', ratingFi: speedRating },
    { key: 'driveSure', labelFi: 'Ajovarmuus', ratingFi: driveSureRating },
    { key: 'loss', labelFi: 'Hukkatyöskentely', ratingFi: lossRating },
    { key: 'road', labelFi: 'Tie- ja estetyöskentely', ratingFi: roadRating },
    { key: 'bark', labelFi: 'Haukkuherkkyys', ratingFi: barkRating },
    { key: 'voiceTone', labelFi: 'Haukun sointi ja kuuluvuus', ratingFi: voiceToneRating },
    { key: 'voiceExpr', labelFi: 'Haukun kertovuus', ratingFi: voiceExprRating },
    { key: 'honesty', labelFi: 'Rehellisyys', ratingFi: honestyRating },
    { key: 'grit', labelFi: 'Sitkeys ja into', ratingFi: gritRating },
    { key: 'obedience', labelFi: 'Tottelevaisuus', ratingFi: obedienceRating },
    { key: 'cold', labelFi: 'Pakkasensieto', ratingFi: coldRating },
    { key: 'predator', labelFi: 'Petoverisyys', ratingFi: predatorRating },
  ];
}

function getRatingMap(traits: DogTraits): Record<string, string> {
  const out: Record<string, string> = {};
  for (const item of describeDogSkills(traits)) {
    out[item.key] = item.ratingFi;
  }
  return out;
}

type TraitKey = keyof Pick<
  DogTraits,
  | 'experience'
  | 'haunLaajuus'
  | 'haunTehokkuus'
  | 'jaljenvainu'
  | 'yojaljenSelvitys'
  | 'ajovarmuus'
  | 'hukkatyoskentely'
  | 'tietyoskentely'
  | 'haukunKertovuus'
  | 'rehellisyys'
  | 'sitkeys'
  | 'tottelevaisuus'
  | 'kestavyys'
>;

function roll1d100Upgrade(
  traits: DogTraits,
  key: TraitKey,
  rollFn: () => number,
  bonusRoll = 0
): boolean {
  const current = traits[key] ?? 0.5;
  if (current >= 0.96) return false;
  const skillPct = Math.round(current * 100);
  const d100 = Math.floor(rollFn() * 100) + 1 + bonusRoll;
  if (d100 > skillPct) {
    const step = current < 0.48 ? 0.035 : current < 0.72 ? 0.025 : 0.015;
    traits[key] = Math.min(0.97, Number((current + step).toFixed(3)));
    return true;
  }
  return false;
}

/**
 * Arpoo päivän kokemusten perusteella koiran kehityksen (1d100 > nykyinen taito)
 * ja kirjaa jahtipäivän koiran päiväkirjaan.
 */
export function recordHuntDayForKennelDog(
  kennelDog: KennelDog,
  summary: DaySummary,
  optionsOrRollFn: (() => number) | { rollFn?: () => number; isUnofficial?: boolean } = Math.random
): { updatedDog: KennelDog; entry: HuntLogEntry; improvementsFi: string[]; tooShortForProgression: boolean } {
  const rollFn = typeof optionsOrRollFn === 'function' ? optionsOrRollFn : (optionsOrRollFn.rollFn ?? Math.random);
  const isUnofficial = typeof optionsOrRollFn === 'function' ? false : Boolean(optionsOrRollFn.isUnofficial);
  const durationSec = Math.max(0, summary.endTimeSec - summary.startTimeSec);
  const hadRealWork = !isUnofficial && durationSec >= 60 && summary.dogDistanceM >= 80;

  const nextTraits: DogTraits = normalizeDogTraits(kennelDog.traits);
  const improvementsFi: string[] = [];

  if (hadRealWork) {
    const beforeRatings = getRatingMap(nextTraits);
    const beforeExpLabel = describeExperienceLevelFi(nextTraits.experience);

    let searchUp = false;
    if (summary.searchTimeSec >= 60) {
      const a = roll1d100Upgrade(nextTraits, 'haunLaajuus', rollFn, summary.jumpsCount > 0 ? 5 : 0);
      const b = roll1d100Upgrade(nextTraits, 'haunTehokkuus', rollFn, summary.jumpsCount > 0 ? 5 : 0);
      searchUp = a || b;
    }

    let noseUp = false;
    if (summary.nightTrailTimeSec >= 45 || summary.jumpsCount > 0) {
      const a = roll1d100Upgrade(nextTraits, 'jaljenvainu', rollFn);
      const b = roll1d100Upgrade(nextTraits, 'yojaljenSelvitys', rollFn, summary.jumpsCount > 0 ? 6 : 0);
      noseUp = a || b;
    }

    let driveUp = false;
    if (summary.driveTimeSec >= 45 || summary.barkingDriveTimeSec >= 30) {
      const trialBonus = summary.trialResult?.prizeClass === 'AJOK-1' ? 10 : 0;
      driveUp = roll1d100Upgrade(
        nextTraits,
        'ajovarmuus',
        rollFn,
        (summary.barkingDriveTimeSec >= 300 ? 8 : 0) + trialBonus
      );
    }

    let lossUp = false;
    if (summary.solvedLossesCount > 0 || summary.lossesCount > 0) {
      lossUp = roll1d100Upgrade(
        nextTraits,
        'hukkatyoskentely',
        rollFn,
        summary.solvedLossesCount > 0 ? 10 : -10
      );
    }

    let roadUp = false;
    if (summary.driveTimeSec >= 120 || summary.solvedLossesCount > 0) {
      roadUp = roll1d100Upgrade(nextTraits, 'tietyoskentely', rollFn, summary.solvedLossesCount > 0 ? 4 : 0);
    }

    let exprUp = false;
    if (summary.barkingDriveTimeSec >= 90) {
      exprUp = roll1d100Upgrade(nextTraits, 'haukunKertovuus', rollFn);
    }

    let honestyUp = false;
    if (summary.driveTimeSec >= 60 || summary.nightTrailTimeSec >= 60) {
      const penaltyBlock =
        summary.trialResult && summary.trialResult.totalPenaltyPoints > 0 ? -15 : 4;
      honestyUp = roll1d100Upgrade(nextTraits, 'rehellisyys', rollFn, penaltyBlock);
    }

    let gritUp = false;
    if (summary.dogDistanceM >= 1200 || summary.lossTimeSec >= 120) {
      const a = roll1d100Upgrade(nextTraits, 'sitkeys', rollFn);
      const b = roll1d100Upgrade(nextTraits, 'kestavyys', rollFn);
      gritUp = a || b;
    }

    const trainBonus = nextTraits.breedId === 'venajanajokoira' ? 6 : 0;

    let obedienceUp = false;
    if (summary.dogDistanceM >= 250) {
      obedienceUp = roll1d100Upgrade(
        nextTraits,
        'tottelevaisuus',
        rollFn,
        (summary.harvestedCount > 0 ? 6 : 0) + trainBonus
      );
    }

    const expBonus =
      (summary.trialResult?.prizeClass === 'AJOK-1'
        ? 12
        : summary.harvestedCount > 0
        ? 10
        : summary.barkingDriveTimeSec >= 180
        ? 5
        : 0) + (nextTraits.breedId === 'venajanajokoira' ? 4 : 0);
    const expUp = roll1d100Upgrade(nextTraits, 'experience', rollFn, expBonus);

    const afterRatings = getRatingMap(nextTraits);
    const afterExpLabel = describeExperienceLevelFi(nextTraits.experience);

    if (expUp) {
      if (beforeExpLabel !== afterExpLabel) {
        improvementsFi.push(`Kokemustaso nousi: ${beforeExpLabel} → ${afterExpLabel}.`);
      } else {
        improvementsFi.push(`${nextTraits.name} sai arvokasta metsästyskokemusta.`);
      }
    }
    if (searchUp) {
      improvementsFi.push(
        beforeRatings.search !== afterRatings.search
          ? `Haku kehittyi: ${afterRatings.search}.`
          : 'Haku sai lisää varmuutta ja laajuutta.'
      );
    }
    if (noseUp) {
      improvementsFi.push(
        beforeRatings.nose !== afterRatings.nose
          ? `Yöjälki ja vainu kehittyi: ${afterRatings.nose}.`
          : 'Vainun käyttö ja yöjäljen selvitys terävöityivät.'
      );
    }
    if (driveUp) {
      improvementsFi.push(
        beforeRatings.driveSure !== afterRatings.driveSure
          ? `Ajovarmuus kehittyi: ${afterRatings.driveSure}.`
          : 'Ajovarmuus ja uralla pysyminen paranivat.'
      );
    }
    if (lossUp) {
      improvementsFi.push(
        beforeRatings.loss !== afterRatings.loss
          ? `Hukkatyöskentely kehittyi: ${afterRatings.loss}.`
          : 'Hukkatyöskentely sai lisää järjestelmällisyyttä.'
      );
    }
    if (roadUp) {
      improvementsFi.push(
        beforeRatings.road !== afterRatings.road
          ? `Tie- ja estetyöskentely kehittyi: ${afterRatings.road}.`
          : 'Tie- ja ojatyöskentely sai lisää varmuutta.'
      );
    }
    if (exprUp) {
      improvementsFi.push('Haukun kertovuus ja ajon rytmin erottelu tarkentuivat.');
    }
    if (honestyUp) {
      improvementsFi.push('Äänenannon rehellisyys ja jäljen varmistus paranivat.');
    }
    if (gritUp) {
      improvementsFi.push('Sitkeys ja fyysinen kestävyys vahvistuivat.');
    }
    if (obedienceUp) {
      improvementsFi.push(
        beforeRatings.obedience !== afterRatings.obedience
          ? `Tottelevaisuus kehittyi: ${afterRatings.obedience}.`
          : 'Yhteistyö ja kuuliaisuus paranivat.'
      );
    }
  }

  const entry: HuntLogEntry = {
    id: `hunt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    createdAtMs: Date.now(),
    dogId: kennelDog.id,
    dogName: nextTraits.name,
    mode: summary.mode,
    seed: summary.seed,
    mapId: summary.mapId,
    mapNameFi: summary.mapNameFi,
    weatherNameFi: summary.weatherNameFi,
    startTimeSec: summary.startTimeSec,
    endTimeSec: summary.endTimeSec,
    dogDistanceM: summary.dogDistanceM,
    hunterDistanceM: summary.hunterDistanceM,
    searchTimeSec: summary.searchTimeSec,
    nightTrailTimeSec: summary.nightTrailTimeSec,
    driveTimeSec: summary.driveTimeSec,
    barkingDriveTimeSec: summary.barkingDriveTimeSec,
    lossTimeSec: summary.lossTimeSec,
    jumpsCount: summary.jumpsCount,
    lossesCount: summary.lossesCount,
    solvedLossesCount: summary.solvedLossesCount,
    shotsFired: summary.shotsFired,
    harvestedCount: isUnofficial ? 0 : summary.harvestedCount,
    cleanKillsCount: isUnofficial ? 0 : summary.cleanKillsCount,
    woundedCount: isUnofficial ? 0 : summary.woundedCount,
    foxesHarvested: isUnofficial ? 0 : (summary.foxesHarvested ?? 0),
    raccoonDogsDispatched: isUnofficial ? 0 : (summary.raccoonDogsDispatched ?? 0),
    totalBarks: summary.totalBarks,
    improvementsFi,
    isUnofficial: isUnofficial || undefined,
    trialResult: !isUnofficial && summary.mode === 'AJOKOE' ? summary.trialResult : undefined,
  };

  const updatedDog: KennelDog = isUnofficial
    ? {
        ...kennelDog,
        history: [entry, ...kennelDog.history].slice(0, 60),
      }
    : {
        ...kennelDog,
        traits: nextTraits,
        huntsCount: kennelDog.huntsCount + 1,
        totalDriveTimeSec: kennelDog.totalDriveTimeSec + summary.driveTimeSec,
        totalBarkingDriveTimeSec: kennelDog.totalBarkingDriveTimeSec + summary.barkingDriveTimeSec,
        totalHarvested: kennelDog.totalHarvested + summary.harvestedCount,
        totalDistanceM: kennelDog.totalDistanceM + summary.dogDistanceM,
        history: [entry, ...kennelDog.history].slice(0, 60),
      };

  return {
    updatedDog,
    entry,
    improvementsFi,
    tooShortForProgression: !isUnofficial && !hadRealWork,
  };
}
