import { MapPresetId, TerrainType, Vec2 } from './types';

export type HirvijahtiRoadClass = 'TIE' | 'METSATIE' | 'PELTOTIE' | 'POLKU';

export interface HirvijahtiMapJson {
  format: 'hirvijahti-map-v1' | string;
  name: string;
  source?: string;
  attribution?: string;
  crs?: string;
  origin?: [number, number];
  bounds: [number, number, number, number];
  cellSizeM: number;
  grid: [number, number];
  rowOrder?: 'south-to-north' | 'north-to-south';
  elevationUnit?: 'decimetres' | 'metres';
  terrainLegend?: Record<string, string>;
  files?: {
    terrain: string;
    elevation: string;
  };
  vectors?: {
    roads?: Array<{
      points: [number, number][];
      roadClass: HirvijahtiRoadClass;
      name?: string;
    }>;
    railways?: Array<{
      points: [number, number][];
      name?: string;
    }>;
    waterAreas?: Array<{
      kind?: string;
      rings: [number, number][][];
    }>;
    waterLines?: Array<{
      points: [number, number][];
      kind?: string;
    }>;
    mires?: Array<{
      kind?: string;
      rings: [number, number][][];
    }>;
    fields?: Array<{
      kind?: string;
      rings: [number, number][][];
    }>;
    rock?: Array<{
      kind?: string;
      rings: [number, number][][];
    }>;
    buildings?: Array<{
      kind?: string;
      rings: [number, number][][];
    }>;
  };
  labels?: Array<{
    text: string;
    x: number;
    y: number;
    importance?: number;
    kind?: string;
  }>;
}

export interface LoadedPolyline {
  id: string;
  kind: 'TIE' | 'METSATIE' | 'PELTOTIE' | 'POLKU' | 'OJA' | 'RAUTATIE';
  nameFi?: string;
  points: Vec2[];
  widthM: number;
}

export interface LoadedPolygon {
  id: string;
  kind: 'VESI' | 'RAKENNUS' | 'KALLIO';
  rings: Vec2[][];
}

export interface LoadedLabel {
  name: string;
  kind: 'ALUE' | 'SUO' | 'KANGAS' | 'PELTO' | 'VESI';
  pos: Vec2;
  importance: number;
}

export interface LoadedHirvijahtiMap {
  folder: string;
  name: string;
  bounds: [number, number, number, number];
  cellSizeM: number;
  gridX: number;
  gridY: number;
  widthM: number;
  heightM: number;
  baseCells: TerrainType[];
  elevation: Float32Array;
  roads: LoadedPolyline[];
  paths: LoadedPolyline[];
  ditches: LoadedPolyline[];
  railways: LoadedPolyline[];
  waterPolygons: LoadedPolygon[];
  rockPolygons: LoadedPolygon[];
  buildings: LoadedPolygon[];
  places: LoadedLabel[];
}

/**
 * hirvijahti-map-v1 maastokoodit (0..13):
 * 0=VESI, 1=SUO, 2=SOISTUMA, 3=PELTO, 4=KALLIO, 5=TIE, 6=METSATIE,
 * 7=PELTOTIE, 8=POLKU, 9=KUUSIKKO, 10=MANNIKKO, 11=SEKAMETSA, 12=RAKENNUS, 13=RAUTATIE.
 */
export const HIRVIJAHTI_CODE_TO_TERRAIN: readonly TerrainType[] = [
  'VESI',
  'SUO',
  'SOISTUMA',
  'PELTO',
  'KALLIO',
  'TIE',
  'METSATIE',
  'PELTOTIE',
  'POLKU',
  'KUUSIKKO',
  'MANNIKKO',
  'SEKAMETSA',
  'RAKENNUS',
  'RAUTATIE',
];

export const MAP_PACK_FOLDERS: Partial<Record<MapPresetId, string>> = {
  riihioja: 'riihioja_5km',
};

const KNOWN_PRESET_DIMS: Partial<Record<MapPresetId, { widthM: number; heightM: number }>> = {
  riihioja: { widthM: 5010, heightM: 5010 },
};

const loadedPackCache = new Map<string, LoadedHirvijahtiMap>();
const inflightPackLoads = new Map<string, Promise<LoadedHirvijahtiMap>>();

function pointInRing(px: number, py: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x;
    const yi = ring[i].y;
    const xj = ring[j].x;
    const yj = ring[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointNearRingEdge(px: number, py: number, ring: Vec2[], maxDist: number): boolean {
  const maxD2 = maxDist * maxDist;
  for (let i = 0; i < ring.length - 1; i++) {
    const ax = ring[i].x;
    const ay = ring[i].y;
    const bx = ring[i + 1].x;
    const by = ring[i + 1].y;
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2));
    const dx = px - (ax + t * vx);
    const dy = py - (ay + t * vy);
    if (dx * dx + dy * dy <= maxD2) return true;
  }
  return false;
}

function pointInWaterPolygon(
  px: number,
  py: number,
  poly: { minX: number; maxX: number; minY: number; maxY: number; rings: Vec2[][] },
  edgeMarginM: number
): boolean {
  if (px < poly.minX - edgeMarginM || px > poly.maxX + edgeMarginM || py < poly.minY - edgeMarginM || py > poly.maxY + edgeMarginM) {
    return false;
  }
  if (poly.rings.length === 0 || poly.rings[0].length < 3) return false;
  const inOuter = pointInRing(px, py, poly.rings[0]) || pointNearRingEdge(px, py, poly.rings[0], edgeMarginM);
  if (!inOuter) return false;
  for (let h = 1; h < poly.rings.length; h++) {
    if (pointInRing(px, py, poly.rings[h])) return false;
  }
  return true;
}

/**
 * Leikkaa viivaketjun suorakulmioon [minX, maxX] x [minY, maxY] Liang-Barsky-algoritmilla
 * niin, että ruudun ulkopuoliset osat eivät tuota vääriä reittipisteitä kartan ulkopuolelle.
 */
function clipPolylineToBounds(points: Vec2[], minX: number, minY: number, maxX: number, maxY: number): Vec2[][] {
  if (points.length < 2) return [];
  const chains: Vec2[][] = [];
  let current: Vec2[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    let t0 = 0;
    let t1 = 1;

    const checks: [number, number][] = [
      [-dx, p0.x - minX],
      [dx, maxX - p0.x],
      [-dy, p0.y - minY],
      [dy, maxY - p0.y],
    ];

    let visible = true;
    for (const [p, q] of checks) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) {
          visible = false;
          break;
        }
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) {
            visible = false;
            break;
          }
          if (r > t0) t0 = r;
        } else {
          if (r < t0) {
            visible = false;
            break;
          }
          if (r < t1) t1 = r;
        }
      }
    }

    if (!visible) {
      if (current.length >= 2) chains.push(current);
      current = [];
      continue;
    }

    const a: Vec2 = { x: p0.x + t0 * dx, y: p0.y + t0 * dy };
    const b: Vec2 = { x: p0.x + t1 * dx, y: p0.y + t1 * dy };
    if (current.length === 0) {
      current.push(a, b);
    } else {
      const last = current[current.length - 1];
      if (Math.hypot(last.x - a.x, last.y - a.y) > 0.5) {
        if (current.length >= 2) chains.push(current);
        current = [a, b];
      } else {
        current.push(b);
      }
    }
  }

  if (current.length >= 2) chains.push(current);
  return chains;
}

function inferLabelKind(text: string, rawKind?: string): LoadedLabel['kind'] {
  if (rawKind) {
    const k = rawKind.toLowerCase();
    if (k.includes('water') || k.includes('lake') || k.includes('vesi')) return 'VESI';
    if (k.includes('bog') || k.includes('mire') || k.includes('suo')) return 'SUO';
    if (k.includes('field') || k.includes('farm') || k.includes('pelto')) return 'PELTO';
    if (k.includes('hill') || k.includes('ridge') || k.includes('rock') || k.includes('forest')) return 'KANGAS';
  }
  const lower = text.toLowerCase();
  if (/(järvi|lampi|lahti|oja|puro)$/.test(lower) && !lower.includes('riihioja')) return 'VESI';
  if (/(suo|räme|neva|korpi)$/.test(lower)) return 'SUO';
  if (/(mäki|kallio|kangas|harju|vuori|kumpu|saari)$/.test(lower)) return 'KANGAS';
  if (/(pelto|niitty|aho)$/.test(lower)) return 'PELTO';
  return 'ALUE';
}

function flipRingList(rings: [number, number][][], heightM: number): Vec2[][] {
  return rings.map((ring) =>
    ring.map(([x, y]) => ({
      x,
      y: heightM - y,
    }))
  );
}

/**
 * Jäsentää hirvijahti-map-v1-paketin raakasisällöstä täysimittaiseksi Ajossa2-kartaksi.
 * Kääntää sekä rasteririvit että vektorit/nimistön lounaan origosta (y ylös)
 * Ajossa2:n vasemman yläkulman origoon (y alas) säilyttäen 1:1-mittasuhteet.
 */
export function parseHirvijahtiMapPack(
  folder: string,
  meta: HirvijahtiMapJson,
  terrainBuf: ArrayBuffer,
  elevationBuf: ArrayBuffer
): LoadedHirvijahtiMap {
  if (!Array.isArray(meta.grid) || meta.grid.length !== 2) {
    throw new Error(`Virheellinen karttapaketin ruudukko (${folder})`);
  }
  const [gridX, gridY] = meta.grid;
  const cellSizeM = Number(meta.cellSizeM) || 15;
  const widthM = gridX * cellSizeM;
  const heightM = gridY * cellSizeM;
  const totalCells = gridX * gridY;

  const terrainBytes = new Uint8Array(terrainBuf);
  if (terrainBytes.length < totalCells) {
    throw new Error(`terrain.bin koko liian pieni (${terrainBytes.length} < ${totalCells})`);
  }
  if (elevationBuf.byteLength < totalCells * 2) {
    throw new Error(`elevation.bin koko liian pieni (${elevationBuf.byteLength} < ${totalCells * 2})`);
  }

  const elevView = new DataView(elevationBuf);
  const elevDivisor = meta.elevationUnit === 'metres' ? 1 : 10;
  const southToNorth = meta.rowOrder !== 'north-to-south';

  // Käännetään ensin vesipolygonit, jotta koodi 0 (VESI) voidaan erottaa avovedeksi vs. uomaksi/ojaksi
  const waterPolygons: LoadedPolygon[] = [];
  const waterAreaBboxes: Array<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    rings: Vec2[][];
  }> = [];

  for (let i = 0; i < (meta.vectors?.waterAreas?.length ?? 0); i++) {
    const wa = meta.vectors!.waterAreas![i];
    if (!wa.rings?.length) continue;
    const rings = flipRingList(wa.rings, heightM);
    waterPolygons.push({ id: `vesi-${i}`, kind: 'VESI', rings });

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of rings[0]) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    waterAreaBboxes.push({ minX, maxX, minY, maxY, rings });
  }

  const baseCells = new Array<TerrainType>(totalCells);
  const elevation = new Float32Array(totalCells);

  for (let gyHirvi = 0; gyHirvi < gridY; gyHirvi++) {
    const gyAjossa = southToNorth ? gridY - 1 - gyHirvi : gyHirvi;
    for (let gx = 0; gx < gridX; gx++) {
      const srcIdx = gyHirvi * gridX + gx;
      const dstIdx = gyAjossa * gridX + gx;

      elevation[dstIdx] = elevView.getUint16(srcIdx * 2, true) / elevDivisor;

      const code = terrainBytes[srcIdx];
      let terrain: TerrainType = HIRVIJAHTI_CODE_TO_TERRAIN[code] ?? 'SEKAMETSA';

      if (code === 0) {
        if (waterAreaBboxes.length > 0) {
          const wx = (gx + 0.5) * cellSizeM;
          const wy = (gyAjossa + 0.5) * cellSizeM;
          const insideLake = waterAreaBboxes.some((poly) => pointInWaterPolygon(wx, wy, poly, cellSizeM * 0.45));
          terrain = insideLake ? 'VESI' : 'OJA';
        } else {
          terrain = 'VESI';
        }
      }

      baseCells[dstIdx] = terrain;
    }
  }

  // Vektoritiet & polut
  const roads: LoadedPolyline[] = [];
  const paths: LoadedPolyline[] = [];
  const rawRoads = meta.vectors?.roads ?? [];
  for (let i = 0; i < rawRoads.length; i++) {
    const r = rawRoads[i];
    if (!r.points || r.points.length < 2) continue;
    const flipped = r.points.map(([x, y]) => ({ x, y: heightM - y }));
    const clippedChains = clipPolylineToBounds(flipped, 0, 0, widthM, heightM);
    for (let c = 0; c < clippedChains.length; c++) {
      const pts = clippedChains[c];
      const nameFi = r.name?.trim() ? r.name.trim() : undefined;
      if (r.roadClass === 'POLKU') {
        paths.push({
          id: `polku-${i}-${c}`,
          kind: 'POLKU',
          nameFi,
          points: pts,
          widthM: 5,
        });
      } else {
        const kind = r.roadClass === 'TIE' ? 'TIE' : r.roadClass === 'METSATIE' ? 'METSATIE' : 'PELTOTIE';
        const widthMVal = kind === 'TIE' ? 10 : kind === 'METSATIE' ? 8.5 : 6.5;
        roads.push({
          id: `tie-${i}-${c}`,
          kind,
          nameFi,
          points: pts,
          widthM: widthMVal,
        });
      }
    }
  }

  // Ojat ja purot
  const ditches: LoadedPolyline[] = [];
  const rawWaterLines = meta.vectors?.waterLines ?? [];
  for (let i = 0; i < rawWaterLines.length; i++) {
    const wl = rawWaterLines[i];
    if (!wl.points || wl.points.length < 2) continue;
    const flipped = wl.points.map(([x, y]) => ({ x, y: heightM - y }));
    const clippedChains = clipPolylineToBounds(flipped, 0, 0, widthM, heightM);
    for (let c = 0; c < clippedChains.length; c++) {
      ditches.push({
        id: `oja-${i}-${c}`,
        kind: 'OJA',
        points: clippedChains[c],
        widthM: wl.kind === 'river' || wl.kind === 'stream' ? 6 : 4.5,
      });
    }
  }

  // Rautatiet
  const railways: LoadedPolyline[] = [];
  const rawRailways = meta.vectors?.railways ?? [];
  for (let i = 0; i < rawRailways.length; i++) {
    const rw = rawRailways[i];
    if (!rw.points || rw.points.length < 2) continue;
    const flipped = rw.points.map(([x, y]) => ({ x, y: heightM - y }));
    const clippedChains = clipPolylineToBounds(flipped, -20, -20, widthM + 20, heightM + 20);
    for (let c = 0; c < clippedChains.length; c++) {
      railways.push({
        id: `rata-${i}-${c}`,
        kind: 'RAUTATIE',
        nameFi: rw.name?.trim() || undefined,
        points: clippedChains[c],
        widthM: 8,
      });
    }
  }

  // Kalliot & rakennukset vektorimuodossa tarkkaa piirtoa varten
  const rockPolygons: LoadedPolygon[] = (meta.vectors?.rock ?? [])
    .filter((r) => r.rings?.length)
    .map((r, i) => ({
      id: `kallio-${i}`,
      kind: 'KALLIO',
      rings: flipRingList(r.rings, heightM),
    }));

  const buildings: LoadedPolygon[] = (meta.vectors?.buildings ?? [])
    .filter((b) => b.rings?.length)
    .map((b, i) => ({
      id: `rakennus-${i}`,
      kind: 'RAKENNUS',
      rings: flipRingList(b.rings, heightM),
    }));

  // Paikannimet
  const places: LoadedLabel[] = [];
  for (const lbl of meta.labels ?? []) {
    if (!lbl.text) continue;
    const x = lbl.x;
    const y = heightM - lbl.y;
    if (x < 25 || x > widthM - 25 || y < 25 || y > heightM - 25) continue;
    places.push({
      name: lbl.text,
      kind: inferLabelKind(lbl.text, lbl.kind),
      pos: { x, y },
      importance: typeof lbl.importance === 'number' ? lbl.importance : 160,
    });
  }
  places.sort((a, b) => b.importance - a.importance);

  return {
    folder,
    name: meta.name || folder,
    bounds: meta.bounds,
    cellSizeM,
    gridX,
    gridY,
    widthM,
    heightM,
    baseCells,
    elevation,
    roads,
    paths,
    ditches,
    railways,
    waterPolygons,
    rockPolygons,
    buildings,
    places,
  };
}

function getBaseMapsUrl(): string {
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';
  return base.endsWith('/') ? `${base}maps` : `${base}/maps`;
}

export function getCachedHirvijahtiMap(folder: string): LoadedHirvijahtiMap | null {
  return loadedPackCache.get(folder) ?? null;
}

export function getCachedMapForPreset(presetId: MapPresetId): LoadedHirvijahtiMap | null {
  const folder = MAP_PACK_FOLDERS[presetId];
  if (!folder) return null;
  return getCachedHirvijahtiMap(folder);
}

export function getKnownMapDimensions(presetId: MapPresetId): { widthM: number; heightM: number } {
  const cached = getCachedMapForPreset(presetId);
  if (cached) return { widthM: cached.widthM, heightM: cached.heightM };
  return KNOWN_PRESET_DIMS[presetId] ?? { widthM: 3000, heightM: 3000 };
}

export async function loadHirvijahtiMap(folder: string): Promise<LoadedHirvijahtiMap> {
  const cached = loadedPackCache.get(folder);
  if (cached) return cached;

  const inflight = inflightPackLoads.get(folder);
  if (inflight) return inflight;

  const promise = (async () => {
    const baseUrl = `${getBaseMapsUrl()}/${encodeURIComponent(folder)}`;
    const metaResp = await fetch(`${baseUrl}/map.json`);
    if (!metaResp.ok) {
      throw new Error(`Karttapaketin ${folder}/map.json lataus epäonnistui (${metaResp.status})`);
    }
    const meta = (await metaResp.json()) as HirvijahtiMapJson;

    const terrainFile = meta.files?.terrain || 'terrain.bin';
    const elevationFile = meta.files?.elevation || 'elevation.bin';

    const [terrainResp, elevResp] = await Promise.all([
      fetch(`${baseUrl}/${terrainFile}`),
      fetch(`${baseUrl}/${elevationFile}`),
    ]);
    if (!terrainResp.ok || !elevResp.ok) {
      throw new Error(`Karttapaketin ${folder} binääritiedostojen lataus epäonnistui`);
    }

    const [terrainBuf, elevBuf] = await Promise.all([terrainResp.arrayBuffer(), elevResp.arrayBuffer()]);
    const parsed = parseHirvijahtiMapPack(folder, meta, terrainBuf, elevBuf);
    loadedPackCache.set(folder, parsed);
    return parsed;
  })();

  inflightPackLoads.set(folder, promise);
  try {
    return await promise;
  } finally {
    inflightPackLoads.delete(folder);
  }
}

export async function preloadMapPreset(presetId: MapPresetId): Promise<LoadedHirvijahtiMap | null> {
  const folder = MAP_PACK_FOLDERS[presetId];
  if (!folder) return null;
  return loadHirvijahtiMap(folder);
}
