import { SeededRandom, ValueNoise2D } from './prng';
import { MapPreset, MapPresetId, PassAssessment, TerrainProperties, TerrainType, Vec2 } from './types';
import { TERRAIN_TABLE } from './weather';

export const WORLD_SIZE_M = 3000;
export const CELL_SIZE_M = 15;
export const GRID_DIM = WORLD_SIZE_M / CELL_SIZE_M; // 200 x 200

export const MAP_PRESETS: MapPreset[] = [
  {
    id: 'salokangas',
    nameFi: 'Salokangas',
    subtitleFi: 'Perinteinen metsämaasto',
    descriptionFi:
      'Laajoja kuusikoita, taimikoita, suonotkoja, harjanteiden männikköjä ja metsäautoteitä. Klassinen metsäjäniksen salomaa.',
  },
  {
    id: 'peltokyla',
    nameFi: 'Peltokylä',
    subtitleFi: 'Peltoaukeat ja peltotiet',
    descriptionFi:
      'Viljelyspeltoja, suoria peltoteitä ja valtaojia metsäsaarekkeiden lomassa. Rehevä maalaismaisema peltojen reunoille sekä rusakko- ja metsäjänisjahdeille.',
  },
  {
    id: 'poyrysjarvi',
    nameFi: 'Pöyrysjärvi',
    subtitleFi: 'Suot, mäet ja suolampi',
    descriptionFi:
      'Palomäen, Lapiosuonmäen ja Hakalanmäen selänteet, ojitetut Sammalsuo, Pöyryssuo ja Pyöräsuo, suolampi Pöyrysjärvi sekä Vehkomaan ja Kuokkamaan peltokuvioita.',
  },
  {
    id: 'riihioja',
    nameFi: 'Riihioja',
    subtitleFi: 'Kyläpeltoja, suonotkoja ja kallioharjanteita',
    descriptionFi:
      'Riihiojan ja Männistönkulman peltoaukeat, ojitetut Järvisuo ja Pyöräsuo, Heimonkankaan, Supanmäen, Tinginkallion ja Kortesuonkallion selänteet sekä tie 11869.',
  },
];

export function getMapPreset(id?: MapPresetId): MapPreset {
  return MAP_PRESETS.find((m) => m.id === id) ?? MAP_PRESETS[0];
}

export interface PolylineFeature {
  id: string;
  kind: 'METSATIE' | 'PELTOTIE' | 'POLKU' | 'OJA';
  nameFi?: string;
  points: Vec2[];
  widthM: number;
}

export interface NamedPlace {
  name: string;
  kind: 'ALUE' | 'SUO' | 'KANGAS' | 'PELTO' | 'VESI';
  pos: Vec2;
  spotHeight?: string;
  spotPos?: Vec2;
}

export interface DenSite {
  id: string;
  kindFi: 'Pesäluola' | 'Louhikko' | 'Ladon alus' | 'Rumpu';
  pos: Vec2;
}

/**
 * Koko 3 × 3 km suomalainen metsästysalue.
 * Suunniteltu modulaariseksi, jotta uusia karttoja tai proseduraalisia generaattoreita voidaan lisätä helposti.
 */
export class WorldMap {
  readonly seed: number;
  readonly presetId: MapPresetId;
  readonly presetNameFi: string;
  readonly sizeM = WORLD_SIZE_M;
  readonly cellSizeM = CELL_SIZE_M;
  readonly gridDim = GRID_DIM;

  readonly baseCells: TerrainType[]; // 200 * 200
  readonly elevation: Float32Array;  // 200 * 200 (metreinä 95 - 165 m)
  readonly roads: PolylineFeature[] = [];
  readonly paths: PolylineFeature[] = [];
  readonly ditches: PolylineFeature[] = [];
  readonly places: NamedPlace[] = [];
  readonly denSites: DenSite[] = [];

  constructor(seed: number, presetId: MapPresetId = 'salokangas') {
    this.seed = seed;
    const preset = getMapPreset(presetId);
    this.presetId = preset.id;
    this.presetNameFi = preset.nameFi;
    this.baseCells = new Array<TerrainType>(GRID_DIM * GRID_DIM);
    this.elevation = new Float32Array(GRID_DIM * GRID_DIM);
    if (this.presetId === 'peltokyla') {
      this.generatePeltokyla(seed);
    } else if (this.presetId === 'poyrysjarvi') {
      this.generatePoyrysjarvi(seed);
    } else if (this.presetId === 'riihioja') {
      this.generateRiihioja(seed);
    } else {
      this.generateSalokangas(seed);
    }
  }

  private idx(gx: number, gy: number): number {
    return gy * GRID_DIM + gx;
  }

  private generateSalokangas(seed: number): void {
    const rng = new SeededRandom(seed);
    const elevNoise = new ValueNoise2D(seed ^ 0x9e3779b9);
    const moistureNoise = new ValueNoise2D(seed ^ 0x85ebca6b);
    const coverNoise = new ValueNoise2D(seed ^ 0xc2b2ae35);
    const detailNoise = new ValueNoise2D(seed ^ 0x27d4eb2f);

    // 1. Korkeuserot ja perusbiotoopit
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;

        const nx = wx / 1100;
        const ny = wy / 1100;

        // Korkeuskäyrät 96 m – 162 m välillä, harjanne vinottain läpi kartan
        const ridge = Math.sin((wx * 0.0014) + (wy * 0.0009)) * 0.16;
        const eVal = elevNoise.fbm(nx, ny, 4, 0.52, 2.0) + ridge;
        const elevM = 98 + Math.max(0, Math.min(1, eVal)) * 62;
        this.elevation[this.idx(gx, gy)] = elevM;

        const moist = moistureNoise.fbm(wx / 720, wy / 720, 3, 0.55, 2.1);
        const cover = coverNoise.fbm(wx / 480 + 7.3, wy / 480 + 2.1, 3, 0.5, 2.0);
        const detail = detailNoise.fbm(wx / 240 + 13.7, wy / 240 + 5.9, 2, 0.5, 2.0);

        let terrain: TerrainType = 'SEKAMETSA';

        // Suot painanteissa ja kosteissa notkoissa
        if (elevM < 114 && moist > 0.54) {
          terrain = 'SUO';
        } else if (elevM > 136 && moist < 0.52) {
          // Kuivahko kangasmännikkö korkeammilla selänteillä
          terrain = 'MANNIKKO';
        } else if (cover > 0.61 && detail > 0.48) {
          // Tiheä taimikko
          terrain = 'TAIMIKKO';
        } else if (moist > 0.52 && cover > 0.44) {
          // Kuusikko tuoreella kankaalla
          terrain = 'KUUSIKKO';
        } else if (cover < 0.31 && elevM > 116 && detail > 0.44) {
          // Hakkuuaukea
          terrain = 'HAKKUU';
        } else if (moist < 0.43) {
          terrain = 'MANNIKKO';
        } else {
          terrain = 'SEKAMETSA';
        }

        this.baseCells[this.idx(gx, gy)] = terrain;
      }
    }

    // 2. Muutama peltoaukea laitamille / notkoon (ruokailualueita yöksi)
    const fieldSpots: Vec2[] = [
      { x: 460 + rng.range(-80, 80), y: 2420 + rng.range(-80, 80) },
      { x: 2480 + rng.range(-100, 80), y: 640 + rng.range(-80, 100) },
    ];
    for (const f of fieldSpots) {
      const rx = rng.range(115, 165);
      const ry = rng.range(85, 130);
      const rot = rng.range(-0.4, 0.4);
      this.stampEllipse(f.x, f.y, rx, ry, rot, 'PELTO');
    }

    // 3. Lisää luontevia taimikko- ja kuusikkosaarekkeita (hyviä jänismaastoja)
    for (let i = 0; i < 14; i++) {
      const cx = rng.range(280, WORLD_SIZE_M - 280);
      const cy = rng.range(280, WORLD_SIZE_M - 280);
      const rx = rng.range(70, 150);
      const ry = rng.range(55, 125);
      const rot = rng.angle();
      const kind: TerrainType = rng.next() < 0.55 ? 'TAIMIKKO' : 'KUUSIKKO';
      this.stampEllipse(cx, cy, rx, ry, rot, kind);
    }

    // 4. Metsäautotiet (pääura + pistotie)
    const road1: Vec2[] = [
      { x: 0, y: 2150 + rng.range(-120, 120) },
      { x: 650, y: 1980 + rng.range(-90, 90) },
      { x: 1320, y: 1740 + rng.range(-90, 90) },
      { x: 1960, y: 1460 + rng.range(-90, 90) },
      { x: 2540, y: 1080 + rng.range(-90, 90) },
      { x: 3000, y: 860 + rng.range(-120, 120) },
    ];
    const road2: Vec2[] = [
      { x: 1320, y: road1[2].y },
      { x: 1180 + rng.range(-80, 80), y: 1180 },
      { x: 960 + rng.range(-80, 80), y: 680 },
      { x: 740 + rng.range(-100, 100), y: 0 },
    ];
    const road3: Vec2[] = [
      { x: 1960, y: road1[3].y },
      { x: 2210 + rng.range(-80, 80), y: 2020 },
      { x: 2420 + rng.range(-80, 80), y: 2620 },
      { x: 2560, y: 3000 },
    ];

    this.roads.push(
      { id: 'tie-1', kind: 'METSATIE', nameFi: 'Salontie', points: this.subdividePolyline(road1, 40), widthM: 9 },
      { id: 'tie-2', kind: 'METSATIE', nameFi: 'Pohjantie', points: this.subdividePolyline(road2, 40), widthM: 8 },
      { id: 'tie-3', kind: 'METSATIE', nameFi: 'Kankaanpääntie', points: this.subdividePolyline(road3, 40), widthM: 8 }
    );

    // 5. Polkuja ja metsäuria
    const path1: Vec2[] = [
      { x: 320, y: 820 },
      { x: 760, y: 980 },
      { x: 1180, y: 1180 },
      { x: 1580, y: 1210 },
      { x: 2040, y: 940 },
    ];
    const path2: Vec2[] = [
      { x: 820, y: 2450 },
      { x: 1260, y: 2210 },
      { x: 1680, y: 1990 },
      { x: 2120, y: 2050 },
    ];
    this.paths.push(
      { id: 'polku-1', kind: 'POLKU', points: this.subdividePolyline(path1, 35), widthM: 5 },
      { id: 'polku-2', kind: 'POLKU', points: this.subdividePolyline(path2, 35), widthM: 5 }
    );

    // 6. Ojaverkosto (suoalueiden ja notkojen halki)
    for (let i = 0; i < 6; i++) {
      const sx = rng.range(350, 2650);
      const sy = rng.range(350, 2650);
      const dir = rng.range(0, Math.PI);
      const len = rng.range(340, 720);
      const pts: Vec2[] = [];
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        pts.push({
          x: sx + Math.cos(dir) * len * t + rng.range(-22, 22),
          y: sy + Math.sin(dir) * len * t + rng.range(-22, 22),
        });
      }
      this.ditches.push({
        id: `oja-${i + 1}`,
        kind: 'OJA',
        points: pts,
        widthM: 5,
      });
    }

    // 7. Paina tie-, polku- ja ojarasterit soluihin nopeaa hakua varten
    this.rasterizeFeatures(this.ditches, 'OJA');
    this.rasterizeFeatures(this.paths, 'POLKU');
    this.rasterizeFeatures(this.roads, 'METSATIE');

    // 8. Karttanimistö maamerkiksi pelaajalle
    this.places.push(
      { name: 'Hirvikangas', kind: 'KANGAS', pos: { x: 760, y: 740 } },
      { name: 'Korvensuo', kind: 'SUO', pos: { x: 1650, y: 780 } },
      { name: 'Sammalkorpi', kind: 'ALUE', pos: { x: 1080, y: 1580 } },
      { name: 'Kalliorinne', kind: 'KANGAS', pos: { x: 2150, y: 1220 } },
      { name: 'Ristisalo', kind: 'ALUE', pos: { x: 1680, y: 2320 } },
      { name: 'Alapelto', kind: 'PELTO', pos: fieldSpots[0] },
      { name: 'Koivupelto', kind: 'PELTO', pos: fieldSpots[1] }
    );

    // 9. Ketun ja pienpetojen luontaiset suojaluolat, louhikot ja tierummut
    this.denSites.push(
      { id: 'den-s1', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 2140 + rng.range(-70, 70), y: 1210 + rng.range(-70, 70) }, 160) },
      { id: 'den-s2', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 780 + rng.range(-80, 80), y: 760 + rng.range(-80, 80) }, 160) },
      { id: 'den-s3', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 1640 + rng.range(-90, 90), y: 2290 + rng.range(-90, 90) }, 160) },
      { id: 'den-s4', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 1090 + rng.range(-70, 70), y: 1590 + rng.range(-70, 70) }, 160) },
      { id: 'den-s5', kindFi: 'Rumpu', pos: this.clampToWorld({ x: road1[3].x + rng.range(-30, 30), y: road1[3].y + rng.range(-30, 30) }, 160) }
    );
  }

  /**
   * Kartta 2: Peltokylä — viljelyspeltoja, peltoteitä ja ojalinjoja metsäsaarekkeiden lomassa.
   * Suunniteltu myös tulevia rusakkojahteja ja peltoreunojen koirakoettelemuksia varten.
   */
  private generatePeltokyla(seed: number): void {
    const rng = new SeededRandom(seed ^ 0x517cc1b7);
    const elevNoise = new ValueNoise2D(seed ^ 0x9e3779b9);
    const moistureNoise = new ValueNoise2D(seed ^ 0x85ebca6b);
    const coverNoise = new ValueNoise2D(seed ^ 0xc2b2ae35);
    const detailNoise = new ValueNoise2D(seed ^ 0x27d4eb2f);

    // 1. Loiva jokilaakso ja ympäröivät metsäselänteet
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;

        // Laakso kulkee koillisesta lounaaseen, reunoilla loivaa metsäkangasta
        const valleyDist = Math.abs((wx - 1500) * 0.55 + (wy - 1500) * 0.83) / 1400;
        const eRaw = elevNoise.fbm(wx / 1200, wy / 1200, 4, 0.5, 2.0);
        const elevM = 92 + Math.max(0, Math.min(1, eRaw * 0.65 + valleyDist * 0.45)) * 52;
        this.elevation[this.idx(gx, gy)] = elevM;

        const moist = moistureNoise.fbm(wx / 680, wy / 680, 3, 0.52, 2.0);
        const cover = coverNoise.fbm(wx / 460 + 5.1, wy / 460 + 3.4, 3, 0.5, 2.0);
        const detail = detailNoise.fbm(wx / 220 + 11.2, wy / 220 + 8.7, 2, 0.5, 2.0);

        let terrain: TerrainType = 'SEKAMETSA';
        if (elevM < 102 && moist > 0.62) {
          terrain = 'SUO';
        } else if (elevM > 124 && moist < 0.48) {
          terrain = 'MANNIKKO';
        } else if (cover > 0.59 && detail > 0.46) {
          terrain = 'TAIMIKKO';
        } else if (moist > 0.49 && cover > 0.43) {
          terrain = 'KUUSIKKO';
        } else if (cover < 0.28 && elevM > 112 && detail > 0.46) {
          terrain = 'HAKKUU';
        } else if (moist < 0.42) {
          terrain = 'MANNIKKO';
        } else {
          terrain = 'SEKAMETSA';
        }

        this.baseCells[this.idx(gx, gy)] = terrain;
      }
    }

    // 2. Laajahkot peltolohkot laakson ja rinteiden lomassa (~16–22 % pinta-alasta)
    const fieldAngle = rng.range(-0.22, 0.18);
    const parcels: { cx: number; cy: number; hw: number; hh: number; rot: number; name: string }[] = [
      { cx: 740 + rng.range(-55, 55), cy: 1960 + rng.range(-55, 55), hw: 295, hh: 195, rot: fieldAngle, name: 'Alapelto' },
      { cx: 1210 + rng.range(-50, 50), cy: 1860 + rng.range(-50, 50), hw: 270, hh: 180, rot: fieldAngle + 0.08, name: 'Isopelto' },
      { cx: 1710 + rng.range(-50, 50), cy: 1560 + rng.range(-50, 50), hw: 315, hh: 205, rot: fieldAngle - 0.06, name: 'Latopelto' },
      { cx: 2210 + rng.range(-55, 55), cy: 1240 + rng.range(-55, 55), hw: 285, hh: 185, rot: fieldAngle + 0.12, name: 'Jokiniitty' },
      { cx: 920 + rng.range(-50, 50), cy: 1210 + rng.range(-50, 50), hw: 245, hh: 165, rot: fieldAngle - 0.15, name: 'Rantapelto' },
      { cx: 1460 + rng.range(-50, 50), cy: 980 + rng.range(-50, 50), hw: 235, hh: 155, rot: fieldAngle + 0.05, name: 'Kaurapelto' },
      { cx: 2140 + rng.range(-60, 60), cy: 2040 + rng.range(-60, 60), hw: 230, hh: 155, rot: fieldAngle - 0.18, name: 'Savirinne' },
    ];

    for (const p of parcels) {
      this.stampRotatedRect(p.cx, p.cy, p.hw, p.hh, p.rot, 'PELTO');
    }

    // 3. Suojaisat metsäsaarekkeet ja kuusikko/taimikkokaistaleet peltojen reunamilla
    const coverIslands: Vec2[] = [
      { x: 980, y: 1620 },
      { x: 1440, y: 1440 },
      { x: 1960, y: 1440 },
      { x: 1220, y: 1180 },
      { x: 1840, y: 1860 },
      { x: 540, y: 1580 },
      { x: 2480, y: 1520 },
    ];
    for (const isl of coverIslands) {
      const rx = rng.range(72, 118);
      const ry = rng.range(52, 92);
      const kind: TerrainType = rng.next() < 0.55 ? 'TAIMIKKO' : 'KUUSIKKO';
      this.stampEllipse(
        isl.x + rng.range(-35, 35),
        isl.y + rng.range(-35, 35),
        rx,
        ry,
        rng.angle(),
        kind
      );
    }
    for (let i = 0; i < 8; i++) {
      const cx = rng.range(260, WORLD_SIZE_M - 260);
      const cy = rng.next() < 0.5 ? rng.range(220, 740) : rng.range(2280, WORLD_SIZE_M - 220);
      const kind: TerrainType = rng.next() < 0.5 ? 'TAIMIKKO' : 'KUUSIKKO';
      this.stampEllipse(cx, cy, rng.range(75, 140), rng.range(55, 115), rng.angle(), kind);
    }

    // 4. Kylätie (metsätie) + suorat ja kaartelevat peltotiet peltoaukeiden halki ja reunoilla
    const jx1 = 960 + rng.range(-45, 45);
    const jy1 = 1710 + rng.range(-45, 45);
    const jx2 = 1560 + rng.range(-45, 45);
    const jy2 = 1410 + rng.range(-45, 45);
    const jx3 = 2040 + rng.range(-45, 45);
    const jy3 = 1130 + rng.range(-45, 45);

    const mainRoad: Vec2[] = [
      { x: 0, y: 2140 + rng.range(-80, 80) },
      { x: 460, y: 1960 + rng.range(-50, 50) },
      { x: jx1, y: jy1 },
      { x: jx2, y: jy2 },
      { x: jx3, y: jy3 },
      { x: 2620, y: 820 + rng.range(-60, 60) },
      { x: 3000, y: 640 + rng.range(-80, 80) },
    ];

    const farmRoad1: Vec2[] = [
      { x: 440, y: 2160 },
      { x: 740, y: 1960 },
      { x: jx1, y: jy1 },
      { x: 1080, y: 1320 },
      { x: 910, y: 980 },
      { x: 760, y: 420 },
    ];

    const farmRoad2: Vec2[] = [
      { x: jx2, y: jy2 },
      { x: 1520, y: 1120 },
      { x: 1460, y: 820 },
      { x: 1680, y: 380 },
    ];

    const farmRoad3: Vec2[] = [
      { x: jx1, y: jy1 },
      { x: 1310, y: 1920 },
      { x: 1790, y: 1760 },
      { x: 2180, y: 2140 },
      { x: 2560, y: 2480 },
    ];

    const farmRoad4: Vec2[] = [
      { x: jx3, y: jy3 },
      { x: 2290, y: 1420 },
      { x: 2580, y: 1740 },
    ];

    this.roads.push(
      { id: 'tie-kyla', kind: 'METSATIE', nameFi: 'Kylätie', points: this.subdividePolyline(mainRoad, 40), widthM: 9 },
      { id: 'peltotie-1', kind: 'PELTOTIE', nameFi: 'Rantapeltotie', points: this.subdividePolyline(farmRoad1, 35), widthM: 6.5 },
      { id: 'peltotie-2', kind: 'PELTOTIE', nameFi: 'Kaurapellontie', points: this.subdividePolyline(farmRoad2, 35), widthM: 6.5 },
      { id: 'peltotie-3', kind: 'PELTOTIE', nameFi: 'Latotie', points: this.subdividePolyline(farmRoad3, 35), widthM: 6.5 },
      { id: 'peltotie-4', kind: 'PELTOTIE', nameFi: 'Jokiniityntie', points: this.subdividePolyline(farmRoad4, 35), widthM: 6.5 }
    );

    // 5. Metsäpolkuja metsäsaarekkeiden ja reunaselänteiden välillä
    this.paths.push(
      {
        id: 'polku-p1',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 340, y: 740 },
            { x: 680, y: 820 },
            { x: 960, y: 980 },
            { x: 1260, y: 820 },
          ],
          35
        ),
        widthM: 5,
      },
      {
        id: 'polku-p2',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 960, y: 2380 },
            { x: 1380, y: 2280 },
            { x: 1790, y: 2240 },
            { x: 2240, y: 2360 },
          ],
          35
        ),
        widthM: 5,
      }
    );

    // 6. Pelto-ojat ja valtaojat peltojen reunoilla sekä pari metsäojaa
    const fieldDitches: Vec2[][] = [
      [
        { x: 520, y: 2100 },
        { x: 980, y: 1990 },
        { x: 1460, y: 1730 },
        { x: 1980, y: 1480 },
        { x: 2480, y: 1180 },
      ],
      [
        { x: 720, y: 1360 },
        { x: 1180, y: 1180 },
        { x: 1690, y: 940 },
      ],
      [
        { x: 1200, y: 2060 },
        { x: 1620, y: 2020 },
        { x: 2020, y: 1920 },
      ],
    ];
    fieldDitches.forEach((pts, idx) => {
      this.ditches.push({
        id: `valtaoja-${idx + 1}`,
        kind: 'OJA',
        points: this.subdividePolyline(pts, 40),
        widthM: 5.5,
      });
    });

    // 7. Rasteroi ojat, polut, peltotiet ja päätie maastoruudukkoon
    this.rasterizeFeatures(this.ditches, 'OJA');
    this.rasterizeFeatures(this.paths, 'POLKU');
    this.rasterizeFeatures(
      this.roads.filter((r) => r.kind === 'PELTOTIE'),
      'PELTOTIE'
    );
    this.rasterizeFeatures(
      this.roads.filter((r) => r.kind === 'METSATIE'),
      'METSATIE'
    );

    // 8. Paikannimet maamerkeiksi
    this.places.push(
      { name: parcels[0].name, kind: 'PELTO', pos: { x: parcels[0].cx, y: parcels[0].cy } },
      { name: parcels[1].name, kind: 'PELTO', pos: { x: parcels[1].cx, y: parcels[1].cy } },
      { name: parcels[2].name, kind: 'PELTO', pos: { x: parcels[2].cx, y: parcels[2].cy } },
      { name: parcels[3].name, kind: 'PELTO', pos: { x: parcels[3].cx, y: parcels[3].cy } },
      { name: parcels[4].name, kind: 'PELTO', pos: { x: parcels[4].cx, y: parcels[4].cy } },
      { name: 'Pahkakuusikko', kind: 'ALUE', pos: { x: 480, y: 660 } },
      { name: 'Korvenlaita', kind: 'KANGAS', pos: { x: 2380, y: 520 } },
      { name: 'Takametsä', kind: 'ALUE', pos: { x: 1240, y: 2540 } }
    );

    // 9. Peltojen reunojen ladonaluset, tierummut ja metsäsaarekkeiden louhikot
    this.denSites.push(
      { id: 'den-p1', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: parcels[2].cx + 185, y: parcels[2].cy + 40 }, 160) },
      { id: 'den-p2', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: parcels[0].cx - 170, y: parcels[0].cy - 55 }, 160) },
      { id: 'den-p3', kindFi: 'Louhikko', pos: this.clampToWorld({ x: coverIslands[1].x + rng.range(-30, 30), y: coverIslands[1].y + rng.range(-30, 30) }, 160) },
      { id: 'den-p4', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 520 + rng.range(-70, 70), y: 710 + rng.range(-70, 70) }, 160) },
      { id: 'den-p5', kindFi: 'Rumpu', pos: this.clampToWorld({ x: jx2 + rng.range(-25, 25), y: jy2 + rng.range(-25, 25) }, 160) }
    );
  }

  /**
   * Kartta 3: Pöyrysjärvi — tarkka MML-mukaelma: Vohlanmäki, Hilsdal, Hakalanmäki,
   * Kuokkamaa, Pyöräsuo, Vihtorinmäki, Palomäki (80.0 m), Lapiosuo & Lapiosuonmäki,
   * Vehkomaa, Mäyrämäki, Sorsamaa, Maijaniitty, Sammalsuo, Pöyryssuo, Pöyrysjärvi (61.4 m) ja Kesselsuo.
   */
  private generatePoyrysjarvi(seed: number): void {
    const rng = new SeededRandom(seed ^ 0x6a09e667);
    const elevNoise = new ValueNoise2D(seed ^ 0xbb67ae85);
    const moistureNoise = new ValueNoise2D(seed ^ 0x3c6ef372);
    const coverNoise = new ValueNoise2D(seed ^ 0xa54ff53a);
    const detailNoise = new ValueNoise2D(seed ^ 0x510e527f);

    const hillBump = (
      wx: number,
      wy: number,
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      rot: number,
      height: number
    ): number => {
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const dx = wx - cx;
      const dy = wy - cy;
      const lx = (dx * cos + dy * sin) / rx;
      const ly = (-dx * sin + dy * cos) / ry;
      const d2 = lx * lx + ly * ly;
      if (d2 >= 2.0) return 0;
      return height * Math.exp(-d2 * 1.85);
    };

    const pondCenter = { x: 1850 + rng.range(-18, 18), y: 2440 + rng.range(-18, 18) };

    // 1. Korkeuserot (58 m – 84 m) kuvan mäkien ja suoaltaiden mukaan
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;

        const baseNoise = elevNoise.fbm(wx / 680, wy / 680, 4, 0.5, 2.0) * 5.2;

        // Keskellä ja koillisessa kulkeva laaja SSW–NNE suoallas (Pöyryssuo -> Sammalsuo -> Mäyrämäen suo)
        const basinLineX = 1860 + (2400 - wy) * 0.24;
        const basinDist = Math.abs(wx - basinLineX);
        const basinDip = -5.5 * Math.exp(-(basinDist * basinDist) / (500 * 500));

        let hills = 0;
        hills += hillBump(wx, wy, 320, 260, 220, 230, -0.15, 19.5);  // Vohlanmäki (80 m+)
        hills += hillBump(wx, wy, 350, 1740, 145, 230, -0.12, 14.5); // Hakalanmäen saareke
        hills += hillBump(wx, wy, 900, 420, 150, 190, 0.1, 13.0);    // Kumpu Kuokkamaan länsipuolella
        hills += hillBump(wx, wy, 1380, 1020, 200, 210, 0.08, 18.0); // Palomäki
        hills += hillBump(wx, wy, 1140, 1260, 165, 185, -0.22, 18.6);// Palomäen 80.0 m lakikumpu
        hills += hillBump(wx, wy, 920, 1740, 165, 220, 0.08, 15.2);  // Länsikumpu Palomäestä etelään
        hills += hillBump(wx, wy, 1580, 680, 150, 160, 0.18, 15.5);  // Vihtorinmäki
        hills += hillBump(wx, wy, 1840, 1180, 140, 310, 0.28, 18.5); // Lapiosuonmäki (80 m harjanne)
        hills += hillBump(wx, wy, 1610, 1840, 155, 210, 0.35, 17.8); // Lapiosuonmäen eteläjatke
        hills += hillBump(wx, wy, 2360, 780, 145, 120, -0.1, 9.5);   // Mäyrämäen suosaareke
        hills += hillBump(wx, wy, 2560, 2440, 195, 270, -0.18, 16.5);// Pöyryssuon itäinen taimikkomäki
        hills += hillBump(wx, wy, 2860, 740, 180, 210, 0.15, 14.0);  // Koilliskumpu (Maijaniityn alla)
        hills += hillBump(wx, wy, 1180, 2560, 165, 210, -0.1, 13.5); // Lounaisharjanne

        // Idän peltolaakso (~59–62 m)
        const eastLow = wx > 2500 && wy < 2100 ? -((wx - 2500) / 500) * 3.5 : 0;

        const elevM = Math.max(57.5, Math.min(84.5, 62.2 + baseNoise + basinDip + hills + eastLow));
        this.elevation[this.idx(gx, gy)] = elevM;

        const moist = moistureNoise.fbm(wx / 620, wy / 620, 3, 0.54, 2.0);
        const cover = coverNoise.fbm(wx / 410 + 4.2, wy / 410 + 7.1, 3, 0.5, 2.0);
        const detail = detailNoise.fbm(wx / 200 + 9.5, wy / 200 + 3.8, 2, 0.5, 2.0);

        let terrain: TerrainType = 'SEKAMETSA';
        if (elevM > 74.0 && moist < 0.56) {
          terrain = 'MANNIKKO';
        } else if (cover > 0.61 && detail > 0.46) {
          terrain = 'TAIMIKKO';
        } else if (moist > 0.50 && cover > 0.44) {
          terrain = 'KUUSIKKO';
        } else if (moist < 0.44) {
          terrain = 'MANNIKKO';
        } else {
          terrain = 'SEKAMETSA';
        }
        this.baseCells[this.idx(gx, gy)] = terrain;
      }
    }

    // 2. Suoalueet: Pöyryssuo, Sammalsuo, Lapiosuo, Pyöräsuo ja Kesselsuo
    const mireLobes: [number, number, number, number, number][] = [
      [1940, 2720, 460, 340, 0.22],  // Eteläinen Pöyryssuo
      [1960, 2240, 410, 380, 0.18],  // Pöyryssuo & Sammalsuo
      [2160, 1680, 380, 380, 0.24],  // Sammalsuo
      [2340, 1020, 360, 320, 0.22],  // Pohjoisosa (Mäyrämäen ympäristö)
      [1680, 1480, 105, 225, 0.26],  // Lapiosuo (kapea suo Palomäen & Lapiosuonmäen välissä)
      [1680, 1140, 95, 170, 0.22],
      [1520, 160, 310, 195, -0.1],   // Pyöräsuo pohjoisessa
      [1480, 2860, 190, 150, 0.1],   // Kesselsuo etelässä
      [1350, 2220, 145, 115, 0.2],   // Pieni ojitettu suo Palomäen eteläpuolella
      [940, 2560, 110, 180, 0.05],   // Lounainen kapea suo
    ];
    for (const [cx, cy, rx, ry, rot] of mireLobes) {
      this.stampEllipse(cx, cy, rx, ry, rot, 'SUO');
    }

    // Mäyrämäki: selkeä metsäsaareke keskellä pohjoista suota (Vehkomaan eteläpuolella)
    this.stampEllipse(2360, 780, 145, 105, -0.08, 'MANNIKKO');

    // Tasoita korkeutta lähellä Pöyrysjärveä (61.4 m)
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;
        const dPond = Math.hypot(wx - pondCenter.x, wy - pondCenter.y);
        if (dPond < 220) {
          const blend = Math.max(0, 1 - dPond / 220);
          const idx = this.idx(gx, gy);
          this.elevation[idx] = this.elevation[idx] * (1 - blend * 0.78) + 61.4 * (blend * 0.78);
        }
      }
    }

    // 3. Pöyrysjärvi (suolampi keskellä Pöyryssuota, 61.4 m) + neva/rahkareunus koillispuolella
    this.stampEllipse(pondCenter.x + 48, pondCenter.y - 38, 145, 140, 0.2, 'HAKKUU');
    this.stampPond(pondCenter.x, pondCenter.y, 110, 82, seed ^ 0x243f6a88);

    // 4. Pellot tarkasti kuvan peltokuvioiden mukaan:
    // Länsipuolen iso peltoaukea (Hilsdal & Hakalanmäen ympäristö)
    this.stampRotatedRect(420, 1520, 315, 980, 0.03, 'PELTO');
    this.stampRotatedRect(180, 2540, 260, 420, 0.12, 'PELTO');
    // Hakalanmäen metsäsaareke keskellä länsipeltoa!
    this.stampEllipse(355, 1740, 130, 235, -0.14, 'MANNIKKO');
    this.stampEllipse(355, 1710, 85, 145, -0.14, 'KUUSIKKO');

    // Kuokkamaa (pitkänomainen luoteispelto)
    this.stampRotatedRect(1120, 455, 285, 95, 0.24, 'PELTO');
    // Vehkomaa (laaja peltoaukea pohjoisessa/koillisessa)
    this.stampRotatedRect(2260, 340, 395, 185, -0.22, 'PELTO');
    // Maijaniitty & Sorsamaan itälaidan pellot
    this.stampRotatedRect(2840, 1420, 240, 480, -0.24, 'PELTO');
    this.stampRotatedRect(2620, 1020, 95, 125, -0.18, 'PELTO');
    this.stampRotatedRect(2920, 320, 180, 210, -0.15, 'PELTO');
    this.stampRotatedRect(2860, 2760, 240, 210, -0.25, 'PELTO');

    // 5. Kuvan mukaiset taimikot, kuusikot ja aukiot
    const specialStands: [number, number, number, number, number, TerrainType][] = [
      [2560, 2440, 155, 225, -0.18, 'TAIMIKKO'], // Itärinteen iso vihreäviivoitettu taimikkomäki
      [1220, 210, 145, 95, -0.22, 'TAIMIKKO'],   // Pyöräsuon länsipuolen taimikko
      [2840, 740, 125, 165, 0.15, 'TAIMIKKO'],   // Koilliskummun taimikko
      [1840, 1180, 100, 220, 0.28, 'KUUSIKKO'],  // Lapiosuonmäen rinnekuusikko
      [1380, 1020, 140, 160, 0.1, 'KUUSIKKO'],   // Palomäen kuusikko
      [880, 1140, 120, 100, 0.1, 'HAKKUU'],      // Hilsdal/Palomäki länsilaita (keltainen aukko kuvassa)
      [1140, 2560, 120, 120, 0.1, 'SEKAMETSA'],
    ];
    for (const [cx, cy, rx, ry, rot, kind] of specialStands) {
      this.stampEllipse(cx, cy, rx, ry, rot, kind);
    }

    // 6. Päätie (punainen MML-tie kuvan reittiä pitkin) ja peltotiet / polut
    const mainRoad: Vec2[] = [
      { x: 0, y: 1220 },
      { x: 580, y: 1050 },
      { x: 1120, y: 840 },
      { x: 1440, y: 740 },
      { x: 1640, y: 890 },
      { x: 1860, y: 720 },
      { x: 1860, y: 260 },
      { x: 1920, y: 0 },
    ];
    const hakalaLoopRoad: Vec2[] = [
      { x: 240, y: 1150 },
      { x: 210, y: 1450 },
      { x: 95, y: 1780 },
      { x: 260, y: 2240 },
      { x: 435, y: 2110 },
      { x: 410, y: 1520 },
      { x: 255, y: 1360 },
    ];
    const paloDiagRoad: Vec2[] = [
      { x: 980, y: 980 },
      { x: 1180, y: 1360 },
      { x: 1400, y: 1820 },
      { x: 1680, y: 2240 },
    ];
    const vehkomaaRoad: Vec2[] = [
      { x: 1860, y: 720 },
      { x: 2480, y: 520 },
      { x: 2760, y: 0 },
    ];
    const eastHillRoad: Vec2[] = [
      { x: 2580, y: 2320 },
      { x: 2460, y: 2680 },
      { x: 2340, y: 3000 },
    ];

    this.roads.push(
      { id: 'tie-vehkomaa', kind: 'METSATIE', nameFi: 'Vehkomaantie', points: this.subdividePolyline(mainRoad, 35), widthM: 9 },
      { id: 'tie-hakala', kind: 'PELTOTIE', nameFi: 'Hakalanmäentie', points: this.subdividePolyline(hakalaLoopRoad, 35), widthM: 6.5 },
      { id: 'tie-palomaki', kind: 'PELTOTIE', nameFi: 'Palomäentie', points: this.subdividePolyline(paloDiagRoad, 35), widthM: 6.5 },
      { id: 'tie-koivikko', kind: 'PELTOTIE', nameFi: 'Sorsamaantie', points: this.subdividePolyline(vehkomaaRoad, 35), widthM: 6.5 },
      { id: 'tie-poyryssuo', kind: 'PELTOTIE', nameFi: 'Pöyryssuontie', points: this.subdividePolyline(eastHillRoad, 35), widthM: 6.5 }
    );

    const pathLapiosuo: Vec2[] = [
      { x: 1960, y: 720 },
      { x: 1980, y: 1280 },
      { x: 1780, y: 1780 },
      { x: 1620, y: 2060 },
      { x: 1260, y: 2020 },
      { x: 740, y: 1940 },
    ];
    const pathSorsamaa: Vec2[] = [
      { x: 2620, y: 980 },
      { x: 2720, y: 1460 },
      { x: 2920, y: 1680 },
    ];

    this.paths.push(
      { id: 'polku-lapiosuo', kind: 'POLKU', points: this.subdividePolyline(pathLapiosuo, 35), widthM: 5 },
      { id: 'polku-sorsamaa', kind: 'POLKU', points: this.subdividePolyline(pathSorsamaa, 35), widthM: 5 }
    );

    // 7. Suon kalanruoto-ojitus (Pöyryssuo, Mäyrämäen suo, Pyöräsuo & Lapiosuo)
    const mainDitch: Vec2[] = [
      { x: 2140, y: 2920 },
      { x: 1960, y: 2490 },
      { x: 2260, y: 2040 },
      { x: 2560, y: 1420 },
      { x: 2620, y: 940 },
    ];
    this.ditches.push({
      id: 'oja-valta',
      kind: 'OJA',
      points: this.subdividePolyline(mainDitch, 40),
      widthM: 5.8,
    });

    const ditchLines: [number, number, number, number][] = [
      // Pöyryssuon eteläinen kalanruoto-ojitus
      [2040, 2790, 2380, 2960],
      [2010, 2650, 2400, 2840],
      [1970, 2510, 2390, 2700],
      [2060, 2360, 2390, 2510],
      [1960, 2490, 1740, 2660],
      [1940, 2640, 1720, 2820],
      // Mäyrämäen suon ja Sorsamaan viiva-ojat
      [1960, 860, 2500, 680],
      [1980, 990, 2540, 800],
      [2000, 1120, 2560, 930],
      // Pyöräsuon pohjoinen ojitus
      [1340, 120, 1740, 40],
      [1360, 230, 1760, 150],
      // Lapiosuon ja länsireunan ojat
      [1640, 1680, 1740, 1280],
      [880, 1520, 1180, 1820],
      [2640, 1160, 2940, 1560],
    ];
    ditchLines.forEach(([x1, y1, x2, y2], idx) => {
      this.ditches.push({
        id: `oja-sivu-${idx + 1}`,
        kind: 'OJA',
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ],
        widthM: 4.5,
      });
    });

    // 8. Rasteroi ojat, polut ja tiet
    this.rasterizeFeatures(this.ditches, 'OJA');
    this.rasterizeFeatures(this.paths, 'POLKU');
    this.rasterizeFeatures(
      this.roads.filter((r) => r.kind === 'PELTOTIE'),
      'PELTOTIE'
    );
    this.rasterizeFeatures(
      this.roads.filter((r) => r.kind === 'METSATIE'),
      'METSATIE'
    );
    this.stampPond(pondCenter.x, pondCenter.y, 104, 76, seed ^ 0x243f6a88);

    // 9. Kuvan mukainen tarkka karttanimistö ja korkeusluvut
    this.places.push(
      { name: 'Vohlanmäki', kind: 'KANGAS', pos: { x: 320, y: 240 } },
      { name: 'Hilsdal', kind: 'PELTO', pos: { x: 280, y: 1270 } },
      { name: 'Hakalanmäki', kind: 'KANGAS', pos: { x: 365, y: 1745 } },
      { name: 'Kuokkamaa', kind: 'PELTO', pos: { x: 1120, y: 455 } },
      { name: 'Pyöräsuo', kind: 'SUO', pos: { x: 1520, y: 155 } },
      { name: 'Vihtorinmäki', kind: 'KANGAS', pos: { x: 1560, y: 655 } },
      { name: 'Palomäki', kind: 'KANGAS', pos: { x: 1380, y: 1020 }, spotHeight: '80.0', spotPos: { x: 1140, y: 1260 } },
      { name: 'Lapiosuo', kind: 'SUO', pos: { x: 1680, y: 1520 } },
      { name: 'Lapiosuonmäki', kind: 'KANGAS', pos: { x: 1840, y: 1180 } },
      { name: 'Vehkomaa', kind: 'PELTO', pos: { x: 2180, y: 345 } },
      { name: 'Mäyrämäki', kind: 'KANGAS', pos: { x: 2360, y: 780 } },
      { name: 'Sorsamaa', kind: 'PELTO', pos: { x: 2630, y: 1020 } },
      { name: 'Maijaniitty', kind: 'PELTO', pos: { x: 2850, y: 420 } },
      { name: 'Sammalsuo', kind: 'SUO', pos: { x: 1960, y: 1840 } },
      { name: 'Pöyryssuo', kind: 'SUO', pos: { x: 1900, y: 2220 } },
      {
        name: 'Pöyrysjärvi',
        kind: 'VESI',
        pos: { x: pondCenter.x + 150, y: pondCenter.y - 35 },
        spotHeight: '61.4',
        spotPos: { x: pondCenter.x + 120, y: pondCenter.y + 10 },
      },
      { name: 'Kesselsuo', kind: 'SUO', pos: { x: 1480, y: 2860 } }
    );

    // 10. Ketun ja pienpetojen luontaiset piilopaikat
    this.denSites.push(
      { id: 'den-j1', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 1830 + rng.range(-40, 40), y: 1190 + rng.range(-50, 50) }, 160) },
      { id: 'den-j2', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 1140 + rng.range(-60, 60), y: 1260 + rng.range(-60, 60) }, 160) },
      { id: 'den-j3', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: 2040 + rng.range(-50, 50), y: 440 + rng.range(-30, 30) }, 160) },
      { id: 'den-j4', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: 460 + rng.range(-45, 45), y: 1320 + rng.range(-50, 50) }, 160) },
      { id: 'den-j5', kindFi: 'Rumpu', pos: this.clampToWorld({ x: 1860 + rng.range(-25, 25), y: 720 + rng.range(-25, 25) }, 160) }
    );
  }

  /**
   * Kartta 4: Riihioja — tarkka MML-mukaelma: Rappukorpi, Anttila, Männistönkulma,
   * Järvisuo, Muorikanniitty, Heimonkangas (80 m+), Rintala, Möysä, Tinginkallio,
   * Takala, Riihioja, Sirkkala, Koirakallio, Peräniitty, Supanmäki, Kantola,
   * Lehtisaari, Pyöräsuo, Kortesuonkallio, Kortesuo ja Soidinsuo.
   */
  private generateRiihioja(seed: number): void {
    const rng = new SeededRandom(seed ^ 0x3b8f91c3);
    const elevNoise = new ValueNoise2D(seed ^ 0x9b05688c);
    const moistureNoise = new ValueNoise2D(seed ^ 0x1f83d9ab);
    const coverNoise = new ValueNoise2D(seed ^ 0x5be0cd19);
    const detailNoise = new ValueNoise2D(seed ^ 0x72a4f121);

    const hillBump = (
      wx: number,
      wy: number,
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      rot: number,
      height: number
    ): number => {
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const dx = wx - cx;
      const dy = wy - cy;
      const lx = (dx * cos + dy * sin) / rx;
      const ly = (-dx * sin + dy * cos) / ry;
      const d2 = lx * lx + ly * ly;
      if (d2 >= 2.1) return 0;
      return height * Math.exp(-d2 * 1.8);
    };

    // 1. Korkeuserot (55 m – 86 m) tarkasti MML-kartan selänteiden ja laaksojen mukaan
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;

        const baseNoise = elevNoise.fbm(wx / 700, wy / 700, 4, 0.5, 2.0) * 4.5;

        // Loiva NW–SE suuntainen Riihiojan peltolaakso (~56–60 m)
        const valleyAxisDist = Math.abs((wx - 1550) * 0.52 + (wy - 1520) * 0.85) / 620;
        const valleyDip = -3.8 * Math.exp(-(valleyAxisDist * valleyAxisDist));

        let hills = 0;
        // Länsi- ja luoteisselänteet: Rappukorpi, Anttila, luoteiskumpu
        hills += hillBump(wx, wy, 440, 430, 145, 200, 0.12, 17.5);   // Rappukorpi pohjoinen lakialue
        hills += hillBump(wx, wy, 420, 920, 155, 270, -0.05, 16.5);  // Rappukorven keski-/eteläharjanne
        hills += hillBump(wx, wy, 740, 620, 130, 185, 0.15, 17.0);   // Kallioinen kumpu Rappukorvesta itään
        hills += hillBump(wx, wy, 190, 1280, 145, 210, 0.1, 7.2);    // Anttilan / Kotikummun loiva kumpu

        // Pohjoinen pääselänne: Heimonkangas (80+ m) ja pohjoisreuna
        hills += hillBump(wx, wy, 1250, 320, 180, 190, -0.1, 16.0);  // Pohjoisreunan mäki
        hills += hillBump(wx, wy, 1720, 560, 215, 290, 0.14, 24.5);  // Heimonkangas (80+ m korkeuskäyrä)
        hills += hillBump(wx, wy, 1690, 880, 140, 150, -0.2, 14.5);  // Heimonkankaan eteläjatke Rintalaan

        // Koillisselänne: Tinginkallio & Takala
        hills += hillBump(wx, wy, 2560, 540, 145, 245, -0.06, 22.0); // Tinginkallio
        hills += hillBump(wx, wy, 2520, 920, 130, 165, 0.08, 17.0);  // Takalan kallioselänne

        // Keski- ja eteläharjanteet: Järvisuon itäselänne, Supanmäki, lounaiskummut
        hills += hillBump(wx, wy, 1170, 1350, 125, 260, 0.12, 14.5); // Pitkä harjanne Järvisuosta itään
        hills += hillBump(wx, wy, 1280, 2040, 195, 220, -0.12, 17.8);// Supanmäki
        hills += hillBump(wx, wy, 1020, 1910, 135, 145, 0.25, 12.5); // Supanmäen luoteiskumpu
        hills += hillBump(wx, wy, 870, 2390, 150, 210, 0.08, 14.2);  // Pyöräsuosta länteen oleva 70 m mäki
        hills += hillBump(wx, wy, 240, 2680, 190, 180, -0.2, 11.5);  // Lounaismetsän nousu
        hills += hillBump(wx, wy, 1590, 2330, 95, 115, 0.1, 6.8);    // Lehtisaaren kumpu

        // Itäinen ja kaakkoinen kallioselännejono: Koirakallio, Kortesuonkallio, Kortesuo itä
        hills += hillBump(wx, wy, 2430, 1520, 125, 175, 0.08, 16.5); // Koirakallio
        hills += hillBump(wx, wy, 2280, 2130, 155, 340, 0.16, 21.0); // Kortesuonkallio
        hills += hillBump(wx, wy, 2820, 2060, 145, 265, -0.1, 18.5); // Kortesuon itäinen kallioharjanne
        hills += hillBump(wx, wy, 2840, 2450, 130, 165, 0.12, 17.5); // Kaakkoiskumpu
        hills += hillBump(wx, wy, 2900, 1480, 130, 210, -0.15, 15.0);// Peräniityn itärinne

        const elevM = Math.max(55.0, Math.min(88.0, 58.6 + baseNoise + valleyDip + hills));
        this.elevation[this.idx(gx, gy)] = elevM;

        const moist = moistureNoise.fbm(wx / 600, wy / 600, 3, 0.54, 2.0);
        const cover = coverNoise.fbm(wx / 400 + 3.7, wy / 400 + 8.3, 3, 0.5, 2.0);
        const detail = detailNoise.fbm(wx / 195 + 6.4, wy / 195 + 2.9, 2, 0.5, 2.0);

        let terrain: TerrainType = 'SEKAMETSA';
        if (elevM > 74.5 && moist < 0.58) {
          terrain = 'MANNIKKO';
        } else if (cover > 0.61 && detail > 0.45) {
          terrain = 'TAIMIKKO';
        } else if (moist > 0.50 && cover > 0.43) {
          terrain = 'KUUSIKKO';
        } else if (moist < 0.43) {
          terrain = 'MANNIKKO';
        } else {
          terrain = 'SEKAMETSA';
        }
        this.baseCells[this.idx(gx, gy)] = terrain;
      }
    }

    // 2. Suoalueet: Järvisuo, Pyöräsuo, Välisuo, Kortesuo, Soidinsuo & pohjoisen suotaskut
    const mireRects: [number, number, number, number, number][] = [
      [810, 1420, 185, 245, -0.58],  // Järvisuo (kuvan vinoneliömäinen suo)
      [840, 1280, 120, 120, -0.35],
      [1080, 2680, 170, 290, -0.18], // Pyöräsuo (eteläinen iso ojitettu suo)
      [2570, 2140, 125, 260, 0.08],  // Kortesuon / Vähäniityn kostea suoallas
    ];
    for (const [cx, cy, hw, hh, rot] of mireRects) {
      this.stampRotatedRect(cx, cy, hw, hh, rot, 'SUO');
    }
    const mireEllipses: [number, number, number, number, number][] = [
      [1140, 320, 165, 130, -0.2],   // Pohjoinen suo Muorikanniityn pohjoispuolella
      [1480, 200, 140, 125, 0.1],    // Heimonkankaan länsipuolen suo
      [2120, 620, 95, 160, 0.12],    // Riihiojan latvan suoalue Möysän laidassa
      [2740, 180, 150, 110, -0.15],  // Välisuo koillisessa
      [2810, 2820, 210, 170, -0.25], // Soidinsuo kaakkoiskulmassa
      [1960, 1320, 90, 120, 0.25],   // Kapea suonotko Riihiojan pohjoispuolella
    ];
    for (const [cx, cy, rx, ry, rot] of mireEllipses) {
      this.stampEllipse(cx, cy, rx, ry, rot, 'SUO');
    }

    // 3. Kuvan tarkat peltoaukeat (MML-keltainen)
    const fieldRects: [number, number, number, number, number][] = [
      [170, 440, 220, 460, 0.16],    // Luoteispellot (Vähä-Perttolan eteläpuoli)
      [600, 110, 195, 110, 0.25],    // Vähä-Perttolan pohjoispelto
      [210, 1120, 230, 340, -0.05],  // Länsipelto Anttilan pohjoispuolella
      [440, 1460, 175, 185, 0.22],   // Kotikummun / Metsälän itäpelto
      [540, 770, 88, 165, 0.02],     // Rappukorven suorakaidepelto
      [340, 2070, 355, 220, -0.05],  // Männistönkulman / Keskitalventurvan pääpelto
      [510, 1900, 165, 130, 0.16],   // Takatalventurvan pohjoiskieleke
      [1280, 1080, 235, 110, 0.42],  // Muorikanniitty
      [1680, 1480, 335, 245, 0.44],  // Riihiojan keskipelto
      [1540, 1780, 225, 185, 0.16],  // Keskipellon eteläosa
      [1820, 2250, 245, 385, 0.34],  // Kantolan & Hallainsaaren eteläpellot
      [2060, 1270, 165, 235, 0.16],  // Sirkkalan pelto
      [2140, 620, 195, 430, -0.14],  // Möysän pohjoispelto
      [2760, 1080, 165, 255, -0.12], // Takalan / Raakun itäpelto
      [2540, 1280, 130, 100, -0.25], // Raakun eteläpelto
      [2880, 420, 125, 225, -0.08],  // Tinkin itäpelto
      [2600, 1340, 65, 165, -0.36],  // Koirakallion itäinen kapea pelto
      [2320, 2760, 155, 165, -0.45], // Kortesuonkallion eteläpuolen pelto
    ];
    for (const [cx, cy, hw, hh, rot] of fieldRects) {
      this.stampRotatedRect(cx, cy, hw, hh, rot, 'PELTO');
    }

    // Anttilan / Riihelän pihapiiri (vaalea metsä-/pihasaareke pellon laidassa) + pikku metsäsaareke keskipellolla
    this.stampEllipse(205, 1350, 125, 115, -0.1, 'SEKAMETSA');
    this.stampEllipse(1660, 1660, 48, 65, 0.1, 'KUUSIKKO');
    this.stampEllipse(1590, 2330, 82, 95, 0.1, 'SEKAMETSA'); // Lehtisaaren kumpu

    // 4. Vihreäviivoitetut taimikot, kuusikot ja soranotto-/aukkoalueet (kuvan mukaisesti)
    const specialStands: [number, number, number, number, number, TerrainType][] = [
      [920, 760, 140, 72, -0.55, 'TAIMIKKO'],   // Taimikko Järvisuon pohjoispuolella
      [820, 2020, 120, 92, -0.45, 'TAIMIKKO'],  // Taimikko Järvisuon lounaispuolella
      [900, 2740, 130, 75, -0.35, 'TAIMIKKO'],  // Taimikko Pyöräsuon lounaisreunalla
      [2790, 1380, 115, 220, 0.42, 'TAIMIKKO'], // Peräniityn pitkä kaareva taimikko
      [2740, 2480, 120, 90, 0.25, 'TAIMIKKO'],  // Kortesuon etelätaimikko
      [1280, 2040, 155, 165, -0.1, 'KUUSIKKO'], // Supanmäen suojainen kuusikko
      [420, 900, 120, 195, 0.05, 'KUUSIKKO'],   // Rappukorven kuusikko
      [2280, 2130, 115, 235, 0.16, 'KUUSIKKO'], // Kortesuonkallion rinnekuusikko
      [1030, 1940, 72, 52, -0.3, 'HAKKUU'],     // Supanmäen luoteinen soramonttu/aukko
      [1260, 2280, 82, 155, -0.12, 'HAKKUU'],   // Supanmäen lounaisreunan soraharju/aukko
      [1720, 220, 160, 62, 0.05, 'HAKKUU'],     // Heimonkankaan pohjoislaidan aukko/sorakuoppa
    ];
    for (const [cx, cy, rx, ry, rot, kind] of specialStands) {
      this.stampEllipse(cx, cy, rx, ry, rot, kind);
    }

    // 5. Päätiet (punaiset MML-tiet, mukaan lukien tie 11869), kylätiet ja metsäpolut
    const mainRoadNWSE: Vec2[] = [
      { x: 810, y: 0 },
      { x: 850, y: 280 },
      { x: 1090, y: 640 },
      { x: 1470, y: 950 },
      { x: 1710, y: 1220 },
      { x: 1890, y: 1460 },
      { x: 2050, y: 1580 },
    ];
    const mainRoadNorthEast: Vec2[] = [
      { x: 2050, y: 1580 },
      { x: 2250, y: 1470 },
      { x: 2330, y: 1280 },
      { x: 2390, y: 880 },
      { x: 2400, y: 520 },
      { x: 2440, y: 0 },
    ];
    const road11869: Vec2[] = [
      { x: 2050, y: 1580 },
      { x: 2170, y: 1780 },
      { x: 2140, y: 2080 },
      { x: 2070, y: 2380 },
      { x: 2230, y: 2570 },
      { x: 2520, y: 2820 },
      { x: 2720, y: 3000 },
    ];
    const kantolaRedRoad: Vec2[] = [
      { x: 2170, y: 1780 },
      { x: 1920, y: 1950 },
      { x: 1750, y: 2200 },
      { x: 1490, y: 2260 },
      { x: 1380, y: 2360 },
      { x: 1370, y: 2720 },
      { x: 1380, y: 3000 },
    ];

    const antilaRoad: Vec2[] = [
      { x: 110, y: 1500 },
      { x: 380, y: 1520 },
      { x: 630, y: 1440 },
      { x: 630, y: 960 },
      { x: 680, y: 520 },
      { x: 840, y: 280 },
    ];
    const mannistokulmaRoad: Vec2[] = [
      { x: 240, y: 2220 },
      { x: 490, y: 2180 },
    ];
    const takalaRoad: Vec2[] = [
      { x: 2390, y: 940 },
      { x: 2610, y: 920 },
    ];
    const koirakallioRoad: Vec2[] = [
      { x: 2250, y: 1470 },
      { x: 2410, y: 1380 },
    ];
    const hallainsaariRoad: Vec2[] = [
      { x: 2070, y: 2380 },
      { x: 1820, y: 2820 },
    ];
    const tinkiRoad: Vec2[] = [
      { x: 2840, y: 440 },
      { x: 2960, y: 0 },
    ];

    this.roads.push(
      { id: 'tie-riihioja', kind: 'METSATIE', nameFi: 'Riihiojantie', points: this.subdividePolyline(mainRoadNWSE, 35), widthM: 9 },
      { id: 'tie-sirkkala', kind: 'METSATIE', nameFi: 'Sirkkalantie', points: this.subdividePolyline(mainRoadNorthEast, 35), widthM: 9 },
      { id: 'tie-11869', kind: 'METSATIE', nameFi: 'Tie 11869', points: this.subdividePolyline(road11869, 35), widthM: 9 },
      { id: 'tie-kantola', kind: 'METSATIE', nameFi: 'Kantolantie', points: this.subdividePolyline(kantolaRedRoad, 35), widthM: 8.5 },
      { id: 'tie-anttila', kind: 'PELTOTIE', nameFi: 'Anttilantie', points: this.subdividePolyline(antilaRoad, 35), widthM: 6.5 },
      { id: 'tie-pirtti', kind: 'PELTOTIE', points: this.subdividePolyline(mannistokulmaRoad, 30), widthM: 6 },
      { id: 'tie-takala', kind: 'PELTOTIE', points: this.subdividePolyline(takalaRoad, 30), widthM: 6 },
      { id: 'tie-koirakallio', kind: 'PELTOTIE', points: this.subdividePolyline(koirakallioRoad, 30), widthM: 6 },
      { id: 'tie-hallainsaari', kind: 'PELTOTIE', points: this.subdividePolyline(hallainsaariRoad, 30), widthM: 6 },
      { id: 'tie-tinki', kind: 'PELTOTIE', points: this.subdividePolyline(tinkiRoad, 30), widthM: 6 }
    );

    this.paths.push(
      {
        id: 'polku-supanmaki',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 1020, y: 1650 },
            { x: 1180, y: 1850 },
            { x: 1420, y: 2000 },
            { x: 1500, y: 2180 },
          ],
          35
        ),
        widthM: 5,
      },
      {
        id: 'polku-heimonkangas',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 1520, y: 480 },
            { x: 1550, y: 760 },
            { x: 1680, y: 1020 },
          ],
          35
        ),
        widthM: 5,
      },
      {
        id: 'polku-kortesuonkallio',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 2480, y: 1480 },
            { x: 2560, y: 1720 },
            { x: 2420, y: 2080 },
          ],
          35
        ),
        widthM: 5,
      },
      {
        id: 'polku-jarvisuo',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 950, y: 1680 },
            { x: 1120, y: 1660 },
            { x: 1260, y: 1760 },
          ],
          35
        ),
        widthM: 5,
      }
    );

    // 6. Riihioja-puro, Männistönkulman puro sekä Järvisuon, Pyöräsuon ja Kortesuon ojaverkostot
    this.ditches.push(
      {
        id: 'oja-riihioja',
        kind: 'OJA',
        points: this.subdividePolyline(
          [
            { x: 2160, y: 340 },
            { x: 2130, y: 980 },
            { x: 2030, y: 1420 },
            { x: 1900, y: 1640 },
            { x: 1710, y: 2040 },
            { x: 1590, y: 2500 },
            { x: 1500, y: 3000 },
          ],
          35
        ),
        widthM: 5.8,
      },
      {
        id: 'oja-mannistonkulma',
        kind: 'OJA',
        points: this.subdividePolyline(
          [
            { x: 0, y: 1760 },
            { x: 260, y: 1840 },
            { x: 540, y: 1900 },
            { x: 740, y: 1780 },
            { x: 760, y: 1520 },
          ],
          35
        ),
        widthM: 5.8,
      }
    );

    const ditchSegs: [number, number, number, number][] = [
      // Muorikanniitty & Männistönkulman sivuojat
      [1220, 1120, 1680, 1420],
      [660, 2720, 660, 1920],
      // Järvisuon ojitus
      [640, 1340, 980, 1180],
      [680, 1480, 1030, 1320],
      [720, 1620, 1040, 1460],
      [780, 1220, 880, 1640],
      // Pyöräsuon ojitus
      [920, 2480, 1220, 2400],
      [940, 2620, 1240, 2540],
      [960, 2760, 1260, 2680],
      [1060, 2360, 1100, 2860],
      // Kortesuon / Vähäniityn ojat
      [2540, 1640, 2540, 2120],
      [2540, 2120, 2680, 2560],
      [2540, 1920, 2820, 1860],
      [2580, 2240, 2840, 2320],
      // Pohjoisreunan ojat
      [1020, 240, 1280, 620],
      [1480, 200, 1380, 560],
      [2120, 660, 2420, 720],
    ];
    ditchSegs.forEach(([x1, y1, x2, y2], idx) => {
      this.ditches.push({
        id: `oja-riihi-${idx + 1}`,
        kind: 'OJA',
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ],
        widthM: 4.5,
      });
    });

    // 7. Rasteroi ojat, polut ja tiet maastoruudukkoon
    this.rasterizeFeatures(this.ditches, 'OJA');
    this.rasterizeFeatures(this.paths, 'POLKU');
    this.rasterizeFeatures(
      this.roads.filter((r) => r.kind === 'PELTOTIE'),
      'PELTOTIE'
    );
    this.rasterizeFeatures(
      this.roads.filter((r) => r.kind === 'METSATIE'),
      'METSATIE'
    );

    // Pienet vesilammikot kartan mukaisesti (Rappukorven itälaita, Möysä, Sirkkalan mutka)
    this.stampPond(555, 670, 20, 24, seed ^ 0x1111);
    this.stampPond(585, 890, 20, 22, seed ^ 0x2222);
    this.stampPond(2250, 560, 22, 18, seed ^ 0x3333);
    this.stampPond(2160, 1780, 24, 18, seed ^ 0x4444);

    // 8. Kuvan mukainen tarkka karttanimistö ja korkeuspiste
    this.places.push(
      { name: 'Rappukorpi', kind: 'KANGAS', pos: { x: 470, y: 640 } },
      { name: 'Anttila', kind: 'ALUE', pos: { x: 240, y: 1360 } },
      { name: 'Männistönkulma', kind: 'ALUE', pos: { x: 360, y: 1960 } },
      { name: 'Metsäpirtti', kind: 'PELTO', pos: { x: 530, y: 2160 } },
      { name: 'Järvisuo', kind: 'SUO', pos: { x: 840, y: 1410 } },
      { name: 'Muorikanniitty', kind: 'PELTO', pos: { x: 1260, y: 1020 } },
      {
        name: 'Heimonkangas',
        kind: 'KANGAS',
        pos: { x: 1720, y: 540 },
        spotHeight: '84.5',
        spotPos: { x: 1740, y: 615 },
      },
      { name: 'Rintala', kind: 'PELTO', pos: { x: 1620, y: 1020 } },
      { name: 'Möysä', kind: 'PELTO', pos: { x: 2160, y: 560 } },
      { name: 'Tinginkallio', kind: 'KANGAS', pos: { x: 2580, y: 540 } },
      { name: 'Takala', kind: 'PELTO', pos: { x: 2560, y: 880 } },
      { name: 'Riihioja', kind: 'ALUE', pos: { x: 1900, y: 1360 } },
      { name: 'Sirkkala', kind: 'ALUE', pos: { x: 2150, y: 1445 } },
      { name: 'Koirakallio', kind: 'KANGAS', pos: { x: 2430, y: 1520 } },
      { name: 'Peräniitty', kind: 'ALUE', pos: { x: 2690, y: 1620 } },
      { name: 'Supanmäki', kind: 'KANGAS', pos: { x: 1280, y: 2040 } },
      { name: 'Kantola', kind: 'PELTO', pos: { x: 1580, y: 2160 } },
      { name: 'Lehtisaari', kind: 'PELTO', pos: { x: 1580, y: 2360 } },
      { name: 'Pyöräsuo', kind: 'SUO', pos: { x: 1100, y: 2660 } },
      { name: 'Kortesuonkallio', kind: 'KANGAS', pos: { x: 2280, y: 2140 } },
      { name: 'Kortesuo', kind: 'SUO', pos: { x: 2570, y: 2240 } },
      { name: 'Soidinsuo', kind: 'SUO', pos: { x: 2810, y: 2820 } }
    );

    // 9. Ketun ja pienpetojen luontaiset piilopaikat
    this.denSites.push(
      { id: 'den-r1', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 2290 + rng.range(-40, 40), y: 2130 + rng.range(-50, 50) }, 160) },
      { id: 'den-r2', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 2560 + rng.range(-40, 40), y: 560 + rng.range(-40, 40) }, 160) },
      { id: 'den-r3', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 1300 + rng.range(-50, 50), y: 2040 + rng.range(-50, 50) }, 160) },
      { id: 'den-r4', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 1710 + rng.range(-60, 60), y: 610 + rng.range(-60, 60) }, 160) },
      { id: 'den-r5', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: 340 + rng.range(-45, 45), y: 1440 + rng.range(-45, 45) }, 160) },
      { id: 'den-r6', kindFi: 'Rumpu', pos: this.clampToWorld({ x: 1900 + rng.range(-30, 30), y: 1640 + rng.range(-30, 30) }, 160) }
    );
  }

  private stampPond(cx: number, cy: number, rx: number, ry: number, seed: number): void {
    const noise = new ValueNoise2D(seed);
    const maxR = Math.max(rx, ry) + CELL_SIZE_M * 2;
    const minGx = Math.max(0, Math.floor((cx - maxR) / CELL_SIZE_M));
    const maxGx = Math.min(GRID_DIM - 1, Math.ceil((cx + maxR) / CELL_SIZE_M));
    const minGy = Math.max(0, Math.floor((cy - maxR) / CELL_SIZE_M));
    const maxGy = Math.min(GRID_DIM - 1, Math.ceil((cy + maxR) / CELL_SIZE_M));

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;
        const dx = (wx - cx) / rx;
        const dy = (wy - cy) / ry;
        const wobble = (noise.sample(wx / 75, wy / 75) - 0.5) * 0.55;
        if (dx * dx + dy * dy <= 0.85 + wobble) {
          this.baseCells[this.idx(gx, gy)] = 'VESI';
        }
      }
    }
  }

  private subdividePolyline(pts: Vec2[], maxSegLen: number): Vec2[] {
    const out: Vec2[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.ceil(dist / maxSegLen));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        });
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  private stampRotatedRect(
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    rot: number,
    kind: TerrainType
  ): void {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const maxR = Math.hypot(halfW, halfH) + CELL_SIZE_M;
    const minGx = Math.max(0, Math.floor((cx - maxR) / CELL_SIZE_M));
    const maxGx = Math.min(GRID_DIM - 1, Math.ceil((cx + maxR) / CELL_SIZE_M));
    const minGy = Math.max(0, Math.floor((cy - maxR) / CELL_SIZE_M));
    const maxGy = Math.min(GRID_DIM - 1, Math.ceil((cy + maxR) / CELL_SIZE_M));

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M - cx;
        const wy = (gy + 0.5) * CELL_SIZE_M - cy;
        const lx = wx * cos + wy * sin;
        const ly = -wx * sin + wy * cos;
        // Hieman pyöristetyt pellonkulmat
        const nx = Math.abs(lx) / halfW;
        const ny = Math.abs(ly) / halfH;
        if (nx <= 1.0 && ny <= 1.0 && nx * nx + ny * ny <= 1.75) {
          this.baseCells[this.idx(gx, gy)] = kind;
        }
      }
    }
  }

  private stampEllipse(cx: number, cy: number, rx: number, ry: number, rot: number, kind: TerrainType): void {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const maxR = Math.max(rx, ry) + CELL_SIZE_M;
    const minGx = Math.max(0, Math.floor((cx - maxR) / CELL_SIZE_M));
    const maxGx = Math.min(GRID_DIM - 1, Math.ceil((cx + maxR) / CELL_SIZE_M));
    const minGy = Math.max(0, Math.floor((cy - maxR) / CELL_SIZE_M));
    const maxGy = Math.min(GRID_DIM - 1, Math.ceil((cy + maxR) / CELL_SIZE_M));

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M - cx;
        const wy = (gy + 0.5) * CELL_SIZE_M - cy;
        const lx = wx * cos + wy * sin;
        const ly = -wx * sin + wy * cos;
        if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1.0) {
          this.baseCells[this.idx(gx, gy)] = kind;
        }
      }
    }
  }

  private rasterizeFeatures(features: PolylineFeature[], kind: TerrainType): void {
    for (const f of features) {
      const halfW = f.widthM * 0.5 + 3;
      for (let i = 0; i < f.points.length - 1; i++) {
        const a = f.points[i];
        const b = f.points[i + 1];
        const minX = Math.max(0, Math.floor((Math.min(a.x, b.x) - halfW) / CELL_SIZE_M));
        const maxX = Math.min(GRID_DIM - 1, Math.ceil((Math.max(a.x, b.x) + halfW) / CELL_SIZE_M));
        const minY = Math.max(0, Math.floor((Math.min(a.y, b.y) - halfW) / CELL_SIZE_M));
        const maxY = Math.min(GRID_DIM - 1, Math.ceil((Math.max(a.y, b.y) + halfW) / CELL_SIZE_M));

        for (let gy = minY; gy <= maxY; gy++) {
          for (let gx = minX; gx <= maxX; gx++) {
            const px = (gx + 0.5) * CELL_SIZE_M;
            const py = (gy + 0.5) * CELL_SIZE_M;
            if (distToSegment(px, py, a.x, a.y, b.x, b.y) <= halfW) {
              this.baseCells[this.idx(gx, gy)] = kind;
            }
          }
        }
      }
    }
  }

  getTerrainAt(x: number, y: number): TerrainType {
    const gx = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(x / CELL_SIZE_M)));
    const gy = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(y / CELL_SIZE_M)));
    return this.baseCells[this.idx(gx, gy)];
  }

  getPropertiesAt(x: number, y: number): TerrainProperties {
    return TERRAIN_TABLE[this.getTerrainAt(x, y)];
  }

  getElevationAt(x: number, y: number): number {
    const gx = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(x / CELL_SIZE_M)));
    const gy = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(y / CELL_SIZE_M)));
    return this.elevation[this.idx(gx, gy)];
  }

  /**
   * Laskee äänen vaimennuksen metsästäjän ja koiran välisellä linjalla (maaston ja korkeuserojen mukaan).
   */
  computeSoundPropagation(from: Vec2, to: Vec2, windDirRad: number, windSpeedMs: number): number {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return 1.0;

    const steps = Math.min(12, Math.max(3, Math.floor(dist / 120)));
    let attenSum = 0;
    let maxRidgeDelta = 0;
    const endMaxElev = Math.max(this.getElevationAt(from.x, from.y), this.getElevationAt(to.x, to.y));

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = from.x + dx * t;
      const sy = from.y + dy * t;
      attenSum += this.getPropertiesAt(sx, sy).soundAttenuation;
      const elev = this.getElevationAt(sx, sy);
      if (elev > endMaxElev) {
        maxRidgeDelta = Math.max(maxRidgeDelta, elev - endMaxElev);
      }
    }

    const avgTerrainAtten = steps > 2 ? attenSum / (steps - 1) : 1.0;
    const ridgeFactor = 1.0 / (1.0 + maxRidgeDelta * 0.03);

    // Tuulivaikutus: ääni kantaa myötätuuleen paremmin, vastatuuleen huonommin
    const ux = dx / dist;
    const uy = dy / dist;
    const wx = Math.cos(windDirRad);
    const wy = Math.sin(windDirRad);
    const dot = ux * wx + uy * wy; // +1 kun ääni kulkee myötätuuleen
    const windFactor = 1.0 + dot * Math.min(0.28, windSpeedMs * 0.035);

    return Math.max(0.2, Math.min(1.3, (ridgeFactor * windFactor) / avgTerrainAtten));
  }

  /**
   * Laskee näköyhteyden maaston läpi (käytetään jäniksen ja koiran visuaalisiin havaintoihin).
   */
  computeVisibilityRange(pos: Vec2, baseSightM: number): number {
    const props = this.getPropertiesAt(pos.x, pos.y);
    return baseSightM * props.visibilityMult;
  }

  /**
   * Etsii lähimmän tie- tai polkupisteen (rusakko käyttää talvella mielellään myös polkuja).
   */
  findNearestRoadPoint(
    pos: Vec2,
    maxDistM = 600,
    includePaths = false,
    filter?: (pt: Vec2) => boolean
  ): Vec2 | null {
    let best: Vec2 | null = null;
    let bestD2 = maxDistM * maxDistM;
    const sources = includePaths ? [...this.roads, ...this.paths] : this.roads;
    for (const road of sources) {
      for (const p of road.points) {
        if (filter && !filter(p)) continue;
        const d2 = (p.x - pos.x) ** 2 + (p.y - pos.y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = p;
        }
      }
    }
    return best;
  }

  /**
   * Etsii tieltä (tai polulta) jatkopisteen (esim. 140–220 m eteenpäin pois uhasta), jotta jänis osaa juosta uraa pitkin.
   */
  findRoadRunPoint(pos: Vec2, threatPos: Vec2, minSteps = 3, maxSteps = 6, includePaths = false): Vec2 | null {
    let bestFeatIdx = -1;
    let bestPtIdx = -1;
    let bestD2 = 45 * 45;
    const sources = includePaths ? [...this.roads, ...this.paths] : this.roads;

    for (let r = 0; r < sources.length; r++) {
      const pts = sources[r].points;
      for (let i = 0; i < pts.length; i++) {
        const d2 = (pts[i].x - pos.x) ** 2 + (pts[i].y - pos.y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestFeatIdx = r;
          bestPtIdx = i;
        }
      }
    }

    if (bestFeatIdx < 0) return null;
    const pts = sources[bestFeatIdx].points;
    const stepCount = minSteps + Math.floor((maxSteps - minSteps) * 0.6);

    const candPlus = pts[Math.min(pts.length - 1, bestPtIdx + stepCount)];
    const candMinus = pts[Math.max(0, bestPtIdx - stepCount)];
    const distPlus = Math.hypot(candPlus.x - threatPos.x, candPlus.y - threatPos.y);
    const distMinus = Math.hypot(candMinus.x - threatPos.x, candMinus.y - threatPos.y);

    const chosen = distPlus >= distMinus ? candPlus : candMinus;
    if (Math.hypot(chosen.x - pos.x, chosen.y - pos.y) < 40) return null;
    return { ...chosen };
  }

  /**
   * Etsii ojalinjaa pitkin jatkopisteen (esim. 80–160 m eteenpäin pois uhasta) ketun ojanvarren kulkua varten.
   */
  findDitchRunPoint(pos: Vec2, threatPos: Vec2, minSteps = 2, maxSteps = 4): Vec2 | null {
    let bestFeatIdx = -1;
    let bestPtIdx = -1;
    let bestD2 = 42 * 42;

    for (let r = 0; r < this.ditches.length; r++) {
      const pts = this.ditches[r].points;
      for (let i = 0; i < pts.length; i++) {
        const d2 = (pts[i].x - pos.x) ** 2 + (pts[i].y - pos.y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestFeatIdx = r;
          bestPtIdx = i;
        }
      }
    }

    if (bestFeatIdx < 0) return null;
    const pts = this.ditches[bestFeatIdx].points;
    const stepCount = minSteps + Math.floor((maxSteps - minSteps) * 0.5);
    const candPlus = pts[Math.min(pts.length - 1, bestPtIdx + stepCount)];
    const candMinus = pts[Math.max(0, bestPtIdx - stepCount)];
    const distPlus = Math.hypot(candPlus.x - threatPos.x, candPlus.y - threatPos.y);
    const distMinus = Math.hypot(candMinus.x - threatPos.x, candMinus.y - threatPos.y);

    const chosen = distPlus >= distMinus ? candPlus : candMinus;
    if (Math.hypot(chosen.x - pos.x, chosen.y - pos.y) < 35) return null;
    return { ...chosen };
  }

  /**
   * Etsii pellon ja metsän/suojan reuna-aluetta seuraavan pisteen ketun pellonlaidan juoksua varten.
   */
  findFieldEdgeRunPoint(pos: Vec2, threatPos: Vec2, heading: number, rng: SeededRandom): Vec2 | null {
    const distToThreat = Math.hypot(threatPos.x - pos.x, threatPos.y - pos.y) || 1;
    const threatUx = (threatPos.x - pos.x) / distToThreat;
    const threatUy = (threatPos.y - pos.y) / distToThreat;

    let bestPt: Vec2 | null = null;
    let bestScore = -Infinity;

    for (let i = 0; i < 12; i++) {
      const angle = heading + rng.range(-1.45, 1.45);
      const step = rng.range(105, 175);
      const cand = this.clampToWorld(
        {
          x: pos.x + Math.cos(angle) * step,
          y: pos.y + Math.sin(angle) * step,
        },
        65
      );
      const terr = this.getTerrainAt(cand.x, cand.y);
      const nearField = this.hasTerrainNearby(cand, 'PELTO', 32);
      const nearCover =
        this.hasTerrainNearby(cand, 'KUUSIKKO', 35) ||
        this.hasTerrainNearby(cand, 'SEKAMETSA', 35) ||
        this.hasTerrainNearby(cand, 'TAIMIKKO', 35);
      const isEdge = (terr === 'PELTO' && nearCover) || (terr !== 'PELTO' && nearField);
      if (!isEdge) continue;

      const cdx = cand.x - pos.x;
      const cdy = cand.y - pos.y;
      const cd = Math.hypot(cdx, cdy) || 1;
      const alignThreat = (cdx / cd) * threatUx + (cdy / cd) * threatUy;
      if (distToThreat < 190 && alignThreat > 0.35) continue;

      const coverBonus = terr !== 'PELTO' ? 0.5 : 0.15;
      const momentum = Math.cos(angle - heading) * 0.45;
      const score = coverBonus + momentum - Math.max(0, alignThreat) * 0.6 + rng.range(0, 0.25);
      if (score > bestScore) {
        bestScore = score;
        bestPt = cand;
      }
    }

    return bestPt;
  }

  /**
   * Palauttaa ruudukkootoksena tietyn maastotyypin sijainteja (esim. rusakoiden sijoittamiseen pelloille).
   */
  sampleTerrainPositions(kind: TerrainType, strideCells = 4): Vec2[] {
    const out: Vec2[] = [];
    for (let gy = 2; gy < GRID_DIM - 2; gy += strideCells) {
      for (let gx = 2; gx < GRID_DIM - 2; gx += strideCells) {
        if (this.baseCells[this.idx(gx, gy)] === kind) {
          out.push({
            x: (gx + 0.5) * CELL_SIZE_M,
            y: (gy + 0.5) * CELL_SIZE_M,
          });
        }
      }
    }
    return out;
  }

  hasTerrainNearby(pos: Vec2, kind: TerrainType, radiusM = 45): boolean {
    const radii = [radiusM * 0.55, radiusM];
    for (const r of radii) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const sx = pos.x + Math.cos(a) * r;
        const sy = pos.y + Math.sin(a) * r;
        if (sx >= 0 && sx <= this.sizeM && sy >= 0 && sy <= this.sizeM) {
          if (this.getTerrainAt(sx, sy) === kind) return true;
        }
      }
    }
    return false;
  }

  /**
   * Arvioi yksittäisen maastokohdan tai passipaikan näkyvyyden, kuuluvuuden ja luontaiset kulku-urat.
   */
  assessTerrainSpot(pos: Vec2): PassAssessment {
    const clamped = this.clampToWorld(pos, 0);
    const terrain = this.getTerrainAt(clamped.x, clamped.y);
    const props = TERRAIN_TABLE[terrain];
    const elevationM = Math.round(this.getElevationAt(clamped.x, clamped.y));

    let surroundVisSum = props.visibilityMult * 2;
    const sampleOffsets = [
      { x: 32, y: 0 },
      { x: -32, y: 0 },
      { x: 0, y: 32 },
      { x: 0, y: -32 },
    ];
    for (const off of sampleOffsets) {
      const sp = this.clampToWorld({ x: clamped.x + off.x, y: clamped.y + off.y }, 0);
      surroundVisSum += this.getPropertiesAt(sp.x, sp.y).visibilityMult;
    }
    const effectiveVis = surroundVisSum / 6;
    const visibilityRangeM = Math.max(
      18,
      Math.round(72 * Math.min(props.visibilityMult * 1.15, effectiveVis) * 1.25)
    );

    const soundLabelFi =
      props.soundAttenuation <= 0.9
        ? 'Hyvä kuuluvuus'
        : props.soundAttenuation <= 1.1
        ? 'Kohtalainen kuuluvuus'
        : 'Vaimentava peitteisyys';

    const nearRoad = this.findNearestRoadPoint(clamped, 45);
    let nearCorridorLabelFi: string | null = null;
    if (terrain === 'VESI') {
      nearCorridorLabelFi = 'Lammen / vesistön ranta';
    } else if (terrain === 'PELTOTIE' || this.hasTerrainNearby(clamped, 'PELTOTIE', 42)) {
      nearCorridorLabelFi = 'Peltotien reuna / ylityslinja';
    } else if (terrain === 'METSATIE' || nearRoad) {
      nearCorridorLabelFi = 'Metsätien ylityslinja';
    } else if (terrain === 'POLKU' || this.hasTerrainNearby(clamped, 'POLKU', 40)) {
      nearCorridorLabelFi = 'Polku-ura lähistöllä';
    } else if (terrain === 'OJA' || this.hasTerrainNearby(clamped, 'OJA', 40)) {
      nearCorridorLabelFi = 'Ojanvarsi / ylityskohta';
    } else if (
      (terrain === 'KUUSIKKO' || terrain === 'TAIMIKKO' || terrain === 'SEKAMETSA') &&
      this.hasTerrainNearby(clamped, 'PELTO', 55)
    ) {
      nearCorridorLabelFi = 'Metsän ja pellon reuna';
    } else if (this.hasTerrainNearby(clamped, 'TAIMIKKO', 45) && props.visibilityMult >= 0.9) {
      nearCorridorLabelFi = 'Taimikon reuna avaraan maastoon';
    }

    const parts = [props.nameFi, `näköetäisyys ~${visibilityRangeM} m`, soundLabelFi.toLowerCase()];
    if (nearCorridorLabelFi) parts.push(nearCorridorLabelFi.toLowerCase());

    return {
      terrain,
      terrainNameFi: props.nameFi,
      elevationM,
      visibilityRangeM,
      soundLabelFi,
      nearCorridorLabelFi,
      summaryFi: `${parts.join(' · ')}.`,
    };
  }

  clampToWorld(pos: Vec2, margin = 35): Vec2 {
    const x = Number.isFinite(pos.x) ? pos.x : this.sizeM * 0.5;
    const y = Number.isFinite(pos.y) ? pos.y : this.sizeM * 0.5;
    return {
      x: Math.max(margin, Math.min(this.sizeM - margin, x)),
      y: Math.max(margin, Math.min(this.sizeM - margin, y)),
    };
  }
}

export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const len2 = vx * vx + vy * vy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return Math.hypot(px - cx, py - cy);
}
