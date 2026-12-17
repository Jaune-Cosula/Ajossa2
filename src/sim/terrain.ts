import {
  KANGASMAKI_COVER_RLE,
  KANGASMAKI_ELEV_B64,
  KANGASMAKI_ELEV_BASE_M,
  KANGASMAKI_ELEV_STEP_M,
} from './kangasmakiRealData';
import { getCachedMapForPreset, LoadedHirvijahtiMap } from './hirvijahtiMapLoader';
import {
  POYRYSJARVI_COVER_RLE,
  POYRYSJARVI_ELEV_B64,
  POYRYSJARVI_ELEV_BASE_M,
  POYRYSJARVI_ELEV_STEP_M,
} from './poyrysjarviRealData';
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
    subtitleFi: 'Aito MML-korkeusmalli · suot ja mäet',
    descriptionFi:
      'MML:n oikeaan korkeusmalliin (L4414) pohjautuva maasto: Vohlanmäen ja Palomäen (80,0 m) selänteet, Hilsdalin, Vehkomaan ja Jokirannan pellot sekä Sammalsuon, Pyöräsuon ja Pöyryssuon suot Pöyrysjärvineen (61,4 m).',
  },
  {
    id: 'riihioja',
    nameFi: 'Riihioja',
    subtitleFi: '5 × 5 km aito MML-maasto · pellot, suot ja kalliot',
    descriptionFi:
      'Aito 1:1 MML-maastokarttapaketti (5 × 5 km, L4414L): Pöyrysjärvi ja Pöyryssuo, Männistönkulma, Riihioja, Soidinsuo ja Pakaan asema teineen, rautateineen, ojineen ja kallioselänteineen.',
  },
  {
    id: 'kangasmaki',
    nameFi: 'Kangasmäki',
    subtitleFi: 'Aito MML-korkeusmalli · harjut, ojat ja pellot',
    descriptionFi:
      'MML:n oikeaan 10 m korkeusmalliin (L4414) pohjautuva maasto Murrosta Kangasmäkeen ja Peltolaan: Niemenojan puro, jyrkät kallioselänteet (yli 90 m), laajat peltoaukeat, ojitetut korvet sekä Harjulan ja Hakamäen tienoot.',
  },
];

export function getMapPreset(id?: MapPresetId): MapPreset {
  return MAP_PRESETS.find((m) => m.id === id) ?? MAP_PRESETS[0];
}

export interface PolylineFeature {
  id: string;
  kind: 'TIE' | 'METSATIE' | 'PELTOTIE' | 'POLKU' | 'OJA' | 'RAUTATIE';
  nameFi?: string;
  points: Vec2[];
  widthM: number;
}

export interface PolygonFeature {
  id: string;
  kind: 'VESI' | 'RAKENNUS' | 'KALLIO';
  rings: Vec2[][];
}

export interface NamedPlace {
  name: string;
  kind: 'ALUE' | 'SUO' | 'KANGAS' | 'PELTO' | 'VESI';
  pos: Vec2;
  importance?: number;
  spotHeight?: string;
  spotPos?: Vec2;
}

export interface DenSite {
  id: string;
  kindFi: 'Pesäluola' | 'Louhikko' | 'Ladon alus' | 'Rumpu';
  pos: Vec2;
}

/**
 * Suomalainen metsästysalue (oletuksena 3 × 3 km proseduraalisilla kartoilla,
 * tai 1:1 dynaamisesti karttapaketin mitoilla esim. 5 × 5 km Riihiojalla).
 */
export class WorldMap {
  readonly seed: number;
  readonly presetId: MapPresetId;
  readonly presetNameFi: string;
  readonly widthM: number;
  readonly heightM: number;
  readonly sizeM: number;
  readonly cellSizeM: number;
  readonly gridX: number;
  readonly gridY: number;
  readonly gridDim: number;
  readonly isRealMapPack: boolean;

  readonly baseCells: TerrainType[];
  readonly elevation: Float32Array;
  readonly roads: PolylineFeature[] = [];
  readonly paths: PolylineFeature[] = [];
  readonly ditches: PolylineFeature[] = [];
  readonly railways: PolylineFeature[] = [];
  readonly waterPolygons: PolygonFeature[] = [];
  readonly rockPolygons: PolygonFeature[] = [];
  readonly buildings: PolygonFeature[] = [];
  readonly places: NamedPlace[] = [];
  readonly denSites: DenSite[] = [];

  private astarRunId = 1;
  private astarG: Float32Array | null = null;
  private astarParent: Int32Array | null = null;
  private astarStamp: Uint32Array | null = null;
  private astarClosed: Uint32Array | null = null;
  private astarHeapIdx: Int32Array | null = null;
  private astarHeapF: Float32Array | null = null;
  private routeCache = new Map<
    string,
    { goalGx: number; goalGy: number; snowFrozen: boolean; waypoints: Vec2[]; idx: number }
  >();

  constructor(seed: number, presetId: MapPresetId = 'salokangas', loadedPack?: LoadedHirvijahtiMap | null) {
    this.seed = seed;
    const preset = getMapPreset(presetId);
    this.presetId = preset.id;
    this.presetNameFi = preset.nameFi;

    const pack = loadedPack ?? getCachedMapForPreset(this.presetId);
    if (pack && pack.gridX > 0 && pack.gridY > 0) {
      this.cellSizeM = pack.cellSizeM;
      this.gridX = pack.gridX;
      this.gridY = pack.gridY;
      this.gridDim = pack.gridX;
      this.widthM = pack.widthM;
      this.heightM = pack.heightM;
      this.sizeM = Math.max(pack.widthM, pack.heightM);
      this.isRealMapPack = true;
      this.baseCells = new Array<TerrainType>(this.gridX * this.gridY);
      this.elevation = new Float32Array(this.gridX * this.gridY);
      this.loadFromHirvijahtiPack(pack, seed);
    } else {
      this.cellSizeM = CELL_SIZE_M;
      this.gridX = GRID_DIM;
      this.gridY = GRID_DIM;
      this.gridDim = GRID_DIM;
      this.widthM = WORLD_SIZE_M;
      this.heightM = WORLD_SIZE_M;
      this.sizeM = WORLD_SIZE_M;
      this.isRealMapPack = false;
      this.baseCells = new Array<TerrainType>(GRID_DIM * GRID_DIM);
      this.elevation = new Float32Array(GRID_DIM * GRID_DIM);
      if (this.presetId === 'peltokyla') {
        this.generatePeltokyla(seed);
      } else if (this.presetId === 'poyrysjarvi') {
        this.generatePoyrysjarvi(seed);
      } else if (this.presetId === 'riihioja') {
        this.generateRiihioja(seed);
      } else if (this.presetId === 'kangasmaki') {
        this.generateKangasmaki(seed);
      } else {
        this.generateSalokangas(seed);
      }
    }
  }

  private idx(gx: number, gy: number): number {
    return gy * this.gridX + gx;
  }

  private loadFromHirvijahtiPack(pack: LoadedHirvijahtiMap, seed: number): void {
    const total = this.gridX * this.gridY;
    for (let i = 0; i < total; i++) {
      this.baseCells[i] = pack.baseCells[i] ?? 'SEKAMETSA';
      this.elevation[i] = pack.elevation[i] ?? 65;
    }

    for (const r of pack.roads) {
      this.roads.push({
        id: r.id,
        kind: r.kind === 'TIE' || r.kind === 'METSATIE' ? r.kind : 'PELTOTIE',
        nameFi: r.nameFi,
        points: r.points.map((p) => ({ ...p })),
        widthM: r.widthM,
      });
    }
    for (const p of pack.paths) {
      this.paths.push({
        id: p.id,
        kind: 'POLKU',
        nameFi: p.nameFi,
        points: p.points.map((pt) => ({ ...pt })),
        widthM: p.widthM,
      });
    }
    for (const d of pack.ditches) {
      this.ditches.push({
        id: d.id,
        kind: 'OJA',
        points: d.points.map((pt) => ({ ...pt })),
        widthM: d.widthM,
      });
    }
    for (const rw of pack.railways) {
      this.railways.push({
        id: rw.id,
        kind: 'RAUTATIE',
        nameFi: rw.nameFi,
        points: rw.points.map((pt) => ({ ...pt })),
        widthM: rw.widthM,
      });
    }
    for (const wp of pack.waterPolygons) {
      this.waterPolygons.push({
        id: wp.id,
        kind: 'VESI',
        rings: wp.rings.map((ring) => ring.map((pt) => ({ ...pt }))),
      });
    }
    for (const rp of pack.rockPolygons) {
      this.rockPolygons.push({
        id: rp.id,
        kind: 'KALLIO',
        rings: rp.rings.map((ring) => ring.map((pt) => ({ ...pt }))),
      });
    }
    for (const bp of pack.buildings) {
      this.buildings.push({
        id: bp.id,
        kind: 'RAKENNUS',
        rings: bp.rings.map((ring) => ring.map((pt) => ({ ...pt }))),
      });
    }
    for (const pl of pack.places) {
      this.places.push({
        name: pl.name,
        kind: pl.kind,
        pos: { ...pl.pos },
        importance: pl.importance,
      });
    }

    // Johda luontaiset pienpetojen piilopaikat kalliomuodostelmista, rakennusten laidoilta, metsäharjanteilta ja tierummuilta
    const rng = new SeededRandom(seed ^ 0x9e3779b9);
    const addDenIfSpaced = (kindFi: DenSite['kindFi'], rawPos: Vec2, minSpacingM = 520) => {
      const clamped = this.clampToWorld(rawPos, 160);
      const t = this.getTerrainAt(clamped.x, clamped.y);
      if (t === 'VESI' || t === 'RAKENNUS' || t === 'TIE' || t === 'RAUTATIE') return;
      if (this.denSites.some((d) => Math.hypot(d.pos.x - clamped.x, d.pos.y - clamped.y) < minSpacingM)) {
        return;
      }
      this.denSites.push({
        id: `den-pack-${this.denSites.length + 1}`,
        kindFi,
        pos: clamped,
      });
    };

    if (this.rockPolygons.length > 0) {
      for (let i = 0; i < 6 && this.denSites.length < 3; i++) {
        const rock = this.rockPolygons[Math.floor(rng.next() * this.rockPolygons.length)];
        const pt = rock.rings[0]?.[0];
        if (pt) {
          addDenIfSpaced('Louhikko', { x: pt.x + rng.range(-25, 25), y: pt.y + rng.range(-25, 25) });
        }
      }
    }

    const spruceHills = this.sampleTerrainPositions('KUUSIKKO', 8);
    if (spruceHills.length > 0) {
      for (let i = 0; i < 8 && this.denSites.length < 6; i++) {
        const sp = spruceHills[Math.floor(rng.next() * spruceHills.length)];
        addDenIfSpaced('Pesäluola', sp);
      }
    }

    if (this.buildings.length > 0) {
      for (let i = 0; i < 8 && this.denSites.length < 8; i++) {
        const b = this.buildings[Math.floor(rng.next() * this.buildings.length)];
        const pt = b.rings[0]?.[0];
        if (pt) {
          addDenIfSpaced('Ladon alus', { x: pt.x + rng.range(-38, 38), y: pt.y + rng.range(-38, 38) });
        }
      }
    }

    if (this.roads.length > 0) {
      for (let i = 0; i < 8 && this.denSites.length < 10; i++) {
        const r = this.roads[Math.floor(rng.next() * this.roads.length)];
        const pt = r.points[Math.floor(r.points.length * 0.5)];
        if (pt) {
          addDenIfSpaced('Rumpu', { x: pt.x + rng.range(-18, 18), y: pt.y + rng.range(-18, 18) });
        }
      }
    }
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
   * Kartta 3: Pöyrysjärvi — aito MML-korkeusmalli (10 m DEM, lehti L4414: E 434500..437500, N 6731228..6734228)
   * ja kuvanmukainen maasto: Jokiranta, Hilsdal, Vohlanmäki, Männistönkulma, Järvisuo, Supanmäki,
   * Pyöräsuo, Palomäki (80.0 m), Vehkomaa, Sammalsuo, Pöyryssuo ja Pöyrysjärvi (61.4 m).
   */
  private generatePoyrysjarvi(seed: number): void {
    const rng = new SeededRandom(seed ^ 0x6a09e667);
    const moistureNoise = new ValueNoise2D(seed ^ 0x3c6ef372);
    const coverNoise = new ValueNoise2D(seed ^ 0xa54ff53a);
    const detailNoise = new ValueNoise2D(seed ^ 0x510e527f);

    // 1. Pura aito MML 10 m korkeusmalli (44.0 m .. 107.75 m) ja maankäyttöluokitus
    const rawElevStr = atob(POYRYSJARVI_ELEV_B64);
    const coverCodes: string[] = [];
    let numBuf = 0;
    for (let i = 0; i < POYRYSJARVI_COVER_RLE.length; i++) {
      const code = POYRYSJARVI_COVER_RLE.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        numBuf = numBuf * 10 + (code - 48);
      } else {
        const count = numBuf > 0 ? numBuf : 1;
        const ch = POYRYSJARVI_COVER_RLE[i];
        for (let k = 0; k < count; k++) coverCodes.push(ch);
        numBuf = 0;
      }
    }

    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const idx = this.idx(gx, gy);
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;

        const elevM = POYRYSJARVI_ELEV_BASE_M + rawElevStr.charCodeAt(idx) * POYRYSJARVI_ELEV_STEP_M;
        this.elevation[idx] = elevM;

        const code = coverCodes[idx] ?? 'F';
        if (code === 'P') {
          this.baseCells[idx] = 'PELTO';
        } else if (code === 'S') {
          this.baseCells[idx] = 'SUO';
        } else if (code === 'T') {
          this.baseCells[idx] = 'TAIMIKKO';
        } else if (code === 'H') {
          this.baseCells[idx] = 'HAKKUU';
        } else if (code === 'W') {
          this.baseCells[idx] = 'VESI';
        } else {
          // Metsämaa jaotellaan luontevasti korkeuden, kosteuden ja siemenluvun mukaan
          const moist = moistureNoise.fbm(wx / 580, wy / 580, 3, 0.54, 2.0);
          const cover = coverNoise.fbm(wx / 360 + 4.2, wy / 360 + 7.1, 3, 0.5, 2.0);
          const detail = detailNoise.fbm(wx / 190 + 9.5, wy / 190 + 3.8, 2, 0.5, 2.0);

          if (elevM >= 75.5 && moist < 0.58) {
            this.baseCells[idx] = 'MANNIKKO';
          } else if (cover > 0.61 && detail > 0.45) {
            this.baseCells[idx] = 'TAIMIKKO';
          } else if ((moist > 0.49 && cover > 0.42) || (elevM < 64.5 && cover > 0.46)) {
            this.baseCells[idx] = 'KUUSIKKO';
          } else if (moist < 0.43) {
            this.baseCells[idx] = 'MANNIKKO';
          } else {
            this.baseCells[idx] = 'SEKAMETSA';
          }
        }
      }
    }

    // 2. Aidot MML-punaiset päätiet (Palomäentie ensimmäisenä aloitusreitiksi, Riihiojantie, Vehkomaa, Anttila, Jokiranta)
    const palomakiMainRoad: Vec2[] = [
      { x: 2760, y: 620 },
      { x: 2730, y: 820 },
      { x: 2620, y: 920 },
      { x: 2270, y: 940 },
      { x: 2080, y: 960 },
      { x: 2050, y: 1280 },
      { x: 2020, y: 1520 },
      { x: 1840, y: 1600 },
      { x: 1640, y: 1730 },
      { x: 1340, y: 1760 },
      { x: 940, y: 1810 },
      { x: 420, y: 1870 },
      { x: 190, y: 1950 },
      { x: 0, y: 2060 },
    ];
    const riihiojaMainRoad: Vec2[] = [
      { x: 2020, y: 0 },
      { x: 2100, y: 140 },
      { x: 2180, y: 320 },
      { x: 2450, y: 480 },
      { x: 2760, y: 620 },
      { x: 3000, y: 580 },
    ];
    const vehkomaaLoopRoad: Vec2[] = [
      { x: 2280, y: 940 },
      { x: 2430, y: 740 },
      { x: 2730, y: 820 },
    ];
    const sammalsuoEastRoad: Vec2[] = [
      { x: 2620, y: 920 },
      { x: 3000, y: 1110 },
    ];
    const anttilaRoad: Vec2[] = [
      { x: 0, y: 660 },
      { x: 140, y: 530 },
      { x: 220, y: 380 },
    ];
    const jokirantaRoad: Vec2[] = [
      { x: 0, y: 2870 },
      { x: 110, y: 3000 },
    ];

    // 3. Peltotiet ja metsäautotiet
    const mannistoRoad: Vec2[] = [
      { x: 220, y: 380 },
      { x: 520, y: 380 },
      { x: 800, y: 360 },
      { x: 860, y: 50 },
      { x: 820, y: 0 },
    ];
    const vohlanmakiTrack: Vec2[] = [
      { x: 120, y: 1260 },
      { x: 540, y: 1260 },
      { x: 780, y: 1400 },
    ];
    const vohlanmakiNorthTrack: Vec2[] = [
      { x: 0, y: 800 },
      { x: 320, y: 800 },
    ];
    const hilsdalLoopTrack: Vec2[] = [
      { x: 300, y: 1920 },
      { x: 220, y: 2320 },
      { x: 320, y: 2500 },
      { x: 450, y: 2520 },
      { x: 370, y: 2040 },
    ];
    const jokirantaTrack: Vec2[] = [
      { x: 0, y: 2870 },
      { x: 360, y: 2870 },
      { x: 510, y: 2940 },
    ];
    const palomakiSouthTrack: Vec2[] = [
      { x: 1400, y: 1760 },
      { x: 1460, y: 2020 },
      { x: 1560, y: 2320 },
      { x: 1440, y: 2600 },
    ];
    const sammalsuoTrack: Vec2[] = [
      { x: 1560, y: 2360 },
      { x: 1860, y: 2360 },
      { x: 1940, y: 2520 },
    ];
    const poyryssuoEastTrack: Vec2[] = [
      { x: 2960, y: 2120 },
      { x: 2820, y: 2380 },
      { x: 2720, y: 2700 },
      { x: 2780, y: 3000 },
    ];
    const vehkomaaFieldTrack: Vec2[] = [
      { x: 2060, y: 1340 },
      { x: 2480, y: 1340 },
    ];

    this.roads.push(
      { id: 'tie-palomaki', kind: 'METSATIE', nameFi: 'Palomäentie', points: this.subdividePolyline(palomakiMainRoad, 35), widthM: 9 },
      { id: 'tie-riihioja', kind: 'METSATIE', nameFi: 'Riihiojantie', points: this.subdividePolyline(riihiojaMainRoad, 35), widthM: 9 },
      { id: 'tie-vehkomaa', kind: 'METSATIE', nameFi: 'Vehkomaantie', points: this.subdividePolyline(vehkomaaLoopRoad, 35), widthM: 8.5 },
      { id: 'tie-sammalsuo', kind: 'METSATIE', points: this.subdividePolyline(sammalsuoEastRoad, 35), widthM: 8.5 },
      { id: 'tie-anttila', kind: 'METSATIE', nameFi: 'Anttilantie', points: this.subdividePolyline(anttilaRoad, 35), widthM: 8.5 },
      { id: 'tie-jokiranta', kind: 'METSATIE', points: this.subdividePolyline(jokirantaRoad, 35), widthM: 8.5 },
      { id: 'tie-mannisto', kind: 'PELTOTIE', nameFi: 'Männistönkulmantie', points: this.subdividePolyline(mannistoRoad, 35), widthM: 6.5 },
      { id: 'tie-vohlanmaki', kind: 'PELTOTIE', nameFi: 'Vohlanmäentie', points: this.subdividePolyline(vohlanmakiTrack, 35), widthM: 6.5 },
      { id: 'tie-vohlanmaki-pohj', kind: 'PELTOTIE', points: this.subdividePolyline(vohlanmakiNorthTrack, 35), widthM: 6.5 },
      { id: 'tie-hilsdal', kind: 'PELTOTIE', nameFi: 'Hilsdalintie', points: this.subdividePolyline(hilsdalLoopTrack, 35), widthM: 6.5 },
      { id: 'tie-jokiranta-pelto', kind: 'PELTOTIE', points: this.subdividePolyline(jokirantaTrack, 35), widthM: 6.5 },
      { id: 'tie-palomaki-etela', kind: 'PELTOTIE', points: this.subdividePolyline(palomakiSouthTrack, 35), widthM: 6.5 },
      { id: 'tie-sammalsuo-suo', kind: 'PELTOTIE', points: this.subdividePolyline(sammalsuoTrack, 35), widthM: 6.5 },
      { id: 'tie-poyryssuo-ita', kind: 'PELTOTIE', nameFi: 'Pöyryssuontie', points: this.subdividePolyline(poyryssuoEastTrack, 35), widthM: 6.5 },
      { id: 'tie-vehkomaa-kuja', kind: 'PELTOTIE', points: this.subdividePolyline(vehkomaaFieldTrack, 35), widthM: 6.5 }
    );

    // 4. Polut ja voimalinjaura
    const powerlinePath: Vec2[] = [
      { x: 1080, y: 0 },
      { x: 1200, y: 960 },
      { x: 1310, y: 1880 },
      { x: 1440, y: 3000 },
    ];
    const vohlanmakiPath: Vec2[] = [
      { x: 640, y: 1320 },
      { x: 860, y: 1580 },
      { x: 1180, y: 1540 },
    ];
    const southForestPath: Vec2[] = [
      { x: 1480, y: 2380 },
      { x: 1120, y: 2400 },
      { x: 780, y: 2540 },
      { x: 440, y: 2540 },
    ];

    this.paths.push(
      { id: 'polku-voimalinja', kind: 'POLKU', points: this.subdividePolyline(powerlinePath, 40), widthM: 5.5 },
      { id: 'polku-vohlanmaki', kind: 'POLKU', points: this.subdividePolyline(vohlanmakiPath, 35), widthM: 5 },
      { id: 'polku-etela', kind: 'POLKU', points: this.subdividePolyline(southForestPath, 35), widthM: 5 }
    );

    // 5. Purot, valtaojat ja soiden kalanruoto-ojitus
    const mannistoBrook: Vec2[] = [
      { x: 0, y: 620 },
      { x: 280, y: 560 },
      { x: 540, y: 660 },
      { x: 840, y: 740 },
      { x: 1100, y: 680 },
    ];
    const jokirantaBrook: Vec2[] = [
      { x: 0, y: 2620 },
      { x: 180, y: 2860 },
      { x: 320, y: 3000 },
    ];
    const riihiojaBrook: Vec2[] = [
      { x: 2840, y: 0 },
      { x: 2650, y: 350 },
      { x: 2400, y: 650 },
      { x: 2240, y: 950 },
    ];
    const jarvisuoCollector: Vec2[] = [
      { x: 1040, y: 0 },
      { x: 1120, y: 480 },
      { x: 1200, y: 950 },
      { x: 1350, y: 1300 },
    ];
    const poyryssuoCollector: Vec2[] = [
      { x: 1950, y: 3000 },
      { x: 2010, y: 2650 },
      { x: 2140, y: 2240 },
      { x: 2350, y: 1750 },
      { x: 2560, y: 1380 },
    ];

    this.ditches.push(
      { id: 'oja-mannisto', kind: 'OJA', points: this.subdividePolyline(mannistoBrook, 35), widthM: 5.8 },
      { id: 'oja-jokiranta', kind: 'OJA', points: this.subdividePolyline(jokirantaBrook, 35), widthM: 6.2 },
      { id: 'oja-riihioja', kind: 'OJA', points: this.subdividePolyline(riihiojaBrook, 35), widthM: 5.6 },
      { id: 'oja-jarvisuo', kind: 'OJA', points: this.subdividePolyline(jarvisuoCollector, 35), widthM: 5.5 },
      { id: 'oja-poyryssuo', kind: 'OJA', points: this.subdividePolyline(poyryssuoCollector, 40), widthM: 5.8 }
    );

    const ditchLines: [number, number, number, number][] = [
      // Pöyryssuon eteläinen kalanruoto-ojitus
      [2040, 2820, 2480, 2980],
      [2040, 2680, 2500, 2860],
      [2040, 2540, 2520, 2720],
      [2120, 2380, 2540, 2550],
      [1970, 2660, 1740, 2820],
      [1940, 2800, 1710, 2960],
      // Sammalsuon vaaka-/vinoviiva-ojat
      [2080, 1720, 2460, 1580],
      [2040, 1860, 2480, 1700],
      [2020, 2000, 2520, 1820],
      [2000, 2140, 2540, 1960],
      // Pyöräsuon ojitus
      [1260, 1080, 1580, 960],
      [1280, 1180, 1590, 1070],
      [1300, 1280, 1580, 1180],
      // Järvisuon pohjoiset ojat
      [980, 180, 1340, 80],
      [1000, 320, 1360, 220],
      // Hilsdalin pelto-ojat
      [420, 2120, 40, 2240],
      [400, 2320, 30, 2440],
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

    // 6. Rasteroi ojat, polut ja tiet sekä palauta Pöyrysjärven avovesi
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
    for (let i = 0; i < GRID_DIM * GRID_DIM; i++) {
      if (coverCodes[i] === 'W') {
        this.baseCells[i] = 'VESI';
      }
    }

    // 7. Aidon MML-kartan mukainen nimistö ja korkeuspisteet
    this.places.push(
      { name: 'Anttila', kind: 'PELTO', pos: { x: 296, y: 240 } },
      { name: 'Järvisuo', kind: 'SUO', pos: { x: 1056, y: 320 } },
      { name: 'Männistönkulma', kind: 'ALUE', pos: { x: 696, y: 560 } },
      { name: 'Supanmäki', kind: 'KANGAS', pos: { x: 1576, y: 580 } },
      { name: 'Riihioja', kind: 'ALUE', pos: { x: 2456, y: 300 } },
      { name: 'Vohlanmäki', kind: 'KANGAS', pos: { x: 416, y: 1300 } },
      { name: 'Pyöräsuo', kind: 'SUO', pos: { x: 1416, y: 1120 } },
      { name: 'Vehkomaa', kind: 'PELTO', pos: { x: 2016, y: 1360 } },
      { name: 'Hilsdal', kind: 'PELTO', pos: { x: 236, y: 2080 } },
      { name: 'Palomäki', kind: 'KANGAS', pos: { x: 1376, y: 1880 }, spotHeight: '80.0', spotPos: { x: 1176, y: 1820 } },
      { name: 'Sammalsuo', kind: 'SUO', pos: { x: 2096, y: 1900 } },
      { name: 'Pöyryssuo', kind: 'SUO', pos: { x: 2316, y: 2380 } },
      {
        name: 'Pöyrysjärvi',
        kind: 'VESI',
        pos: { x: 2010, y: 2600 },
        spotHeight: '61.4',
        spotPos: { x: 2055, y: 2545 },
      },
      { name: 'Jokiranta', kind: 'PELTO', pos: { x: 180, y: 2860 } }
    );

    // 8. Ketun ja pienpetojen luontaiset piilopaikat
    this.denSites.push(
      { id: 'den-j1', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 430 + rng.range(-45, 45), y: 1340 + rng.range(-50, 50) }, 160) },
      { id: 'den-j2', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 1360 + rng.range(-55, 55), y: 1940 + rng.range(-55, 55) }, 160) },
      { id: 'den-j3', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 1580 + rng.range(-45, 45), y: 620 + rng.range(-45, 45) }, 160) },
      { id: 'den-j4', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: 2040 + rng.range(-45, 45), y: 1260 + rng.range(-35, 35) }, 160) },
      { id: 'den-j5', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: 350 + rng.range(-40, 40), y: 2060 + rng.range(-45, 45) }, 160) },
      { id: 'den-j6', kindFi: 'Rumpu', pos: this.clampToWorld({ x: 2020 + rng.range(-25, 25), y: 1520 + rng.range(-25, 25) }, 160) }
    );
  }

  /**
   * Kartta 5: Kangasmäki — aito MML-korkeusmalli (10 m DEM, lehti L4414: E 429700..432700, N 6731550..6734550)
   * ja kuvanmukainen maasto Murrosta Kangasmäkeen ja Peltolaan (Niemenoja, Harjula, Hakamäki, Kangasmäki, Peltola),
   * eteläreunassa luontevasti jatkettu korkeusmalliin sidottu metsä-, suo- ja peltovyöhyke.
   */
  private generateKangasmaki(seed: number): void {
    const rng = new SeededRandom(seed ^ 0x4f1bbcdc);
    const moistureNoise = new ValueNoise2D(seed ^ 0x8a2d5c11);
    const coverNoise = new ValueNoise2D(seed ^ 0x5d1e9b47);
    const detailNoise = new ValueNoise2D(seed ^ 0x2c97e103);

    // 1. Pura aito MML 10 m korkeusmalli (53.0 m .. 95.34 m) ja maankäyttöluokitus
    const rawElevStr = atob(KANGASMAKI_ELEV_B64);
    const coverCodes: string[] = [];
    let numBuf = 0;
    for (let i = 0; i < KANGASMAKI_COVER_RLE.length; i++) {
      const code = KANGASMAKI_COVER_RLE.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        numBuf = numBuf * 10 + (code - 48);
      } else {
        const count = numBuf > 0 ? numBuf : 1;
        const ch = KANGASMAKI_COVER_RLE[i];
        for (let k = 0; k < count; k++) coverCodes.push(ch);
        numBuf = 0;
      }
    }

    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const idx = this.idx(gx, gy);
        const wx = (gx + 0.5) * CELL_SIZE_M;
        const wy = (gy + 0.5) * CELL_SIZE_M;

        const elevM = KANGASMAKI_ELEV_BASE_M + rawElevStr.charCodeAt(idx) * KANGASMAKI_ELEV_STEP_M;
        this.elevation[idx] = elevM;

        const code = coverCodes[idx] ?? 'F';
        if (code === 'P') {
          this.baseCells[idx] = 'PELTO';
        } else if (code === 'S') {
          this.baseCells[idx] = 'SUO';
        } else if (code === 'T') {
          this.baseCells[idx] = 'TAIMIKKO';
        } else {
          // Metsämaa jaotellaan korkeuden (kallioselänteet -> männikkö), kosteuden ja tiheyden mukaan
          const moist = moistureNoise.fbm(wx / 540, wy / 540, 3, 0.54, 2.0);
          const cover = coverNoise.fbm(wx / 340 + 3.1, wy / 340 + 6.4, 3, 0.5, 2.0);
          const detail = detailNoise.fbm(wx / 180 + 8.2, wy / 180 + 2.9, 2, 0.5, 2.0);

          if (elevM >= 77.5 && moist < 0.62) {
            this.baseCells[idx] = 'MANNIKKO';
          } else if (wy >= 2240 && elevM < 65.8 && moist > 0.54) {
            this.baseCells[idx] = 'SUO';
          } else if (cover > 0.60 && detail > 0.44) {
            this.baseCells[idx] = 'TAIMIKKO';
          } else if ((moist > 0.48 && cover > 0.41) || (elevM < 66.0 && cover > 0.45)) {
            this.baseCells[idx] = 'KUUSIKKO';
          } else if (moist < 0.43) {
            this.baseCells[idx] = 'MANNIKKO';
          } else {
            this.baseCells[idx] = 'SEKAMETSA';
          }
        }
      }
    }

    // 2. Aidot MML-punaiset päätiet (Pakaantie kulkee lännestä Hakamäen ja Kangasmäen kautta itään)
    const mainHighway: Vec2[] = [
      { x: 0, y: 396 },
      { x: 240, y: 648 },
      { x: 480, y: 796 },
      { x: 720, y: 888 },
      { x: 960, y: 1055 },
      { x: 1280, y: 1140 },
      { x: 1600, y: 1165 },
      { x: 1920, y: 1185 },
      { x: 2160, y: 1183 },
      { x: 2400, y: 1255 },
      { x: 2640, y: 1203 },
      { x: 2880, y: 1121 },
      { x: 3000, y: 935 },
    ];
    const neCornerHighway: Vec2[] = [
      { x: 2940, y: 0 },
      { x: 3000, y: 184 },
    ];

    // 3. Kylätiet ja peltotiet (Murto, Harjula, Hakamäki, Kangasmäki, Peltola sekä eteläinen metsäautotie)
    const murtoHarjulaRoad: Vec2[] = [
      { x: 1660, y: 0 },
      { x: 1590, y: 190 },
      { x: 1550, y: 360 },
      { x: 1760, y: 510 },
      { x: 2100, y: 420 },
      { x: 2450, y: 730 },
      { x: 2740, y: 860 },
      { x: 3000, y: 740 },
    ];
    const harjulaNorthBranch: Vec2[] = [
      { x: 2100, y: 420 },
      { x: 2330, y: 180 },
      { x: 2380, y: 0 },
    ];
    const kangasmakiPeltolaRoad: Vec2[] = [
      { x: 2740, y: 860 },
      { x: 2680, y: 1030 },
      { x: 2720, y: 1210 },
      { x: 2800, y: 1410 },
      { x: 2520, y: 1660 },
      { x: 2460, y: 2010 },
      { x: 2470, y: 2420 },
      { x: 2560, y: 2800 },
      { x: 2620, y: 3000 },
    ];
    const hakamakiLoopRoad: Vec2[] = [
      { x: 2140, y: 1185 },
      { x: 2090, y: 1415 },
      { x: 1920, y: 1520 },
      { x: 1830, y: 1465 },
    ];
    const peltolaWestRoad: Vec2[] = [
      { x: 2460, y: 2010 },
      { x: 2210, y: 1980 },
      { x: 1900, y: 2110 },
      { x: 1520, y: 2020 },
      { x: 1380, y: 2320 },
      { x: 1290, y: 2710 },
      { x: 1340, y: 3000 },
    ];
    const westForestRoad: Vec2[] = [
      { x: 0, y: 1520 },
      { x: 420, y: 1440 },
      { x: 820, y: 1420 },
      { x: 1050, y: 1540 },
      { x: 1120, y: 1780 },
      { x: 1080, y: 2040 },
      { x: 1260, y: 2260 },
      { x: 1380, y: 2320 },
    ];
    const nwHillLoopRoad: Vec2[] = [
      { x: 620, y: 0 },
      { x: 650, y: 180 },
      { x: 820, y: 240 },
      { x: 940, y: 140 },
      { x: 880, y: 0 },
    ];
    const southRidgeForestTrack: Vec2[] = [
      { x: 0, y: 2460 },
      { x: 410, y: 2540 },
      { x: 840, y: 2680 },
      { x: 1290, y: 2710 },
    ];

    this.roads.push(
      { id: 'tie-pakaa', kind: 'METSATIE', nameFi: 'Pakaantie', points: this.subdividePolyline(mainHighway, 35), widthM: 9 },
      { id: 'tie-pakaa-koillis', kind: 'METSATIE', points: this.subdividePolyline(neCornerHighway, 30), widthM: 9 },
      { id: 'tie-murto-harjula', kind: 'PELTOTIE', nameFi: 'Harjulantie', points: this.subdividePolyline(murtoHarjulaRoad, 35), widthM: 6.5 },
      { id: 'tie-harjula-pohj', kind: 'PELTOTIE', points: this.subdividePolyline(harjulaNorthBranch, 35), widthM: 6 },
      { id: 'tie-kangasmaki-peltola', kind: 'PELTOTIE', nameFi: 'Kangasmäentie', points: this.subdividePolyline(kangasmakiPeltolaRoad, 35), widthM: 6.5 },
      { id: 'tie-hakamaki', kind: 'PELTOTIE', nameFi: 'Hakamäentie', points: this.subdividePolyline(hakamakiLoopRoad, 30), widthM: 6 },
      { id: 'tie-peltola-lansi', kind: 'PELTOTIE', nameFi: 'Peltolantie', points: this.subdividePolyline(peltolaWestRoad, 35), widthM: 6.5 },
      { id: 'tie-lansi-suo', kind: 'PELTOTIE', points: this.subdividePolyline(westForestRoad, 35), widthM: 6.5 },
      { id: 'tie-luode-kumpu', kind: 'PELTOTIE', points: this.subdividePolyline(nwHillLoopRoad, 30), widthM: 6 },
      { id: 'tie-etela-metsa', kind: 'PELTOTIE', points: this.subdividePolyline(southRidgeForestTrack, 35), widthM: 6 }
    );

    // 4. Metsäpolut ja kärryurat
    this.paths.push(
      {
        id: 'polku-murto',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 1850, y: 0 },
            { x: 1840, y: 260 },
            { x: 1840, y: 490 },
          ],
          35
        ),
        widthM: 5,
      },
      {
        id: 'polku-niemenoja',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 860, y: 1110 },
            { x: 1080, y: 1010 },
            { x: 1320, y: 860 },
            { x: 1510, y: 720 },
          ],
          35
        ),
        widthM: 5,
      },
      {
        id: 'polku-kangasmaki-harju',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 2540, y: 1220 },
            { x: 2560, y: 1010 },
            { x: 2630, y: 840 },
          ],
          35
        ),
        widthM: 5,
      },
      {
        id: 'polku-hakamaki-peltola',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 1920, y: 1520 },
            { x: 2240, y: 1600 },
            { x: 2520, y: 1660 },
          ],
          35
        ),
        widthM: 5,
      },
      {
        id: 'polku-etelasuo',
        kind: 'POLKU',
        points: this.subdividePolyline(
          [
            { x: 450, y: 1960 },
            { x: 780, y: 1940 },
            { x: 1080, y: 2040 },
          ],
          35
        ),
        widthM: 5,
      }
    );

    // 5. Niemenoja-puro sekä Murron ja lounaiskulman ojitusverkostot
    this.ditches.push(
      {
        id: 'oja-niemenoja',
        kind: 'OJA',
        points: this.subdividePolyline(
          [
            { x: 820, y: 950 },
            { x: 1010, y: 760 },
            { x: 1160, y: 540 },
            { x: 1320, y: 310 },
            { x: 1410, y: 0 },
          ],
          35
        ),
        widthM: 5.8,
      },
      {
        id: 'oja-murto-kokooja',
        kind: 'OJA',
        points: this.subdividePolyline(
          [
            { x: 1640, y: 160 },
            { x: 2080, y: 130 },
            { x: 2360, y: 60 },
            { x: 2680, y: 190 },
            { x: 3000, y: 310 },
          ],
          35
        ),
        widthM: 5.4,
      },
      {
        id: 'oja-lounais-kokooja',
        kind: 'OJA',
        points: this.subdividePolyline(
          [
            { x: 1200, y: 1240 },
            { x: 1140, y: 1520 },
            { x: 1220, y: 1780 },
            { x: 1420, y: 1960 },
            { x: 1540, y: 2560 },
            { x: 1610, y: 3000 },
          ],
          35
        ),
        widthM: 5.6,
      }
    );

    const ditchSegs: [number, number, number, number][] = [
      // Niemenojan pohjoissuon ojat
      [1110, 60, 1460, 30],
      [1130, 150, 1490, 120],
      [1150, 240, 1460, 210],
      // Länsipuolen suo-ojat
      [140, 1180, 560, 1340],
      [180, 1320, 590, 1480],
      // Keskietelän rämeojat
      [960, 1320, 1380, 1540],
      [920, 1480, 1340, 1700],
      [880, 1640, 1300, 1860],
      [1380, 2520, 1690, 2480],
      [1390, 2660, 1700, 2620],
      // Pelto-ojat Hakamäen ja Kangasmäen välissä
      [2160, 660, 2160, 1160],
      [2240, 1300, 2240, 1620],
    ];
    ditchSegs.forEach(([x1, y1, x2, y2], idx) => {
      this.ditches.push({
        id: `oja-kangas-${idx + 1}`,
        kind: 'OJA',
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ],
        widthM: 4.5,
      });
    });

    // 6. Rasteroi ojat, polut ja tiet oikeassa tärkeysjärjestyksessä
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

    // 7. Aidon MML-kartan mukainen nimistö
    this.places.push(
      { name: 'Murto', kind: 'ALUE', pos: { x: 1690, y: 120 } },
      { name: 'Niemenoja', kind: 'SUO', pos: { x: 1140, y: 520 } },
      { name: 'Harjula', kind: 'ALUE', pos: { x: 2340, y: 490 } },
      { name: 'Hakamäki', kind: 'PELTO', pos: { x: 2150, y: 1450 } },
      { name: 'Kangasmäki', kind: 'KANGAS', pos: { x: 2820, y: 1430 } },
      { name: 'Peltola', kind: 'PELTO', pos: { x: 2560, y: 2020 } }
    );

    // 8. Ketun ja pienpetojen luontaiset piilopaikat
    this.denSites.push(
      { id: 'den-k1', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 1610 + rng.range(-45, 45), y: 740 + rng.range(-45, 45) }, 160) },
      { id: 'den-k2', kindFi: 'Louhikko', pos: this.clampToWorld({ x: 2530 + rng.range(-40, 40), y: 1120 + rng.range(-45, 45) }, 160) },
      { id: 'den-k3', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 1080 + rng.range(-55, 55), y: 1100 + rng.range(-55, 55) }, 160) },
      { id: 'den-k4', kindFi: 'Pesäluola', pos: this.clampToWorld({ x: 420 + rng.range(-55, 55), y: 2160 + rng.range(-55, 55) }, 160) },
      { id: 'den-k5', kindFi: 'Ladon alus', pos: this.clampToWorld({ x: 2490 + rng.range(-40, 40), y: 1960 + rng.range(-40, 40) }, 160) },
      { id: 'den-k6', kindFi: 'Rumpu', pos: this.clampToWorld({ x: 1600 + rng.range(-25, 25), y: 1165 + rng.range(-25, 25) }, 160) }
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
    const maxR = Math.max(rx, ry) + this.cellSizeM * 2;
    const minGx = Math.max(0, Math.floor((cx - maxR) / this.cellSizeM));
    const maxGx = Math.min(this.gridX - 1, Math.ceil((cx + maxR) / this.cellSizeM));
    const minGy = Math.max(0, Math.floor((cy - maxR) / this.cellSizeM));
    const maxGy = Math.min(this.gridY - 1, Math.ceil((cy + maxR) / this.cellSizeM));

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = (gx + 0.5) * this.cellSizeM;
        const wy = (gy + 0.5) * this.cellSizeM;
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
    const maxR = Math.hypot(halfW, halfH) + this.cellSizeM;
    const minGx = Math.max(0, Math.floor((cx - maxR) / this.cellSizeM));
    const maxGx = Math.min(this.gridX - 1, Math.ceil((cx + maxR) / this.cellSizeM));
    const minGy = Math.max(0, Math.floor((cy - maxR) / this.cellSizeM));
    const maxGy = Math.min(this.gridY - 1, Math.ceil((cy + maxR) / this.cellSizeM));

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = (gx + 0.5) * this.cellSizeM - cx;
        const wy = (gy + 0.5) * this.cellSizeM - cy;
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
    const maxR = Math.max(rx, ry) + this.cellSizeM;
    const minGx = Math.max(0, Math.floor((cx - maxR) / this.cellSizeM));
    const maxGx = Math.min(this.gridX - 1, Math.ceil((cx + maxR) / this.cellSizeM));
    const minGy = Math.max(0, Math.floor((cy - maxR) / this.cellSizeM));
    const maxGy = Math.min(this.gridY - 1, Math.ceil((cy + maxR) / this.cellSizeM));

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const wx = (gx + 0.5) * this.cellSizeM - cx;
        const wy = (gy + 0.5) * this.cellSizeM - cy;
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
        const minX = Math.max(0, Math.floor((Math.min(a.x, b.x) - halfW) / this.cellSizeM));
        const maxX = Math.min(this.gridX - 1, Math.ceil((Math.max(a.x, b.x) + halfW) / this.cellSizeM));
        const minY = Math.max(0, Math.floor((Math.min(a.y, b.y) - halfW) / this.cellSizeM));
        const maxY = Math.min(this.gridY - 1, Math.ceil((Math.max(a.y, b.y) + halfW) / this.cellSizeM));

        for (let gy = minY; gy <= maxY; gy++) {
          for (let gx = minX; gx <= maxX; gx++) {
            const px = (gx + 0.5) * this.cellSizeM;
            const py = (gy + 0.5) * this.cellSizeM;
            if (distToSegment(px, py, a.x, a.y, b.x, b.y) <= halfW) {
              this.baseCells[this.idx(gx, gy)] = kind;
            }
          }
        }
      }
    }
  }

  getTerrainAt(x: number, y: number): TerrainType {
    const gx = Math.max(0, Math.min(this.gridX - 1, Math.floor(x / this.cellSizeM)));
    const gy = Math.max(0, Math.min(this.gridY - 1, Math.floor(y / this.cellSizeM)));
    return this.baseCells[this.idx(gx, gy)];
  }

  getPropertiesAt(x: number, y: number): TerrainProperties {
    return TERRAIN_TABLE[this.getTerrainAt(x, y)];
  }

  getElevationAt(x: number, y: number): number {
    const gx = Math.max(0, Math.min(this.gridX - 1, Math.floor(x / this.cellSizeM)));
    const gy = Math.max(0, Math.min(this.gridY - 1, Math.floor(y / this.cellSizeM)));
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
    for (let gy = 2; gy < this.gridY - 2; gy += strideCells) {
      for (let gx = 2; gx < this.gridX - 2; gx += strideCells) {
        if (this.baseCells[this.idx(gx, gy)] === kind) {
          out.push({
            x: (gx + 0.5) * this.cellSizeM,
            y: (gy + 0.5) * this.cellSizeM,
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
        if (sx >= 0 && sx <= this.widthM && sy >= 0 && sy <= this.heightM) {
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
    } else if (terrain === 'RAKENNUS' || this.hasTerrainNearby(clamped, 'RAKENNUS', 38)) {
      nearCorridorLabelFi = 'Pihapiirin ja rakennuksen reunama';
    } else if (terrain === 'RAUTATIE' || this.hasTerrainNearby(clamped, 'RAUTATIE', 40)) {
      nearCorridorLabelFi = 'Rautatien penkka / ylityslinja';
    } else if (terrain === 'TIE' || this.hasTerrainNearby(clamped, 'TIE', 42)) {
      nearCorridorLabelFi = 'Päätien reuna / ylityslinja';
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
    const x = Number.isFinite(pos.x) ? pos.x : this.widthM * 0.5;
    const y = Number.isFinite(pos.y) ? pos.y : this.heightM * 0.5;
    return {
      x: Math.max(margin, Math.min(this.widthM - margin, x)),
      y: Math.max(margin, Math.min(this.heightM - margin, y)),
    };
  }

  isTerrainBlocked(terrain: TerrainType, snowDepthCm = 0): boolean {
    return terrain === 'RAKENNUS' || (snowDepthCm < 5 && terrain === 'VESI');
  }

  isPosBlocked(pos: Vec2, snowDepthCm = 0): boolean {
    return this.isTerrainBlocked(this.getTerrainAt(pos.x, pos.y), snowDepthCm);
  }

  /**
   * Palauttaa lähimmän kulkukelpoisen pisteen, jos annettu piste osuu rakennukseen tai avoveteen.
   */
  findNearestPassablePoint(
    pos: Vec2,
    snowDepthCm = 0,
    margin = 25,
    fromPos?: Vec2,
    maxRadiusM = 280
  ): Vec2 {
    const clamped = this.clampToWorld(pos, margin);
    if (!this.isPosBlocked(clamped, snowDepthCm)) {
      return clamped;
    }

    const cgx = Math.max(0, Math.min(this.gridX - 1, Math.floor(clamped.x / this.cellSizeM)));
    const cgy = Math.max(0, Math.min(this.gridY - 1, Math.floor(clamped.y / this.cellSizeM)));
    const maxCells = Math.max(2, Math.ceil(maxRadiusM / this.cellSizeM));
    const inset = Math.min(2.5, this.cellSizeM * 0.22);

    let bestPt: Vec2 | null = null;
    let bestScore = Infinity;
    let foundRing = -1;

    for (let r = 1; r <= maxCells; r++) {
      if (foundRing >= 0 && r > foundRing + 1) break;
      const minGx = Math.max(0, cgx - r);
      const maxGx = Math.min(this.gridX - 1, cgx + r);
      const minGy = Math.max(0, cgy - r);
      const maxGy = Math.min(this.gridY - 1, cgy + r);

      for (let gy = minGy; gy <= maxGy; gy++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          if (Math.max(Math.abs(gx - cgx), Math.abs(gy - cgy)) !== r) continue;
          if (this.isTerrainBlocked(this.baseCells[this.idx(gx, gy)], snowDepthCm)) continue;

          const x0 = gx * this.cellSizeM + inset;
          const x1 = (gx + 1) * this.cellSizeM - inset;
          const y0 = gy * this.cellSizeM + inset;
          const y1 = (gy + 1) * this.cellSizeM - inset;
          const cand = this.clampToWorld(
            {
              x: Math.max(x0, Math.min(x1, clamped.x)),
              y: Math.max(y0, Math.min(y1, clamped.y)),
            },
            margin
          );
          if (this.isPosBlocked(cand, snowDepthCm)) continue;

          const d2 = (cand.x - clamped.x) ** 2 + (cand.y - clamped.y) ** 2;
          const fromBias = fromPos ? ((cand.x - fromPos.x) ** 2 + (cand.y - fromPos.y) ** 2) * 0.04 : 0;
          const score = d2 + fromBias;
          if (score < bestScore) {
            bestScore = score;
            bestPt = cand;
            if (foundRing < 0) foundRing = r;
          }
        }
      }
    }

    return bestPt ?? clamped;
  }

  /**
   * Tarkistaa supercover-tyyppisesti, onko suora linja vapaa rakennuksista ja avovedestä (ilman kulmanleikkausta).
   */
  hasClearPath(from: Vec2, to: Vec2, snowDepthCm = 0, maxCheckDistM?: number): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return !this.isPosBlocked(to, snowDepthCm);

    const checkDist = maxCheckDistM !== undefined ? Math.min(dist, maxCheckDistM) : dist;
    const stepM = Math.min(3.5, this.cellSizeM * 0.25);
    const ux = dx / dist;
    const uy = dy / dist;

    let prevGx = Math.max(0, Math.min(this.gridX - 1, Math.floor(from.x / this.cellSizeM)));
    let prevGy = Math.max(0, Math.min(this.gridY - 1, Math.floor(from.y / this.cellSizeM)));

    const steps = Math.max(1, Math.ceil(checkDist / stepM));
    for (let i = 1; i <= steps; i++) {
      const s = Math.min(checkDist, (i / steps) * checkDist);
      const px = from.x + ux * s;
      const py = from.y + uy * s;
      const gx = Math.max(0, Math.min(this.gridX - 1, Math.floor(px / this.cellSizeM)));
      const gy = Math.max(0, Math.min(this.gridY - 1, Math.floor(py / this.cellSizeM)));
      if (this.isTerrainBlocked(this.baseCells[this.idx(gx, gy)], snowDepthCm)) {
        return false;
      }
      if (gx !== prevGx && gy !== prevGy) {
        if (
          this.isTerrainBlocked(this.baseCells[this.idx(gx, prevGy)], snowDepthCm) ||
          this.isTerrainBlocked(this.baseCells[this.idx(prevGx, gy)], snowDepthCm)
        ) {
          return false;
        }
      }
      prevGx = gx;
      prevGy = gy;
    }
    return true;
  }

  private ensurePathBuffers(): void {
    const total = this.gridX * this.gridY;
    if (!this.astarG || this.astarG.length !== total) {
      this.astarG = new Float32Array(total);
      this.astarParent = new Int32Array(total);
      this.astarStamp = new Uint32Array(total);
      this.astarClosed = new Uint32Array(total);
      this.astarHeapIdx = new Int32Array(total);
      this.astarHeapF = new Float32Array(total);
    }
  }

  /**
   * Palauttaa seuraavan esteettömän välietapin kohti tavoitetta (ohittaa rakennukset ja sulaveden A*-reitityksellä).
   */
  getSteeredWaypoint(agentKey: string, from: Vec2, goal: Vec2, snowDepthCm = 0, margin = 12): Vec2 {
    const safeGoal = this.findNearestPassablePoint(goal, snowDepthCm, margin, from);
    const dist = Math.hypot(safeGoal.x - from.x, safeGoal.y - from.y);
    if (dist < 1.5) {
      this.routeCache.delete(agentKey);
      return safeGoal;
    }

    const snowFrozen = snowDepthCm >= 5;
    const goalGx = Math.max(0, Math.min(this.gridX - 1, Math.floor(safeGoal.x / this.cellSizeM)));
    const goalGy = Math.max(0, Math.min(this.gridY - 1, Math.floor(safeGoal.y / this.cellSizeM)));

    const cached = this.routeCache.get(agentKey);
    if (
      cached &&
      cached.snowFrozen === snowFrozen &&
      Math.abs(cached.goalGx - goalGx) <= 1 &&
      Math.abs(cached.goalGy - goalGy) <= 1 &&
      cached.waypoints.length > 0
    ) {
      while (
        cached.idx < cached.waypoints.length - 1 &&
        (Math.hypot(from.x - cached.waypoints[cached.idx].x, from.y - cached.waypoints[cached.idx].y) <
          this.cellSizeM * 0.7 ||
          this.hasClearPath(from, cached.waypoints[cached.idx + 1], snowDepthCm))
      ) {
        cached.idx++;
      }
      if (cached.idx >= cached.waypoints.length - 1 && this.hasClearPath(from, safeGoal, snowDepthCm, 260)) {
        this.routeCache.delete(agentKey);
        return safeGoal;
      }
      const wp = cached.waypoints[cached.idx];
      if (this.hasClearPath(from, wp, snowDepthCm)) {
        return wp;
      }
    }

    if (this.hasClearPath(from, safeGoal, snowDepthCm, 260)) {
      this.routeCache.delete(agentKey);
      return safeGoal;
    }

    const startGx = Math.max(0, Math.min(this.gridX - 1, Math.floor(from.x / this.cellSizeM)));
    const startGy = Math.max(0, Math.min(this.gridY - 1, Math.floor(from.y / this.cellSizeM)));
    if (startGx === goalGx && startGy === goalGy) {
      return safeGoal;
    }

    this.ensurePathBuffers();
    const gArr = this.astarG!;
    const parentArr = this.astarParent!;
    const stampArr = this.astarStamp!;
    const closedArr = this.astarClosed!;
    const heapIdx = this.astarHeapIdx!;
    const heapF = this.astarHeapF!;

    this.astarRunId++;
    if (this.astarRunId >= 0x7fffffff) {
      stampArr.fill(0);
      closedArr.fill(0);
      this.astarRunId = 1;
    }
    const runId = this.astarRunId;

    const octileH = (gx: number, gy: number): number => {
      const adx = Math.abs(gx - goalGx);
      const ady = Math.abs(gy - goalGy);
      const mn = adx < ady ? adx : ady;
      const mx = adx > ady ? adx : ady;
      return (mx - mn + mn * Math.SQRT2) * 1.001;
    };

    const startIdx = this.idx(startGx, startGy);
    const goalIdx = this.idx(goalGx, goalGy);

    let heapSize = 0;
    const heapPush = (nodeIdx: number, fVal: number) => {
      let i = heapSize++;
      heapIdx[i] = nodeIdx;
      heapF[i] = fVal;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        const ti = heapIdx[p];
        const tf = heapF[p];
        heapIdx[p] = heapIdx[i];
        heapF[p] = heapF[i];
        heapIdx[i] = ti;
        heapF[i] = tf;
        i = p;
      }
    };
    const heapPop = (): number => {
      const top = heapIdx[0];
      heapSize--;
      if (heapSize > 0) {
        heapIdx[0] = heapIdx[heapSize];
        heapF[0] = heapF[heapSize];
        let i = 0;
        while (true) {
          const l = i * 2 + 1;
          const r = l + 1;
          let smallest = i;
          if (l < heapSize && heapF[l] < heapF[smallest]) smallest = l;
          if (r < heapSize && heapF[r] < heapF[smallest]) smallest = r;
          if (smallest === i) break;
          const ti = heapIdx[i];
          const tf = heapF[i];
          heapIdx[i] = heapIdx[smallest];
          heapF[i] = heapF[smallest];
          heapIdx[smallest] = ti;
          heapF[smallest] = tf;
          i = smallest;
        }
      }
      return top;
    };

    stampArr[startIdx] = runId;
    gArr[startIdx] = 0;
    parentArr[startIdx] = -1;
    const startH = octileH(startGx, startGy);
    heapPush(startIdx, startH);

    let bestNode = startIdx;
    let bestH = startH;
    let reachedGoal = false;
    let expanded = 0;
    const maxExpanded = 4500;

    const dirs: Array<[number, number, number]> = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [-1, -1, Math.SQRT2],
    ];

    while (heapSize > 0 && expanded < maxExpanded) {
      const cur = heapPop();
      if (closedArr[cur] === runId) continue;
      closedArr[cur] = runId;
      expanded++;

      if (cur === goalIdx) {
        reachedGoal = true;
        bestNode = cur;
        break;
      }

      const cx = cur % this.gridX;
      const cy = Math.floor(cur / this.gridX);
      const curH = octileH(cx, cy);
      if (curH < bestH) {
        bestH = curH;
        bestNode = cur;
      }

      const curG = gArr[cur];
      for (let d = 0; d < dirs.length; d++) {
        const [ox, oy, stepCost] = dirs[d];
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= this.gridX || ny >= this.gridY) continue;
        const nIdx = this.idx(nx, ny);
        if (closedArr[nIdx] === runId) continue;
        if (this.isTerrainBlocked(this.baseCells[nIdx], snowDepthCm)) continue;

        if (ox !== 0 && oy !== 0) {
          if (
            this.isTerrainBlocked(this.baseCells[this.idx(cx + ox, cy)], snowDepthCm) ||
            this.isTerrainBlocked(this.baseCells[this.idx(cx, cy + oy)], snowDepthCm)
          ) {
            continue;
          }
        }

        const candG = curG + stepCost;
        if (stampArr[nIdx] !== runId || candG < gArr[nIdx]) {
          stampArr[nIdx] = runId;
          gArr[nIdx] = candG;
          parentArr[nIdx] = cur;
          heapPush(nIdx, candG + octileH(nx, ny));
        }
      }
    }

    if (bestNode === startIdx) {
      this.routeCache.delete(agentKey);
      return safeGoal;
    }

    const rawPts: Vec2[] = [];
    let trace = bestNode;
    while (trace !== -1 && trace !== startIdx) {
      const tx = trace % this.gridX;
      const ty = Math.floor(trace / this.gridX);
      rawPts.push(
        this.clampToWorld(
          {
            x: (tx + 0.5) * this.cellSizeM,
            y: (ty + 0.5) * this.cellSizeM,
          },
          margin
        )
      );
      trace = parentArr[trace];
    }
    rawPts.reverse();
    if (reachedGoal && rawPts.length > 0) {
      rawPts[rawPts.length - 1] = safeGoal;
    }

    // Yksinkertaista polku näkyvyysketjulla (string pulling), jotta liike on luontevaa
    const waypoints: Vec2[] = [];
    let anchor = from;
    let cursor = 0;
    while (cursor < rawPts.length) {
      let furthest = cursor;
      for (let j = rawPts.length - 1; j > cursor; j--) {
        if (this.hasClearPath(anchor, rawPts[j], snowDepthCm)) {
          furthest = j;
          break;
        }
      }
      waypoints.push(rawPts[furthest]);
      anchor = rawPts[furthest];
      cursor = furthest + 1;
    }

    if (waypoints.length === 0) {
      return safeGoal;
    }

    this.routeCache.set(agentKey, {
      goalGx,
      goalGy,
      snowFrozen,
      waypoints,
      idx: 0,
    });
    return waypoints[0];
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
