import { createDog, DEFAULT_FINNISH_HOUND, stepDog } from './dogAi';
import { createHares, HareThreatInput, stepHare } from './hareAi';
import { SeededRandom } from './prng';
import { ScentGrid } from './scent';
import { WorldMap } from './terrain';
import { createInitialTrialState, finalizeTrialResult, stepTrial } from './trial';
import {
  DaySummary,
  DogState,
  DogStateMode,
  DogTraits,
  EventLogEntry,
  HareState,
  HunterState,
  HuntMode,
  HuntingEncounter,
  MapMarker,
  MapPresetId,
  PassSpot,
  ShotOutcomeKind,
  ShotRecord,
  SimulationParams,
  TestScenarioId,
  TrackInspectionResult,
  TrialLiveState,
  TrialResult,
  Vec2,
  WeatherPreset,
} from './types';
import { WEATHER_PRESETS } from './weather';

export interface AudioCallbacks {
  onBark?: (
    pos: Vec2,
    intensity: number,
    mode: DogStateMode,
    distToHunterM: number,
    bearingRad: number,
    attenuation: number,
    toneQuality?: number
  ) => void;
  onHunterStep?: (terrainSpeedMult: number) => void;
  onShot?: (outcome: ShotOutcomeKind) => void;
}

export const DEFAULT_SIM_PARAMS: SimulationParams = {
  scentDecayRateMult: 1.0,
  dogNoseSensitivityMult: 1.0,
  hareBacktrackFreqMult: 1.0,
  gpsIntervalSec: 8,
  autoSlowdownOnDrive: true,
  autoShoot: false,
  hareCount: 4,
};

/**
 * Deterministinen kiinteän aika-askeleen (fixed-timestep) simulaatiomoottori.
 * Täysin riippumaton grafiikan ruudunpäivitysnopeudesta.
 */
export class SimulationEngine {
  mode: HuntMode = 'METSASTYS';
  seed: number;
  rng: SeededRandom;
  map: WorldMap;
  scent: ScentGrid;
  weather: WeatherPreset;
  params: SimulationParams;

  hares: HareState[] = [];
  dog: DogState;
  hunter: HunterState;
  passSpots: PassSpot[] = [];
  markers: MapMarker[] = [];
  inspections: TrackInspectionResult[] = [];
  logs: EventLogEntry[] = [];
  activeEncounter: HuntingEncounter | null = null;
  shotRecords: ShotRecord[] = [];
  trial: TrialLiveState | null = null;

  timeSec = 0; // sekunteina keskiyöstä
  startTimeSec = 0;
  isNightSimulated = false;
  isDayEnded = false;

  // Tilastot yhteenvetoa varten
  private nextLogId = 1;
  private stepCount = 0;
  private pruneTimerSec = 0;
  private stepAudioTimerSec = 0;
  private stats = {
    dogDistanceM: 0,
    searchTimeSec: 0,
    nightTrailTimeSec: 0,
    driveTimeSec: 0,
    barkingDriveTimeSec: 0,
    lossTimeSec: 0,
    jumpsCount: 0,
    lossesCount: 0,
    solvedLossesCount: 0,
    hareSightingsCount: 0,
    shotsFired: 0,
    cleanKillsCount: 0,
    woundedCount: 0,
    harvestedCount: 0,
  };

  private audioCallbacks: AudioCallbacks;
  private autoSlowdownRequested = false;
  private lastAutoShotRecord: ShotRecord | null = null;

  constructor(
    seed = 194501,
    weather: WeatherPreset = WEATHER_PRESETS[0],
    params: SimulationParams = DEFAULT_SIM_PARAMS,
    dogTraits: DogTraits = DEFAULT_FINNISH_HOUND,
    audioCallbacks: AudioCallbacks = {},
    skipInit = false,
    mapId: MapPresetId = 'salokangas',
    mode: HuntMode = 'METSASTYS'
  ) {
    this.mode = mode;
    this.seed = seed;
    this.rng = new SeededRandom(seed);
    this.weather = { ...weather };
    this.params = { ...params };
    this.audioCallbacks = audioCallbacks;

    this.map = new WorldMap(seed, mapId);
    this.scent = new ScentGrid(this.map.widthM, this.map.heightM);

    // Sijoita metsästäjä metsäautotien varteen aamulla
    const startRoad = this.pickHunterStartRoadPoint();
    this.hunter = {
      pos: { ...startRoad },
      targetPos: null,
      heading: -Math.PI * 0.4,
      speedMs: 0,
      isWaiting: false,
      totalDistanceM: 0,
      path: [{ ...startRoad }],
      activePassId: null,
    };

    this.dog = createDog(startRoad, dogTraits);
    if (this.mode === 'AJOKOE') {
      this.trial = createInitialTrialState(this.weather, this.dog.barksTotal);
    }
    if (!skipInit) {
      this.hares = createHares(this.map, this.rng, this.params.hareCount);
      this.runNightPhase();
    }
  }

  private pickHunterStartRoadPoint(): Vec2 {
    if (!this.map.isRealMapPack) {
      return (
        this.map.roads[0]?.points[Math.floor(this.map.roads[0].points.length * 0.45)] ?? {
          x: this.map.widthM * 0.44,
          y: this.map.heightM * 0.58,
        }
      );
    }
    const cx = this.map.widthM * 0.5;
    const cy = this.map.heightM * 0.5;
    const minX = this.map.widthM * 0.2;
    const maxX = this.map.widthM * 0.8;
    const minY = this.map.heightM * 0.2;
    const maxY = this.map.heightM * 0.8;
    let bestPt: Vec2 | null = null;
    let bestScore = -Infinity;
    for (const road of this.map.roads) {
      if (road.points.length === 0) continue;
      const pt = road.points[Math.floor(road.points.length * 0.5)];
      if (pt.x < minX || pt.x > maxX || pt.y < minY || pt.y > maxY) continue;
      const t = this.map.getTerrainAt(pt.x, pt.y);
      if (t === 'RAKENNUS' || t === 'VESI' || t === 'RAUTATIE') continue;
      const kindBonus = road.kind === 'METSATIE' ? 400 : road.kind === 'PELTOTIE' ? 250 : 0;
      const distCenter = Math.hypot(pt.x - cx, pt.y - cy);
      const score = kindBonus - distCenter * 0.3;
      if (score > bestScore) {
        bestScore = score;
        bestPt = pt;
      }
    }
    if (bestPt) return { ...bestPt };
    return this.map.clampToWorld({ x: cx, y: cy }, 200);
  }

  /**
   * Simuloi yön (02:30 -> aamu) nopeutetusti ennen pelaajan saapumista,
   * jotta maastossa on luonnolliset yöjäljet ja jänikset ovat makuulla.
   */
  private runNightPhase(): void {
    const nightStartSec = 2 * 3600 + 30 * 60; // 02:30
    const arrivalSec = Math.max(7 * 3600 + 45 * 60, (this.weather.sunriseMinutes + 12) * 60);

    this.timeSec = nightStartSec;
    const nightDt = 5.0; // 5 sekunnin deterministinen askel yösimulointiin

    while (this.timeSec < arrivalSec) {
      for (const h of this.hares) {
        stepHare(h, {
          dtSec: nightDt,
          timeSec: this.timeSec,
          isNightPhase: true,
          map: this.map,
          scent: this.scent,
          weather: this.weather,
          rng: this.rng,
          threats: [],
          backtrackFreqMult: this.params.hareBacktrackFreqMult,
        });
      }
      this.timeSec += nightDt;
    }

    // Varmista että jänikset jäävät makuulle päivän alkaessa
    for (const h of this.hares) {
      if (h.behavior === 'YOLIKE') {
        h.behavior = 'MAKUULLA';
        h.speedMs = 0;
      }
    }

    this.startTimeSec = this.timeSec;
    this.isNightSimulated = true;
    this.dog.gpsLastPingSec = this.timeSec;
    this.dog.gpsPos = { ...this.dog.pos };
    this.dog.gpsTrack = [{ x: this.dog.pos.x, y: this.dog.pos.y, timeSec: this.timeSec, barkRate: 0 }];

    if (this.mode === 'AJOKOE') {
      this.addLog(
        'METSASTAJA',
        `Saavuit koemaastoon (${this.map.presetNameFi}, ${this.weather.nameFi}). Ajokoe (AJOK) alkaa kytketyllä koiralla.`,
        false
      );
    } else {
      this.addLog(
        'METSASTAJA',
        `Saavuit metsästysalueelle (${this.map.presetNameFi}, ${this.weather.nameFi}). Koira on kytkettynä.`,
        false
      );
    }
  }

  /**
   * Lataa kehittäjätilan deterministisen testitilanteen.
   */
  loadScenario(scenarioId: TestScenarioId): void {
    this.scent.clear();
    this.passSpots = [];
    this.markers = [];
    this.inspections = [];
    this.logs = [];
    this.activeEncounter = null;
    this.autoSlowdownRequested = false;
    this.lastAutoShotRecord = null;
    this.shotRecords = [];
    this.isDayEnded = false;
    this.mode = 'METSASTYS';
    this.trial = null;
    this.stats = {
      dogDistanceM: 0,
      searchTimeSec: 0,
      nightTrailTimeSec: 0,
      driveTimeSec: 0,
      barkingDriveTimeSec: 0,
      lossTimeSec: 0,
      jumpsCount: 0,
      lossesCount: 0,
      solvedLossesCount: 0,
      hareSightingsCount: 0,
      shotsFired: 0,
      cleanKillsCount: 0,
      woundedCount: 0,
      harvestedCount: 0,
    };

    const seedMap: Record<TestScenarioId, number> = {
      STANDARD_MORNING: 194501,
      NIGHT_TRAIL_WORK: 202402,
      HARE_JUMP_AND_DRIVE: 308813,
      BACKTRACK_LOSS: 441104,
      ROAD_LOSS: 550915,
      SOLVED_LOSS: 663206,
      FAILED_LOSS: 774307,
      DOG_RETURN: 885408,
    };

    this.seed = seedMap[scenarioId];
    this.rng = new SeededRandom(this.seed);
    this.map = new WorldMap(this.seed, 'salokangas');
    this.scent = new ScentGrid(this.map.widthM, this.map.heightM);
    if (scenarioId === 'FAILED_LOSS') {
      this.weather = { ...WEATHER_PRESETS[2] }; // Sateinen lokakuu
    }
    this.hares = createHares(this.map, this.rng, this.params.hareCount);

    const roadPt = this.map.roads[0]?.points[Math.floor(this.map.roads[0].points.length * 0.45)] ?? { x: 1320, y: 1740 };
    this.hunter.pos = { ...roadPt };
    this.hunter.targetPos = null;
    this.hunter.path = [{ ...roadPt }];
    this.hunter.totalDistanceM = 0;

    this.dog = createDog(roadPt, this.dog.traits);
    this.runNightPhase();

    if (scenarioId === 'STANDARD_MORNING') return;

    const targetHare = this.hares[0];
    // Rakenna testikohtaiset deterministiset asetelmat ilman keinotekoisia koodirajoituksia
    if (scenarioId === 'NIGHT_TRAIL_WORK') {
      // Laske koira lähelle yöjälkeä
      const trailPt = targetHare.nightPath[Math.max(0, targetHare.nightPath.length - 8)] ?? targetHare.pos;
      const release = this.map.clampToWorld({ x: trailPt.x - 18, y: trailPt.y + 14 });
      this.hunter.pos = { x: release.x - 45, y: release.y + 40 };
      this.dog.pos = { ...release };
      this.dog.releasePoint = { ...release };
      this.dog.mode = 'VAPAA_HAKU';
      this.addLog('KOIRA', 'Testitilanne: Koira laskettu irti yöjäljen tuntumaan.', true);
    } else if (scenarioId === 'HARE_JUMP_AND_DRIVE') {
      const hPos = { ...targetHare.pos };
      // Luo tuore polku jäniksen makuulle
      for (let k = 10; k >= 1; k--) {
        this.scent.addNode(
          targetHare.profile.id,
          hPos.x - k * 6,
          hPos.y,
          this.timeSec - 90 + (10 - k) * 6,
          this.map.getTerrainAt(hPos.x - k * 6, hPos.y),
          false,
          1,
          0
        );
      }
      this.dog.pos = this.map.clampToWorld({ x: hPos.x - 42, y: hPos.y + 2 });
      this.dog.heading = 0;
      this.dog.mode = 'YOJALJEN_SELVITYS';
      this.hunter.pos = this.map.clampToWorld({ x: hPos.x - 180, y: hPos.y + 150 });
      this.addLog('KOIRA', 'Testitilanne: Koira lähestyy makuulla olevaa jänistä.', true);
    } else if (scenarioId === 'BACKTRACK_LOSS') {
      const origin = this.map.clampToWorld({ x: 1450, y: 1450 });
      targetHare.pos = { ...origin };
      targetHare.behavior = 'PAKO_AJO';
      targetHare.truePath = [];
      // Luo suora pakojälki + paluuperä + sivuloikka
      for (let i = 0; i < 16; i++) {
        const px = origin.x + i * 6;
        const py = origin.y;
        targetHare.truePath.push({ x: px, y: py });
        this.scent.addNode(targetHare.profile.id, px, py, this.timeSec - 25 + i, 'KUUSIKKO', true, 1, 0);
      }
      // Paluuperä takaisin 35 m ja loikka pohjoiseen
      for (let i = 0; i < 6; i++) {
        const px = origin.x + 90 - i * 6;
        const py = origin.y + 2;
        this.scent.addNode(targetHare.profile.id, px, py, this.timeSec - 9 + i, 'KUUSIKKO', true, -1, 0, true);
      }
      for (let i = 1; i < 14; i++) {
        const px = origin.x + 54;
        const py = origin.y - 22 - i * 6;
        this.scent.addNode(targetHare.profile.id, px, py, this.timeSec - 3 + i * 0.2, 'TAIMIKKO', true, 0, -1);
      }
      targetHare.pos = { x: origin.x + 54, y: origin.y - 105 };
      this.dog.pos = { x: origin.x + 50, y: origin.y };
      this.dog.heading = 0;
      this.dog.mode = 'AJO';
      this.dog.activeHareId = targetHare.profile.id;
      this.dog.lastStrongScentPos = { ...this.dog.pos };
      this.dog.lastStrongScentTimeSec = this.timeSec;
      this.hunter.pos = { x: origin.x - 160, y: origin.y + 120 };
      this.addLog('HUKKA', 'Testitilanne: Jänis teki paluuperän ja sivuloikan.', true);
    } else if (scenarioId === 'ROAD_LOSS') {
      const roadPt0 = this.map.roads[0].points[8];
      const roadPt1 = this.map.roads[0].points[12];
      // Jälki tulee metsästä tielle ja jatkuu tietä pitkin 140m
      for (let i = 0; i < 10; i++) {
        const px = roadPt0.x - (10 - i) * 6;
        const py = roadPt0.y - (10 - i) * 5;
        this.scent.addNode(targetHare.profile.id, px, py, this.timeSec - 28 + i, 'SEKAMETSA', true, 0.7, 0.7);
      }
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const rx = roadPt0.x + (roadPt1.x - roadPt0.x) * t;
        const ry = roadPt0.y + (roadPt1.y - roadPt0.y) * t;
        this.scent.addNode(targetHare.profile.id, rx, ry, this.timeSec - 18 + i * 0.6, 'METSATIE', true, 1, 0);
      }
      targetHare.pos = this.map.clampToWorld({ x: roadPt1.x + 40, y: roadPt1.y - 75 });
      targetHare.behavior = 'PAKO_AJO';
      this.dog.pos = { x: roadPt0.x - 8, y: roadPt0.y - 6 };
      this.dog.heading = Math.atan2(roadPt1.y - roadPt0.y, roadPt1.x - roadPt0.x);
      this.dog.mode = 'AJO';
      this.dog.activeHareId = targetHare.profile.id;
      this.dog.lastStrongScentPos = { ...this.dog.pos };
      this.dog.lastStrongScentTimeSec = this.timeSec;
      this.hunter.pos = { x: roadPt0.x - 150, y: roadPt0.y + 140 };
      this.addLog('HUKKA', 'Testitilanne: Jänis nousi metsätielle.', true);
    } else if (scenarioId === 'SOLVED_LOSS' || scenarioId === 'FAILED_LOSS') {
      const center = { x: 1520, y: 1480 };
      this.dog.pos = { ...center };
      this.dog.mode = 'HUKKATYOSKENTELY';
      this.dog.activeHareId = targetHare.profile.id;
      this.dog.lossStartTimeSec = this.timeSec - 15;
      this.dog.lossOriginPos = { ...center };
      this.dog.lastStrongScentPos = { ...center };
      this.dog.lossReason = scenarioId === 'SOLVED_LOSS' ? 'Sivuloikka suon laidassa' : 'Sade huuhtoi jäljen tiellä';
      if (scenarioId === 'SOLVED_LOSS') {
        for (let i = 1; i <= 15; i++) {
          this.scent.addNode(targetHare.profile.id, center.x + 38 + i * 6, center.y - 25, this.timeSec - 14 + i * 0.5, 'KUUSIKKO', true, 1, 0);
        }
        targetHare.pos = { x: center.x + 135, y: center.y - 25 };
        targetHare.behavior = 'PAKO_AJO';
      } else {
        this.dog.traits = { ...this.dog.traits, sitkeys: 0.38 };
        this.dog.lossStartTimeSec = this.timeSec - 170;
        targetHare.pos = { x: center.x + 460, y: center.y - 310 };
        targetHare.behavior = 'PIILOSSA';
      }
      this.hunter.pos = { x: center.x - 180, y: center.y + 140 };
    } else if (scenarioId === 'DOG_RETURN') {
      this.hunter.pos = { ...roadPt };
      this.dog.pos = this.map.clampToWorld({ x: roadPt.x + 340, y: roadPt.y - 290 });
      this.dog.fatigue = 0.62;
      this.dog.mode = 'VAPAA_HAKU';
      this.dog.recallOrdered = true;
      this.dog.recallResistanceTimer = 2;
      this.addLog('METSASTAJA', 'Testitilanne: Kutsuit väsyneen koiran luoksesi.', false);
    }

    this.dog.gpsPos = { ...this.dog.pos };
    this.dog.gpsLastPingSec = this.timeSec;
    this.dog.gpsTrack = [{ x: this.dog.pos.x, y: this.dog.pos.y, timeSec: this.timeSec, barkRate: 0 }];
  }

  /**
   * Pääaskel: ajaa kaiken fysiikan ja tekoälyn kiinteällä aika-askeleella (esim. 0.5 s).
   */
  step(dtSec: number): void {
    if (this.isDayEnded) return;

    this.stepCount++;
    this.timeSec += dtSec;

    // 1. Päivitä metsästäjän liike
    this.stepHunter(dtSec);

    // 2. Kerää uhat jäniksille
    const threats: HareThreatInput[] = [
      {
        pos: this.hunter.pos,
        speedMs: this.hunter.speedMs,
        isBarking: false,
        isDog: false,
      },
    ];
    if (this.dog.mode !== 'KYTKETTYNA') {
      threats.push({
        pos: this.dog.pos,
        speedMs: this.dog.speedMs,
        isBarking: this.timeSec - this.dog.lastBarkTimeSec < 3.0,
        isDog: true,
      });
    }

    // 3. Päivitä jänikset
    for (const h of this.hares) {
      stepHare(h, {
        dtSec,
        timeSec: this.timeSec,
        isNightPhase: false,
        map: this.map,
        scent: this.scent,
        weather: this.weather,
        rng: this.rng,
        threats,
        backtrackFreqMult: this.params.hareBacktrackFreqMult,
        onEvent: (cat, msg, devOnly) => this.addLog(cat, msg, devOnly),
      });

      // Tarkista näkeekö metsästäjä riistan tai löytääkö lyyhistyneen haavakon
      if (!h.isHarvested && h.isWounded && h.isCollapsed) {
        const distToHunter = Math.hypot(h.pos.x - this.hunter.pos.x, h.pos.y - this.hunter.pos.y);
        if (distToHunter <= 14) {
          h.isHarvested = true;
          h.harvestedAtSec = this.timeSec;
          h.dogVerifiedHarvest = this.dog.mode === 'KYTKETTYNA';
          this.stats.harvestedCount++;
          const spGenFi =
            h.profile.species === 'KETTU'
              ? 'ketun'
              : h.profile.species === 'SUPIKOIRA'
              ? 'supikoiran'
              : 'jäniksen';
          this.addLog(
            'HAVAINTO',
            `Löysit haavoittuneen ${spGenFi} (${h.profile.nameFi}) tiheiköstä ja saalis varmistui.`,
            false
          );
          this.markers.push({
            id: `recover-${Math.round(this.timeSec)}`,
            label: 'Kaato (haavakko)',
            kind: 'MERKINTA',
            pos: { ...h.pos },
            createdAtSec: this.timeSec,
            note: 'Haavakko talteen',
          });
        }
      }

      if (!h.isHarvested) {
        this.checkHunterHareSighting(h);
      }
    }

    // 3b. Päivitä tai käynnistä ampumatilanne (ei ajokokeessa)
    if (this.mode !== 'AJOKOE') {
      this.updateHuntingEncounters();
    } else {
      this.activeEncounter = null;
    }

    // 4. Päivitä koira
    const prevDogPos = { ...this.dog.pos };
    stepDog(this.dog, {
      dtSec,
      timeSec: this.timeSec,
      map: this.map,
      scent: this.scent,
      hares: this.hares,
      hunterPos: this.hunter.pos,
      weather: this.weather,
      rng: this.rng,
      scentDecayMult: this.params.scentDecayRateMult,
      dogNoseMult: this.params.dogNoseSensitivityMult,
      onBark: (pos, intensity, mode) => {
        const dist = Math.hypot(pos.x - this.hunter.pos.x, pos.y - this.hunter.pos.y);
        const bearing = Math.atan2(pos.y - this.hunter.pos.y, pos.x - this.hunter.pos.x);
        const prop = this.map.computeSoundPropagation(pos, this.hunter.pos, this.weather.windDirRad, this.weather.windSpeedMs);
        const maxHearM = (450 + this.dog.traits.haukunKuuluvuus * 950) * prop;
        if (dist <= maxHearM) {
          this.audioCallbacks.onBark?.(pos, intensity, mode, dist, bearing, prop, this.dog.traits.haukunSointu ?? 0.72);
          // Jos ajohaukku kuuluu kohtuullisen läheltä (< 450 m), voidaan pyytää automaattista hidastusta
          if (this.params.autoSlowdownOnDrive && (mode === 'AJO' || mode === 'YLOSOTTO') && dist < 450) {
            this.autoSlowdownRequested = true;
          }
        }
      },
      onEvent: (cat, msg, devOnly) => this.addLog(cat, msg, devOnly),
      onStats: (kind, dur) => {
        if (kind === 'JUMP') this.stats.jumpsCount++;
        if (kind === 'LOSS_START') this.stats.lossesCount++;
        if (kind === 'LOSS_SOLVED' && dur !== undefined) {
          this.stats.solvedLossesCount++;
        }
      },
      onRaccoonDogGrabbed: (animal, byArrival) => {
        if (this.mode !== 'AJOKOE') {
          this.stats.harvestedCount++;
          this.stats.cleanKillsCount++;
        }
        this.markers.push({
          id: `supi-grab-${Math.round(this.timeSec)}-${animal.profile.id}`,
          label: byArrival ? 'Supikoira (koira lopetti)' : 'Supikoira (koira otti kiinni)',
          kind: 'MERKINTA',
          pos: { ...animal.pos },
          createdAtSec: this.timeSec,
          note: animal.profile.nameFi,
        });
        if (!byArrival) {
          this.addLog('KOIRA', `${this.dog.traits.name} otti supikoiran kiinni ja jatkoi hakua.`, false);
        }
      },
    });

    // Koiran saapuminen kaadolle tai lyyhistyneelle haavakolle
    this.checkDogHarvestRecovery();

    // Tilastojen kertyminen
    const dogMoved = Math.hypot(this.dog.pos.x - prevDogPos.x, this.dog.pos.y - prevDogPos.y);
    if (this.dog.mode !== 'KYTKETTYNA') {
      this.stats.dogDistanceM += dogMoved;
    }
    if (this.dog.mode === 'VAPAA_HAKU' || this.dog.mode === 'HAUN_JATKAMINEN') this.stats.searchTimeSec += dtSec;
    if (this.dog.mode === 'YOJALJEN_SELVITYS') this.stats.nightTrailTimeSec += dtSec;
    if (this.dog.mode === 'AJO' || this.dog.mode === 'YLOSOTTO') {
      this.stats.driveTimeSec += dtSec;
      if (this.timeSec - this.dog.lastBarkTimeSec <= 25) {
        this.stats.barkingDriveTimeSec += dtSec;
      }
    }
    if (this.dog.mode === 'HUKKA' || this.dog.mode === 'HUKKATYOSKENTELY') this.stats.lossTimeSec += dtSec;

    // 4b. Ajokokeen eteneminen ja tuomariarvostelu
    if (this.mode === 'AJOKOE' && this.trial && !this.isDayEnded) {
      stepTrial(this.trial, {
        dtSec,
        timeSec: this.timeSec,
        dog: this.dog,
        hares: this.hares,
        map: this.map,
        onLog: (cat, msg, devOnly) => this.addLog(cat, msg, devOnly),
        onTrialFinished: () => {
          this.isDayEnded = true;
        },
      });
    }

    // Auto-hidastus jos koira lähestyy metsästäjää selvästi (< 90 m)
    const dogToHunter = Math.hypot(this.dog.pos.x - this.hunter.pos.x, this.dog.pos.y - this.hunter.pos.y);
    if (this.params.autoSlowdownOnDrive && this.dog.mode === 'PALUU' && dogToHunter < 45) {
      this.autoSlowdownRequested = true;
    }

    // 5. GPS-kaulapannan määräaikainen päivitys
    if (this.timeSec - this.dog.gpsLastPingSec >= this.params.gpsIntervalSec) {
      const interval = Math.max(1, this.timeSec - this.dog.gpsLastPingSec);
      const gpsMoved = Math.hypot(this.dog.pos.x - this.dog.gpsPos.x, this.dog.pos.y - this.dog.gpsPos.y);
      this.dog.gpsSpeedMs = gpsMoved / interval;
      const barkRate = Math.round(((this.dog.gpsBarksInInterval / interval) * 60) * 10) / 10; // haukkua / min
      this.dog.gpsPos = { ...this.dog.pos };
      this.dog.gpsLastPingSec = this.timeSec;
      this.dog.gpsBarksInInterval = 0;
      this.dog.gpsTrack.push({
        x: Math.round(this.dog.pos.x * 10) / 10,
        y: Math.round(this.dog.pos.y * 10) / 10,
        timeSec: Math.round(this.timeSec * 10) / 10,
        barkRate,
      });
      if (this.dog.gpsTrack.length > 30000) {
        this.dog.gpsTrack.shift();
      }
    }

    // 6. Vanhojen hajujälkien siivous 60 s välein
    this.pruneTimerSec += dtSec;
    if (this.pruneTimerSec >= 60) {
      this.pruneTimerSec = 0;
      this.scent.pruneExpired(this.timeSec, this.weather, this.params.scentDecayRateMult);
    }

    // 7. Valoisan ajan päättyminen (pimeä tulee 35 min auringonlaskun jälkeen)
    const duskEndSec = (this.weather.sunsetMinutes + 35) * 60;
    if (this.timeSec >= duskEndSec && !this.isDayEnded) {
      this.isDayEnded = true;
      this.addLog('METSASTAJA', 'Hämärä laskeutui metsään. Metsästyspäivä päättyi.', false);
    }
  }

  private stepHunter(dtSec: number): void {
    const snow = this.weather.snowDepthCm;
    if (this.map.isPosBlocked(this.hunter.pos, snow)) {
      this.hunter.pos = this.map.findNearestPassablePoint(this.hunter.pos, snow, 25);
    }

    if (!this.hunter.targetPos) {
      this.hunter.speedMs = 0;
      return;
    }

    if (this.map.isPosBlocked(this.hunter.targetPos, snow)) {
      this.hunter.targetPos = this.map.findNearestPassablePoint(this.hunter.targetPos, snow, 25, this.hunter.pos);
    }

    const totalDist = Math.hypot(this.hunter.targetPos.x - this.hunter.pos.x, this.hunter.targetPos.y - this.hunter.pos.y);
    if (totalDist < 4) {
      if (!this.map.isPosBlocked(this.hunter.targetPos, snow)) {
        this.hunter.pos = { ...this.hunter.targetPos };
      }
      this.hunter.targetPos = null;
      this.hunter.speedMs = 0;
      return;
    }

    const steerTarget = this.map.getSteeredWaypoint('hunter', this.hunter.pos, this.hunter.targetPos, snow, 25);
    const dx = steerTarget.x - this.hunter.pos.x;
    const dy = steerTarget.y - this.hunter.pos.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) {
      if (!this.map.isPosBlocked(steerTarget, snow)) {
        this.hunter.pos = { ...steerTarget };
      }
      this.hunter.speedMs = 0;
      return;
    }

    const props = this.map.getPropertiesAt(this.hunter.pos.x, this.hunter.pos.y);
    const speed = 1.45 * props.hunterSpeedMult; // normaali kävelyvauhti ~5.2 km/h tiellä, ~2.8 km/h taimikossa
    const step = Math.min(dist, speed * dtSec);
    const ux = dx / dist;
    const uy = dy / dist;
    this.hunter.heading = Math.atan2(dy, dx);
    const rawNext = this.map.clampToWorld(
      {
        x: this.hunter.pos.x + ux * step,
        y: this.hunter.pos.y + uy * step,
      },
      25
    );

    let chosenNext: Vec2 | null = null;
    if (!this.map.isPosBlocked(rawNext, snow)) {
      chosenNext = rawNext;
    } else {
      const slideX = this.map.clampToWorld({ x: rawNext.x, y: this.hunter.pos.y }, 25);
      const slideY = this.map.clampToWorld({ x: this.hunter.pos.x, y: rawNext.y }, 25);
      if (Math.abs(ux) >= 0.3 && !this.map.isPosBlocked(slideX, snow)) {
        chosenNext = slideX;
      } else if (Math.abs(uy) >= 0.3 && !this.map.isPosBlocked(slideY, snow)) {
        chosenNext = slideY;
      } else {
        for (const ang of [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, -(3 * Math.PI) / 4]) {
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const cand = this.map.clampToWorld(
            {
              x: this.hunter.pos.x + (ux * ca - uy * sa) * step * 0.85,
              y: this.hunter.pos.y + (ux * sa + uy * ca) * step * 0.85,
            },
            25
          );
          if (!this.map.isPosBlocked(cand, snow)) {
            chosenNext = cand;
            break;
          }
        }
      }
    }

    if (!chosenNext) {
      this.hunter.targetPos = null;
      this.hunter.speedMs = 0;
      return;
    }

    const moved = Math.hypot(chosenNext.x - this.hunter.pos.x, chosenNext.y - this.hunter.pos.y);
    this.hunter.pos = chosenNext;
    this.hunter.speedMs = speed;
    this.hunter.totalDistanceM += moved;

    const lastP = this.hunter.path[this.hunter.path.length - 1];
    if (!lastP || Math.hypot(this.hunter.pos.x - lastP.x, this.hunter.pos.y - lastP.y) >= 8) {
      this.hunter.path.push({
        x: Math.round(this.hunter.pos.x * 10) / 10,
        y: Math.round(this.hunter.pos.y * 10) / 10,
      });
      if (this.hunter.path.length > 20000) {
        this.hunter.path.shift();
      }
    }

    this.stepAudioTimerSec += dtSec;
    if (this.stepAudioTimerSec >= 0.75) {
      this.stepAudioTimerSec = 0;
      this.audioCallbacks.onHunterStep?.(props.hunterSpeedMult);
    }
  }

  private computeHunterSightRange(hare: HareState): number {
    const hareTerrain = this.map.getPropertiesAt(hare.pos.x, hare.pos.y);
    const hunterTerrain = this.map.getPropertiesAt(this.hunter.pos.x, this.hunter.pos.y);
    // Näköyhteys riippuu sekä riistan että metsästäjän maastosta sekä päivänvalosta
    const visFactor = Math.min(
      hareTerrain.visibilityMult,
      (hareTerrain.visibilityMult + hunterTerrain.visibilityMult) * 0.6
    );
    const movingBonus = hare.speedMs > 1.0 ? 1.25 : 0.45;
    const baseRange = 72 * visFactor * movingBonus;
    return hare.behavior === 'SEISONNASSA' ? Math.max(28, baseRange) : baseRange;
  }

  private checkHunterHareSighting(hare: HareState): void {
    if (hare.isHarvested || hare.behavior === 'LUOLASSA') return;
    const d = Math.hypot(hare.pos.x - this.hunter.pos.x, hare.pos.y - this.hunter.pos.y);
    const effectiveRange = this.computeHunterSightRange(hare);

    if (d <= effectiveRange && this.timeSec - hare.lastSightedSec > 25) {
      hare.lastSightedSec = this.timeSec;
      hare.sightingsCount++;
      this.stats.hareSightingsCount++;
      const speciesNameFi =
        hare.profile.species === 'RUSAKKO'
          ? 'Rusakko'
          : hare.profile.species === 'KETTU'
          ? 'Kettu'
          : hare.profile.species === 'SUPIKOIRA'
          ? 'Supikoira'
          : 'Metsäjänis';
      const markerLabelFi =
        hare.profile.species === 'RUSAKKO'
          ? 'Rusakkohavainto'
          : hare.profile.species === 'KETTU'
          ? 'Kettuhavainto'
          : hare.profile.species === 'SUPIKOIRA'
          ? 'Supikoirahavainto'
          : 'Jänishavainto';
      this.addLog(
        'HAVAINTO',
        `Näköhavainto! ${speciesNameFi} ylitti maastokohdan ${Math.round(d)} metrin päässä.`,
        false
      );
      this.markers.push({
        id: `sight-${Math.round(this.timeSec)}`,
        label: markerLabelFi,
        kind: 'MERKINTA',
        pos: { ...hare.pos },
        createdAtSec: this.timeSec,
        note: `Nähty ${Math.round(d)} m etäisyydeltä`,
      });
    }
  }

  private computeShotOdds(params: {
    distanceM: number;
    coverFactor: number;
    hunterSteady: boolean;
    hareSpeedMs: number;
    isWounded: boolean;
  }): { clean: number; wound: number; miss: number } {
    const { distanceM: dist, coverFactor: cover, hunterSteady: steady, hareSpeedMs: speed, isWounded } = params;

    let clean: number;
    let wound: number;
    if (dist <= 22) {
      clean = 0.80;
      wound = 0.13;
    } else if (dist <= 32) {
      clean = 0.80 - (dist - 22) * 0.018; // 0.80 -> 0.62
      wound = 0.13 + (dist - 22) * 0.009; // 0.13 -> 0.22
    } else if (dist <= 40) {
      clean = 0.62 - (dist - 32) * 0.035; // 0.62 -> 0.34
      wound = 0.22 + (dist - 32) * 0.0075; // 0.22 -> 0.28
    } else {
      clean = Math.max(0.06, 0.34 - (dist - 40) * 0.019); // 0.34 -> 0.06
      wound = Math.max(0.14, 0.28 - (dist - 40) * 0.007);
    }

    if (!steady) clean *= 0.72;
    if (cover > 0.55) clean *= Math.max(0.55, 1 - (cover - 0.5) * 0.85);
    if (speed > 5.5) clean *= 0.85;
    if (isWounded) clean = Math.min(0.95, clean + 0.22);

    clean = Math.max(0.06, Math.min(0.94, clean));
    wound = Math.max(0.06, Math.min(0.95 - clean, wound));
    const miss = Math.max(0, 1 - clean - wound);
    return { clean, wound, miss };
  }

  private computeEncounterMetrics(hare: HareState): {
    distanceM: number;
    effectiveSightRange: number;
    hareSpeedMs: number;
    terrainNameFi: string;
    coverFactor: number;
    hunterSteady: boolean;
    dogBehindLineDanger: boolean;
    dogDistToHareM: number;
    shotQualityLabelFi: string;
    cleanChance: number;
    woundChance: number;
  } {
    const distanceM = Math.hypot(hare.pos.x - this.hunter.pos.x, hare.pos.y - this.hunter.pos.y);
    const hareTerrain = this.map.getPropertiesAt(hare.pos.x, hare.pos.y);
    const hunterTerrain = this.map.getPropertiesAt(this.hunter.pos.x, this.hunter.pos.y);
    const visFactor = Math.min(hareTerrain.visibilityMult, (hareTerrain.visibilityMult + hunterTerrain.visibilityMult) * 0.6);
    const movingBonus = hare.speedMs > 1.0 ? 1.25 : 0.72;
    const effectiveSightRange = 86 * visFactor * movingBonus;

    const hunterSteady = !this.hunter.targetPos || this.hunter.speedMs < 0.2;
    const coverFactor = hareTerrain.coverValue;
    const dogDistToHareM = Math.hypot(this.dog.pos.x - hare.pos.x, this.dog.pos.y - hare.pos.y);
    const dogDistToHunter = Math.hypot(this.dog.pos.x - this.hunter.pos.x, this.dog.pos.y - this.hunter.pos.y);

    let dogBehindLineDanger = false;
    if (this.dog.mode !== 'KYTKETTYNA' && distanceM > 1 && dogDistToHunter > 1) {
      const hUx = (hare.pos.x - this.hunter.pos.x) / distanceM;
      const hUy = (hare.pos.y - this.hunter.pos.y) / distanceM;
      const dUx = (this.dog.pos.x - this.hunter.pos.x) / dogDistToHunter;
      const dUy = (this.dog.pos.y - this.hunter.pos.y) / dogDistToHunter;
      const dot = hUx * dUx + hUy * dUy;
      if (dot > 0.88 && dogDistToHunter < distanceM + 35 && dogDistToHareM < 38) {
        dogBehindLineDanger = true;
      }
    }

    const odds = this.computeShotOdds({
      distanceM,
      coverFactor,
      hunterSteady,
      hareSpeedMs: hare.speedMs,
      isWounded: hare.isWounded,
    });

    let shotQualityLabelFi = 'Äärirajoilla (> 40 m)';
    if (dogBehindLineDanger) {
      shotQualityLabelFi = 'Koira ampumalinjalla!';
    } else if (distanceM <= 24 && coverFactor < 0.55 && hunterSteady) {
      shotQualityLabelFi = 'Erittäin hyvä hollipaikka';
    } else if (distanceM <= 34 && coverFactor < 0.68) {
      shotQualityLabelFi = 'Hyvä ampumatilanne';
    } else if (distanceM <= 42) {
      shotQualityLabelFi = 'Pitkä tai peitteinen hollipaikka';
    }

    return {
      distanceM,
      effectiveSightRange,
      hareSpeedMs: hare.speedMs,
      terrainNameFi: hareTerrain.nameFi,
      coverFactor,
      hunterSteady,
      dogBehindLineDanger,
      dogDistToHareM,
      shotQualityLabelFi,
      cleanChance: odds.clean,
      woundChance: odds.wound,
    };
  }

  private updateHuntingEncounters(): void {
    if (this.activeEncounter) {
      const hare = this.hares.find((h) => h.profile.id === this.activeEncounter?.hareId);
      if (!hare || hare.isHarvested || hare.behavior === 'SEISONNASSA' || hare.behavior === 'LUOLASSA') {
        this.activeEncounter = null;
        return;
      }
      const m = this.computeEncounterMetrics(hare);
      const elapsed = this.timeSec - this.activeEncounter.startedAtSec;
      if (m.distanceM > 56) {
        hare.lastEncounterSec = this.timeSec;
        const missedSubjectFi =
          hare.profile.species === 'KETTU'
            ? 'kettu'
            : hare.profile.species === 'SUPIKOIRA'
            ? 'supikoira'
            : 'jänis';
        this.addLog('HAVAINTO', `Tilanne meni ohi — ${missedSubjectFi} etääntyi ampumaetäisyyden ulkopuolelle.`, false);
        this.activeEncounter = null;
        return;
      }
      const prevMinDist = this.activeEncounter.minDistanceM ?? this.activeEncounter.distanceM;
      const minDistanceM = Math.min(prevMinDist, m.distanceM);

      this.activeEncounter = {
        ...this.activeEncounter,
        distanceM: m.distanceM,
        minDistanceM,
        hareSpeedMs: m.hareSpeedMs,
        terrainNameFi: m.terrainNameFi,
        coverFactor: m.coverFactor,
        hunterSteady: m.hunterSteady,
        dogBehindLineDanger: m.dogBehindLineDanger,
        dogDistToHareM: m.dogDistToHareM,
        shotQualityLabelFi: m.shotQualityLabelFi,
        cleanChance: m.cleanChance,
        woundChance: m.woundChance,
      };

      // Automaattiampuminen: odottaa hyvää ja turvallista hollipaikkaa, ei roiski ylipitkille matkoille eikä koiran suuntaan
      if (this.params.autoShoot && !m.dogBehindLineDanger) {
        const clean = m.cleanChance;
        const movingAway = m.distanceM > minDistanceM + 1.1;
        const primeShot = clean >= 0.70 && m.distanceM <= 25;
        const goodWindowShot = clean >= 0.50 && m.distanceM <= 31 && (movingAway || elapsed >= 3.0);
        const departingShot = movingAway && clean >= 0.38 && m.distanceM <= 37;
        if (primeShot || goodWindowShot || departingShot) {
          const rec = this.fireShot(true);
          if (rec) {
            this.lastAutoShotRecord = rec;
          }
        }
      }
      return;
    }

    for (const h of this.hares) {
      if (h.isHarvested || h.isCollapsed) continue;
      if (h.behavior === 'MAKUULLA' || h.behavior === 'SEISONNASSA' || h.behavior === 'LUOLASSA') continue;
      if (this.timeSec - h.lastEncounterSec <= 20) continue;

      const m = this.computeEncounterMetrics(h);
      if (m.distanceM <= Math.min(52, m.effectiveSightRange)) {
        const speciesNameFi =
          h.profile.species === 'RUSAKKO'
            ? 'Rusakko'
            : h.profile.species === 'KETTU'
            ? 'Kettu'
            : h.profile.species === 'SUPIKOIRA'
            ? 'Supikoira'
            : 'Metsäjänis';
        this.activeEncounter = {
          id: `enc-${Math.round(this.timeSec * 10)}-${h.profile.id}`,
          hareId: h.profile.id,
          species: h.profile.species ?? 'METSAJANIS',
          startedAtSec: this.timeSec,
          distanceM: m.distanceM,
          minDistanceM: m.distanceM,
          hareSpeedMs: m.hareSpeedMs,
          terrainNameFi: m.terrainNameFi,
          coverFactor: m.coverFactor,
          hunterSteady: m.hunterSteady,
          dogBehindLineDanger: m.dogBehindLineDanger,
          dogDistToHareM: m.dogDistToHareM,
          shotQualityLabelFi: m.shotQualityLabelFi,
          cleanChance: m.cleanChance,
          woundChance: m.woundChance,
        };
        this.autoSlowdownRequested = true;
        this.addLog(
          'HAVAINTO',
          `Ampumatilanne! ${speciesNameFi} hollilla (${Math.round(m.distanceM)} m, ${m.terrainNameFi.toLowerCase()}).`,
          false
        );
        break;
      }
    }
  }

  private checkDogHarvestRecovery(): void {
    if (this.dog.mode === 'KYTKETTYNA') return;

    for (const h of this.hares) {
      if (h.isHarvested && !h.dogVerifiedHarvest) {
        const d = Math.hypot(this.dog.pos.x - h.pos.x, this.dog.pos.y - h.pos.y);
        if (d <= 16) {
          h.dogVerifiedHarvest = true;
          this.dog.activeHareId = null;
          this.dog.mode = 'PALUU';
          this.dog.currentTarget = null;
          this.dog.speedMs = 0;
          this.addLog('KOIRA', `${this.dog.traits.name} saapui kaadolle ja kääntyy palaamaan.`, false);
        }
      } else if (h.isWounded && h.isCollapsed && !h.isHarvested) {
        const d = Math.hypot(this.dog.pos.x - h.pos.x, this.dog.pos.y - h.pos.y);
        if (d <= 18) {
          h.isHarvested = true;
          h.harvestedAtSec = this.timeSec;
          h.dogVerifiedHarvest = true;
          this.stats.harvestedCount++;
          this.dog.activeHareId = null;
          this.dog.mode = 'PALUU';
          this.dog.currentTarget = null;
          this.dog.speedMs = 0;
          const spGenFi =
            h.profile.species === 'KETTU'
              ? 'ketun'
              : h.profile.species === 'SUPIKOIRA'
              ? 'supikoiran'
              : 'jäniksen';
          this.addLog('KOIRA', `${this.dog.traits.name} löysi haavoittuneen ${spGenFi} ja saalis varmistui!`, false);
          this.markers.push({
            id: `dog-recover-${Math.round(this.timeSec)}`,
            label: 'Kaato (koira löysi)',
            kind: 'MERKINTA',
            pos: { ...h.pos },
            createdAtSec: this.timeSec,
            note: 'Koira löysi haavakon',
          });
        }
      }
    }
  }

  fireShot(isAuto = false): ShotRecord | null {
    if (this.mode === 'AJOKOE' || !this.activeEncounter || this.isDayEnded) return null;
    const hare = this.hares.find((h) => h.profile.id === this.activeEncounter?.hareId);
    if (!hare || hare.isHarvested) {
      this.activeEncounter = null;
      return null;
    }

    const enc = this.activeEncounter;
    const dist = enc.distanceM;
    const { clean, wound } = this.computeShotOdds({
      distanceM: dist,
      coverFactor: enc.coverFactor,
      hunterSteady: enc.hunterSteady,
      hareSpeedMs: enc.hareSpeedMs,
      isWounded: hare.isWounded,
    });

    const roll = this.rng.next();
    let outcome: ShotOutcomeKind;
    if (roll < clean) {
      outcome = 'KAATO';
    } else if (roll < clean + wound) {
      outcome = 'HAAVAKKO';
    } else {
      outcome = 'OHI';
    }

    this.stats.shotsFired++;
    this.audioCallbacks.onShot?.(outcome);

    const speciesLowerFi =
      hare.profile.species === 'RUSAKKO'
        ? 'rusakko'
        : hare.profile.species === 'KETTU'
        ? 'kettu'
        : hare.profile.species === 'SUPIKOIRA'
        ? 'supikoira'
        : 'metsäjänis';
    const speciesCapFi =
      hare.profile.species === 'KETTU'
        ? 'Kettu'
        : hare.profile.species === 'SUPIKOIRA'
        ? 'Supikoira'
        : 'Jänis';

    let messageFi = '';
    if (outcome === 'KAATO') {
      if (!hare.isWounded) {
        this.stats.cleanKillsCount++;
      }
      hare.isHarvested = true;
      hare.harvestedAtSec = this.timeSec;
      hare.speedMs = 0;
      this.stats.harvestedCount++;
      hare.dogVerifiedHarvest = this.dog.mode === 'KYTKETTYNA';
      this.checkDogHarvestRecovery();
      messageFi = `Puhdas kaato (${speciesLowerFi}, ${Math.round(dist)} m)! Saalis jäi paikalleen.`;
    } else if (outcome === 'HAAVAKKO') {
      if (!hare.isWounded) {
        this.stats.woundedCount++;
      }
      hare.isWounded = true;
      hare.woundSeverity = Math.min(1, Math.max(hare.woundSeverity, this.rng.range(0.45, 0.92)));
      hare.behavior = 'PAKO_AJO';
      hare.lastFlushTimeSec = this.timeSec;
      hare.lastEncounterSec = this.timeSec;
      hare.stress = 1;
      messageFi = `Haavakko (${Math.round(dist)} m)! ${speciesCapFi} sai osuman ja pakeni tiheikköön.`;
    } else {
      hare.behavior = 'PAKO_AJO';
      hare.lastFlushTimeSec = this.timeSec;
      hare.lastEncounterSec = this.timeSec;
      hare.stress = 1;
      hare.energy = Math.max(0.5, hare.energy);
      messageFi = `Ohilaukaus (${Math.round(dist)} m)! ${speciesCapFi} säikähti ja pakeni kovaa vauhtia.`;
    }

    // Lähialueen eläimet kuulevat laukauksen
    for (const other of this.hares) {
      if (other.isHarvested || other.profile.id === hare.profile.id) continue;
      const d = Math.hypot(other.pos.x - this.hunter.pos.x, other.pos.y - this.hunter.pos.y);
      if (d <= 220) {
        other.lastThreatPos = { ...this.hunter.pos };
        other.lastThreatTimeSec = this.timeSec;
        other.stress = Math.min(1, other.stress + 0.35);
      }
    }

    const finalMsgFi = isAuto ? `Automaattilaukaus: ${messageFi}` : messageFi;
    const record: ShotRecord = {
      id: `shot-${Math.round(this.timeSec * 10)}-${this.stats.shotsFired}`,
      timeSec: this.timeSec,
      pos: { ...hare.pos },
      distanceM: Math.round(dist),
      outcome,
      messageFi: finalMsgFi,
    };
    this.shotRecords.push(record);
    this.markers.push({
      id: record.id,
      label: outcome === 'KAATO' ? 'Kaato' : outcome === 'HAAVAKKO' ? 'Haavakko' : 'Ohilaukaus',
      kind: 'MERKINTA',
      pos: { ...hare.pos },
      createdAtSec: this.timeSec,
      note: `${Math.round(dist)} m`,
    });
    this.addLog('HAVAINTO', finalMsgFi, false);
    this.activeEncounter = null;
    return record;
  }

  letHarePass(): void {
    if (!this.activeEncounter) return;
    const hare = this.hares.find((h) => h.profile.id === this.activeEncounter?.hareId);
    if (hare) {
      hare.lastEncounterSec = this.timeSec;
    }
    const passSubject =
      hare?.profile.species === 'KETTU'
        ? 'ketun'
        : hare?.profile.species === 'SUPIKOIRA'
        ? 'supikoiran'
        : 'jäniksen';
    this.addLog('HAVAINTO', `Annoit ${passSubject} mennä ampumatta.`, false);
    this.activeEncounter = null;
  }

  getBayedRaccoonDogForHunter(): HareState | null {
    for (const h of this.hares) {
      if (h.isHarvested || h.profile.species !== 'SUPIKOIRA' || h.behavior !== 'SEISONNASSA') continue;
      if (!h.bayedByDog && this.dog.bayedAnimalId !== h.profile.id) continue;
      const d = Math.hypot(h.pos.x - this.hunter.pos.x, h.pos.y - this.hunter.pos.y);
      if (d <= 28) {
        return h;
      }
    }
    return null;
  }

  dispatchRaccoonDog(animalId?: string): ShotRecord | null {
    if (this.isDayEnded) return null;
    const target = animalId
      ? this.hares.find((h) => h.profile.id === animalId && !h.isHarvested && h.profile.species === 'SUPIKOIRA')
      : this.getBayedRaccoonDogForHunter();
    if (!target) return null;

    const dist = Math.hypot(target.pos.x - this.hunter.pos.x, target.pos.y - this.hunter.pos.y);
    if (dist > 28) return null;

    target.isHarvested = true;
    target.harvestedAtSec = this.timeSec;
    target.dogVerifiedHarvest = true;
    target.bayedByDog = false;
    target.speedMs = 0;

    const isTrial = this.mode === 'AJOKOE';
    if (!isTrial) {
      this.stats.shotsFired++;
      this.stats.cleanKillsCount++;
      this.stats.harvestedCount++;
      this.audioCallbacks.onShot?.('KAATO');
    }

    if (this.dog.bayedAnimalId === target.profile.id || this.dog.activeHareId === target.profile.id) {
      this.dog.bayedAnimalId = null;
      this.dog.activeHareId = null;
      if (this.dog.mode === 'SEISONTAHAUKKU') {
        this.dog.mode = 'HAUN_JATKAMINEN';
        this.dog.currentTarget = null;
      }
    }

    const messageFi = isTrial
      ? 'Lopetit seisontahaukussa olleen supikoiran ilman asetta. Koira vapautui jatkamaan koetta.'
      : 'Lopetit seisontahaukussa olleen supikoiran. Koira vapautui jatkamaan hakua.';
    const record: ShotRecord = {
      id: `dispatch-${Math.round(this.timeSec * 10)}-${target.profile.id}`,
      timeSec: this.timeSec,
      pos: { ...target.pos },
      distanceM: Math.round(dist),
      outcome: 'KAATO',
      messageFi,
    };
    if (!isTrial) {
      this.shotRecords.push(record);
    }
    this.markers.push({
      id: record.id,
      label: isTrial ? 'Supikoira hoidettu' : 'Kaato (supikoira)',
      kind: 'MERKINTA',
      pos: { ...target.pos },
      createdAtSec: this.timeSec,
      note: `${Math.round(dist)} m`,
    });
    this.addLog('HAVAINTO', messageFi, false);
    return record;
  }

  releaseBayedRaccoonDog(animalId?: string): string | null {
    if (this.isDayEnded) return null;
    const target = animalId
      ? this.hares.find(
          (h) => h.profile.id === animalId && !h.isHarvested && h.profile.species === 'SUPIKOIRA' && h.behavior === 'SEISONNASSA'
        )
      : this.getBayedRaccoonDogForHunter();
    if (!target) return null;

    const dist = Math.hypot(target.pos.x - this.hunter.pos.x, target.pos.y - this.hunter.pos.y);
    if (dist > 28) return null;

    target.bayedByDog = false;
    target.behavior = 'PAKO_AJO';
    target.lastEncounterSec = this.timeSec;
    target.lastFlushTimeSec = this.timeSec;
    target.lastThreatPos = { ...this.hunter.pos };
    target.lastThreatTimeSec = this.timeSec;
    target.energy = Math.max(0.75, target.energy);
    target.stress = 1;

    const awayAngle = Math.atan2(target.pos.y - this.hunter.pos.y, target.pos.x - this.hunter.pos.x);
    target.heading = awayAngle;
    target.targetPos = this.map.clampToWorld(
      {
        x: target.pos.x + Math.cos(awayAngle) * 180,
        y: target.pos.y + Math.sin(awayAngle) * 180,
      },
      60
    );

    if (this.dog.bayedAnimalId === target.profile.id || this.dog.activeHareId === target.profile.id) {
      this.dog.bayedAnimalId = null;
      this.dog.activeHareId = null;
      if (this.dog.mode === 'SEISONTAHAUKKU') {
        this.dog.mode = 'HAUN_JATKAMINEN';
        this.dog.currentTarget = null;
      }
    }

    const messageFi = 'Päästit seisontahaukussa olleen supikoiran karkuun. Koira vapautui jatkamaan hakua.';
    this.addLog('HAVAINTO', messageFi, false);
    return messageFi;
  }

  // --- Pelaajan komennot ---

  moveHunterTo(pos: Vec2): void {
    const clamped = this.map.clampToWorld(pos, 25);
    this.hunter.targetPos = this.map.findNearestPassablePoint(
      clamped,
      this.weather.snowDepthCm,
      25,
      this.hunter.pos
    );
    this.hunter.isWaiting = false;
    this.hunter.activePassId = null;
  }

  stopHunter(): void {
    this.hunter.targetPos = null;
    this.hunter.speedMs = 0;
    this.hunter.isWaiting = true;
  }

  releaseDog(): boolean {
    if (this.dog.mode !== 'KYTKETTYNA') return false;
    this.dog.mode = 'VAPAA_HAKU';
    this.dog.releasePoint = { ...this.dog.pos };
    this.dog.searchCenter = { ...this.dog.pos };
    this.dog.currentTarget = null;
    this.dog.recallOrdered = false;
    this.addLog('METSASTAJA', `Laskit koiran (${this.dog.traits.name}) irti hakuun.`, false);
    return true;
  }

  recallDog(): boolean {
    if (this.dog.mode === 'KYTKETTYNA') return false;
    this.dog.recallOrdered = true;
    this.dog.recallResistanceTimer = 4;
    this.addLog('METSASTAJA', `Kutsuvat pillillä koiraa (${this.dog.traits.name}) luokse.`, false);
    return true;
  }

  leashDog(): boolean {
    const dist = Math.hypot(this.dog.pos.x - this.hunter.pos.x, this.dog.pos.y - this.hunter.pos.y);
    if (dist > 28) {
      this.addLog('METSASTAJA', `Koira on liian kaukana kytkettäväksi (${Math.round(dist)} m).`, false);
      return false;
    }
    for (const h of this.hares) {
      if (h.isHarvested && !h.dogVerifiedHarvest && Math.hypot(h.pos.x - this.hunter.pos.x, h.pos.y - this.hunter.pos.y) < 70) {
        h.dogVerifiedHarvest = true;
      }
    }
    this.dog.mode = 'KYTKETTYNA';
    this.dog.recallOrdered = false;
    this.dog.currentTarget = null;
    this.dog.speedMs = 0;
    this.addLog('METSASTAJA', `Otit koiran (${this.dog.traits.name}) kiinni ja kytkit hihnaan.`, false);
    return true;
  }

  inspectTracks(): TrackInspectionResult {
    const res = this.scent.inspectTracksNear(
      this.hunter.pos,
      26,
      this.timeSec,
      this.weather,
      this.params.scentDecayRateMult
    );
    this.inspections.push(res);
    if (res.found) {
      this.markers.push({
        id: res.id,
        label: res.freshnessLabelFi,
        kind: 'JALKIHAVAINTO',
        pos: { ...res.pos },
        createdAtSec: this.timeSec,
        note: res.speciesHintFi ? `${res.directionHintFi} · ${res.speciesHintFi}` : res.directionHintFi,
      });
    }
    this.addLog(
      'HAVAINTO',
      res.summaryFi +
        (res.found
          ? ` ${res.freshnessLabelFi}. ${res.directionHintFi}.${res.speciesHintFi ? ` ${res.speciesHintFi}.` : ''}`
          : ''),
      false
    );
    return res;
  }

  addPassSpot(pos: Vec2): PassSpot {
    const clampedPos = this.map.clampToWorld(pos, 25);
    const assessment = this.map.assessTerrainSpot(clampedPos);
    const nextNum = this.passSpots.length + 1;
    const spot: PassSpot = {
      id: `pass-${Date.now()}-${nextNum}`,
      name: `Passi ${nextNum}`,
      pos: clampedPos,
      createdAtSec: this.timeSec,
      assessment,
    };
    this.passSpots.push(spot);
    this.addLog('METSASTAJA', `Merkitsit passipaikan (${spot.name}): ${assessment.summaryFi}`, false);
    return spot;
  }

  removePassSpot(passId: string): void {
    this.passSpots = this.passSpots.filter((p) => p.id !== passId);
    if (this.hunter.activePassId === passId) {
      this.hunter.activePassId = null;
    }
  }

  selectAndMoveToPass(passId: string): void {
    const spot = this.passSpots.find((p) => p.id === passId);
    if (!spot) return;
    this.hunter.targetPos = this.map.findNearestPassablePoint(
      spot.pos,
      this.weather.snowDepthCm,
      25,
      this.hunter.pos
    );
    this.hunter.activePassId = spot.id;
    this.hunter.isWaiting = false;
  }

  addCustomMarker(pos: Vec2, label = 'Merkintä', note = ''): MapMarker {
    const m: MapMarker = {
      id: `mark-${Date.now()}-${this.markers.length}`,
      label,
      kind: 'MERKINTA',
      pos: this.map.clampToWorld(pos, 20),
      createdAtSec: this.timeSec,
      note,
    };
    this.markers.push(m);
    return m;
  }

  endDay(): void {
    this.isDayEnded = true;
    if (this.mode === 'AJOKOE' && this.trial && this.trial.phase !== 'SULJETTU' && this.trial.phase !== 'VALMIS') {
      const openHeatIdx =
        this.trial.phase === 'AJO_1'
          ? 0
          : this.trial.phase === 'AJO_2'
          ? 1
          : this.trial.heats.findIndex((h) => h.startedAtSec !== null && h.endedAtSec === null);
      if (openHeatIdx >= 0) {
        const h = this.trial.heats[openHeatIdx];
        if (this.trial.currentGapSec > 0) {
          if (this.trial.currentGapSec <= 5 * 60) {
            h.approvedDriveSec += this.trial.currentGapSec;
            h.shortLossesCount++;
          } else {
            h.over5MinLossSec += this.trial.currentGapSec;
            h.over5MinLossesCount++;
          }
          this.trial.currentGapSec = 0;
          this.trial.currentGapIsLoss = false;
        }
        this.trial.inApprovedDrive = false;
        h.approvedDriveSec = Math.min(120 * 60, h.approvedDriveSec);
        h.endedAtSec = h.endedAtSec ?? this.timeSec;
        if (!h.endReasonFi) h.endReasonFi = 'Koe päätetty';
      }
      this.trial.phase = 'VALMIS';
      this.addLog('METSASTAJA', 'Päätit ajokokeen ja tuomarit kokosivat koepöytäkirjan.', false);
    } else {
      this.addLog('METSASTAJA', 'Päätit metsästyspäivän.', false);
    }
  }

  moveHunterToHeat2Sector(): boolean {
    if (this.mode !== 'AJOKOE' || !this.trial || this.trial.phase !== 'ODOTTAA_2_ERAA' || this.dog.mode !== 'KYTKETTYNA') {
      return false;
    }
    const refPos = this.trial.heat1SitePos ?? this.hunter.pos;
    // Etsi hyvä tienvarsipiste vähintään 700 m päässä 1. erän jäniksestä, mieluiten toisen jäniksen elinalueen läheltä
    const otherHares = this.hares.filter(
      (h) =>
        h.profile.id !== this.trial?.heat1HareId &&
        (h.profile.species === 'METSAJANIS' || h.profile.species === 'RUSAKKO' || !h.profile.species)
    );
    let bestPt: Vec2 | null = null;
    let bestScore = -Infinity;

    for (const road of this.map.roads) {
      for (const pt of road.points) {
        if (pt.x < 160 || pt.x > this.map.widthM - 160 || pt.y < 160 || pt.y > this.map.heightM - 160) continue;
        const terr = this.map.getTerrainAt(pt.x, pt.y);
        if (terr === 'RAKENNUS' || terr === 'VESI' || terr === 'RAUTATIE') continue;
        const distFromHeat1 = Math.hypot(pt.x - refPos.x, pt.y - refPos.y);
        if (distFromHeat1 < 700) continue;
        let nearestOther = 9999;
        for (const oh of otherHares) {
          const d = Math.hypot(pt.x - oh.pos.x, pt.y - oh.pos.y);
          if (d < nearestOther) nearestOther = d;
        }
        // Ihanteellinen siirto 220–550 m päähän uuden jäniksen tuntumaan, ei suoraan päälle
        const idealScore =
          nearestOther < 900 ? 1000 - Math.abs(nearestOther - 320) : 400 - nearestOther * 0.2;
        if (idealScore > bestScore) {
          bestScore = idealScore;
          bestPt = pt;
        }
      }
    }

    if (!bestPt) {
      const angle = Math.atan2(this.map.heightM * 0.5 - refPos.y, this.map.widthM * 0.5 - refPos.x);
      bestPt = this.map.clampToWorld(
        {
          x: refPos.x + Math.cos(angle) * 900,
          y: refPos.y + Math.sin(angle) * 900,
        },
        140
      );
    }

    this.hunter.pos = { ...bestPt };
    this.hunter.targetPos = null;
    this.hunter.speedMs = 0;
    this.hunter.path.push({ ...bestPt });
    this.dog.pos = { ...bestPt };
    this.dog.gpsPos = { ...bestPt };
    this.dog.activeHareId = null;
    this.dog.visitedNodeIds.clear();
    this.dog.abandonedNightZones = [];
    this.dog.gpsTrack.push({ x: bestPt.x, y: bestPt.y, timeSec: this.timeSec, barkRate: 0 });
    this.addLog(
      'METSASTAJA',
      'Siirryit tuomariryhmän kanssa uuteen maastonkohtaan 2. erää varten.',
      false
    );
    return true;
  }

  getTrialResult(): TrialResult | undefined {
    if (this.mode !== 'AJOKOE' || !this.trial) return undefined;
    return finalizeTrialResult(this.trial, this.dog, this.stats, this.timeSec);
  }

  consumeAutoSlowdownRequest(): boolean {
    const req = this.autoSlowdownRequested;
    this.autoSlowdownRequested = false;
    return req;
  }

  consumeLastAutoShot(): ShotRecord | null {
    const rec = this.lastAutoShotRecord;
    this.lastAutoShotRecord = null;
    return rec;
  }

  getRemainingDaylightSec(): number {
    const duskEndSec = (this.weather.sunsetMinutes + 35) * 60;
    return Math.max(0, duskEndSec - this.timeSec);
  }

  getVisibleHaresForHunter(): HareState[] {
    const visible: HareState[] = [];
    for (const h of this.hares) {
      if (h.isHarvested || h.behavior === 'LUOLASSA') continue;
      const d = Math.hypot(h.pos.x - this.hunter.pos.x, h.pos.y - this.hunter.pos.y);
      const range = this.computeHunterSightRange(h);
      if (d <= range) {
        visible.push(h);
      }
    }
    return visible;
  }

  getDaySummary(): DaySummary {
    const mountainHaresHarvested = this.hares.filter(
      (h) => h.isHarvested && (h.profile.species === 'METSAJANIS' || !h.profile.species)
    ).length;
    const europeanHaresHarvested = this.hares.filter(
      (h) => h.isHarvested && h.profile.species === 'RUSAKKO'
    ).length;
    const foxesHarvested = this.hares.filter(
      (h) => h.isHarvested && h.profile.species === 'KETTU'
    ).length;
    const raccoonDogsDispatched = this.hares.filter(
      (h) => h.isHarvested && h.profile.species === 'SUPIKOIRA'
    ).length;

    return {
      mode: this.mode,
      seed: this.seed,
      mapId: this.map.presetId,
      mapNameFi: this.map.presetNameFi,
      weatherNameFi: this.weather.nameFi,
      startTimeSec: this.startTimeSec,
      endTimeSec: this.timeSec,
      dogDistanceM: this.stats.dogDistanceM,
      hunterDistanceM: this.hunter.totalDistanceM,
      searchTimeSec: this.stats.searchTimeSec,
      nightTrailTimeSec: this.stats.nightTrailTimeSec,
      driveTimeSec: this.stats.driveTimeSec,
      barkingDriveTimeSec: this.stats.barkingDriveTimeSec,
      lossTimeSec: this.stats.lossTimeSec,
      jumpsCount: this.stats.jumpsCount,
      lossesCount: this.stats.lossesCount,
      solvedLossesCount: this.stats.solvedLossesCount,
      hareSightingsCount: this.stats.hareSightingsCount,
      shotsFired: this.stats.shotsFired,
      cleanKillsCount: this.stats.cleanKillsCount,
      woundedCount: this.stats.woundedCount,
      harvestedCount: this.stats.harvestedCount,
      mountainHaresHarvested,
      europeanHaresHarvested,
      foxesHarvested,
      raccoonDogsDispatched,
      dogFinalFatigue: this.dog.fatigue,
      totalBarks: this.dog.barksTotal,
      trialResult: this.getTrialResult(),
    };
  }

  getLiveMetrics(): { dogDistanceM: number; barkingDriveTimeSec: number; jumpsCount: number } {
    return {
      dogDistanceM: this.stats.dogDistanceM,
      barkingDriveTimeSec: this.stats.barkingDriveTimeSec,
      jumpsCount: this.stats.jumpsCount,
    };
  }

  private addLog(category: EventLogEntry['category'], messageFi: string, devOnly: boolean): void {
    this.logs.unshift({
      id: this.nextLogId++,
      timeSec: this.timeSec,
      category,
      messageFi,
      devOnly,
    });
    if (this.logs.length > 200) {
      this.logs.length = 200;
    }
  }

  exportSnapshot(): EngineSnapshot {
    const { visitedNodeIds, ...dogRest } = this.dog;
    return {
      mode: this.mode,
      seed: this.seed,
      mapId: this.map.presetId,
      rngState: this.rng.getState(),
      weather: this.weather,
      params: this.params,
      hares: this.hares,
      dog: {
        ...dogRest,
        visitedNodeIds: Array.from(visitedNodeIds),
      },
      hunter: this.hunter,
      passSpots: this.passSpots,
      markers: this.markers,
      inspections: this.inspections,
      logs: this.logs,
      activeEncounter: this.activeEncounter,
      shotRecords: this.shotRecords,
      trial: this.trial ? structuredClone(this.trial) : null,
      scent: this.scent.exportSnapshot(),
      timeSec: this.timeSec,
      startTimeSec: this.startTimeSec,
      isNightSimulated: this.isNightSimulated,
      isDayEnded: this.isDayEnded,
      nextLogId: this.nextLogId,
      stepCount: this.stepCount,
      pruneTimerSec: this.pruneTimerSec,
      stepAudioTimerSec: this.stepAudioTimerSec,
      stats: { ...this.stats },
    };
  }

  static fromSnapshot(snapshot: EngineSnapshot, audioCallbacks: AudioCallbacks = {}): SimulationEngine {
    const mode: HuntMode = snapshot.mode ?? 'METSASTYS';
    const engine = new SimulationEngine(
      snapshot.seed,
      snapshot.weather,
      snapshot.params,
      snapshot.dog.traits,
      audioCallbacks,
      true,
      snapshot.mapId ?? 'salokangas',
      mode
    );
    engine.rng.setState(snapshot.rngState);
    engine.hares = snapshot.hares;
    engine.dog = {
      ...snapshot.dog,
      visitedNodeIds: new Set<number>(snapshot.dog.visitedNodeIds ?? []),
    };
    engine.hunter = snapshot.hunter;
    engine.passSpots = snapshot.passSpots ?? [];
    engine.markers = snapshot.markers ?? [];
    engine.inspections = snapshot.inspections ?? [];
    engine.logs = snapshot.logs ?? [];
    engine.activeEncounter = snapshot.activeEncounter ?? null;
    engine.shotRecords = snapshot.shotRecords ?? [];
    engine.trial = snapshot.trial ?? (mode === 'AJOKOE' ? createInitialTrialState(snapshot.weather, snapshot.dog.barksTotal) : null);
    engine.scent.importSnapshot(snapshot.scent);
    engine.timeSec = snapshot.timeSec;
    engine.startTimeSec = snapshot.startTimeSec;
    engine.isNightSimulated = snapshot.isNightSimulated;
    engine.isDayEnded = snapshot.isDayEnded;
    engine.nextLogId = snapshot.nextLogId ?? 1;
    engine.stepCount = snapshot.stepCount ?? 0;
    engine.pruneTimerSec = snapshot.pruneTimerSec ?? 0;
    engine.stepAudioTimerSec = snapshot.stepAudioTimerSec ?? 0;
    engine.stats = {
      ...snapshot.stats,
      barkingDriveTimeSec: snapshot.stats.barkingDriveTimeSec ?? 0,
    };

    const snow = engine.weather.snowDepthCm;
    if (engine.map.isPosBlocked(engine.hunter.pos, snow)) {
      engine.hunter.pos = engine.map.findNearestPassablePoint(engine.hunter.pos, snow, 25);
    }
    if (engine.hunter.targetPos && engine.map.isPosBlocked(engine.hunter.targetPos, snow)) {
      engine.hunter.targetPos = engine.map.findNearestPassablePoint(
        engine.hunter.targetPos,
        snow,
        25,
        engine.hunter.pos
      );
    }
    if (engine.map.isPosBlocked(engine.dog.pos, snow)) {
      engine.dog.pos = engine.map.findNearestPassablePoint(engine.dog.pos, snow, 12);
    }
    if (engine.dog.currentTarget && engine.map.isPosBlocked(engine.dog.currentTarget, snow)) {
      engine.dog.currentTarget = engine.map.findNearestPassablePoint(
        engine.dog.currentTarget,
        snow,
        12,
        engine.dog.pos
      );
    }
    for (const h of engine.hares) {
      if (engine.map.isPosBlocked(h.pos, snow)) {
        h.pos = engine.map.findNearestPassablePoint(h.pos, snow, 45);
      }
      if (engine.map.isPosBlocked(h.targetPos, snow)) {
        h.targetPos = engine.map.findNearestPassablePoint(h.targetPos, snow, 45, h.pos);
      }
    }

    return engine;
  }
}

export interface EngineSnapshot {
  mode?: HuntMode;
  seed: number;
  mapId?: MapPresetId;
  rngState: number;
  weather: WeatherPreset;
  params: SimulationParams;
  hares: HareState[];
  dog: Omit<DogState, 'visitedNodeIds'> & { visitedNodeIds: number[] };
  hunter: HunterState;
  passSpots: PassSpot[];
  markers: MapMarker[];
  inspections: TrackInspectionResult[];
  logs: EventLogEntry[];
  activeEncounter: HuntingEncounter | null;
  shotRecords: ShotRecord[];
  trial?: TrialLiveState | null;
  scent: { nextNodeId: number; nodes: unknown[][] };
  timeSec: number;
  startTimeSec: number;
  isNightSimulated: boolean;
  isDayEnded: boolean;
  nextLogId: number;
  stepCount: number;
  pruneTimerSec: number;
  stepAudioTimerSec: number;
  stats: {
    dogDistanceM: number;
    searchTimeSec: number;
    nightTrailTimeSec: number;
    driveTimeSec: number;
    barkingDriveTimeSec?: number;
    lossTimeSec: number;
    jumpsCount: number;
    lossesCount: number;
    solvedLossesCount: number;
    hareSightingsCount: number;
    shotsFired: number;
    cleanKillsCount: number;
    woundedCount: number;
    harvestedCount: number;
  };
}
