import {
  getHareBehaviorLoc,
  getMarkerLabelLoc,
  getPassNameLoc,
  Language,
} from '../i18n/simTranslator';
import { SimulationEngine } from '../sim/engine';
import { SeededRandom, ValueNoise2D } from '../sim/prng';
import { CELL_SIZE_M, GRID_DIM, WORLD_SIZE_M } from '../sim/terrain';
import { MapPresetId, TerrainType, Vec2 } from '../sim/types';

export interface CameraState {
  centerX: number; // maailmankoordinaatti m
  centerY: number;
  pxPerMeter: number;
}

export interface RenderOptions {
  devMode: boolean;
  replayMode: boolean;
  showScentOverlay: boolean;
  showHareRanges: boolean;
  passPreview?: { pos: Vec2; visibilityRangeM: number } | null;
  activeEncounterHareId?: string | null;
  lang?: Language;
}

type Rgb = readonly [number, number, number];
type NaturalTerrain = 'KUUSIKKO' | 'MANNIKKO' | 'SEKAMETSA' | 'TAIMIKKO' | 'HAKKUU' | 'PELTO' | 'SUO' | 'VESI';

const NATURAL_TYPES: readonly NaturalTerrain[] = [
  'MANNIKKO',
  'SEKAMETSA',
  'KUUSIKKO',
  'TAIMIKKO',
  'HAKKUU',
  'PELTO',
  'SUO',
  'VESI',
];

/**
 * Maanmittauslaitoksen (MML) Maastokarttaa mukaileva väripaletti (sulan maan aika).
 */
const MML_RGB: Record<NaturalTerrain, Rgb> = {
  MANNIKKO: [250, 251, 246],  // Klassinen MML-vaalea kangasmetsä
  SEKAMETSA: [238, 244, 232], // Vaalea sekametsäkangas
  KUUSIKKO: [222, 235, 217],  // Hieman syvempi varjoisa kuusikko
  TAIMIKKO: [196, 222, 185],  // MML-tiheikkö / taimikkovihreä
  HAKKUU: [250, 241, 200],    // MML-aukko / niitty / hakkuu
  PELTO: [242, 207, 102],     // MML-keltainen viljelyspelto
  SUO: [233, 243, 246],       // MML-suopohja sinisellä vaakaviivoituksella
  VESI: [134, 222, 255],      // MML-vesistönsininen
};

/**
 * Talviajan MML-karttasävy (hanki maassa >= 2 cm).
 */
const MML_SNOW_RGB: Record<NaturalTerrain, Rgb> = {
  MANNIKKO: [248, 250, 248],
  SEKAMETSA: [240, 245, 241],
  KUUSIKKO: [227, 237, 231],
  TAIMIKKO: [208, 226, 212],
  HAKKUU: [250, 247, 232],
  PELTO: [245, 233, 186],
  SUO: [230, 241, 245],
  VESI: [176, 224, 246],
};

const BASE_CANVAS_PX = 2400; // 0.8 px/m – terävä myös lähelle zoomatessa
const TEX_DIM = 900;         // 3.33 m/px orgaanisen maastopohjan rasterointi
const ELEV_UP_DIM = 400;     // 7.5 m väli tasaisille marching squares -korkeuskäyrille

interface ContourLabel {
  wx: number;
  wy: number;
  angle: number;
  level: number;
}

/**
 * Suomalaisen MML Maastokartan ja koiratutkan Canvas-piirtäjä.
 * Esirenderöi 3 × 3 km maastopohjan (korkeuskäyrät, rinnevarjostus, suo-viivoitus,
 * peltojen reunaviivat, tiet ja nimistöt) välimuistiin nopeaa zoomausta ja panorointia varten.
 */
export class MapRenderer {
  private baseCanvas: HTMLCanvasElement;
  private texCanvas: HTMLCanvasElement;
  private cachedSeed: number | null = null;
  private cachedMapId: MapPresetId | null = null;
  private cachedSnow: boolean | null = null;

  constructor() {
    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = BASE_CANVAS_PX;
    this.baseCanvas.height = BASE_CANVAS_PX;

    this.texCanvas = document.createElement('canvas');
    this.texCanvas.width = TEX_DIM;
    this.texCanvas.height = TEX_DIM;
  }

  private ensureBaseMap(engine: SimulationEngine): void {
    const isSnow = engine.weather.snowDepthCm >= 2;
    if (
      this.cachedSeed === engine.map.seed &&
      this.cachedMapId === engine.map.presetId &&
      this.cachedSnow === isSnow
    ) {
      return;
    }

    this.cachedSeed = engine.map.seed;
    this.cachedMapId = engine.map.presetId;
    this.cachedSnow = isSnow;

    const ctx = this.baseCanvas.getContext('2d');
    if (!ctx) return;

    const scale = BASE_CANVAS_PX / WORLD_SIZE_M;
    const palette = isSnow ? MML_SNOW_RGB : MML_RGB;

    // 1. Puhdista teiden/ojien alle jääneet solut lähimpään luonnolliseen biotooppiin,
    // jotta teiden alle ei jää kulmikkaita 15 m pikselireunuksia.
    const naturalCells = this.buildNaturalTerrainGrid(engine.map.baseCells);

    // 2. Tasainen bilineaarinen korkeusmalli (400 × 400) käyriä ja rinnevarjostusta varten
    const elevUp = this.buildUpsampledElevation(engine.map.elevation);

    // 3. Orgaaninen MML-maastopohja + kevyt luode-rinnevarjostus (900 × 900 -> 2400 × 2400)
    this.renderTerrainTexture(engine.map.seed, naturalCells, engine.map.elevation, palette);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.texCanvas, 0, 0, BASE_CANVAS_PX, BASE_CANVAS_PX);
    ctx.restore();

    // 4. Peltojen, hakkuiden ja soiden siistit MML-kuviorajaukset (Marching Squares)
    this.renderBiomeBoundaries(ctx, naturalCells, scale, isSnow);

    // 5. MML-suoviivoitus (siniset vaakakatkoviivat suoalueilla)
    this.renderSwampHatching(ctx, naturalCells, scale, isSnow);

    // 6. Taimikko-, kuusikko-, hakkuu- ja kalliorinne-mikrosymbolit
    this.renderMicroSymbols(ctx, engine.map.seed, naturalCells, engine.map.elevation, scale, isSnow);

    // 7. Jatkuvat MML-korkeuskäyrät (5 m peruskäyrät + 20 m pääkäyrät + korkeusluvut)
    this.renderMmlContours(ctx, elevUp, naturalCells, scale, isSnow, palette);

    // 8. Ojat ja valtaojat (MML-vesistösininen, pehmeät mutkat)
    for (const d of engine.map.ditches) {
      const isMainDitch = d.widthM >= 5.3;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = isSnow ? '#3A89C4' : '#1872B8';
      ctx.lineWidth = isMainDitch ? 2.7 : 1.9;
      this.traceSmoothPolyline(ctx, d.points, scale);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Polut (tummanruskea katkoviiva)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#3B2D22';
    ctx.lineWidth = 1.75;
    ctx.setLineDash([8, 6]);
    for (const path of engine.map.paths) {
      this.traceSmoothPolyline(ctx, path.points, scale);
      ctx.stroke();
    }
    ctx.restore();

    // 10. MML-tieluokat: peltotiet (ajotie) ja metsätiet / kylätiet (reunaviiva + oranssi/punainen/okra ydin)
    for (const road of engine.map.roads) {
      const isFarmRoad = road.kind === 'PELTOTIE';
      const isRedHighway =
        !isFarmRoad &&
        (engine.map.presetId === 'poyrysjarvi' ||
          engine.map.presetId === 'riihioja' ||
          engine.map.presetId === 'kangasmaki');
      const isVillageRoad = !isFarmRoad && engine.map.presetId === 'peltokyla';
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.traceSmoothPolyline(ctx, road.points, scale);

      if (isFarmRoad) {
        ctx.strokeStyle = '#3A2D21';
        ctx.lineWidth = 4.6;
        ctx.stroke();
        ctx.strokeStyle = isSnow ? '#F3EAD4' : '#F2E3BE';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (isRedHighway) {
        ctx.strokeStyle = '#1D1614';
        ctx.lineWidth = 7.6;
        ctx.stroke();
        ctx.strokeStyle = isSnow ? '#E36B58' : '#D63826';
        ctx.lineWidth = 4.8;
        ctx.stroke();
      } else if (isVillageRoad) {
        ctx.strokeStyle = '#1D1814';
        ctx.lineWidth = 7.6;
        ctx.stroke();
        ctx.strokeStyle = isSnow ? '#F09751' : '#ED7D2B';
        ctx.lineWidth = 4.8;
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#241D17';
        ctx.lineWidth = 6.2;
        ctx.stroke();
        ctx.strokeStyle = isSnow ? '#E6B770' : '#E5A346';
        ctx.lineWidth = 3.8;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 11. MML-koordinaattiruudukko (500 m ohut + 1000 m selkeä siniharmaa)
    ctx.save();
    for (let m = 500; m < WORLD_SIZE_M; m += 500) {
      const px = m * scale;
      const isKm = m % 1000 === 0;
      ctx.strokeStyle = isKm ? 'rgba(22, 82, 124, 0.28)' : 'rgba(28, 88, 130, 0.12)';
      ctx.lineWidth = isKm ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, BASE_CANVAS_PX);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, px);
      ctx.lineTo(BASE_CANVAS_PX, px);
      ctx.stroke();

      if (isKm) {
        const kmLabel = `${m / 1000} km`;
        ctx.font = '600 13px "IBM Plex Mono", monospace';
        ctx.fillStyle = 'rgba(22, 82, 124, 0.62)';
        ctx.textAlign = 'left';
        ctx.fillText(kmLabel, px + 6, 18);
        ctx.fillText(kmLabel, 6, px - 6);
      }
    }
    ctx.restore();

    // Karttalehden ohut tumma reunaviiva
    ctx.strokeStyle = 'rgba(38, 52, 44, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, BASE_CANVAS_PX - 2, BASE_CANVAS_PX - 2);
  }

  private isNaturalTerrain(t: TerrainType): t is NaturalTerrain {
    return (
      t === 'MANNIKKO' ||
      t === 'SEKAMETSA' ||
      t === 'KUUSIKKO' ||
      t === 'TAIMIKKO' ||
      t === 'HAKKUU' ||
      t === 'PELTO' ||
      t === 'SUO' ||
      t === 'VESI'
    );
  }

  private buildNaturalTerrainGrid(baseCells: TerrainType[]): NaturalTerrain[] {
    const out = new Array<NaturalTerrain>(GRID_DIM * GRID_DIM);
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const t = baseCells[gy * GRID_DIM + gx];
        if (this.isNaturalTerrain(t)) {
          out[gy * GRID_DIM + gx] = t;
          continue;
        }
        // Etsi yleisin ympäröivä luonnollinen maasto 1..3 solun säteeltä
        const counts = new Int32Array(NATURAL_TYPES.length);
        let found = false;
        for (let r = 1; r <= 3 && !found; r++) {
          for (let dy = -r; dy <= r; dy++) {
            const ny = gy + dy;
            if (ny < 0 || ny >= GRID_DIM) continue;
            for (let dx = -r; dx <= r; dx++) {
              const nx = gx + dx;
              if (nx < 0 || nx >= GRID_DIM) continue;
              const nt = baseCells[ny * GRID_DIM + nx];
              if (this.isNaturalTerrain(nt)) {
                const idx = NATURAL_TYPES.indexOf(nt);
                counts[idx]++;
                found = true;
              }
            }
          }
        }
        let bestIdx = 1; // SEKAMETSA fallback
        let bestCount = -1;
        for (let i = 0; i < counts.length; i++) {
          if (counts[i] > bestCount) {
            bestCount = counts[i];
            bestIdx = i;
          }
        }
        out[gy * GRID_DIM + gx] = bestCount > 0 ? NATURAL_TYPES[bestIdx] : 'SEKAMETSA';
      }
    }
    return out;
  }

  private sampleElevationGrid(elevation: Float32Array, gxF: number, gyF: number): number {
    const cx = Math.max(0, Math.min(GRID_DIM - 1.0001, gxF));
    const cy = Math.max(0, Math.min(GRID_DIM - 1.0001, gyF));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const x1 = Math.min(GRID_DIM - 1, x0 + 1);
    const y1 = Math.min(GRID_DIM - 1, y0 + 1);
    const tx = cx - x0;
    const ty = cy - y0;

    const e00 = elevation[y0 * GRID_DIM + x0];
    const e10 = elevation[y0 * GRID_DIM + x1];
    const e01 = elevation[y1 * GRID_DIM + x0];
    const e11 = elevation[y1 * GRID_DIM + x1];

    const top = e00 + (e10 - e00) * tx;
    const bot = e01 + (e11 - e01) * tx;
    return top + (bot - top) * ty;
  }

  private buildUpsampledElevation(elevation: Float32Array): Float32Array {
    const out = new Float32Array(ELEV_UP_DIM * ELEV_UP_DIM);
    for (let uy = 0; uy < ELEV_UP_DIM; uy++) {
      const gyF = ((uy + 0.5) / ELEV_UP_DIM) * GRID_DIM - 0.5;
      for (let ux = 0; ux < ELEV_UP_DIM; ux++) {
        const gxF = ((ux + 0.5) / ELEV_UP_DIM) * GRID_DIM - 0.5;
        out[uy * ELEV_UP_DIM + ux] = this.sampleElevationGrid(elevation, gxF, gyF);
      }
    }
    return out;
  }

  private renderTerrainTexture(
    seed: number,
    naturalCells: NaturalTerrain[],
    elevation: Float32Array,
    palette: Record<NaturalTerrain, Rgb>
  ): void {
    const tCtx = this.texCanvas.getContext('2d');
    if (!tCtx) return;

    const img = tCtx.createImageData(TEX_DIM, TEX_DIM);
    const data = img.data;
    const wobbleNoiseX = new ValueNoise2D(seed ^ 0x4b1d2f91);
    const wobbleNoiseY = new ValueNoise2D(seed ^ 0x91e3a715);

    const cellIdxMap = new Uint8Array(GRID_DIM * GRID_DIM);
    for (let i = 0; i < naturalCells.length; i++) {
      cellIdxMap[i] = NATURAL_TYPES.indexOf(naturalCells[i]);
    }
    const peltoIdx = NATURAL_TYPES.indexOf('PELTO');
    const paletteArr = NATURAL_TYPES.map((t) => palette[t]);
    const weights = new Float32Array(NATURAL_TYPES.length);

    for (let py = 0; py < TEX_DIM; py++) {
      const baseGy = ((py + 0.5) / TEX_DIM) * GRID_DIM - 0.5;
      const wy = ((py + 0.5) / TEX_DIM) * WORLD_SIZE_M;

      for (let px = 0; px < TEX_DIM; px++) {
        const baseGx = ((px + 0.5) / TEX_DIM) * GRID_DIM - 0.5;
        const wx = ((px + 0.5) / TEX_DIM) * WORLD_SIZE_M;

        // Tarkista onko lähellä peltoa -> pidä pellon reuna suoraviivaisempana
        const cx0 = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(baseGx)));
        const cy0 = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(baseGy)));
        const cx1 = Math.min(GRID_DIM - 1, cx0 + 1);
        const cy1 = Math.min(GRID_DIM - 1, cy0 + 1);
        const nearField =
          cellIdxMap[cy0 * GRID_DIM + cx0] === peltoIdx ||
          cellIdxMap[cy0 * GRID_DIM + cx1] === peltoIdx ||
          cellIdxMap[cy1 * GRID_DIM + cx0] === peltoIdx ||
          cellIdxMap[cy1 * GRID_DIM + cx1] === peltoIdx;

        const wobbleAmp = nearField ? 0.14 : 0.62;
        const nX = (wobbleNoiseX.sample(wx / 42, wy / 42) - 0.5) * wobbleAmp;
        const nY = (wobbleNoiseY.sample(wx / 42 + 17.3, wy / 42 + 9.1) - 0.5) * wobbleAmp;

        const fx = Math.max(0, Math.min(GRID_DIM - 1.0001, baseGx + nX));
        const fy = Math.max(0, Math.min(GRID_DIM - 1.0001, baseGy + nY));

        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = Math.min(GRID_DIM - 1, x0 + 1);
        const y1 = Math.min(GRID_DIM - 1, y0 + 1);
        const tx = fx - x0;
        const ty = fy - y0;

        weights.fill(0);
        weights[cellIdxMap[y0 * GRID_DIM + x0]] += (1 - tx) * (1 - ty);
        weights[cellIdxMap[y0 * GRID_DIM + x1]] += tx * (1 - ty);
        weights[cellIdxMap[y1 * GRID_DIM + x0]] += (1 - tx) * ty;
        weights[cellIdxMap[y1 * GRID_DIM + x1]] += tx * ty;

        let bestIdx = 0;
        let bestW = -1;
        for (let k = 0; k < weights.length; k++) {
          if (weights[k] > bestW) {
            bestW = weights[k];
            bestIdx = k;
          }
        }

        const rgb = paletteArr[bestIdx];
        const vesiIdx = NATURAL_TYPES.indexOf('VESI');

        // Hienovarainen luode-kaakko -rinnevarjostus (MML rinnevarjostus; vesi täysin tasaisena)
        let hillDelta = 0;
        if (bestIdx !== vesiIdx) {
          const eL = this.sampleElevationGrid(elevation, baseGx - 0.5, baseGy);
          const eR = this.sampleElevationGrid(elevation, baseGx + 0.5, baseGy);
          const eU = this.sampleElevationGrid(elevation, baseGx, baseGy - 0.5);
          const eD = this.sampleElevationGrid(elevation, baseGx, baseGy + 0.5);
          const dzdx = (eR - eL) / CELL_SIZE_M;
          const dzdy = (eD - eU) / CELL_SIZE_M;
          hillDelta = Math.max(-13, Math.min(9, (-dzdx - dzdy) * 145));
        }

        const off = (py * TEX_DIM + px) * 4;
        data[off] = Math.max(0, Math.min(255, Math.round(rgb[0] + hillDelta)));
        data[off + 1] = Math.max(0, Math.min(255, Math.round(rgb[1] + hillDelta)));
        data[off + 2] = Math.max(0, Math.min(255, Math.round(rgb[2] + hillDelta)));
        data[off + 3] = 255;
      }
    }

    tCtx.putImageData(img, 0, 0);
  }

  private renderBiomeBoundaries(
    ctx: CanvasRenderingContext2D,
    naturalCells: NaturalTerrain[],
    scale: number,
    isSnow: boolean
  ): void {
    const drawMaskContour = (
      target: NaturalTerrain,
      strokeStyle: string,
      lineWidth: number,
      dash: number[] | null
    ) => {
      const mask = new Float32Array(GRID_DIM * GRID_DIM);
      for (let gy = 0; gy < GRID_DIM; gy++) {
        for (let gx = 0; gx < GRID_DIM; gx++) {
          let sum = 0;
          let count = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = gy + dy;
            if (ny < 0 || ny >= GRID_DIM) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = gx + dx;
              if (nx < 0 || nx >= GRID_DIM) continue;
              const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
              if (naturalCells[ny * GRID_DIM + nx] === target) sum += w;
              count += w;
            }
          }
          mask[gy * GRID_DIM + gx] = sum / count;
        }
      }

      ctx.save();
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      this.appendMarchingSquares(ctx, mask, GRID_DIM, CELL_SIZE_M * scale, 0.5 * CELL_SIZE_M * scale, 0.48);
      ctx.stroke();
      ctx.restore();
    };

    // Pellon selkeä MML-reunaviiva (tummanruskea/oliivi)
    drawMaskContour('PELTO', isSnow ? '#8A7B56' : '#6A562C', 1.45, null);
    // Hakkuuaukean hienovarainen katkoreuna
    drawMaskContour('HAKKUU', isSnow ? 'rgba(130,122,90,0.45)' : 'rgba(135,118,68,0.58)', 1.0, [6, 5]);
    // Suon hienovarainen reunaraja
    drawMaskContour('SUO', isSnow ? 'rgba(72,135,168,0.42)' : 'rgba(54,122,158,0.48)', 0.9, [4, 4]);
    // Järven / lammen terävä MML-rantaviiva
    drawMaskContour('VESI', isSnow ? '#2D88C8' : '#0B74C4', 1.75, null);
  }

  private renderSwampHatching(
    ctx: CanvasRenderingContext2D,
    naturalCells: NaturalTerrain[],
    scale: number,
    isSnow: boolean
  ): void {
    ctx.save();
    ctx.strokeStyle = isSnow ? 'rgba(54, 130, 168, 0.56)' : 'rgba(34, 118, 166, 0.68)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();

    const rowStepPx = 8;
    const sampleStepPx = 6;

    for (let y = 4; y < BASE_CANVAS_PX; y += rowStepPx) {
      const wy = y / scale;
      const gy = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(wy / CELL_SIZE_M)));
      const rowPhase = ((Math.floor(y / rowStepPx) % 2) * 10);

      let inRun = false;
      let runStart = 0;

      for (let x = 0; x <= BASE_CANVAS_PX; x += sampleStepPx) {
        const wx = x / scale;
        const gx = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(wx / CELL_SIZE_M)));
        const isSuo = x < BASE_CANVAS_PX && naturalCells[gy * GRID_DIM + gx] === 'SUO';

        if (isSuo && !inRun) {
          inRun = true;
          runStart = x;
        } else if (!isSuo && inRun) {
          inRun = false;
          this.appendDashedHorizSegment(ctx, runStart + 2, x - 2, y, rowPhase);
        }
      }
    }

    ctx.stroke();
    ctx.restore();
  }

  private appendDashedHorizSegment(
    ctx: CanvasRenderingContext2D,
    x0: number,
    x1: number,
    y: number,
    phase: number
  ): void {
    const period = 24;
    const dashLen = 15;
    let cur = x0;
    while (cur < x1 - 4) {
      const mod = (cur + phase) % period;
      if (mod < dashLen) {
        const segEnd = Math.min(x1, cur + (dashLen - mod));
        if (segEnd - cur >= 4) {
          ctx.moveTo(cur, y);
          ctx.lineTo(segEnd, y);
        }
        cur = segEnd + (period - dashLen);
      } else {
        cur += period - mod;
      }
    }
  }

  private renderMicroSymbols(
    ctx: CanvasRenderingContext2D,
    seed: number,
    naturalCells: NaturalTerrain[],
    elevation: Float32Array,
    scale: number,
    isSnow: boolean
  ): void {
    const rng = new SeededRandom(seed ^ 0x77119933);

    const taimikkoPath = new Path2D();
    const kuusikkoPath = new Path2D();
    const hakkuuPath = new Path2D();
    const rockPath = new Path2D();

    const spacingM = 36;
    for (let wyBase = 18; wyBase < WORLD_SIZE_M - 18; wyBase += spacingM) {
      for (let wxBase = 18; wxBase < WORLD_SIZE_M - 18; wxBase += spacingM) {
        const wx = wxBase + rng.range(-13, 13);
        const wy = wyBase + rng.range(-13, 13);
        const gx = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(wx / CELL_SIZE_M)));
        const gy = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(wy / CELL_SIZE_M)));
        const t = naturalCells[gy * GRID_DIM + gx];
        const px = wx * scale;
        const py = wy * scale;

        if (t === 'TAIMIKKO' && rng.next() < 0.72) {
          // MML-taimikko / tiheikkö: pieni vihreä pystyverso/haarukka
          taimikkoPath.moveTo(px, py + 2.6);
          taimikkoPath.lineTo(px, py - 2.6);
          taimikkoPath.moveTo(px - 2.0, py - 0.6);
          taimikkoPath.lineTo(px, py + 1.1);
          taimikkoPath.lineTo(px + 2.0, py - 0.6);
        } else if (t === 'KUUSIKKO' && rng.next() < 0.34) {
          // Hienovarainen havupuupiste
          kuusikkoPath.moveTo(px, py - 2.2);
          kuusikkoPath.lineTo(px - 1.8, py + 1.8);
          kuusikkoPath.lineTo(px + 1.8, py + 1.8);
          kuusikkoPath.closePath();
        } else if (t === 'HAKKUU' && rng.next() < 0.45) {
          // Hakkuuaukean pieni kanto-/risumerkki
          hakkuuPath.moveTo(px - 2.2, py + 1.2);
          hakkuuPath.lineTo(px + 2.2, py + 1.2);
          hakkuuPath.moveTo(px, py + 1.2);
          hakkuuPath.lineTo(px + 0.8, py - 2.2);
        }

        // Jyrkemmät rinteet -> pieni MML-kivi/kalliopaljastuma-täplä
        if (gx > 1 && gx < GRID_DIM - 2 && gy > 1 && gy < GRID_DIM - 2) {
          if (t !== 'SUO' && t !== 'PELTO' && t !== 'VESI') {
            const slopeX = Math.abs(elevation[gy * GRID_DIM + gx + 1] - elevation[gy * GRID_DIM + gx - 1]);
            const slopeY = Math.abs(elevation[(gy + 1) * GRID_DIM + gx] - elevation[(gy - 1) * GRID_DIM + gx]);
            if (slopeX + slopeY > 3.6 && rng.next() < 0.48) {
              rockPath.moveTo(px - 2.5, py + 1.5);
              rockPath.lineTo(px - 0.2, py - 2.0);
              rockPath.lineTo(px + 2.5, py + 1.5);
            }
          }
        }
      }
    }

    ctx.save();
    ctx.strokeStyle = isSnow ? 'rgba(66, 106, 74, 0.38)' : 'rgba(56, 108, 52, 0.46)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.stroke(taimikkoPath);

    ctx.strokeStyle = isSnow ? 'rgba(72, 102, 82, 0.28)' : 'rgba(52, 88, 54, 0.32)';
    ctx.lineWidth = 1.0;
    ctx.stroke(kuusikkoPath);

    ctx.strokeStyle = isSnow ? 'rgba(126, 112, 74, 0.35)' : 'rgba(134, 114, 58, 0.48)';
    ctx.lineWidth = 1.1;
    ctx.stroke(hakkuuPath);

    ctx.strokeStyle = 'rgba(74, 82, 86, 0.48)';
    ctx.lineWidth = 1.15;
    ctx.stroke(rockPath);
    ctx.restore();
  }

  private renderMmlContours(
    ctx: CanvasRenderingContext2D,
    elevUp: Float32Array,
    naturalCells: NaturalTerrain[],
    scale: number,
    isSnow: boolean,
    palette: Record<NaturalTerrain, Rgb>
  ): void {
    let minE = Infinity;
    let maxE = -Infinity;
    for (let i = 0; i < elevUp.length; i++) {
      if (elevUp[i] < minE) minE = elevUp[i];
      if (elevUp[i] > maxE) maxE = elevUp[i];
    }

    const startLevel = Math.ceil(minE / 5) * 5;
    const endLevel = Math.floor(maxE / 5) * 5;
    const cellPx = (WORLD_SIZE_M / ELEV_UP_DIM) * scale;
    const offsetPx = 0.5 * cellPx;

    const minorPath = new Path2D();
    const majorPath = new Path2D();
    const labels: ContourLabel[] = [];

    for (let level = startLevel; level <= endLevel; level += 5) {
      const isMajor = level % 20 === 0;
      const targetPath = isMajor ? majorPath : minorPath;
      const collectLabel = isMajor ? [] as ContourLabel[] : null;

      this.appendMarchingSquares(targetPath, elevUp, ELEV_UP_DIM, cellPx, offsetPx, level, collectLabel, scale);

      if (collectLabel && collectLabel.length > 0) {
        // Valitse korkeintaan 2–3 hyvin erillään olevaa korkeuslukupaikkaa per pääkäyrä
        const step = Math.max(1, Math.floor(collectLabel.length / 3));
        const picked: ContourLabel[] = [];
        for (let i = Math.floor(step * 0.4); i < collectLabel.length; i += step) {
          const cand = collectLabel[i];
          if (cand.wx < 160 || cand.wx > WORLD_SIZE_M - 160 || cand.wy < 160 || cand.wy > WORLD_SIZE_M - 160) {
            continue;
          }
          if (picked.every((p) => Math.hypot(p.wx - cand.wx, p.wy - cand.wy) > 650)) {
            picked.push(cand);
            if (picked.length >= 3) break;
          }
        }
        labels.push(...picked);
      }
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isSnow ? 'rgba(148, 92, 46, 0.54)' : 'rgba(162, 88, 34, 0.60)';
    ctx.lineWidth = 1.1;
    ctx.stroke(minorPath);

    ctx.strokeStyle = isSnow ? 'rgba(124, 70, 28, 0.78)' : 'rgba(130, 62, 18, 0.85)';
    ctx.lineWidth = 2.1;
    ctx.stroke(majorPath);

    // Pääkäyrien korkeusluvut (esim. 100, 120, 140)
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const lbl of labels) {
      const gx = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(lbl.wx / CELL_SIZE_M)));
      const gy = Math.max(0, Math.min(GRID_DIM - 1, Math.floor(lbl.wy / CELL_SIZE_M)));
      const bg = palette[naturalCells[gy * GRID_DIM + gx]];
      let ang = lbl.angle;
      if (ang > Math.PI / 2) ang -= Math.PI;
      if (ang < -Math.PI / 2) ang += Math.PI;

      ctx.save();
      ctx.translate(lbl.wx * scale, lbl.wy * scale);
      ctx.rotate(ang);
      const text = `${lbl.level}`;
      ctx.strokeStyle = `rgba(${bg[0]}, ${bg[1]}, ${bg[2]}, 0.92)`;
      ctx.lineWidth = 4.2;
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = isSnow ? '#7C461C' : '#7A3810';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private appendMarchingSquares(
    target: Path2D | CanvasRenderingContext2D,
    grid: Float32Array,
    dim: number,
    cellPx: number,
    offsetPx: number,
    level: number,
    labelCollector: ContourLabel[] | null = null,
    scale = 1
  ): void {
    const interp = (a: number, b: number): number => {
      const d = b - a;
      if (Math.abs(d) < 1e-6) return 0.5;
      return Math.max(0, Math.min(1, (level - a) / d));
    };

    const addSeg = (x1: number, y1: number, x2: number, y2: number) => {
      target.moveTo(x1, y1);
      target.lineTo(x2, y2);
      if (labelCollector) {
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len > 1.8) {
          labelCollector.push({
            wx: ((x1 + x2) * 0.5) / scale,
            wy: ((y1 + y2) * 0.5) / scale,
            angle: Math.atan2(y2 - y1, x2 - x1),
            level,
          });
        }
      }
    };

    for (let gy = 0; gy < dim - 1; gy++) {
      const yTop = gy * cellPx + offsetPx;
      const yBot = yTop + cellPx;
      const row0 = gy * dim;
      const row1 = (gy + 1) * dim;

      for (let gx = 0; gx < dim - 1; gx++) {
        const vTL = grid[row0 + gx];
        const vTR = grid[row0 + gx + 1];
        const vBR = grid[row1 + gx + 1];
        const vBL = grid[row1 + gx];

        const c =
          (vTL >= level ? 8 : 0) |
          (vTR >= level ? 4 : 0) |
          (vBR >= level ? 2 : 0) |
          (vBL >= level ? 1 : 0);

        if (c === 0 || c === 15) continue;

        const xLeft = gx * cellPx + offsetPx;
        const xRight = xLeft + cellPx;

        const topX = xLeft + interp(vTL, vTR) * cellPx;
        const rightY = yTop + interp(vTR, vBR) * cellPx;
        const botX = xLeft + interp(vBL, vBR) * cellPx;
        const leftY = yTop + interp(vTL, vBL) * cellPx;

        switch (c) {
          case 1:
          case 14:
            addSeg(xLeft, leftY, botX, yBot);
            break;
          case 2:
          case 13:
            addSeg(botX, yBot, xRight, rightY);
            break;
          case 3:
          case 12:
            addSeg(xLeft, leftY, xRight, rightY);
            break;
          case 4:
          case 11:
            addSeg(topX, yTop, xRight, rightY);
            break;
          case 5: {
            const center = (vTL + vTR + vBR + vBL) * 0.25;
            if (center >= level) {
              addSeg(xLeft, leftY, topX, yTop);
              addSeg(botX, yBot, xRight, rightY);
            } else {
              addSeg(xLeft, leftY, botX, yBot);
              addSeg(topX, yTop, xRight, rightY);
            }
            break;
          }
          case 6:
          case 9:
            addSeg(topX, yTop, botX, yBot);
            break;
          case 7:
          case 8:
            addSeg(xLeft, leftY, topX, yTop);
            break;
          case 10: {
            const center = (vTL + vTR + vBR + vBL) * 0.25;
            if (center >= level) {
              addSeg(xLeft, leftY, botX, yBot);
              addSeg(topX, yTop, xRight, rightY);
            } else {
              addSeg(xLeft, leftY, topX, yTop);
              addSeg(botX, yBot, xRight, rightY);
            }
            break;
          }
        }
      }
    }
  }

  private traceSmoothPolyline(ctx: CanvasRenderingContext2D, points: Vec2[], scale: number): void {
    if (points.length === 0) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x * scale, points[0].y * scale);
    if (points.length === 2) {
      ctx.lineTo(points[1].x * scale, points[1].y * scale);
      return;
    }
    for (let i = 1; i < points.length - 1; i++) {
      const xc = ((points[i].x + points[i + 1].x) * 0.5) * scale;
      const yc = ((points[i].y + points[i + 1].y) * 0.5) * scale;
      ctx.quadraticCurveTo(points[i].x * scale, points[i].y * scale, xc, yc);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x * scale, last.y * scale);
  }

  private traceCulledDecimatedPath(
    ctx: CanvasRenderingContext2D,
    points: readonly Vec2[],
    width: number,
    height: number,
    cam: CameraState,
    minStepPx = 1.6
  ): boolean {
    if (points.length < 2) return false;
    const scale = cam.pxPerMeter;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const pad = 24;
    const minSx = -pad;
    const maxSx = width + pad;
    const minSy = -pad;
    const maxSy = height + pad;
    const minStepSq = minStepPx * minStepPx;

    let prevX = halfW + (points[0].x - cam.centerX) * scale;
    let prevY = halfH + (points[0].y - cam.centerY) * scale;
    let lastDrawnX = prevX;
    let lastDrawnY = prevY;
    let hasSubpath = false;
    let drewAny = false;

    ctx.beginPath();
    const lastIdx = points.length - 1;
    for (let i = 1; i <= lastIdx; i++) {
      const sx = halfW + (points[i].x - cam.centerX) * scale;
      const sy = halfH + (points[i].y - cam.centerY) * scale;

      const segVisible =
        Math.max(prevX, sx) >= minSx &&
        Math.min(prevX, sx) <= maxSx &&
        Math.max(prevY, sy) >= minSy &&
        Math.min(prevY, sy) <= maxSy;

      if (!segVisible) {
        hasSubpath = false;
        prevX = sx;
        prevY = sy;
        continue;
      }

      if (!hasSubpath) {
        ctx.moveTo(prevX, prevY);
        lastDrawnX = prevX;
        lastDrawnY = prevY;
        hasSubpath = true;
      }

      const dx = sx - lastDrawnX;
      const dy = sy - lastDrawnY;
      if (i === lastIdx || dx * dx + dy * dy >= minStepSq) {
        ctx.lineTo(sx, sy);
        lastDrawnX = sx;
        lastDrawnY = sy;
        drewAny = true;
      }
      prevX = sx;
      prevY = sy;
    }

    return drewAny;
  }

  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    engine: SimulationEngine,
    cam: CameraState,
    opts: RenderOptions
  ): void {
    this.ensureBaseMap(engine);

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#DCE2DA';
    ctx.fillRect(0, 0, width, height);

    const worldToScreen = (wx: number, wy: number): Vec2 => ({
      x: width / 2 + (wx - cam.centerX) * cam.pxPerMeter,
      y: height / 2 + (wy - cam.centerY) * cam.pxPerMeter,
    });

    const halfWorldW = width / (2 * cam.pxPerMeter) + 25;
    const halfWorldH = height / (2 * cam.pxPerMeter) + 25;
    const viewBounds = {
      minX: cam.centerX - halfWorldW,
      maxX: cam.centerX + halfWorldW,
      minY: cam.centerY - halfWorldH,
      maxY: cam.centerY + halfWorldH,
    };

    // 1. Piirrä esirenderöity MML-maastopohja
    const topLeft = worldToScreen(0, 0);
    const sizePx = WORLD_SIZE_M * cam.pxPerMeter;
    ctx.drawImage(this.baseCanvas, topLeft.x, topLeft.y, sizePx, sizePx);

    // 1b. Terävät karttanimistöt (MML-typografia valkoisella reunuksella ruututarkkuudella)
    this.renderMapLabels(ctx, engine, worldToScreen, cam.pxPerMeter);

    // 2. Kehittäjätilan tai jälkianalyysin tiedot
    if (opts.devMode || opts.replayMode) {
      this.renderDevAndReplayOverlays(ctx, width, height, engine, cam, worldToScreen, viewBounds, opts);
    }

    const lang: Language = opts.lang ?? 'fi';

    // 3. Irtilaskupaikka
    if (engine.dog.releasePoint) {
      const rp = worldToScreen(engine.dog.releasePoint.x, engine.dog.releasePoint.y);
      ctx.strokeStyle = '#1E40AF';
      ctx.fillStyle = 'rgba(30, 64, 175, 0.14)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E3A8A';
      ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(lang === 'en' ? 'Release' : 'Irtilasku', rp.x + 10, rp.y + 3);
    }

    // 4. Passipaikat ja aktiivisen passin näköalue
    for (const pass of engine.passSpots) {
      const pp = worldToScreen(pass.pos.x, pass.pos.y);
      const isActive = engine.hunter.activePassId === pass.id;
      if (isActive && pass.assessment) {
        const visPx = pass.assessment.visibilityRangeM * cam.pxPerMeter;
        ctx.save();
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.36)';
        ctx.fillStyle = 'rgba(217, 119, 6, 0.07)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, visPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.fillStyle = isActive ? '#B45309' : '#D97706';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, 5);
      ctx.lineTo(-7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#451A03';
      ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(getPassNameLoc(pass.name, lang), 0, 17);
      ctx.restore();
    }

    // 4b. Passipaikan esikatselu kursorin alla (kun Passi-työkalu valittuna)
    if (opts.passPreview && !opts.replayMode) {
      const previewScreen = worldToScreen(opts.passPreview.pos.x, opts.passPreview.pos.y);
      const previewRadiusPx = opts.passPreview.visibilityRangeM * cam.pxPerMeter;
      ctx.save();
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
      ctx.fillStyle = 'rgba(217, 119, 6, 0.11)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(previewScreen.x, previewScreen.y, previewRadiusPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(previewScreen.x, previewScreen.y);
      ctx.strokeStyle = '#B45309';
      ctx.fillStyle = 'rgba(217, 119, 6, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(6, 4);
      ctx.lineTo(-6, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. Pelaajan tekemät merkinnät, jälkihavainnot ja laukausmerkinnät
    for (const m of engine.markers) {
      const mp = worldToScreen(m.pos.x, m.pos.y);
      ctx.fillStyle = m.kind === 'JALKIHAVAINTO' ? '#0F766E' : '#9333EA';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1F2937';
      ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(getMarkerLabelLoc(m.label, lang), mp.x + 7, mp.y + 3);
    }

    for (const s of engine.shotRecords) {
      const sp = worldToScreen(s.pos.x, s.pos.y);
      ctx.save();
      if (s.outcome === 'KAATO') {
        ctx.fillStyle = '#15803D';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y - 6.5);
        ctx.lineTo(sp.x + 6.5, sp.y);
        ctx.lineTo(sp.x, sp.y + 6.5);
        ctx.lineTo(sp.x - 6.5, sp.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (s.outcome === 'HAAVAKKO') {
        ctx.fillStyle = '#D97706';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(sp.x - 4.5, sp.y - 4.5);
        ctx.lineTo(sp.x + 4.5, sp.y + 4.5);
        ctx.moveTo(sp.x + 4.5, sp.y - 4.5);
        ctx.lineTo(sp.x - 4.5, sp.y + 4.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Koiran GPS-reitti ja viimeisin GPS-paikannus (normaalissa pelissä ja jälkianalyysissä)
    if (!opts.replayMode) {
      const track = engine.dog.gpsTrack;
      if (track.length > 1) {
        const scale = cam.pxPerMeter;
        const halfW = width * 0.5;
        const halfH = height * 0.5;
        const pad = 24;
        const minSx = -pad;
        const maxSx = width + pad;
        const minSy = -pad;
        const maxSy = height + pad;

        let activeBucket = -1;
        let prevSx = halfW + (track[0].x - cam.centerX) * scale;
        let prevSy = halfH + (track[0].y - cam.centerY) * scale;
        let lastDrawnX = prevSx;
        let lastDrawnY = prevSy;
        let hasSubpath = false;

        const flushBucket = (bucket: number) => {
          if (bucket < 0) return;
          if (bucket === 2) {
            ctx.strokeStyle = 'rgba(220, 38, 38, 0.90)';
            ctx.lineWidth = 2.8;
          } else if (bucket === 1) {
            ctx.strokeStyle = 'rgba(225, 29, 72, 0.60)';
            ctx.lineWidth = 2.2;
          } else {
            ctx.strokeStyle = 'rgba(234, 88, 12, 0.62)';
            ctx.lineWidth = 1.8;
          }
          ctx.stroke();
        };

        const lastIdx = track.length - 1;
        for (let i = 1; i <= lastIdx; i++) {
          const sx = halfW + (track[i].x - cam.centerX) * scale;
          const sy = halfH + (track[i].y - cam.centerY) * scale;
          const rate = track[i].barkRate;
          const bucket = rate >= 18 ? 2 : rate >= 4 ? 1 : 0;

          const segVisible =
            Math.max(prevSx, sx) >= minSx &&
            Math.min(prevSx, sx) <= maxSx &&
            Math.max(prevSy, sy) >= minSy &&
            Math.min(prevSy, sy) <= maxSy;

          if (!segVisible) {
            hasSubpath = false;
            prevSx = sx;
            prevSy = sy;
            continue;
          }

          if (bucket !== activeBucket) {
            if (activeBucket >= 0 && hasSubpath) {
              flushBucket(activeBucket);
            }
            activeBucket = bucket;
            ctx.beginPath();
            ctx.moveTo(prevSx, prevSy);
            lastDrawnX = prevSx;
            lastDrawnY = prevSy;
            hasSubpath = true;
          } else if (!hasSubpath) {
            if (activeBucket < 0) {
              activeBucket = bucket;
              ctx.beginPath();
            }
            ctx.moveTo(prevSx, prevSy);
            lastDrawnX = prevSx;
            lastDrawnY = prevSy;
            hasSubpath = true;
          }

          const dx = sx - lastDrawnX;
          const dy = sy - lastDrawnY;
          if (i === lastIdx || dx * dx + dy * dy >= 2.25) {
            ctx.lineTo(sx, sy);
            lastDrawnX = sx;
            lastDrawnY = sy;
          }
          prevSx = sx;
          prevSy = sy;
        }
        if (activeBucket >= 0 && hasSubpath) {
          flushBucket(activeBucket);
        }
      }

      // Koiran viimeisin GPS-piste
      const gp = worldToScreen(engine.dog.gpsPos.x, engine.dog.gpsPos.y);
      const pingAge = engine.timeSec - engine.dog.gpsLastPingSec;
      const isBaying = engine.dog.mode === 'SEISONTAHAUKKU';
      if (isBaying) {
        ctx.save();
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(gp.x, gp.y, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = isBaying ? 'rgba(217, 119, 6, 0.55)' : 'rgba(220, 38, 38, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 13, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isBaying ? '#D97706' : '#DC2626';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isBaying ? '#92400E' : '#7F1D1D';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      const gpsLabel = isBaying
        ? `${engine.dog.traits.name} · ${lang === 'en' ? 'BAYING!' : 'SEISONTAHAUKKU!'}`
        : `${engine.dog.traits.name} (GPS ${Math.round(pingAge)}s)`;
      ctx.fillText(gpsLabel, gp.x + 10, gp.y - 4);
    }

    // 7. Normaalissa pelissä näytä jänis VAIN jos pelaaja näkee sen (tai käynnissä oleva ampumatilanne)!
    if (!opts.devMode && !opts.replayMode) {
      const visibleHares = engine.getVisibleHaresForHunter();
      const shownIds = new Set<string>();
      const drawLiveHare = (h: (typeof engine.hares)[number], isEncounterTarget: boolean) => {
        if (shownIds.has(h.profile.id)) return;
        shownIds.add(h.profile.id);
        const sp = h.profile.species ?? 'METSAJANIS';
        const isEuropean = sp === 'RUSAKKO';
        const isFox = sp === 'KETTU';
        const isRaccoonDog = sp === 'SUPIKOIRA';
        const hp = worldToScreen(h.pos.x, h.pos.y);
        if (isEncounterTarget || h.behavior === 'SEISONNASSA') {
          ctx.strokeStyle = isRaccoonDog ? '#D97706' : '#B45309';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, 13, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = h.isWounded
          ? '#FEF3C7'
          : isFox
          ? '#FB923C'
          : isRaccoonDog
          ? '#94A3B8'
          : isEuropean
          ? '#FDE68A'
          : '#FFFFFF';
        ctx.strokeStyle = isEncounterTarget
          ? '#B45309'
          : isFox
          ? '#7C2D12'
          : isRaccoonDog
          ? '#0F172A'
          : isEuropean
          ? '#92400E'
          : '#111827';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isEncounterTarget
          ? '#92400E'
          : isFox
          ? '#7C2D12'
          : isRaccoonDog
          ? '#1E293B'
          : isEuropean
          ? '#78350F'
          : '#111827';
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        const speciesFi = isFox
          ? 'Kettu'
          : isRaccoonDog
          ? 'Supikoira'
          : isEuropean
          ? 'Rusakko'
          : 'Metsäjänis';
        const speciesEn = isFox
          ? 'Red fox'
          : isRaccoonDog
          ? 'Raccoon dog'
          : isEuropean
          ? 'European hare'
          : 'Mountain hare';
        const text =
          h.behavior === 'SEISONNASSA' && isRaccoonDog
            ? lang === 'en'
              ? 'Raccoon dog bayed!'
              : 'Supikoira seisontahaukussa!'
            : isEncounterTarget
            ? lang === 'en'
              ? `${speciesEn} in range!`
              : `${speciesFi} hollilla!`
            : lang === 'en'
            ? `${speciesEn}!`
            : `${speciesFi}!`;
        ctx.fillText(text, hp.x + 9, hp.y + 4);
      };

      if (opts.activeEncounterHareId) {
        const encHare = engine.hares.find((h) => h.profile.id === opts.activeEncounterHareId && !h.isHarvested);
        if (encHare) drawLiveHare(encHare, true);
      }
      for (const h of visibleHares) {
        drawLiveHare(h, h.profile.id === opts.activeEncounterHareId);
      }
    }

    // 8. Metsästäjän kulkureitti ja määränpää
    if (engine.hunter.path.length > 1) {
      ctx.strokeStyle = 'rgba(30, 64, 175, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      if (this.traceCulledDecimatedPath(ctx, engine.hunter.path, width, height, cam)) {
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    if (engine.hunter.targetPos) {
      const hp = worldToScreen(engine.hunter.pos.x, engine.hunter.pos.y);
      const tp = worldToScreen(engine.hunter.targetPos.x, engine.hunter.targetPos.y);
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(hp.x, hp.y);
      ctx.lineTo(tp.x, tp.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#1D4ED8';
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 9. Metsästäjän piste
    const hunterScreen = worldToScreen(engine.hunter.pos.x, engine.hunter.pos.y);
    ctx.fillStyle = '#1D4ED8';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(hunterScreen.x, hunterScreen.y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hienovarainen näköetäisyyden kehä metsästäjän ympärillä
    const hunterVis = engine.map.computeVisibilityRange(engine.hunter.pos, 55) * cam.pxPerMeter;
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(hunterScreen.x, hunterScreen.y, hunterVis, 0, Math.PI * 2);
    ctx.stroke();

    // 10. Hämärä- ja sade-efekti (maltillinen)
    const remainingLight = engine.getRemainingDaylightSec();
    if (remainingLight < 2400) {
      const darkness = Math.min(0.42, (1 - remainingLight / 2400) * 0.42);
      ctx.fillStyle = `rgba(15, 23, 42, ${darkness.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }

    // 11. Mittakaava & kompassinuoli vasempaan alakulmaan
    this.renderScaleAndCompass(ctx, width, height, cam.pxPerMeter, engine.weather.windDirRad, lang);
  }

  private renderMapLabels(
    ctx: CanvasRenderingContext2D,
    engine: SimulationEngine,
    worldToScreen: (wx: number, wy: number) => Vec2,
    pxPerMeter: number
  ): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    const baseSize = Math.max(10, Math.min(13.5, 9.5 + pxPerMeter * 3.2));

    // Maastopaikkojen nimet MML-tyyliin
    for (const place of engine.map.places) {
      const sp = worldToScreen(place.pos.x, place.pos.y);
      let label = place.name;

      if (place.kind === 'VESI') {
        ctx.font = `italic 700 ${Math.round(baseSize)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#0A64B0';
      } else if (place.kind === 'SUO') {
        ctx.font = `italic 600 ${Math.round(baseSize)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#15527C';
      } else if (place.kind === 'PELTO') {
        ctx.font = `600 ${Math.round(baseSize - 0.5)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#4A3818';
      } else {
        ctx.font = `700 ${Math.round(baseSize)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#1C241E';
        label = place.name.toUpperCase();
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
      ctx.lineWidth = 3.2;
      ctx.strokeText(label, sp.x, sp.y);
      ctx.fillText(label, sp.x, sp.y);

      if (place.spotHeight) {
        const spotSc = place.spotPos
          ? worldToScreen(place.spotPos.x, place.spotPos.y)
          : { x: sp.x, y: place.kind === 'VESI' ? sp.y + 15 : sp.y + 14 };
        if (place.spotPos && place.kind !== 'VESI') {
          ctx.fillStyle = '#1F2421';
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(spotSc.x, spotSc.y + 9, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
        ctx.lineWidth = 3.0;
        ctx.strokeText(place.spotHeight, spotSc.x, spotSc.y);
        ctx.fillStyle = place.kind === 'VESI' ? '#0A64B0' : '#1F2421';
        ctx.fillText(place.spotHeight, spotSc.x, spotSc.y);
      }
    }

    // Teiden nimet suoraan tien suuntaisesti lähempänä zoomatessa
    if (pxPerMeter >= 0.36) {
      ctx.font = 'italic 600 10px "Plus Jakarta Sans", sans-serif';
      for (const road of engine.map.roads) {
        if (!road.nameFi || road.points.length < 3) continue;
        const midIdx = Math.floor(road.points.length * 0.45);
        const pA = road.points[Math.max(0, midIdx - 1)];
        const pB = road.points[Math.min(road.points.length - 1, midIdx + 1)];
        const sp = worldToScreen(road.points[midIdx].x, road.points[midIdx].y);
        let ang = Math.atan2(pB.y - pA.y, pB.x - pA.x);
        if (ang > Math.PI / 2) ang -= Math.PI;
        if (ang < -Math.PI / 2) ang += Math.PI;

        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(ang);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
        ctx.lineWidth = 3;
        ctx.strokeText(road.nameFi, 0, -9);
        ctx.fillStyle = '#33271D';
        ctx.fillText(road.nameFi, 0, -9);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private renderDevAndReplayOverlays(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    engine: SimulationEngine,
    cam: CameraState,
    worldToScreen: (wx: number, wy: number) => Vec2,
    viewBounds: { minX: number; maxX: number; minY: number; maxY: number },
    opts: RenderOptions
  ): void {
    const pxPerMeter = cam.pxPerMeter;
    // Hajujäljet kehittäjätilassa (vain näkyvän ruudun hakuruudut)
    if (opts.devMode && opts.showScentOverlay) {
      let lastStyle = '';
      engine.scent.forEachNodeInRect(
        viewBounds.minX,
        viewBounds.maxX,
        viewBounds.minY,
        viewBounds.maxY,
        (n) => {
          const { strength, ageSec, driftedX, driftedY } = engine.scent.evaluateNode(
            n,
            engine.timeSec,
            engine.weather,
            engine.params.scentDecayRateMult
          );
          if (strength < 0.03) return;
          if (
            driftedX < viewBounds.minX ||
            driftedX > viewBounds.maxX ||
            driftedY < viewBounds.minY ||
            driftedY > viewBounds.maxY
          ) {
            return;
          }
          const p = worldToScreen(driftedX, driftedY);
          const alpha = Math.round(Math.min(0.85, strength * 0.72) * 20) / 20;
          let style: string;
          if (n.isBacktrack) {
            style = `rgba(217, 70, 239, ${alpha})`;
          } else if (n.isFlight && ageSec < 300) {
            style = `rgba(239, 68, 68, ${alpha})`;
          } else if (ageSec < 1800) {
            style = `rgba(245, 158, 11, ${alpha})`;
          } else {
            style = `rgba(37, 99, 235, ${Math.round(alpha * 0.75 * 20) / 20})`;
          }
          if (style !== lastStyle) {
            ctx.fillStyle = style;
            lastStyle = style;
          }
          ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        }
      );
    }

    // Ketunluolat ja piilopaikat kehittäjätilassa
    if (opts.devMode && opts.showHareRanges && engine.map.denSites.length > 0) {
      const devLang: Language = opts.lang ?? 'fi';
      for (const den of engine.map.denSites) {
        const dp = worldToScreen(den.pos.x, den.pos.y);
        ctx.save();
        ctx.translate(dp.x, dp.y);
        ctx.fillStyle = '#78350F';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(6, 5);
        ctx.lineTo(-6, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350F';
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        const denLabel =
          devLang === 'en'
            ? den.kindFi === 'Pesäluola'
              ? 'Fox den'
              : den.kindFi === 'Louhikko'
              ? 'Boulder den'
              : den.kindFi === 'Ladon alus'
              ? 'Under barn'
              : 'Culvert'
            : den.kindFi;
        ctx.fillText(denLabel, 8, 3);
        ctx.restore();
      }
    }

    // Riistaeläinten elinalueet, makuupaikat, yöreitit ja todelliset ajoreitit
    for (const h of engine.hares) {
      const sp = h.profile.species ?? 'METSAJANIS';
      const isEuropean = sp === 'RUSAKKO';
      const isFox = sp === 'KETTU';
      const isRaccoonDog = sp === 'SUPIKOIRA';

      const mainColor = isFox
        ? '#EA580C'
        : isRaccoonDog
        ? '#334155'
        : isEuropean
        ? '#D97706'
        : '#7C3AED';
      const labelColor = isFox
        ? '#9A3412'
        : isRaccoonDog
        ? '#1E293B'
        : isEuropean
        ? '#92400E'
        : '#4C1D95';

      if (opts.devMode && opts.showHareRanges) {
        const hc = worldToScreen(h.profile.homeCenter.x, h.profile.homeCenter.y);
        ctx.strokeStyle = isFox
          ? 'rgba(234, 88, 12, 0.28)'
          : isRaccoonDog
          ? 'rgba(51, 65, 85, 0.25)'
          : isEuropean
          ? 'rgba(217, 119, 6, 0.28)'
          : 'rgba(124, 58, 237, 0.25)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(hc.x, hc.y, h.profile.homeRadius * pxPerMeter, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const bed of h.profile.beddingSpots) {
          const bp = worldToScreen(bed.x, bed.y);
          ctx.fillStyle = isFox
            ? 'rgba(234, 88, 12, 0.45)'
            : isRaccoonDog
            ? 'rgba(51, 65, 85, 0.45)'
            : isEuropean
            ? 'rgba(217, 119, 6, 0.45)'
            : 'rgba(124, 58, 237, 0.45)';
          ctx.fillRect(bp.x - 3, bp.y - 3, 6, 6);
        }
      }

      // Yöreitti
      if (h.nightPath.length > 1) {
        ctx.strokeStyle = isFox
          ? 'rgba(234, 88, 12, 0.34)'
          : isRaccoonDog
          ? 'rgba(71, 85, 105, 0.34)'
          : isEuropean
          ? 'rgba(217, 119, 6, 0.34)'
          : 'rgba(99, 102, 241, 0.38)';
        ctx.lineWidth = 1.2;
        if (this.traceCulledDecimatedPath(ctx, h.nightPath, width, height, cam)) {
          ctx.stroke();
        }
      }

      // Päiväreitti (todellinen pakoreitti)
      if (h.truePath.length > 1) {
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 2.0;
        if (this.traceCulledDecimatedPath(ctx, h.truePath, width, height, cam)) {
          ctx.stroke();
        }
      }

      // Todellinen sijainti
      const hp = worldToScreen(h.pos.x, h.pos.y);
      ctx.fillStyle = h.isHarvested ? '#475569' : h.isWounded ? '#B91C1C' : mainColor;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (opts.devMode) {
        const lang: Language = opts.lang ?? 'fi';
        ctx.fillStyle = h.isHarvested ? '#334155' : labelColor;
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        const speciesTag = isFox
          ? lang === 'en'
            ? 'Fox'
            : 'kettu'
          : isRaccoonDog
          ? lang === 'en'
            ? 'Rac.'
            : 'supi'
          : isEuropean
          ? lang === 'en'
            ? 'Eur.'
            : 'rusakko'
          : lang === 'en'
          ? 'Mtn.'
          : 'jänis';
        const suffix = h.isHarvested
          ? lang === 'en'
            ? 'BAGGED'
            : 'KAATO'
          : h.isWounded
          ? `${getHareBehaviorLoc(h.behavior, lang)} (${lang === 'en' ? 'wounded' : 'haavakko'})`
          : getHareBehaviorLoc(h.behavior, lang);
        ctx.fillText(`${h.profile.id} [${speciesTag}] · ${suffix}`, hp.x + 8, hp.y + 3);
      }
    }

    // Jälkianalyysissä tai kehittäjätilassa näytä koiran todellinen polku
    if (engine.dog.truePath.length > 1) {
      ctx.strokeStyle = opts.replayMode ? '#DC2626' : 'rgba(185, 28, 28, 0.72)';
      ctx.lineWidth = opts.replayMode ? 2.2 : 1.5;
      if (this.traceCulledDecimatedPath(ctx, engine.dog.truePath, width, height, cam)) {
        ctx.stroke();
      }
    }

    if (opts.devMode) {
      const dp = worldToScreen(engine.dog.pos.x, engine.dog.pos.y);
      // Koiran valitsema seuraava kohde
      if (engine.dog.currentTarget) {
        const tp = worldToScreen(engine.dog.currentTarget.x, engine.dog.currentTarget.y);
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(dp.x, dp.y);
        ctx.lineTo(tp.x, tp.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Koiran havaitsemat hajupisteet
      for (const ps of engine.dog.perceivedScents) {
        const psp = worldToScreen(ps.x, ps.y);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(psp.x, psp.y, 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Hukan syntypiste
      if (engine.dog.lossOriginPos && (engine.dog.mode === 'HUKKA' || engine.dog.mode === 'HUKKATYOSKENTELY')) {
        const lp = worldToScreen(engine.dog.lossOriginPos.x, engine.dog.lossOriginPos.y);
        ctx.strokeStyle = '#B91C1C';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lp.x - 6, lp.y - 6);
        ctx.lineTo(lp.x + 6, lp.y + 6);
        ctx.moveTo(lp.x + 6, lp.y - 6);
        ctx.lineTo(lp.x - 6, lp.y + 6);
        ctx.stroke();
      }

      // Koiran todellinen sijainti
      ctx.fillStyle = '#059669';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#064E3B';
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      const devLang: Language = opts.lang ?? 'fi';
      ctx.fillText(`${devLang === 'en' ? 'STATE' : 'TILA'}: ${engine.dog.mode}`, dp.x + 8, dp.y + 12);
    }
  }

  private renderScaleAndCompass(
    ctx: CanvasRenderingContext2D,
    _width: number,
    height: number,
    pxPerMeter: number,
    windDirRad: number,
    lang: Language
  ): void {
    // Valitse siisti mittakaavapalkki (100m, 250m, 500m)
    const candidates = [50, 100, 250, 500, 1000];
    let chosenM = 250;
    for (const c of candidates) {
      const px = c * pxPerMeter;
      if (px >= 60 && px <= 160) {
        chosenM = c;
        break;
      }
    }
    const barPx = chosenM * pxPerMeter;

    const x0 = 20;
    const y0 = height - 22;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.strokeStyle = 'rgba(26, 32, 28, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x0 - 8, y0 - 24, barPx + 96, 34, 6);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#1A201C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 4);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + barPx, y0);
    ctx.lineTo(x0 + barPx, y0 - 4);
    ctx.stroke();

    ctx.fillStyle = '#1A201C';
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${chosenM} m`, x0, y0 - 8);

    // Tuulensuuntanuoli mittakaavapalkin vieressä
    const wx = x0 + barPx + 42;
    const wy = y0 - 7;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(windDirRad);
    ctx.strokeStyle = '#0369A1';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.lineTo(4, -4);
    ctx.moveTo(9, 0);
    ctx.lineTo(4, 4);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#0369A1';
    ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(lang === 'en' ? 'Wind' : 'Tuuli', wx + 13, wy + 3);
  }
}
