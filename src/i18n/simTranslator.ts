import { describeDogSkills, describeExperienceLevelFi } from '../sim/kennel';
import {
  DogStateMode,
  DogTraits,
  EventLogEntry,
  HareBehaviorState,
  HareSpecies,
  HuntingEncounter,
  MapPresetId,
  PassAssessment,
  TerrainType,
  TestScenarioId,
  TrackInspectionResult,
  TrialPhase,
} from '../sim/types';
import { formatDuration, getWindDirectionNameFi, TERRAIN_TABLE } from '../sim/weather';

export type Language = 'fi' | 'en';

export const MAP_EN: Record<MapPresetId, { name: string; subtitle: string; description: string }> = {
  salokangas: {
    name: 'Salokangas',
    subtitle: 'Classic woodland terrain',
    description:
      'Expansive spruce forests, dense sapling stands, bog hollows, pine ridges, and forest roads. Classic mountain hare backcountry.',
  },
  peltokyla: {
    name: 'Peltokylä',
    subtitle: 'Open fields & farm tracks',
    description:
      'Cultivated fields, straight farm tracks, and main ditches nestled among woodland islands. Rich rural terrain for both European hare and mountain hare hunts.',
  },
  poyrysjarvi: {
    name: 'Pöyrysjärvi',
    subtitle: 'Real MML elevation · mires & ridges',
    description:
      'Built from real MML 10m elevation data (L4414): Vohlanmäki and Palomäki (80.0 m) ridges, Hilsdal, Vehkomaa, and Jokiranta fields, and drained Sammalsuo, Pyöräsuo, and Pöyryssuo mires around Pöyrysjärvi (61.4 m).',
  },
  riihioja: {
    name: 'Riihioja',
    subtitle: '5 × 5 km real MML terrain · fields, mires & bedrock',
    description:
      'Authentic 1:1 MML topographic map (5 × 5 km, L4414L) spanning from Pöyrysjärvi and Pöyryssuo to Männistönkulma, Riihioja, Soidinsuo, and Pakaan asema with bedrock ridges, ditches, railways, and farmlands.',
  },
  kangasmaki: {
    name: 'Kangasmäki',
    subtitle: 'Real MML elevation · ridges, ditches & fields',
    description:
      'Built from real MML 10m elevation data (L4414) from Murto to Kangasmäki and Peltola: Niemenoja brook, steep rocky ridges (over 90 m), wide farmlands, drained boggy woods, and the Harjula and Hakamäki areas.',
  },
};

export const WEATHER_EN: Record<string, { name: string; description: string }> = {
  kuulas_syysaamu: {
    name: 'Crisp autumn morning',
    description: 'Damp moss and calm air at +2 °C. Excellent scenting conditions for night trails and driving.',
  },
  ensilumi: {
    name: 'First snow & light frost',
    description: 'Thin 4 cm snow cover at -3 °C. Tracks stand out clearly on the ground and scent holds steady.',
  },
  sateinen_lokakuu: {
    name: 'Rainy October',
    description: 'Gray drizzle at +5 °C and gusty wind. Rain washes overnight trails away rapidly.',
  },
  kirea_pakkanen: {
    name: 'Bitter frost morning',
    description: 'Dry -11 °C frost with 14 cm of snow. Dry air makes scent work more demanding for the hound.',
  },
  tuulinen_marraskuu: {
    name: 'Windy November',
    description: 'Cold +1 °C and a brisk 7 m/s wind. Scent drifts crosswind and barking carries poorly into a headwind.',
  },
  career_aug_warm: {
    name: 'Warm late-summer morning',
    description: 'Dewy morning in green terrain. Rising midday warmth fades scent somewhat faster.',
  },
  career_sep_crisp: {
    name: 'Crisp autumn morning',
    description: 'Damp moss and calm autumn air. Ideal scenting conditions for night trails and driving.',
  },
  career_oct_rain: {
    name: 'Rainy autumn day',
    description: 'Gray rainy weather and gusty wind. Rain washes overnight trails away rapidly.',
  },
  career_nov_wind: {
    name: 'Windy late autumn',
    description: 'Chilly air and brisk crosswind. Scent drifts sideways and barking carries poorly upwind.',
  },
  career_first_snow: {
    name: 'First snow & light frost',
    description: 'Fresh thin snow cover and light frost. Tracks stand out clearly and scent holds steady.',
  },
  career_winter_crisp: {
    name: 'Clear winter morning',
    description: 'Crisp wintry frost and steady snow cover. Deeper snow tests the hound’s stamina.',
  },
  career_winter_frost: {
    name: 'Bitter frost morning',
    description: 'Dry freezing air and wintry snowpack. Dry frost makes scent work demanding.',
  },
  career_late_winter: {
    name: 'Late-winter crusted snow',
    description: 'Lengthening February daylight and deep snow. Mountain hares stick tightly to packed trails.',
  },
};

export const TERRAIN_EN: Record<TerrainType, string> = {
  KUUSIKKO: 'Spruce forest',
  MANNIKKO: 'Pine heath',
  SEKAMETSA: 'Mixed forest',
  TAIMIKKO: 'Dense sapling stand',
  HAKKUU: 'Clearcut',
  PELTO: 'Field',
  SUO: 'Mire / bog',
  SOISTUMA: 'Paludified woodland',
  KALLIO: 'Bedrock / rocky outcrop',
  TIE: 'Highway / paved road',
  METSATIE: 'Forest road',
  PELTOTIE: 'Farm track',
  POLKU: 'Forest path',
  OJA: 'Ditch',
  VESI: 'Lake / pond',
  RAKENNUS: 'Building / yard',
  RAUTATIE: 'Railway',
};

export const DOG_MODE_EN: Record<DogStateMode, string> = {
  KYTKETTYNA: 'On leash',
  VAPAA_HAKU: 'Free search',
  YOJALJEN_SELVITYS: 'Cold trailing',
  YLOSOTTO: 'Jumping quarry',
  AJO: 'In drive',
  HUKKA: 'Check / loss',
  HUKKATYOSKENTELY: 'Working loss',
  HAUN_JATKAMINEN: 'Resuming search',
  PALUU: 'Returning',
  SEISONTAHAUKKU: 'Baying at bay',
};

export const HARE_BEHAVIOR_EN: Record<HareBehaviorState, string> = {
  YOLIKE: 'Night feeding',
  MAKUULLA: 'Bedded',
  VAROVAINEN: 'Alert',
  PAKO_AJO: 'Fleeing drive',
  PALUUPERA: 'Backtracking',
  PIILOSSA: 'Hiding',
  SEISONNASSA: 'Bayed',
  LUOLASSA: 'In den',
};

export const SCENARIO_EN: Record<TestScenarioId, { name: string; description: string }> = {
  STANDARD_MORNING: {
    name: 'Standard morning & search',
    description: 'Overnight trails pre-simulated, hound on leash by the forest road.',
  },
  NIGHT_TRAIL_WORK: {
    name: 'Working a night trail',
    description: 'Hound released right near a 2-hour-old overnight trail.',
  },
  HARE_JUMP_AND_DRIVE: {
    name: 'Hare jump & drive',
    description: 'Hound approaches a bedded hare along a fresh trail.',
  },
  BACKTRACK_LOSS: {
    name: 'Backtrack-induced loss',
    description: 'Experienced hare performs a double-back and side-leap ahead of the hound.',
  },
  ROAD_LOSS: {
    name: 'Forest road loss',
    description: 'Hare takes to a gravel forest road where scent fades rapidly.',
  },
  SOLVED_LOSS: {
    name: 'Successful check recovery',
    description: 'Hound loses the line near dense cover and casts to recover it.',
  },
  FAILED_LOSS: {
    name: 'Failed check recovery',
    description: 'Rainy weather and a long road run cause the check to fail and trigger a fresh search.',
  },
  DOG_RETURN: {
    name: 'Hound returning to hunter',
    description: 'Hunter recalls a tired, far-ranging hound.',
  },
};

export const LOG_CATEGORY_EN: Record<EventLogEntry['category'], string> = {
  KOIRA: 'HOUND',
  HUKKA: 'LOSS',
  JANIS: 'HARE',
  METSASTAJA: 'HUNTER',
  HAVAINTO: 'SIGHTING',
};

const DOG_DESC_EN: Record<string, string> = {
  reki: 'Balanced and persistent all-rounder. Searches calmly through spruce stands, voices moderately on night trails, and works checks steadily.',
  tahti: 'Extremely close-trailing, tight-voiced veteran bitch. Works night trails calmly nose-to-ground, paces itself as the hare pulls ahead, and holds the line reliably.',
  vilkas: 'Air-scenting, fast-paced young male. Casts briskly around night trails to flush the hare, gives voice readily, and drives at a brisk pace.',
  kajo: 'Close-trailing hound with an exceptional nose for cold tracks. Follows faint overnight trails methodically before jumping the hare.',
  tundra: 'Fast-paced, air-scenting, predator-keen, and highly frost-hardy Russian Hound. Drives briskly and obeys recall well, though after a long drive it quits tough checks slightly sooner than a Finnish Hound.',
  burja: 'Seasoned, handler-responsive, and intensely predator-blooded cold-weather Russian Hound. Drives quickly, shrugs off bitter frost, and recalls reliably — though fox or raccoon dog scent easily overrides hare for it.',
};

const TRAINEE_DESC_FI =
  'Nuori ja lupaava ajokoiran alku. Taidot ovat vielä hiomattomat, mutta kokemus ja onnistumiset metsässä kehittävät siitä varman ajurin.';
const TRAINEE_DESC_EN =
  'Young and promising hound prospect. Skills are still raw, but field experience and successful drives will develop it into a reliable hunter.';
const RUSSIAN_TRAINEE_DESC_FI =
  'Nuori ja oppivainen venäjänajokoiran alku. Vauhdikas, ilmavainuinen ja pakkasenkestävä — kehittyy nopeasti ohjaajan käteen sopivaksi ajuriksi.';
const RUSSIAN_TRAINEE_DESC_EN =
  'Young and quick-learning Russian Hound prospect. Brisk, air-scenting, and frost-hardy — trains rapidly into an obedient hunting partner.';

const EXP_LEVEL_EN: Record<string, string> = {
  'Kokenut konkari': 'Experienced veteran',
  'Varma-otteinen aikuinen': 'Steady adult',
  'Kehittyvä nuori koira': 'Developing young hound',
  'Kokematon tulokas': 'Inexperienced novice',
};

const SKILL_LABEL_EN: Record<string, string> = {
  search: 'Search',
  nose: 'Night trail & nose',
  style: 'Trailing style',
  speed: 'Drive pace',
  driveSure: 'Line steadiness',
  loss: 'Check work',
  road: 'Road & obstacle work',
  bark: 'Voice looseness',
  voiceTone: 'Voice tone & audibility',
  voiceExpr: 'Voice expressiveness',
  honesty: 'Voice honesty',
  grit: 'Grit & drive passion',
  obedience: 'Obedience',
  cold: 'Cold tolerance',
  predator: 'Predator drive',
};

const SKILL_RATING_EN: Record<string, string> = {
  'Laaja ja erittäin järjestelmällinen': 'Wide-ranging and highly methodical',
  'Laaja ja määrätietoinen': 'Wide and purposeful',
  'Kohtuullisen laaja': 'Moderately wide',
  'Suppea, hakee vielä varmuutta': 'Close-working, still building confidence',

  'Huippuvainu, selvittää kylmätkin yöjäljet': 'Top nose, solves even stone-cold night trails',
  'Varma ja jälkitarkka': 'Reliable and track-true',
  'Selvittää tavalliset yöjäljet': 'Handles standard night trails',
  'Epävarma vanhoilla jäljillä': 'Uncertain on older trails',

  'Ilmavainuinen (kiertelee ja remuaa)': 'Air-scenting (casts & ranges boldly)',
  'Tasapainoinen jälki- ja ilmavainu': 'Balanced ground and air scenting',
  'Erittäin jälkitarkka (nenä maassa)': 'Close ground-trailing (nose down)',

  'Vauhdikas': 'Fast-paced',
  'Reipas perusvauhti': 'Brisk steady pace',
  'Rauhallinen ja varma': 'Calm and measured',
  'Verkkainen': 'Unhurried',

  'Erittäin varma pysymään uralla': 'Very sure to stay on the line',
  'Vakaa ja luotettava': 'Steady and dependable',
  'Kohtalainen, yliheittoja sattuu': 'Moderate, prone to overshooting turns',
  'Hapuileva tiukoissa käännöksissä': 'Tentative on sharp turns',

  'Erinomainen hukkien selvittäjä': 'Exceptional check solver',
  'Varma ja järjestelmällinen': 'Steady and methodical',
  'Selvittää helpoimmat hukat': 'Solves straightforward checks',
  'Hakee vielä rutiinia hukilla': 'Still building check-work routine',

  'Erinomainen tie- ja ojatyöskentelijä': 'Exceptional road and ditch worker',
  'Varma kovilla alustoilla': 'Steady on hard surfaces',
  'Selvittää lyhyet tieosuudet': 'Handles short road sections',
  'Vaikeuksissa teillä ja ojissa': 'Struggles on roads and ditches',

  'Herkkähaukkuinen': 'Free-tongued (loose)',
  'Maltillinen herättelijä': 'Measured cold-trailer',
  'Tiukahko, haukkuu vain tuoretta': 'Tight-voiced, barks mostly on fresh scent',
  'Erittäin tiukka': 'Very tight-voiced',

  'Erittäin kuuluva ja sointuva haukku': 'Very far-carrying, resonant voice',
  'Hyvin kuuluva ja miellyttävä ääni': 'Clear, pleasant carrying voice',
  'Kohtalainen kuuluvuus': 'Moderate audibility',

  'Erittäin kertova, erottelee etäisyyden': 'Highly expressive, conveys quarry gap',
  'Kertova ja rytmikäs': 'Expressive and rhythmic',
  'Yksitoikkoisempi äänenanto': 'More monotonous delivery',

  'Täysin rehellinen ilman löysyyttä': 'Completely honest with zero looseness',
  'Luotettava, harvoin ylilyöntejä': 'Trustworthy, rarely over-gives tongue',
  'Alttiimpi haku- tai ajolöysyydelle': 'More prone to search or drive looseness',

  'Periksiantamaton työmyyrä': 'Relentless worker',
  'Sitkeä ja innokas': 'Persistent and eager',
  'Kelvollinen työinto': 'Decent working drive',
  'Luovuttaa herkemmin pitkällä hukalla': 'Gives up sooner on long checks',

  'Erittäin ohjaajahakuinen': 'Very handler-responsive',
  'Tottelee kutsua hyvin': 'Obeys recall well',
  'Kuulee kutsun hausta, ajossa itsepäinen': 'Recalls from search, stubborn in drive',
  'Vahvatahtoinen ja itsepäinen': 'Strong-willed and independent',

  'Erinomainen, kestää kovat pakkaset': 'Excellent, thrives in bitter frost',
  'Hyvä talvikestävyys': 'Good winter hardiness',
  'Normaali, kova pakkanen rasittaa': 'Standard, bitter frost tires faster',

  'Äärimmäisen korkea, pedon haju vie voiton jäniksestä': 'Extreme, predator scent easily overrides hare',
  'Korkea, syttyy ketulle ja supille': 'High, eagerly takes fox and raccoon dog',
  'Kohtalainen, pysäyttää supin': 'Moderate, holds raccoon dogs at bay',
  'Vähäinen, keskittyy lähinnä jänikseen': 'Low, mostly sticks to hares',
  'Erittäin pieni, ohittaa pedotkin': 'Very low, ignores predators',
};

const HARE_NAME_EN: Record<string, string> = {
  'Haapamäen jänis': 'Haapamäki Hare',
  'Korvensuon vanha uros': 'Korvensuo Old Buck',
  'Ristisalon naaras': 'Ristisalo Doe',
  'Kalliorinteen nuori jänis': 'Kalliorinne Young Hare',
  'Sammalkorven jänis': 'Sammalkorpi Hare',
  'Alapellon kulkija': 'Alapelto Roamer',
  'Alapellon rusakko': 'Alapelto European Hare',
  'Rantapellon uros': 'Rantapelto Buck',
  'Peltotien rusakko': 'Peltotie European Hare',
  'Kyläaukean naaras': 'Kyläaukea Doe',
  'Ojanvarren kulkija': 'Ditchside Roamer',
  'Kesantopellon rusakko': 'Fallow-Field European Hare',
  'Kalliorinteen kettu': 'Kalliorinne Red Fox',
  'Alapellon punaturkki': 'Alapelto Red Fox',
  'Korvensuon kettu': 'Korvensuo Red Fox',
  'Ojanvarren supikoira': 'Ditchbank Raccoon Dog',
  'Kuusikon tuhisija': 'Spruce-Stand Raccoon Dog',
  'Ladonlaidan supi': 'Barn-Edge Raccoon Dog',
  'Rummun supikoira': 'Culvert Raccoon Dog',
};

const DIR_TO_EN: Record<string, string> = {
  itään: 'east',
  kaakkoon: 'southeast',
  etelään: 'south',
  lounaaseen: 'southwest',
  länteen: 'west',
  luoteeseen: 'northwest',
  pohjoiseen: 'north',
  koilliseen: 'northeast',
};

const DIR_FROM_EN: Record<string, string> = {
  Pohjoisesta: 'From north',
  Koillisesta: 'From northeast',
  Idästä: 'From east',
  Kaakosta: 'From southeast',
  Etelästä: 'From south',
  Lounaasta: 'From southwest',
  Lännestä: 'From west',
  Luoteesta: 'From northwest',
};

const DIR_AT_EN: Record<string, string> = {
  Vieressä: 'Right nearby',
  Idässä: 'East',
  Kaakossa: 'Southeast',
  Etelässä: 'South',
  Lounaassa: 'Southwest',
  Lännessä: 'West',
  Luoteessa: 'Northwest',
  Pohjoisessa: 'North',
  Koillisessa: 'Northeast',
};

const TERRAIN_LOWER_TO_EN: Record<string, string> = Object.fromEntries(
  (Object.keys(TERRAIN_TABLE) as TerrainType[]).map((k) => [
    TERRAIN_TABLE[k].nameFi.toLowerCase(),
    TERRAIN_EN[k].toLowerCase(),
  ])
);

const SOUND_LABEL_EN: Record<string, string> = {
  'Hyvä kuuluvuus': 'Good audibility',
  'Kohtalainen kuuluvuus': 'Moderate audibility',
  'Vaimentava peitteisyys': 'Muffling cover',
};

const CORRIDOR_LABEL_EN: Record<string, string> = {
  'Lammen / vesistön ranta': 'Pond / shoreline edge',
  'Pihapiirin ja rakennuksen reunama': 'Building / yard perimeter',
  'Rautatien penkka / ylityslinja': 'Railway embankment / crossing line',
  'Päätien reuna / ylityslinja': 'Highway edge / crossing line',
  'Peltotien reuna / ylityslinja': 'Farm track edge / crossing line',
  'Metsätien ylityslinja': 'Forest road crossing line',
  'Polku-ura lähistöllä': 'Path corridor nearby',
  'Ojanvarsi / ylityskohta': 'Ditch bank / crossing point',
  'Metsän ja pellon reuna': 'Forest & field edge',
  'Taimikon reuna avaraan maastoon': 'Sapling edge facing open terrain',
};

const FRESHNESS_EN: Record<string, string> = {
  'Ei havaintoa': 'No sighting',
  'Hyvin tuore jälki': 'Very fresh track',
  'Tuoreehko aamujälki': 'Fairly fresh morning track',
  Yöjälki: 'Overnight trail',
  'Vanha yöjälki': 'Old overnight trail',
  'Kulunut vanha jälki': 'Faint old track',
};

const SPECIES_HINT_EN: Record<string, string> = {
  'Kapeampi, terävämpi käpäläjälki (rusakko)': 'Narrower, sharper paw print (European hare)',
  'Leveä lumikenkäjälki (metsäjänis)': 'Wide snowshoe-like print (mountain hare)',
  'Suoraviivainen helminauhajälki (kettu)': 'Straight beaded line of tracks (red fox)',
  'Pieni töpöttävä käpäläjälki kahden tassun parina (supikoira)': 'Small trotting paired paw prints (raccoon dog)',
};

const SHOT_QUALITY_EN: Record<string, string> = {
  'Koira ampumalinjalla!': 'Hound in line of fire!',
  'Erittäin hyvä hollipaikka': 'Excellent stand shot',
  'Hyvä ampumatilanne': 'Good shot opportunity',
  'Pitkä tai peitteinen hollipaikka': 'Long or covered shot',
  'Äärirajoilla (> 40 m)': 'Extreme range (> 40 m)',
};

const LOSS_REASON_EN: Record<string, string> = {
  'Ylösottopaikalta ei löytynyt jatkojälkeä': 'No continuing trail found from the jump spot',
  'Jälki katkesi tai heikkeni yli koiran vainukynnyksen': 'Trail broke or faded below the hound’s scent threshold',
  'Jälki katosi tiellä': 'Trail faded on the highway',
  'Jälki katosi metsätiellä': 'Trail faded on the forest road',
  'Jälki katosi peltotiellä': 'Trail faded on the farm track',
  'Jälki katosi ratapenkalla': 'Trail faded on the railway embankment',
  'Jälki katkesi ojan ylityksessä': 'Trail broke at a ditch crossing',
  'Jäniksen paluuperä ja sivuloikka katkaisivat jäljen': 'Hare’s double-back and side-leap broke the trail',
  'Sivuloikka suon laidassa': 'Side-leap along the bog edge',
  'Sade huuhtoi jäljen tiellä': 'Rain washed the trail off the road',
};

export function getMapPresetLoc(id: MapPresetId, lang: Language, fallbackNameFi: string, fallbackSubFi: string, fallbackDescFi: string) {
  if (lang === 'fi') {
    return { name: fallbackNameFi, subtitle: fallbackSubFi, description: fallbackDescFi };
  }
  return MAP_EN[id] ?? { name: fallbackNameFi, subtitle: fallbackSubFi, description: fallbackDescFi };
}

export function getWeatherLoc(id: string, lang: Language, fallbackNameFi: string, fallbackDescFi: string) {
  if (lang === 'fi') {
    return { name: fallbackNameFi, description: fallbackDescFi };
  }
  return WEATHER_EN[id] ?? { name: fallbackNameFi, description: fallbackDescFi };
}

export function getTerrainNameLoc(terrain: TerrainType, lang: Language): string {
  return lang === 'fi' ? TERRAIN_TABLE[terrain].nameFi : TERRAIN_EN[terrain];
}

export function getDogModeNameLoc(mode: DogStateMode, lang: Language, fallbackFi: string): string {
  return lang === 'fi' ? fallbackFi : DOG_MODE_EN[mode] ?? fallbackFi;
}

export function getHareBehaviorLoc(behavior: HareBehaviorState, lang: Language): string {
  return lang === 'fi' ? behavior : HARE_BEHAVIOR_EN[behavior] ?? behavior;
}

export function getDogBreedLoc(breed: string, lang: Language): string {
  if (lang === 'fi') return breed;
  if (breed === 'Suomenajokoira') return 'Finnish Hound';
  if (breed === 'Venäjänajokoira') return 'Russian Hound';
  return breed;
}

export function getDogDescriptionLoc(traits: DogTraits, lang: Language): string {
  const fi = traits.descriptionFi ?? '';
  if (lang === 'fi' || !fi) return fi;
  if (traits.id && DOG_DESC_EN[traits.id]) return DOG_DESC_EN[traits.id];
  if (fi === TRAINEE_DESC_FI) return TRAINEE_DESC_EN;
  if (fi === RUSSIAN_TRAINEE_DESC_FI) return RUSSIAN_TRAINEE_DESC_EN;
  return fi;
}

export function getExperienceLevelLoc(exp: number, lang: Language): string {
  const fi = describeExperienceLevelFi(exp);
  if (lang === 'fi') return fi;
  return EXP_LEVEL_EN[fi] ?? fi;
}

export function getDogSkillsLoc(traits: DogTraits, lang: Language): { key: string; label: string; rating: string }[] {
  const items = describeDogSkills(traits);
  if (lang === 'fi') {
    return items.map((it) => ({ key: it.key, label: it.labelFi, rating: it.ratingFi }));
  }
  return items.map((it) => ({
    key: it.key,
    label: SKILL_LABEL_EN[it.key] ?? it.labelFi,
    rating: SKILL_RATING_EN[it.ratingFi] ?? it.ratingFi,
  }));
}

export function getScenarioLoc(id: TestScenarioId, lang: Language, fallbackNameFi: string, fallbackDescFi: string) {
  if (lang === 'fi') return { name: fallbackNameFi, description: fallbackDescFi };
  return SCENARIO_EN[id] ?? { name: fallbackNameFi, description: fallbackDescFi };
}

export function getHareNameLoc(nameFi: string, lang: Language): string {
  if (lang === 'fi') return nameFi;
  return HARE_NAME_EN[nameFi] ?? nameFi;
}

export function getHareSpeciesLoc(species: HareSpecies | undefined, lang: Language): string {
  if (species === 'RUSAKKO') {
    return lang === 'en' ? 'European hare' : 'Rusakko';
  }
  if (species === 'KETTU') {
    return lang === 'en' ? 'Red fox' : 'Kettu';
  }
  if (species === 'SUPIKOIRA') {
    return lang === 'en' ? 'Raccoon dog' : 'Supikoira';
  }
  return lang === 'en' ? 'Mountain hare' : 'Metsäjänis';
}

export function formatDurationLoc(seconds: number, lang: Language): string {
  if (lang === 'fi') return formatDuration(seconds);
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min ${sec} s`;
  return `${sec} s`;
}

export function getWindDirectionLoc(rad: number, lang: Language): string {
  const fi = getWindDirectionNameFi(rad);
  if (lang === 'fi') return fi;
  return DIR_FROM_EN[fi] ?? fi;
}

export function getCompassAtLoc(fiDir: string, lang: Language): string {
  if (lang === 'fi') return fiDir;
  return DIR_AT_EN[fiDir] ?? fiDir;
}

export function getMoveDirectionLoc(fiMoveSummary: string, lang: Language): string {
  if (lang === 'fi') return fiMoveSummary;
  if (fiMoveSummary === 'Kytkettynä') return 'On leash';
  if (fiMoveSummary === 'Pyörii paikallaan') return 'Circling in place';
  if (fiMoveSummary === 'Paikallaan') return 'Stationary';
  const m = /^Suunta (.+)$/.exec(fiMoveSummary);
  if (m) {
    return `Heading ${DIR_TO_EN[m[1]] ?? m[1]}`;
  }
  return fiMoveSummary;
}

export function getPassAssessmentLoc(a: PassAssessment, lang: Language) {
  if (lang === 'fi') {
    return {
      terrainName: a.terrainNameFi,
      soundLabel: a.soundLabelFi,
      nearCorridorLabel: a.nearCorridorLabelFi,
      summary: a.summaryFi,
    };
  }
  const terrainName = TERRAIN_EN[a.terrain] ?? a.terrainNameFi;
  const soundLabel = SOUND_LABEL_EN[a.soundLabelFi] ?? a.soundLabelFi;
  const nearCorridorLabel = a.nearCorridorLabelFi
    ? CORRIDOR_LABEL_EN[a.nearCorridorLabelFi] ?? a.nearCorridorLabelFi
    : null;
  const parts = [terrainName, `sight ~${a.visibilityRangeM} m`, soundLabel.toLowerCase()];
  if (nearCorridorLabel) parts.push(nearCorridorLabel.toLowerCase());
  return {
    terrainName,
    soundLabel,
    nearCorridorLabel,
    summary: `${parts.join(' · ')}.`,
  };
}

export function getTrackInspectionLoc(res: TrackInspectionResult, lang: Language) {
  if (lang === 'fi') {
    return {
      summary: res.summaryFi,
      freshnessLabel: res.freshnessLabelFi,
      directionHint: res.directionHintFi,
      speciesHint: res.speciesHintFi,
    };
  }
  let summary = res.summaryFi;
  if (res.summaryFi === 'Maastossa ei erotu jäniksen jälkiä tällä kohdalla.') {
    summary = 'No hare tracks visible at this spot.';
  } else {
    const m = /^Löytyi (\d+) jälkipainallusta \((.+)\)\.$/.exec(res.summaryFi);
    if (m) {
      const terrainEn = TERRAIN_LOWER_TO_EN[m[2]] ?? m[2];
      summary = `Found ${m[1]} track impressions (${terrainEn}).`;
    }
  }

  const freshnessLabel = FRESHNESS_EN[res.freshnessLabelFi] ?? res.freshnessLabelFi;

  let directionHint = res.directionHintFi;
  if (res.directionHintFi === 'Risteäviä jälkiä, suunta epävarma') {
    directionHint = 'Crossing tracks, direction uncertain';
  } else {
    const dm = /^Kulku suuntaan (.+)$/.exec(res.directionHintFi);
    if (dm) {
      directionHint = `Heading ${DIR_TO_EN[dm[1]] ?? dm[1]}`;
    }
  }

  const speciesHint = res.speciesHintFi ? SPECIES_HINT_EN[res.speciesHintFi] ?? res.speciesHintFi : undefined;

  return { summary, freshnessLabel, directionHint, speciesHint };
}

export function getShotQualityLoc(labelFi: string, lang: Language): string {
  if (lang === 'fi') return labelFi;
  return SHOT_QUALITY_EN[labelFi] ?? labelFi;
}

export function getLossReasonLoc(reasonFi: string, lang: Language): string {
  if (lang === 'fi') return reasonFi;
  return LOSS_REASON_EN[reasonFi] ?? reasonFi;
}

export function getPassNameLoc(name: string, lang: Language): string {
  if (lang === 'fi') return name;
  const m = /^Passi (\d+)$/.exec(name);
  return m ? `Stand ${m[1]}` : name;
}

export function getMarkerLabelLoc(label: string, lang: Language): string {
  if (lang === 'fi') return label;
  const exact: Record<string, string> = {
    'Kaato (haavakko)': 'Harvest (wounded)',
    'Kaato (koira löysi)': 'Harvest (hound found)',
    'Kaato (supikoira)': 'Dispatched (raccoon dog)',
    'Supikoira hoidettu': 'Raccoon dog handled',
    'Supikoira (koira lopetti)': 'Raccoon dog (hound finished)',
    'Supikoira (koira otti kiinni)': 'Raccoon dog (hound caught)',
    Kaato: 'Clean kill',
    Haavakko: 'Wounded',
    Ohilaukaus: 'Miss',
    Rusakkohavainto: 'European hare sighting',
    Jänishavainto: 'Mountain hare sighting',
    Kettuhavainto: 'Red fox sighting',
    Supikoirahavainto: 'Raccoon dog sighting',
    Merkintä: 'Marker',
    ...FRESHNESS_EN,
  };
  return exact[label] ?? label;
}

function translateWeatherNameInText(nameFi: string): string {
  for (const [, v] of Object.entries(WEATHER_EN)) {
    if (nameFi === v.name) return v.name;
  }
  const map: Record<string, string> = {
    'Kuulas syysaamu': WEATHER_EN.kuulas_syysaamu.name,
    'Ensilumi ja pikkupakkanen': WEATHER_EN.ensilumi.name,
    'Sateinen lokakuu': WEATHER_EN.sateinen_lokakuu.name,
    'Kireä pakkasaamu': WEATHER_EN.kirea_pakkanen.name,
    'Tuulinen marraskuu': WEATHER_EN.tuulinen_marraskuu.name,
    'Lämmin loppukesän aamu': WEATHER_EN.career_aug_warm.name,
    'Sateinen syyspäivä': WEATHER_EN.career_oct_rain.name,
    'Tuulinen loppusyksy': WEATHER_EN.career_nov_wind.name,
    'Poutainen talviaamu': WEATHER_EN.career_winter_crisp.name,
    'Kevättalven hankikeli': WEATHER_EN.career_late_winter.name,
  };
  return map[nameFi] ?? nameFi;
}

export function getWeatherNameFromFi(nameFi: string, lang: Language): string {
  if (lang === 'fi') return nameFi;
  return translateWeatherNameInText(nameFi);
}

/**
 * Translates canonical Finnish simulation messages, shot records, event logs,
 * and kennel diary improvement notes dynamically for display in English.
 */
export function translateSimText(textFi: string, lang: Language): string {
  if (lang === 'fi' || !textFi) return textFi;

  if (textFi.startsWith('Automaattilaukaus: ')) {
    const inner = textFi.slice('Automaattilaukaus: '.length);
    return `Auto-shot: ${translateSimText(inner, lang)}`;
  }

  // 1. Exact static strings
  const exactMap: Record<string, string> = {
    'Testitilanne: Koira laskettu irti yöjäljen tuntumaan.': 'Scenario: Hound released near an overnight trail.',
    'Testitilanne: Koira lähestyy makuulla olevaa jänistä.': 'Scenario: Hound approaching a bedded hare.',
    'Testitilanne: Jänis teki paluuperän ja sivuloikan.': 'Scenario: Hare made a double-back and side-leap.',
    'Testitilanne: Jänis nousi metsätielle.': 'Scenario: Hare ran onto a forest road.',
    'Testitilanne: Kutsuit väsyneen koiran luoksesi.': 'Scenario: You recalled the tired hound.',
    'Hämärä laskeutui metsään. Metsästyspäivä päättyi.': 'Dusk fell over the forest. The hunting day has ended.',
    'Tilanne meni ohi — jänis katosi näkyvistä.': 'Opportunity passed — the hare vanished from sight.',
    'Tilanne meni ohi — kettu katosi näkyvistä.': 'Opportunity passed — the red fox vanished from sight.',
    'Tilanne meni ohi — supikoira katosi näkyvistä.': 'Opportunity passed — the raccoon dog vanished from sight.',
    'Tilanne meni ohi — riista katosi näkyvistä.': 'Opportunity passed — the quarry vanished from sight.',
    'Tilanne meni ohi — jänis etääntyi ampumaetäisyyden ulkopuolelle.': 'Opportunity passed — the hare moved out of shooting range.',
    'Tilanne meni ohi — kettu etääntyi ampumaetäisyyden ulkopuolelle.': 'Opportunity passed — the red fox moved out of shooting range.',
    'Tilanne meni ohi — supikoira etääntyi ampumaetäisyyden ulkopuolelle.': 'Opportunity passed — the raccoon dog moved out of shooting range.',
    'Annoit jäniksen mennä ampumatta.': 'You let the hare pass without shooting.',
    'Annoit ketun mennä ampumatta.': 'You let the fox pass without shooting.',
    'Annoit supikoiran mennä ampumatta.': 'You let the raccoon dog pass without shooting.',
    'Lopetit seisontahaukussa olleen supikoiran. Koira vapautui jatkamaan hakua.':
      'Dispatched the bayed raccoon dog. The hound resumed searching.',
    'Lopetit seisontahaukussa olleen supikoiran ilman asetta. Koira vapautui jatkamaan koetta.':
      'Dispatched the bayed raccoon dog without a firearm. Hound resumed the trial.',
    'Päästit seisontahaukussa olleen supikoiran karkuun. Koira vapautui jatkamaan hakua.':
      'Released and chased away the bayed raccoon dog. The hound resumed searching.',
    'Päätit metsästyspäivän.': 'You ended the hunting day.',
    'Päätit ajokokeen ja tuomarit kokosivat koepöytäkirjan.':
      'You ended the trial and the judges compiled the scorecard.',
    'Siirryit tuomariryhmän kanssa uuteen maastonkohtaan 2. erää varten.':
      'Relocated with the judging panel to a fresh terrain sector for Heat 2.',
    'Koira kuuli kutsun ja kääntyi palaamaan.': 'Hound heard the recall and turned to return.',
    'Maastossa ei erotu jäniksen jälkiä tällä kohdalla.': 'No hare tracks visible at this spot.',
    'Haku sai lisää varmuutta ja laajuutta.': 'Search gained extra confidence and range.',
    'Vainun käyttö ja yöjäljen selvitys terävöityivät.': 'Scenting and night-trail work sharpened.',
    'Ajovarmuus ja uralla pysyminen paranivat.': 'Drive steadiness and line-holding improved.',
    'Hukkatyöskentely sai lisää järjestelmällisyyttä.': 'Check work became more methodical.',
    'Tie- ja ojatyöskentely sai lisää varmuutta.': 'Road and ditch work gained extra steadiness.',
    'Haukun kertovuus ja ajon rytmin erottelu tarkentuivat.': 'Voice expressiveness and pace tracking sharpened.',
    'Äänenannon rehellisyys ja jäljen varmistus paranivat.': 'Voice honesty and track verification improved.',
    'Sitkeys ja fyysinen kestävyys vahvistuivat.': 'Grit and physical stamina grew stronger.',
    'Yhteistyö ja kuuliaisuus paranivat.': 'Cooperation and responsiveness improved.',

    // Ajokoe (AJOK) tuomarin lokit, sulkusyyt ja lausunnot
    'Tuomari: Koira ajaa kettua jäniskokeessa! Kutsu koira pois ennen 30 minuutin sulkurajaa.':
      'Judge: Hound is driving a red fox in a hare trial! Recall before the 30-minute disqualification limit.',
    'Tuomari: Kettuajo lähestyy 20 minuuttia — kutsu koira heti pois tai koe suljetaan 30 minuutissa!':
      'Judge: Fox drive approaching 20 minutes — recall immediately or the trial ends at 30 minutes!',
    'Tuomari: Koira jäi supikoiran seisontahaukkuun — hakuaika ja koe pysäytetty (keskeytys), kunnes supikoira on hoidettu.':
      'Judge: Hound is baying a raccoon dog — trial and search clock paused until the raccoon dog is handled.',
    'Tuomari: Supikoira hoidettu — koe ja hakuaika jatkuvat.':
      'Judge: Raccoon dog handled — trial and search clock resumed.',
    'Tuomari: Koira jäi supikoiran seisontahaukkuun. Kutsu koira pois jatkaaksesi jäniskoetta.':
      'Judge: Hound stopped to bay a raccoon dog. Recall it to resume the hare trial.',
    'Tuomari: 1. erän haku alkoi (kokonaishakuaika 240 min).':
      'Judge: Heat 1 search started (240 min total search budget).',
    'Tuomari: 240 minuutin kokonaishakuaika kului umpeen. Koe päättyi.':
      'Judge: 240-minute total search budget expired. Trial ended.',
    'Tuomari: Koira nosti 1. erässä jo ajetun saman jäniksen — kytke ja siirry uuteen maastonkohtaan toista erää varten.':
      'Judge: Hound jumped the same hare driven in Heat 1 — leash and relocate to a fresh sector for Heat 2.',
    'Tuomari: 1. ajoerä alkoi! Erän enimmäisaika on 120 minuuttia.':
      'Judge: Heat 1 drive started! Maximum heat duration is 120 minutes.',
    'Tuomari: 2. ajoerä alkoi! Erän enimmäisaika on 120 minuuttia.':
      'Judge: Heat 2 drive started! Maximum heat duration is 120 minutes.',
    'Tuomari: 2. erä päätetty. Koe on päättynyt.': 'Judge: Heat 2 ended. Trial is complete.',
    'Tuomari: 2. erä päättyi hukkaan. Koe on päättynyt.': 'Judge: Heat 2 ended on a loss. Trial is complete.',
    'Tuomari: Koira kytketty 1. erän jälkeen. Siirry 2. erän maastoon ja laske koira irti.':
      'Judge: Hound leashed after Heat 1. Relocate to the Heat 2 sector and release.',
    'Väärän riistan (ketun) ajo ylitti 30 minuuttia.': 'Wrong-game (red fox) drive exceeded 30 minutes.',
    'Koira jäi supikoiran seisontahaukkuun yli 15 minuutiksi eikä irronnut kokeeseen.':
      'Hound stayed baying a raccoon dog over 15 minutes without returning to the trial.',
    'Koira suljettiin vakavan hakulöysyyden vuoksi (10 tappiopistettä).':
      'Hound disqualified for severe search looseness (10 penalty pts).',
    'Koira suljettiin vakavan ajolöysyyden vuoksi (10 tappiopistettä).':
      'Hound disqualified for severe drive looseness (10 penalty pts).',
    'Hakuaika (240 min) päättyi': 'Search budget (240 min) expired',
    'Ohjaaja kytki koiran erältä': 'Handler leashed hound off heat',
    'Koira luopui hukalta ja siirtyi uuteen hakuun': 'Hound quit loss and resumed search',
    '120 min eräaika täyttyi': '120 min heat limit reached',
    'Koe päätetty': 'Trial ended',
    'Kaksi täysipainoista ajoerää erinomaisella varmuudella.':
      'Two full-length drive heats completed with outstanding reliability.',
    'Kokeessa ei saavutettu hyväksyttyä jäniksen ajoerää.':
      'No approved hare drive heat was achieved during the trial.',
    'Äänenanto täysin rehellistä ilman löysyyshavaintoja.':
      'Completely honest voice throughout with no looseness faults.',
    'Kuuluva ja soinnukas haukku kertoi ajon kulun selkeästi.':
      'Far-carrying, resonant voice communicated the drive line clearly.',
    'Koira osoitti kiinnostusta myös ketun jäljelle kokeen aikana.':
      'Hound also showed interest in a red fox trail during the trial.',
  };
  if (exactMap[textFi]) return exactMap[textFi];

  // 2. Arrival log
  let m = /^Saavuit metsästysalueelle \(([^,]+), ([^)]+)\)\. Koira on kytkettynä\.$/.exec(textFi);
  if (m) {
    return `Arrived at the hunting grounds (${m[1]}, ${translateWeatherNameInText(m[2])}). Hound is on leash.`;
  }

  m = /^Saavuit koemaastoon \(([^,]+), ([^)]+)\)\. Ajokoe \(AJOK\) alkaa kytketyllä koiralla\.$/.exec(textFi);
  if (m) {
    return `Arrived at the trial grounds (${m[1]}, ${translateWeatherNameInText(m[2])}). AJOK trial begins with hound on leash.`;
  }

  m = /^Tuomari \(SULKU\): (.+)$/.exec(textFi);
  if (m) {
    return `Judge (DISQUALIFIED): ${translateSimText(m[1], 'en')}`;
  }

  m = /^Koe suljettu: (.+)$/.exec(textFi);
  if (m) {
    return `Trial disqualified: ${translateSimText(m[1], 'en')}`;
  }

  m = /^Tuomari: 1\. erä päätetty \((\d+) min ajoa\)\. Voit nyt siirtyä ja laskea 2\. erään\.$/.exec(textFi);
  if (m) {
    return `Judge: Heat 1 ended (${m[1]} min drive). You may now relocate and release for Heat 2.`;
  }

  m = /^Tuomari: 1\. erä päättyi hukkaan \((\d+) min hyväksyttyä ajoa\)\. Koira siirtyi 2\. erän hakuun\.$/.exec(textFi);
  if (m) {
    return `Judge: Heat 1 ended on a loss (${m[1]} min approved drive). Hound switched to Heat 2 search.`;
  }

  m = /^Tuomari: 1\. ajoerä täysi \((\d+) \/ 120 min\)! Kutsu koira kiinni siirtyäksesi 2\. erään\.$/.exec(textFi);
  if (m) {
    return `Judge: Heat 1 full (${m[1]} / 120 min)! Recall and leash to move to Heat 2.`;
  }

  m = /^Tuomari: 2\. ajoerä täysi \((\d+) \/ 120 min\)! Koe on päättynyt\.$/.exec(textFi);
  if (m) {
    return `Judge: Heat 2 full (${m[1]} / 120 min)! Trial is complete.`;
  }

  m = /^Tuomari: 2\. erän haku alkoi \(jäljellä olevaa hakuaikaa (\d+) min\)\.$/.exec(textFi);
  if (m) {
    return `Judge: Heat 2 search started (${m[1]} min search budget remaining).`;
  }

  m = /^Kaksi ajettavaa löytyi; hyväksyttyä ajoaikaa kertyi yhteensä (\d+) minuuttia\.$/.exec(textFi);
  if (m) {
    return `Two hares jumped; approved drive time totaled ${m[1]} minutes.`;
  }

  m = /^Yksi ylösotto, hyväksyttyä ajoaikaa (\d+) minuuttia\.$/.exec(textFi);
  if (m) {
    return `One jump achieved, with ${m[1]} minutes of approved drive time.`;
  }

  m = /^Äänenannossa huomauttamista: hakulöysyys -(\d+) p, ajolöysyys -(\d+) p\.$/.exec(textFi);
  if (m) {
    return `Voice faults noted: search looseness -${m[1]} pts, drive looseness -${m[2]} pts.`;
  }

  // 3. Sighting & shot messages
  m = /^Näköhavainto! (Metsäjänis|Rusakko|Kettu|Supikoira|Jänis) ylitti maastokohdan (\d+) metrin päässä\.$/.exec(textFi);
  if (m) {
    const spEn =
      m[1] === 'Rusakko'
        ? 'European hare'
        : m[1] === 'Kettu'
        ? 'Red fox'
        : m[1] === 'Supikoira'
        ? 'Raccoon dog'
        : m[1] === 'Metsäjänis'
        ? 'Mountain hare'
        : 'Hare';
    return `Visual sighting! ${spEn} crossed an opening ${m[2]} m away.`;
  }

  m = /^Ampumatilanne! (Metsäjänis|Rusakko|Kettu|Supikoira|Jänis) hollilla \((\d+) m, ([^)]+)\)\.$/.exec(textFi);
  if (m) {
    const spEn =
      m[1] === 'Rusakko'
        ? 'European hare'
        : m[1] === 'Kettu'
        ? 'Red fox'
        : m[1] === 'Supikoira'
        ? 'Raccoon dog'
        : m[1] === 'Metsäjänis'
        ? 'Mountain hare'
        : 'Hare';
    const tEn = TERRAIN_LOWER_TO_EN[m[3]] ?? m[3];
    return `Shot opportunity! ${spEn} in range (${m[2]} m, ${tEn}).`;
  }

  m = /^Puhdas kaato \((?:(metsäjänis|rusakko|kettu|supikoira), )?(\d+) m\)! (?:Jänis|Saalis) jäi paikalleen\.$/.exec(textFi);
  if (m) {
    if (m[1] === 'rusakko') return `Clean kill (European hare, ${m[2]} m)! Dropped on the spot.`;
    if (m[1] === 'kettu') return `Clean kill (red fox, ${m[2]} m)! Dropped on the spot.`;
    if (m[1] === 'supikoira') return `Clean kill (raccoon dog, ${m[2]} m)! Dropped on the spot.`;
    if (m[1] === 'metsäjänis') return `Clean kill (mountain hare, ${m[2]} m)! Dropped on the spot.`;
    return `Clean kill (${m[2]} m)! Dropped on the spot.`;
  }

  m = /^Haavakko \((\d+) m\)! (Jänis|Kettu|Supikoira) sai osuman ja pakeni tiheikköön\.$/.exec(textFi);
  if (m) {
    const subj = m[2] === 'Kettu' ? 'fox' : m[2] === 'Supikoira' ? 'raccoon dog' : 'hare';
    return `Wounded ${subj} (${m[1]} m)! The ${subj} was hit and bolted into thick cover.`;
  }

  m = /^Ohilaukaus \((\d+) m\)! (Jänis|Kettu|Supikoira) säikähti ja pakeni kovaa vauhtia\.$/.exec(textFi);
  if (m) {
    const subj = m[2] === 'Kettu' ? 'fox' : m[2] === 'Supikoira' ? 'raccoon dog' : 'hare';
    return `Missed shot (${m[1]} m)! The ${subj} spooked and fled at full speed.`;
  }

  m = /^Löysit haavoittuneen (jäniksen|ketun|supikoiran) \(([^)]+)\) tiheiköstä ja saalis varmistui\.$/.exec(textFi);
  if (m) {
    const subj = m[1] === 'ketun' ? 'fox' : m[1] === 'supikoiran' ? 'raccoon dog' : 'hare';
    return `Found the wounded ${subj} (${getHareNameLoc(m[2], 'en')}) in thick cover and recovered the bag.`;
  }

  // 4. Hunter commands & pass spots
  m = /^Laskit koiran \(([^)]+)\) irti hakuun\.$/.exec(textFi);
  if (m) return `Released ${m[1]} off-leash to search.`;

  m = /^Kutsuvat pillillä koiraa \(([^)]+)\) luokse\.$/.exec(textFi);
  if (m) return `Whistled to recall ${m[1]}.`;

  m = /^Koira on liian kaukana kytkettäväksi \((\d+) m\)\.$/.exec(textFi);
  if (m) return `Hound is too far to leash (${m[1]} m).`;

  m = /^Otit koiran \(([^)]+)\) kiinni ja kytkit hihnaan\.$/.exec(textFi);
  if (m) return `Caught ${m[1]} and put back on leash.`;

  m = /^Merkitsit passipaikan \(([^)]+)\): (.+)$/.exec(textFi);
  if (m) {
    const spotEn = getPassNameLoc(m[1], 'en');
    // translate summary segments if needed
    const parts = m[2].replace(/\.$/, '').split(' · ').map((part) => {
      if (TERRAIN_LOWER_TO_EN[part.toLowerCase()]) {
        const key = Object.keys(TERRAIN_EN).find((k) => TERRAIN_TABLE[k as TerrainType].nameFi === part) as TerrainType | undefined;
        return key ? TERRAIN_EN[key] : part;
      }
      const visM = /^näköetäisyys ~(\d+) m$/.exec(part);
      if (visM) return `sight ~${visM[1]} m`;
      const soundMatch = Object.entries(SOUND_LABEL_EN).find(([fi]) => fi.toLowerCase() === part);
      if (soundMatch) return soundMatch[1].toLowerCase();
      const corrMatch = Object.entries(CORRIDOR_LABEL_EN).find(([fi]) => fi.toLowerCase() === part);
      if (corrMatch) return corrMatch[1].toLowerCase();
      return part;
    });
    return `Marked stand (${spotEn}): ${parts.join(' · ')}.`;
  }

  // 5. Track inspection log
  m = /^(Löytyi \d+ jälkipainallusta \([^)]+\)\.) ([^.]+)\. ([^.]+)\.(?: ([^.]+)\.)?$/.exec(textFi);
  if (m) {
    const subM = /^Löytyi (\d+) jälkipainallusta \(([^)]+)\)\.$/.exec(m[1]);
    const sumEn = subM ? `Found ${subM[1]} track impressions (${TERRAIN_LOWER_TO_EN[subM[2]] ?? subM[2]}).` : m[1];
    const freshEn = FRESHNESS_EN[m[2]] ?? m[2];
    const dm = /^Kulku suuntaan (.+)$/.exec(m[3]);
    const dirEn = dm
      ? `Heading ${DIR_TO_EN[dm[1]] ?? dm[1]}`
      : m[3] === 'Risteäviä jälkiä, suunta epävarma'
      ? 'Crossing tracks, direction uncertain'
      : m[3];
    const spEn = m[4] ? ` ${SPECIES_HINT_EN[m[4]] ?? m[4]}.` : '';
    return `${sumEn} ${freshEn}. ${dirEn}.${spEn}`;
  }

  // 6. Dog AI events
  m = /^Hukka: (.+)\.$/.exec(textFi);
  if (m) return `Check / loss: ${LOSS_REASON_EN[m[1]] ?? m[1]}.`;

  m = /^(.+) saapui kaadolle ja kääntyy palaamaan\.$/.exec(textFi);
  if (m) return `${m[1]} reached the downed quarry and is turning back.`;

  m = /^(.+) löysi haavoittuneen (jäniksen|ketun|supikoiran) ja saalis varmistui!$/.exec(textFi);
  if (m) {
    const subj = m[2] === 'ketun' ? 'fox' : m[2] === 'supikoiran' ? 'raccoon dog' : 'hare';
    return `${m[1]} found the wounded ${subj} and secured the recovery!`;
  }

  m = /^(.+) jatkaa työskentelyä kutsusta huolimatta\.$/.exec(textFi);
  if (m) return `${m[1]} keeps working despite the recall.`;

  m = /^(.+) sai näköhavainnon ja nosti (?:jäniksen|riistan) ylös!$/.exec(textFi);
  if (m) return `${m[1]} spotted and jumped the quarry!`;

  m = /^(.+) osui aivan tuoreelle jäljelle\.$/.exec(textFi);
  if (m) return `${m[1]} struck a steaming-hot trail.`;

  m = /^(.+) löysi yöjäljen \(ikä ~(\d+) min\)\.$/.exec(textFi);
  if (m) return `${m[1]} found a night trail (age ~${m[2]} min).`;

  m = /^(.+) nosti (?:jäniksen|riistan) makuulta!$/.exec(textFi);
  if (m) return `${m[1]} jumped the quarry from its bed!`;

  m = /^(.+) sai ajetun (?:jäniksen|riistan) jäljen alle 5 min iässä ja jatkoi ajohaukkua\.$/.exec(textFi);
  if (m) return `${m[1]} recovered the chased trail under 5 min old and resumed drive barking.`;

  m = /^(.+) otti kuuman jäljen ja nosti (?:jäniksen|riistan)\.$/.exec(textFi);
  if (m) return `${m[1]} took a hot trail and jumped the quarry.`;

  m = /^(.+) alkoi kiertää aluetta vauhdilla ilmavainulla \("remuaminen"\)\.$/.exec(textFi);
  if (m) return `${m[1]} began briskly quartering the area by air scent.`;

  m = /^(.+) palasi tarkempaan yöjäljen selvitykseen\.$/.exec(textFi);
  if (m) return `${m[1]} returned to closer ground-trailing on the night trail.`;

  m = /^(.+) ei päässyt yöjäljellä eteenpäin ja laajentaa hakua löytääkseen jatkon\.$/.exec(textFi);
  if (m) return `${m[1]} stalled on the cold night trail and is widening its search to find a continuation.`;

  m = /^(.+) löysi yöjäljelle jatkon ja jatkaa selvitystä\.$/.exec(textFi);
  if (m) return `${m[1]} found a continuation of the night trail and resumes trailing.`;

  m = /^(.+) ei löytänyt yöjäljelle jatkoa laajennuksellakaan ja aloitti uuden haun\.$/.exec(textFi);
  if (m) return `${m[1]} found no continuation on the widened search and started a fresh search.`;

  m = /^(.+) jätti kylmenneen yöjäljen ja siirtyi hakuun\.$/.exec(textFi);
  if (m) return `${m[1]} left the cold night trail and resumed searching.`;

  m = /^(.+) on täydessä ajossa!$/.exec(textFi);
  if (m) return `${m[1]} is in full drive!`;

  m = /^(.+) etenee nyt kylmenneellä jäljellä äänettä\.$/.exec(textFi);
  if (m) return `${m[1]} is now working a cold trail silently.`;

  m = /^(.+) aloitti hukkatyöskentelyn\.$/.exec(textFi);
  if (m) return `${m[1]} began working the loss.`;

  m = /^(.+) selvitti hukan (\d+) sekunnissa ja jatkaa ajoa haukulla!$/.exec(textFi);
  if (m) return `${m[1]} solved the loss in ${m[2]} seconds and continues driving with voice!`;

  m = /^(.+) selvitti hukan (\d+) sekunnissa ja seuraa kylmennyttä jälkeä\.$/.exec(textFi);
  if (m) return `${m[1]} solved the loss in ${m[2]} seconds and follows the cooled trail.`;

  m = /^(.+) nosti piilotelleen jäniksen uudelleen ajoon!$/.exec(textFi);
  if (m) return `${m[1]} jumped the hiding hare back into drive!`;

  m = /^(.+) ei selvittänyt hukkaa ja jatkoi itsenäistä hakua\.$/.exec(textFi);
  if (m) return `${m[1]} gave up the loss and resumed independent search.`;

  m = /^(.+) luovutti pitkän hukan jälkeen ja lähti palaamaan\.$/.exec(textFi);
  if (m) return `${m[1]} quit after a long loss and started returning.`;

  m = /^(.+) palasi metsästäjän luokse ja on otettavissa kiinni\.$/.exec(textFi);
  if (m) return `${m[1]} returned to you and can now be leashed.`;

  m = /^(.+) jäi paikalleen tiheään seisontahaukkuun!$/.exec(textFi);
  if (m) return `${m[1]} stopped in steady stationary baying!`;

  m = /^(.+) pysäytti supikoiran \(([^)]+)\) seisontahaukkuun\.$/.exec(textFi);
  if (m) return `${m[1]} held the raccoon dog (${getHareNameLoc(m[2], 'en')}) at bay.`;

  m = /^(.+) kävi supikoiraan kiinni ja jatkoi hakua\.$/.exec(textFi);
  if (m) return `${m[1]} grabbed and dispatched the raccoon dog, then resumed searching.`;

  m = /^(.+) otti supikoiran kiinni ja jatkoi hakua\.$/.exec(textFi);
  if (m) return `${m[1]} caught the raccoon dog and resumed searching.`;

  m = /^(.+) rohkaistui saapumisestasi ja lopetti supikoiran itse!$/.exec(textFi);
  if (m) return `${m[1]} grew bold from your arrival and finished the raccoon dog itself!`;

  m = /^(.+) jätti pitkän seisontahaukun ja jatkoi hakua\.$/.exec(textFi);
  if (m) return `${m[1]} left the long baying standoff and resumed searching.`;

  m = /^(.+) vapautui seisontahaukusta ja jatkaa hakua\.$/.exec(textFi);
  if (m) return `${m[1]} cleared the baying standoff and resumed searching.`;

  m = /^(.+) vaihtoi kesken ajon ketun jäljelle!$/.exec(textFi);
  if (m) return `${m[1]} switched mid-drive onto a red fox trail!`;

  m = /^(.+) vaihtoi kesken ajon supikoiran jäljelle!$/.exec(textFi);
  if (m) return `${m[1]} switched mid-drive onto a raccoon dog trail!`;

  m = /^(.+) ajoi ketun luolaan \/ piiloon ja siirtyi uuteen hakuun\.$/.exec(textFi);
  if (m) return `${m[1]} drove the fox to ground in a den and resumed searching.`;

  // 7. Hare / predator AI dev events
  m = /^(.+) karkottui makuulta \((\d+) m päästä\)\.$/.exec(textFi);
  if (m) return `${getHareNameLoc(m[1], 'en')} flushed from its bed (${m[2]} m away).`;

  m = /^(.+) lähti liikkeelle tiheiköstä\.$/.exec(textFi);
  if (m) return `${getHareNameLoc(m[1], 'en')} slipped out of thick cover.`;

  m = /^(.+) lähti uudelleen liikkeelle piilosta\.$/.exec(textFi);
  if (m) return `${getHareNameLoc(m[1], 'en')} bolted again from hiding.`;

  m = /^(.+) väisti vastaan tulleen uhan sivuloikalla\.$/.exec(textFi);
  if (m) return `${getHareNameLoc(m[1], 'en')} evaded an oncoming threat with a side-leap.`;

  m = /^(.+) teki paluuperän ja (\d+) m sivuloikan\.$/.exec(textFi);
  if (m) return `${getHareNameLoc(m[1], 'en')} executed a double-back and ${m[2]} m side-leap.`;

  m = /^(.+) \(haavakko\) lyyhistyi tiheikköön\.$/.exec(textFi);
  if (m) return `${getHareNameLoc(m[1], 'en')} (wounded) collapsed into cover.`;

  m = /^(.+) pujahti suojaan luolaan \/ louhikkoon\.$/.exec(textFi);
  if (m) return `${getHareNameLoc(m[1], 'en')} slipped into a den / boulder refuge.`;

  m = /^(.+) pysähtyi kuuntelemaan tiheikköön\.$/.exec(textFi);
  if (m) return `${getHareNameLoc(m[1], 'en')} stopped to listen in thick cover.`;

  // 8. Kennel progression improvements
  m = /^Kokemustaso nousi: ([^→]+) → ([^.]+)\.$/.exec(textFi);
  if (m) {
    const before = EXP_LEVEL_EN[m[1].trim()] ?? m[1].trim();
    const after = EXP_LEVEL_EN[m[2].trim()] ?? m[2].trim();
    return `Experience level rose: ${before} → ${after}.`;
  }

  m = /^(.+) sai arvokasta metsästyskokemusta\.$/.exec(textFi);
  if (m) return `${m[1]} gained valuable hunting experience.`;

  const impMap: [RegExp, string][] = [
    [/^Haku kehittyi: (.+)\.$/, 'Search'],
    [/^Yöjälki ja vainu kehittyi: (.+)\.$/, 'Night trail & nose'],
    [/^Ajovarmuus kehittyi: (.+)\.$/, 'Line steadiness'],
    [/^Hukkatyöskentely kehittyi: (.+)\.$/, 'Check work'],
    [/^Tie- ja estetyöskentely kehittyi: (.+)\.$/, 'Road & obstacle work'],
    [/^Tottelevaisuus kehittyi: (.+)\.$/, 'Obedience'],
  ];
  for (const [re, label] of impMap) {
    const im = re.exec(textFi);
    if (im) {
      return `${label} improved: ${SKILL_RATING_EN[im[1]] ?? im[1]}.`;
    }
  }

  return textFi;
}

export function getTrialPhaseLoc(phase: TrialPhase, lang: Language): string {
  const fi: Record<TrialPhase, string> = {
    ODOTTAA_1_ERAA: 'Odottaa 1. erän laskua',
    HAKU_1: '1. erän haku',
    AJO_1: '1. ajoerä',
    KYTKEMINEN_1: '1. erä täysi — kytke koira',
    ODOTTAA_2_ERAA: 'Odottaa 2. erän siirtoa / laskua',
    HAKU_2: '2. erän haku',
    AJO_2: '2. ajoerä',
    VALMIS: 'Koe päättynyt',
    SULJETTU: 'Koe suljettu',
  };
  const en: Record<TrialPhase, string> = {
    ODOTTAA_1_ERAA: 'Ready for Heat 1 release',
    HAKU_1: 'Heat 1 search',
    AJO_1: 'Heat 1 drive',
    KYTKEMINEN_1: 'Heat 1 full — leash hound',
    ODOTTAA_2_ERAA: 'Ready for Heat 2 relocation / release',
    HAKU_2: 'Heat 2 search',
    AJO_2: 'Heat 2 drive',
    VALMIS: 'Trial completed',
    SULJETTU: 'Disqualified',
  };
  return lang === 'en' ? en[phase] : fi[phase];
}

export function getSnowConditionLoc(cond: 'PALJAS_MAA' | 'LUMIKELI', lang: Language): string {
  if (lang === 'en') return cond === 'LUMIKELI' ? 'Snow cover' : 'Bare ground';
  return cond === 'LUMIKELI' ? 'Lumikeli' : 'Paljas maa';
}
