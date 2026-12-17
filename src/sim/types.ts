export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Maastotyypit suomalaisessa metsästysmaastossa.
 * Jokainen tyyppi vaikuttaa jänikseen, koiraan, hajujälkeen, näkyvyyteen, ääneen ja pelaajaan.
 */
export type TerrainType =
  | 'KUUSIKKO'       // Tiheä kuusimetsä: hyvä suoja ja makuupaikat, vahva haju
  | 'MANNIKKO'       // Avara kangasmännikkö: hyvä kulkea, kohtalainen haju
  | 'SEKAMETSA'      // Sekametsä: monipuolinen ruoka ja suoja
  | 'TAIMIKKO'       // Tiheä nuori taimikko: erinomainen piilo, vaikea näkyvyys, hidastaa ihmistä
  | 'HAKKUU'         // Hakkuuaukea: hyvä näkyvyys, tuuli haihduttaa hajua nopeammin
  | 'PELTO'          // Peltoaukea: hyvä ruokapaikka yöllä, näkyvä, tuulinen
  | 'SUO'            // Suo / räme: märkä, pehmeä, hidastaa kulkua, haju käyttäytyy kosteuden mukaan
  | 'SOISTUMA'       // Soistuva metsä / korpi: kostea pohja, hyvä hajun säilyvyys, hidastaa kulkua
  | 'KALLIO'         // Kallio / lakimaa: avara ja nopea kulkea, heikko hajun säilyvyys
  | 'TIE'            // Maantie / päätie: nopea kulku, erittäin heikko hajujälki
  | 'METSATIE'       // Metsäautotie: nopea kulku, erittäin heikko hajujäljen säilyvyys!
  | 'PELTOTIE'       // Peltotie: kapea peltojen välinen ajoura, nopea kulku, heikko hajujälki
  | 'POLKU'          // Metsäpolku / ura: hyvä kulku, kohtalainen hajun säilyvyys
  | 'OJA'            // Kuivatusoja / puro: katkaisee jälkeä, jänis voi loikata yli
  | 'VESI'           // Lampi tai järvi: avovesi kierretään, jäällä kulku mahdollista
  | 'RAKENNUS'       // Rakennus / pihapiiri: este kululle
  | 'RAUTATIE';      // Rautatie / ratapenger: avoin ura, heikko hajujälki

export type MapPresetId = 'salokangas' | 'peltokyla' | 'poyrysjarvi' | 'riihioja' | 'kangasmaki';

export interface MapPreset {
  id: MapPresetId;
  nameFi: string;
  subtitleFi: string;
  descriptionFi: string;
}

export interface TerrainProperties {
  id: TerrainType;
  nameFi: string;
  hunterSpeedMult: number;    // 0..1.5
  dogSpeedMult: number;       // 0..1.4
  hareSpeedMult: number;      // 0..1.4
  scentInitialMult: number;   // Kuinka hyvin haju tarttuu maastoon (0.15 - 1.3)
  scentDecayMult: number;     // >1 = haihtuu nopeammin, <1 = säilyy pidempään
  visibilityMult: number;     // Näkyvyyskerroin (0.2 - 1.5)
  soundAttenuation: number;   // Äänen vaimennuskerroin (0.7 - 1.35)
  coverValue: number;         // Suojaisuus jänikselle (0 - 1)
  foodValue: number;          // Ruokailuarvo yöllä (0 - 1)
  beddingValue: number;       // Makuupaikan sopivuus (0 - 1)
  trackVisibility: number;    // Kuinka hyvin ihmisen silmä erottaa jäljet (0 - 1)
}

export interface WeatherPreset {
  id: string;
  nameFi: string;
  descriptionFi: string;
  temperatureC: number;       // Lämpötila °C
  humidity: number;           // Suhteellinen ilmankosteus 0..1
  windSpeedMs: number;        // Tuulen nopeus m/s
  windDirRad: number;         // Suunta jonne tuuli puhaltaa (rad)
  rainIntensity: number;      // 0 = kuiva, 0.1..1 = sade
  snowDepthCm: number;        // 0 = sula maa, >0 = lumipeite
  sunriseMinutes: number;     // Auringonnousu minuutteina keskiyöstä (esim. 07:45 = 465)
  sunsetMinutes: number;      // Auringonlasku minuutteina keskiyöstä (esim. 16:15 = 975)
}

/**
 * Yksittäinen hajujälkisegmentti maastossa.
 */
export interface ScentNode {
  id: number;
  hareId: string;
  x: number;
  y: number;
  createdAtSec: number;       // Simulaatioaika sekunteina (0 = keskiyö)
  baseStrength: number;       // Alkuperäinen voimakkuus (0..1.5)
  terrain: TerrainType;
  isFlight: boolean;          // Pakenevan jäniksen kuuma jälki vs yöruokailujälki
  isBacktrack?: boolean;      // Paluuperä-merkintä kehittäjätilaan
  vx: number;                 // Kuljetun liikkeen suunta x
  vy: number;                 // Kuljetun liikkeen suunta y
  species?: HareSpecies;
}

/**
 * Yksittäinen jänisyksilö (metsäjänis tai rusakko).
 */
export type HareBehaviorState =
  | 'YOLIKE'          // Yöllinen ruokailu ja liikehdintä
  | 'MAKUULLA'        // Päivämakuu piilossa
  | 'VAROVAINEN'      // Kuulostelee / valpastunut makuulla
  | 'PAKO_AJO'        // Aktiivinen pako koiran edellä
  | 'PALUUPERA'       // Palaa omia jälkiään ja tekee sivuloikan
  | 'PIILOSSA'        // Pysähtynyt tiheikköön kuuntelemaan ajon jäädessä jälkeen
  | 'SEISONNASSA'     // Supikoira pysähtynyt koiran seisontahaukkuun
  | 'LUOLASSA';       // Kettu paennut pesäluolaan, louhikkoon tai ladon alle

export type HareSpecies = 'METSAJANIS' | 'RUSAKKO' | 'KETTU' | 'SUPIKOIRA';

export interface HareProfile {
  id: string;
  species?: HareSpecies;
  nameFi: string;
  ageYears: number;
  experience: number;         // 0..1 (vaikuttaa paluuperiin, teiden käyttöön, oveluuteen)
  boldness: number;           // 0..1 (lähteekö aikaisin vai päästääkö koiran lähelle)
  roadAffinity: number;       // 0..1 (taipumus juosta teitä pitkin)
  homeCenter: Vec2;
  homeRadius: number;
  secondaryCenter: Vec2;
  feedingSpots: Vec2[];
  beddingSpots: Vec2[];
  denSpots?: Vec2[];
}

export interface HareState {
  profile: HareProfile;
  pos: Vec2;
  heading: number;
  speedMs: number;
  behavior: HareBehaviorState;
  energy: number;             // 0..1
  stress: number;             // 0..1
  lastThreatPos: Vec2 | null;
  lastThreatTimeSec: number;
  targetPos: Vec2;
  waypoints: Vec2[];
  backtrackRemainingSec: number;
  backtrackDir: Vec2;
  lastFlushTimeSec: number;
  lastBacktrackTimeSec: number;
  pauseRemainingSec: number;
  trailRecordTimer: number;
  truePath: Vec2[];           // Todellinen kuljettu reitti (kehittäjätila & jälkianalyysi)
  nightPath: Vec2[];          // Yöjäljet
  sightingsCount: number;
  lastSightedSec: number;
  lastEncounterSec: number;
  isWounded: boolean;
  woundSeverity: number;      // 0..1
  isCollapsed: boolean;       // Haavakko lyyhistynyt tiheikköön
  isHarvested: boolean;
  harvestedAtSec?: number;
  dogVerifiedHarvest: boolean;
  driveStartedSec?: number;
  bayedByDog?: boolean;
  wentToDenAtSec?: number;
  lastTerrain?: TerrainType;
  lastTerrainTurnTimeSec?: number;
  isSeekingDen?: boolean;
}

/**
 * Koiran toimintatilat.
 */
export type DogStateMode =
  | 'KYTKETTYNA'
  | 'VAPAA_HAKU'
  | 'YOJALJEN_SELVITYS'
  | 'YLOSOTTO'
  | 'AJO'
  | 'HUKKA'
  | 'HUKKATYOSKENTELY'
  | 'HAUN_JATKAMINEN'
  | 'PALUU'
  | 'SEISONTAHAUKKU';

export type DogBreedId = 'suomenajokoira' | 'venajanajokoira' | 'beagle' | 'mayrakoira';

/**
 * Koiran yksilölliset ominaisuudet (laajennettava rotu- ja urajärjestelmää varten).
 */
export interface DogTraits {
  id?: string;
  breedId?: DogBreedId;
  name: string;
  breed: string;
  ageYears: number;
  descriptionFi?: string;
  experience: number;         // 0..1
  haunLaajuus: number;        // 0..1 (kuinka kauas irtoaa hakemaan, esim. 150m - 650m)
  haunTehokkuus: number;      // 0..1 (kuinka järjestelmällisesti kattaa suojaisat maastot)
  jaljenvainu: number;        // 0..1 (kuinka herkkä nenä vanhalle ja heikolle hajulle)
  ilmavainu: number;          // 0..1 (taipumus hakea ja kiertää ilmavainulla vs. puhtaasti jälkitarkka)
  yojaljenSelvitys: number;   // 0..1 (kyky ratkoa yön risteäviä jälkiä oikeaan suuntaan)
  ajonopeus: number;          // 0..1 (ajovauhti, m/s skaalautuu)
  ajovarmuus: number;         // 0..1 (kuinka hyvin pysyy tiukalla jäljellä tekemättä yliheittoja)
  hukkatyoskentely: number;   // 0..1 (kyky selvittää hukka systemaattisesti)
  tietyoskentely?: number;    // 0..1 (kyky ajaa ja selvittää tiellä/ojalla katkeavaa jälkeä)
  haukkuherkkyys: number;     // 0..1 (kuinka herkästi antaa ääntä yöjäljellä / ajossa / hukalla)
  haukunKuuluvuus: number;    // 0..1 (äänen kantavuus metreinä)
  haukunSointu?: number;      // 0..1 (äänen soinnukkuus, laatu ja sukupuolileima)
  haukunKertovuus?: number;   // 0..1 (kyky ilmaista haukulla ajotuntumaa ja etäisyyttä)
  rehellisyys?: number;       // 0..1 (äänenannon rehellisyys: ehkäisee haku- ja ajolöysyyttä)
  metsastysinto: number;      // 0..1 (halu hakea ja jatkaa haun jälkeen)
  sitkeys: number;            // 0..1 (kuinka kauan jaksaa yrittää hukkaa ennen luovutusta)
  tottelevaisuus: number;     // 0..1 (vastaako kutsuun ajon tai haun aikana)
  yhteydenpito: number;       // 0..1 (käykö tarkistamassa ohjaajan haun aikana)
  kestavyys: number;          // 0..1 (fyysinen kunto ja väsymyksen vastustuskyky)
  pakkasenKestavyys?: number; // 0..1 (kylmän- ja pakkasensieto työskennellessä)
  petoverisyys?: number;      // 0..1 (halu työskennellä supikoiralle ja vaihtaa ketun jäljelle)
}

export interface DogPerceivedScent {
  nodeId: number;
  hareId: string;
  x: number;
  y: number;
  effectiveStrength: number;
  ageSec: number;
  isFlight: boolean;
  score: number;
}

export interface DogState {
  traits: DogTraits;
  mode: DogStateMode;
  pos: Vec2;
  heading: number;
  speedMs: number;
  fatigue: number;            // 0..1 (kertyy päivän aikana)
  currentTarget: Vec2 | null;
  lastStrongScentPos: Vec2 | null;
  lastStrongScentTimeSec: number;
  activeHareId: string | null;
  visitedNodeIds: Set<number>;
  recentTrack: Vec2[];        // Koiran muistama oma reitti hukkapaluuta varten
  truePath: Vec2[];           // Todellinen reitti jälkianalyysiin
  searchCenter: Vec2;
  searchAngle: number;
  searchRadius: number;
  lossStartTimeSec: number;
  lossDurationSec: number;
  lossSearchRing: number;
  lossOriginPos: Vec2 | null;
  lossReason: string;
  recallOrdered: boolean;
  recallResistanceTimer: number;
  remuBurstRemainingSec: number;
  remuCooldownSec: number;
  releasePoint: Vec2 | null;
  perceivedScents: DogPerceivedScent[];
  barkTimerSec: number;
  lastBarkTimeSec: number;
  lastBarkIntensity: number;  // 0..1
  lastBarkAgeSec?: number;
  lastBarkMode?: DogStateMode;
  barksTotal: number;
  // GPS-kaulapanta (päivittyy määräajoin, ei reaaliaikaisesti!)
  gpsLastPingSec: number;
  gpsPos: Vec2;
  gpsSpeedMs: number;
  gpsTrack: { x: number; y: number; timeSec: number; barkRate: number }[];
  gpsBarksInInterval: number;
  bayedAnimalId?: string | null;
  bayStartTimeSec?: number;
  nightTrailStartTimeSec?: number;
  nightTrailProgressPos?: Vec2 | null;
  nightTrailProgressTimeSec?: number;
  nightTrailBreadcrumbs?: Vec2[];
  nightTrailCastPhase?: 'FOLLOW' | 'WIDEN_CAST';
  nightTrailCastStartTimeSec?: number;
  nightTrailCastOrigin?: Vec2 | null;
  nightTrailCastAttempts?: number;
  nightTrailLastAgeSec?: number;
  abandonedNightZones?: { x: number; y: number; radiusM: number; untilSec: number }[];
}

export interface HunterState {
  pos: Vec2;
  targetPos: Vec2 | null;
  heading: number;
  speedMs: number;
  isWaiting: boolean;
  totalDistanceM: number;
  path: Vec2[];
  activePassId: string | null;
}

export interface PassAssessment {
  terrain: TerrainType;
  terrainNameFi: string;
  elevationM: number;
  visibilityRangeM: number;
  soundLabelFi: string;
  nearCorridorLabelFi: string | null;
  summaryFi: string;
}

export interface PassSpot {
  id: string;
  name: string;
  pos: Vec2;
  createdAtSec: number;
  assessment: PassAssessment;
}

export interface MapMarker {
  id: string;
  label: string;
  kind: 'JALKIHAVAINTO' | 'MERKINTA';
  pos: Vec2;
  createdAtSec: number;
  note: string;
}

export interface TrackInspectionResult {
  id: string;
  pos: Vec2;
  timeSec: number;
  found: boolean;
  summaryFi: string;
  freshnessLabelFi: string;
  directionHintFi: string;
  speciesHintFi?: string;
}

export interface EventLogEntry {
  id: number;
  timeSec: number;
  category: 'KOIRA' | 'JANIS' | 'METSASTAJA' | 'HUKKA' | 'HAVAINTO';
  messageFi: string;
  devOnly: boolean;
}

export type HuntMode = 'METSASTYS' | 'AJOKOE';

export type TrialPhase =
  | 'ODOTTAA_1_ERAA'
  | 'HAKU_1'
  | 'AJO_1'
  | 'KYTKEMINEN_1'
  | 'ODOTTAA_2_ERAA'
  | 'HAKU_2'
  | 'AJO_2'
  | 'VALMIS'
  | 'SULJETTU';

export type TrialPrizeClass = 'AJOK-1' | 'AJOK-2' | 'AJOK-3' | 'AJOK-0' | 'SULJETTU';

export interface TrialHeatRecord {
  heatNumber: 1 | 2;
  hareId: string | null;
  species: HareSpecies | null;
  searchDurationSec: number;
  jumpAtSec: number | null;
  startedAtSec: number | null;
  endedAtSec: number | null;
  totalHeatElapsedSec: number;
  approvedDriveSec: number;
  over5MinLossSec: number;
  over5MinLossesCount: number;
  shortLossesCount: number;
  barksInHeat: number;
  endReasonFi: string;
}

export interface TrialExtraRatings {
  metsastysinto: number;      // 1..5
  haukunKuuluvuus: number;    // 1..5
  haukunSointu: number;       // 1..5
  haukunKertovuus: number;    // 1..5
  tietyoskentely: number;     // 1..5
  hukkatyoskentely: number;   // 1..5
  yleisvaikutus: number;      // 1..5
}

export interface TrialResult {
  snowCondition: 'PALJAS_MAA' | 'LUMIKELI';
  heats: [TrialHeatRecord, TrialHeatRecord];
  totalSearchUsedSec: number;
  remainingSearchSec: number;
  totalApprovedDriveMin: number;
  driveTimePoints: number;          // 0..70
  hakuPoints: number;               // 0..10
  haukkuPoints: number;             // 0..10
  ajotaitoPoints: number;           // 0..10
  propertyPointsTotal: number;      // 0..30
  hakuloisyysPenalty: number;       // 0..10
  ajoloisyysPenalty: number;        // 0..10
  totalPenaltyPoints: number;
  totalScore: number;               // 0..100
  prizeClass: TrialPrizeClass;
  extraRatings: TrialExtraRatings;
  disqualified: boolean;
  disqualificationReasonFi?: string;
  judgeNotesFi: string[];
}

export interface TrialLiveState {
  phase: TrialPhase;
  snowCondition: 'PALJAS_MAA' | 'LUMIKELI';
  totalSearchBudgetSec: number;
  searchUsedSec: number;
  heats: [TrialHeatRecord, TrialHeatRecord];
  activeHeatIndex: 0 | 1;
  currentGapSec: number;
  currentGapIsLoss: boolean;
  inApprovedDrive: boolean;
  hakuloisyysScoreSec: number;
  ajoloisyysScoreSec: number;
  foxDriveSec: number;
  supiDisturbanceSec: number;
  supiPauseActive?: boolean;
  disqualified: boolean;
  disqualificationReasonFi?: string;
  heat1HareId: string | null;
  heat1SitePos: Vec2 | null;
  heat1PromptedFull: boolean;
  heat2SameHareWarned: boolean;
  lastBarkCounted: number;
  barksSinceLastStep: number;
  driveVoiceQualitySamples: number[];
  roadWorkSuccesses: number;
  roadWorkLosses: number;
}

/**
 * Kehittäjätilassa säädettävät simulaatioparametrit.
 */
export interface SimulationParams {
  scentDecayRateMult: number;      // 0.3 .. 2.5 (oletus 1.0)
  dogNoseSensitivityMult: number;  // 0.5 .. 2.0 (oletus 1.0)
  hareBacktrackFreqMult: number;   // 0.0 .. 2.5 (oletus 1.0)
  gpsIntervalSec: number;          // 3 .. 30 s (oletus 8 s)
  autoSlowdownOnDrive: boolean;    // Hidastaa 1x kun koiran haukku lähestyy pelaajaa
  autoShoot?: boolean;             // Metsästäjä ampuu automaattisesti hyvän hollipaikan tullessa
  hareCount: number;               // 2 .. 6
}

export type ShotOutcomeKind = 'KAATO' | 'HAAVAKKO' | 'OHI';

export interface HuntingEncounter {
  id: string;
  hareId: string;
  species?: HareSpecies;
  startedAtSec: number;
  distanceM: number;
  hareSpeedMs: number;
  terrainNameFi: string;
  coverFactor: number;
  hunterSteady: boolean;
  dogBehindLineDanger: boolean;
  dogDistToHareM: number;
  shotQualityLabelFi: string;
  minDistanceM?: number;
  cleanChance?: number;
  woundChance?: number;
}

export interface ShotRecord {
  id: string;
  timeSec: number;
  pos: Vec2;
  distanceM: number;
  outcome: ShotOutcomeKind;
  messageFi: string;
}

export interface DaySummary {
  mode?: HuntMode;
  seed: number;
  mapId?: MapPresetId;
  mapNameFi?: string;
  weatherNameFi: string;
  startTimeSec: number;
  endTimeSec: number;
  dogDistanceM: number;
  hunterDistanceM: number;
  searchTimeSec: number;
  nightTrailTimeSec: number;
  driveTimeSec: number;
  barkingDriveTimeSec: number;
  lossTimeSec: number;
  jumpsCount: number;
  lossesCount: number;
  solvedLossesCount: number;
  hareSightingsCount: number;
  shotsFired: number;
  cleanKillsCount: number;
  woundedCount: number;
  harvestedCount: number;
  mountainHaresHarvested?: number;
  europeanHaresHarvested?: number;
  foxesHarvested?: number;
  raccoonDogsDispatched?: number;
  dogFinalFatigue: number;
  totalBarks: number;
  trialResult?: TrialResult;
}

export type PlayStyle = 'SINGLE' | 'CAREER';

export interface HuntLogEntry {
  id: string;
  mode?: HuntMode;
  careerSeason?: number;
  careerDateText?: string;
  createdAtMs: number;
  dogId: string;
  dogName: string;
  seed: number;
  mapId?: MapPresetId;
  mapNameFi?: string;
  weatherNameFi: string;
  startTimeSec: number;
  endTimeSec: number;
  dogDistanceM: number;
  hunterDistanceM: number;
  searchTimeSec: number;
  nightTrailTimeSec: number;
  driveTimeSec: number;
  barkingDriveTimeSec: number;
  lossTimeSec: number;
  jumpsCount: number;
  lossesCount: number;
  solvedLossesCount: number;
  shotsFired: number;
  harvestedCount: number;
  cleanKillsCount: number;
  woundedCount: number;
  foxesHarvested?: number;
  raccoonDogsDispatched?: number;
  totalBarks: number;
  improvementsFi: string[];
  isUnofficial?: boolean;
  trialResult?: TrialResult;
}

export interface KennelDog {
  id: string;
  traits: DogTraits;
  huntsCount: number;
  totalDriveTimeSec: number;
  totalBarkingDriveTimeSec: number;
  totalHarvested: number;
  totalDistanceM: number;
  history: HuntLogEntry[];
}

export type TimeSpeedOption = 0 | 1 | 2 | 5 | 10 | 20;

export type TestScenarioId =
  | 'STANDARD_MORNING'
  | 'NIGHT_TRAIL_WORK'
  | 'HARE_JUMP_AND_DRIVE'
  | 'BACKTRACK_LOSS'
  | 'ROAD_LOSS'
  | 'SOLVED_LOSS'
  | 'FAILED_LOSS'
  | 'DOG_RETURN';
