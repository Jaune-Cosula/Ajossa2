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
      'Palomäen metsäiset selänteet, ojitetut Sammalsuo ja Pöyryssuo, keskellä suota kimalteleva Pöyrysjärvi sekä Vehkomaan ja Koivuston peltolaidat.',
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
   * Kartta 3: Pöyrysjärvi — Palomäen harjanteet, Sammalsuo & Pöyryssuo,
   * keskellä suota sijaitseva Pöyrysjärvi sekä Vehkomaan ja Koivuston peltokuvioita.
   */
  private generatePoyrysjarvi(seed: number): void {
    const rng = new SeededRandom(seed ^ 0x6a09e667);
    const elevNoise = new ValueNoise2D(seed ^ 0xbb67ae85);
    const moistureNoise = new ValueNoise2D(seed ^ 0x3c6ef372);
    const coverNoise = new ValueNoise2D(seed ^ 0xa54ff53a);
    const detailNoise = new ValueNoise2D(seed ^ 0x510e527f);

    const hillBump = (wx: number, wy: number, cx: number, cy: number, rx: number, ry: number, rot: number, height: number): number => {
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const dx = wx - cx;
      const dy = wy - cy;
      const lx = (dx * cos + dy * sin) / rx;
      const ly = (-dx * sin + dy * cos) / ry;
      const d2 = lx * lx + ly * ly;
      if (d2 >= 1.8) return 0;
      return height * Math.exp(-d2 * 1.9);
    };

    const pondCenter = { x: 1500 + rng.range(-25, 25), y: 2140 + rng.range(-25, 25) };

    // 1. Korkeuserot (60 m – 84 m) ja perusmetsätyypit
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;

        const baseNoise = elevNoise.fbm(wx / 720, wy / 720, 4, 0.52, 2.0) * 6.5;

        // Keskellä kulkeva SSW–NNE suopainanne (Pöyryssuo -> Sammalsuo)
        const basinLineX = 1480 + (2200 - wy) * 0.14;
        const basinDist = Math.abs(wx - basinLineX);
        const basinDip = -6.0 * Math.exp(-(basinDist * basinDist) / (460 * 460));

        // Lännen ja idän mäkikummut (Palomäki 80.0 m + harjanteet)
        let hills = 0;
        hills += hillBump(wx, wy, 840, 1120, 260, 230, 0.15, 19.2);   // Palomäki (n. 80 m)
        hills += hillBump(wx, wy, 1320, 1120, 145, 340, 0.22, 16.5);  // Sammalsuon länsiharjanne
        hills += hillBump(wx, wy, 1080, 740, 190, 180, -0.2, 13.5);   // Pohjoiskumpu
        hills += hillBump(wx, wy, 440, 1520, 220, 260, 0.1, 14.5);    // Länsikumpu
        hills += hillBump(wx, wy, 680, 2360, 240, 270, -0.15, 12.8);  // Lounaisselänne
        hills += hillBump(wx, wy, 2260, 2140, 195, 275, -0.22, 15.2); // Pöyryssuon itäkumpu
        hills += hillBump(wx, wy, 2600, 740, 185, 225, 0.18, 15.0);   // Koilliskumpu
        hills += hillBump(wx, wy, 2120, 2860, 240, 180, 0.1, 11.5);   // Kaakkoismäki

        // Loiva itäinen peltolaakso (~59–62 m)
        const eastLow = wx > 2300 ? -((wx - 2300) / 700) * 3.8 : 0;

        const elevM = Math.max(57.5, Math.min(84.5, 62.5 + baseNoise + basinDip + hills + eastLow));
        this.elevation[this.idx(gx, gy)] = elevM;

        const moist = moistureNoise.fbm(wx / 640, wy / 640, 3, 0.54, 2.0);
        const cover = coverNoise.fbm(wx / 430 + 4.2, wy / 430 + 7.1, 3, 0.5, 2.0);
        const detail = detailNoise.fbm(wx / 210 + 9.5, wy / 210 + 3.8, 2, 0.5, 2.0);

        let terrain: TerrainType = 'SEKAMETSA';
        if (elevM > 73.5 && moist < 0.56) {
          terrain = 'MANNIKKO';
        } else if (cover > 0.60 && detail > 0.46) {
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

    // 2. Laaja SSW–NNE suoallas: Pöyryssuo ja Sammalsuo + reunasuot
    const mireLobes: [number, number, number, number, number][] = [
      [1620, 2620, 420, 340, 0.25],
      [1820, 2320, 310, 290, -0.15],
      [1540, 2060, 330, 340, 0.18], // Pöyryssuo & lampiympäristö
      [1720, 1740, 260, 290, 0.22],
      [1660, 1340, 240, 320, 0.14], // Sammalsuo
      [1760, 860, 280, 300, 0.28],
      [1940, 560, 250, 210, -0.1],
      [1210, 1390, 110, 175, 0.28], // Kapea notkosuo Palomäen ja Sammalsuon välissä
      [960, 210, 250, 145, -0.18], // Pohjoinen reunasuo
      [420, 2240, 155, 195, 0.12],  // Länsilaidan pikku suo
    ];
    for (const [cx, cy, rx, ry, rot] of mireLobes) {
      this.stampEllipse(cx, cy, rx, ry, rot, 'SUO');
    }

    // Tasoita suoaltaan korkeutta hieman lähellä lampea
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;
        const dPond = Math.hypot(wx - pondCenter.x, wy - pondCenter.y);
        if (dPond < 220) {
          const blend = Math.max(0, 1 - dPond / 220);
          const idx = this.idx(gx, gy);
          this.elevation[idx] = this.elevation[idx] * (1 - blend * 0.75) + 61.4 * (blend * 0.75);
        }
      }
    }

    // 3. Pöyrysjärvi (suolampi keskellä Pöyryssuota, n. 61.4 m)
    this.stampPond(pondCenter.x, pondCenter.y, 108, 78, seed ^ 0x243f6a88);

    // 4. Kuvien mukaiset viljelyspellot: Länsireuna, Vehkomaa (N/NE) ja Koivusto (E/SE)
    this.stampRotatedRect(115, 1580, 135, 860, 0.04, 'PELTO');       // Länsilaidan pitkä pelto
    this.stampRotatedRect(580, 440, 255, 105, 0.22, 'PELTO');        // Luoteispelto
    this.stampRotatedRect(1840, 220, 360, 145, -0.16, 'PELTO');      // Vehkomaan peltoaukea
    this.stampRotatedRect(2460, 260, 340, 215, 0.08, 'PELTO');       // Koillisen peltolohkot
    this.stampRotatedRect(2670, 1580, 265, 385, -0.22, 'PELTO');     // Koivuston isot pellot
    this.stampRotatedRect(2890, 1280, 170, 235, -0.15, 'PELTO');
    this.stampRotatedRect(2640, 2740, 285, 175, -0.28, 'PELTO');     // Kaakkoispelto

    // 5. Tiheät taimikot, kuusikot ja hakkuuaukea (mm. itärinne & etelän aukko)
    const specialStands: [number, number, number, number, number, TerrainType][] = [
      [2240, 2160, 135, 175, -0.2, 'TAIMIKKO'],  // Itärinteen taimikko (kuten kuvassa)
      [2560, 740, 125, 150, 0.15, 'TAIMIKKO'],   // Koillismäen taimikko
      [780, 220, 140, 100, -0.2, 'TAIMIKKO'],    // Luoteissuon reunan taimikko
      [1130, 2690, 150, 125, 0.12, 'HAKKUU'],    // Etelälaidan aukko (kuten kuvassa)
      [340, 1340, 105, 85, 0.3, 'HAKKUU'],
      [1310, 1140, 110, 220, 0.2, 'KUUSIKKO'],   // Sammalsuon länsirinteen kuusikko
      [620, 1560, 140, 180, -0.1, 'KUUSIKKO'],
      [880, 2260, 150, 140, 0.2, 'TAIMIKKO'],
    ];
    for (const [cx, cy, rx, ry, rot, kind] of specialStands) {
      this.stampEllipse(cx, cy, rx, ry, rot, kind);
    }

    // 6. Päätie (Vehkomaantie), metsä-/peltotiet ja polut
    const mainRoad: Vec2[] = [
      { x: 0, y: 1080 },
      { x: 680, y: 890 },
      { x: 1120, y: 960 },
      { x: 1470, y: 560 },
      { x: 1850, y: 360 },
      { x: 2580, y: 230 },
      { x: 3000, y: 410 },
    ];
    const paloRoad: Vec2[] = [
      { x: 580, y: 915 },
      { x: 720, y: 1280 },
      { x: 980, y: 1680 },
      { x: 1260, y: 1940 },
    ];
    const poyrysRoad: Vec2[] = [
      { x: 2320, y: 1920 },
      { x: 2170, y: 2450 },
      { x: 2100, y: 3000 },
    ];
    const koivustoRoad: Vec2[] = [
      { x: 2620, y: 1560 },
      { x: 2980, y: 1470 },
    ];

    this.roads.push(
      { id: 'tie-vehkomaa', kind: 'METSATIE', nameFi: 'Vehkomaantie', points: this.subdividePolyline(mainRoad, 35), widthM: 9 },
      { id: 'tie-palomaki', kind: 'PELTOTIE', nameFi: 'Palomäentie', points: this.subdividePolyline(paloRoad, 35), widthM: 6.5 },
      { id: 'tie-poyryssuo', kind: 'PELTOTIE', nameFi: 'Pöyryssuontie', points: this.subdividePolyline(poyrysRoad, 35), widthM: 6.5 },
      { id: 'tie-koivusto', kind: 'PELTOTIE', nameFi: 'Koivustontie', points: this.subdividePolyline(koivustoRoad, 35), widthM: 6.0 }
    );

    const pathSammal: Vec2[] = [
      { x: 1470, y: 720 },
      { x: 1460, y: 1260 },
      { x: 1340, y: 1740 },
      { x: 1120, y: 2260 },
    ];
    const pathPaloWest: Vec2[] = [
      { x: 250, y: 1980 },
      { x: 760, y: 1960 },
      { x: 980, y: 1680 },
    ];
    const pathEast: Vec2[] = [
      { x: 2560, y: 1120 },
      { x: 2640, y: 1520 },
      { x: 2320, y: 1920 },
    ];

    this.paths.push(
      { id: 'polku-sammalsuo', kind: 'POLKU', points: this.subdividePolyline(pathSammal, 35), widthM: 5 },
      { id: 'polku-palomaki', kind: 'POLKU', points: this.subdividePolyline(pathPaloWest, 35), widthM: 5 },
      { id: 'polku-koivusto', kind: 'POLKU', points: this.subdividePolyline(pathEast, 35), widthM: 5 }
    );

    // 7. Suon kalanruoto-ojitus (Pöyryssuo & Sammalsuo) sekä pelto- ja metsäojat
    const mainDitch: Vec2[] = [
      { x: 1680, y: 2860 },
      { x: 1610, y: 2230 },
      { x: 1950, y: 1810 },
      { x: 2310, y: 1320 },
      { x: 2560, y: 640 },
    ];
    this.ditches.push({
      id: 'oja-valta',
      kind: 'OJA',
      points: this.subdividePolyline(mainDitch, 40),
      widthM: 5.8,
    });

    // Kalanruoto-sivuojat Pöyryssuolla (kaakko-luode suuntaiset rinnakkaisojat)
    const herringOrigins: [number, number, number, number][] = [
      [1640, 2760, 1980, 2940],
      [1630, 2610, 2030, 2810],
      [1620, 2460, 2060, 2660],
      [1610, 2310, 2040, 2500],
      [1740, 2120, 2060, 2280],
      [1610, 2560, 1340, 2720],
      [1600, 2380, 1360, 2520],
      // Sammalsuon pohjoisosan ojitus
      [1660, 620, 2120, 480],
      [1640, 760, 2120, 620],
      [1620, 900, 2040, 770],
      // Koivuston pelto-ojat & Palomäen länsipuro
      [2520, 1340, 2920, 1780],
      [480, 1360, 820, 1680],
    ];
    herringOrigins.forEach(([x1, y1, x2, y2], idx) => {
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

    // 8. Rasteroi ojat, polut ja tiet maastoruudukkoon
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
    // Varmista, ettei mikään oja peitä itse Pöyrysjärven vesialuetta
    this.stampPond(pondCenter.x, pondCenter.y, 102, 72, seed ^ 0x243f6a88);

    // 9. Karttanimistö kuvan nimien ja korkeuslukujen mukaan
    this.places.push(
      { name: 'Pöyrysjärvi', kind: 'VESI', pos: { x: pondCenter.x + 15, y: pondCenter.y - 96 }, spotHeight: '61.4' },
      { name: 'Pöyryssuo', kind: 'SUO', pos: { x: 1880, y: 1840 } },
      { name: 'Sammalsuo', kind: 'SUO', pos: { x: 1640, y: 1180 } },
      { name: 'Palomäki', kind: 'KANGAS', pos: { x: 840, y: 1120 }, spotHeight: '80.0' },
      { name: 'Vehkomaa', kind: 'PELTO', pos: { x: 1840, y: 245 } },
      { name: 'Koivusto', kind: 'PELTO', pos: { x: 2740, y: 1740 } }
    );

    // 10. Suojaluolat, louhikot ja ladonaluset
    this.denSites.push(
      { id: 'den-j1', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 1310 + rng.range(-40, 40), y: 1130 + rng.range(-50, 50) }, 160) },
      { id: 'den-j2', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 830 + rng.range(-60, 60), y: 1140 + rng.range(-60, 60) }, 160) },
      { id: 'den-j3', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: 1940 + rng.range(-50, 50), y: 340 + rng.range(-30, 30) }, 160) },
      { id: 'den-j4', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: 2540 + rng.range(-45, 45), y: 1690 + rng.range(-50, 50) }, 160) },
      { id: 'den-j5', kindFi: 'Rumpu', pos: this.clampToWorld({ x: 1470 + rng.range(-25, 25), y: 560 + rng.range(-25, 25) }, 160) }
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
