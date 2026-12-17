import {
  getHareBehaviorLoc,
  getMarkerLabelLoc,
  getPassNameLoc,
  Language,
} from '../i18n/simTranslator';
import { SimulationEngine } from '../sim/engine';
import { SeededRandom, ValueNoise2D } from '../sim/prng';
import { PolygonFeature, PolylineFeature } from '../sim/terrain';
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
type NaturalTerrain =
  | 'KUUSIKKO'
  | 'MANNIKKO'
  | 'SEKAMETSA'
  | 'TAIMIKKO'
  | 'HAKKUU'
  | 'PELTO'
  | 'SUO'
  | 'SOISTUMA'
  | 'KALLIO'
  | 'VESI';

const NATURAL_TYPES: readonly NaturalTerrain[] = [
  'MANNIKKO',
  'SEKAMETSA',
  'KUUSIKKO',
  'TAIMIKKO',
  'HAKKUU',
  'PELTO',
  'SUO',
  'SOISTUMA',
  'KALLIO',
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
  SOISTUMA: [240, 246, 241],  // Soistunut metsämaa (vaalea metsä + harvempi suoviivoitus)
  KALLIO: [220, 222, 217],    // MML-kallioalue / avokallio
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
  SOISTUMA: [239, 246, 244],
  KALLIO: [231, 233, 232],
  VESI: [176, 224, 246],
};

interface ContourLabel {
  wx: number;
  wy: number;
  angle: number;
  level: number;
}

/**
 * Suomalaisen MML Maastokartan ja koiratutkan Canvas-piirtäjä.
 * Esirenderöi dynaamisenkokoisen (esim. 3 × 3 km tai 5 × 5 km) maastopohjan välimuistiin
 * nopeaa zoomausta ja panorointia varten.
 */
export class MapRenderer {
  private baseCanvas: HTMLCanvasElement;
  private texCanvas: HTMLCanvasElement;
  private cachedSeed: number | null = null;
  private cachedMapId: MapPresetId | null = null;
  private cachedSnow: boolean | null = null;
  private cachedWidthM: number | null = null;
  private cachedHeightM: number | null = null;
  private cachedIsRealPack: boolean | null = null;

  constructor() {
    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = 2400;
    this.baseCanvas.height = 2400;

    this.texCanvas = document.createElement('canvas');
    this.texCanvas.width = 900;
    this.texCanvas.height = 900;
  }

  private ensureBaseMap(engine: SimulationEngine): void {
    const map = engine.map;
    const isSnow = engine.weather.snowDepthCm >= 2;
    if (
      this.cachedSeed === map.seed &&
      this.cachedMapId === map.presetId &&
      this.cachedSnow === isSnow &&
      this.cachedWidthM === map.widthM &&
      this.cachedHeightM === map.heightM &&
      this.cachedIsRealPack === map.isRealMapPack
    ) {
      return;
    }

    this.cachedSeed = map.seed;
    this.cachedMapId = map.presetId;
    this.cachedSnow = isSnow;
    this.cachedWidthM = map.widthM;
    this.cachedHeightM = map.heightM;
    this.cachedIsRealPack = map.isRealMapPack;

    const maxSideM = Math.max(map.widthM, map.heightM);
    const baseScale = Math.min(0.8, 3600 / maxSideM);
    const baseW = Math.max(1200, Math.round(map.widthM * baseScale));
    const baseH = Math.max(1200, Math.round(map.heightM * baseScale));
    if (this.baseCanvas.width !== baseW || this.baseCanvas.height !== baseH) {
      this.baseCanvas.width = baseW;
      this.baseCanvas.height = baseH;
    }

    const texScale = Math.min(0.3, 1350 / maxSideM);
    const texW = Math.max(450, Math.round(map.widthM * texScale));
    const texH = Math.max(450, Math.round(map.heightM * texScale));
    if (this.texCanvas.width !== texW || this.texCanvas.height !== texH) {
      this.texCanvas.width = texW;
      this.texCanvas.height = texH;
    }

    const elevScale = Math.min(400 / 3000, 620 / maxSideM);
    const elevUpX = Math.max(240, Math.round(map.widthM * elevScale));
    const elevUpY = Math.max(240, Math.round(map.heightM * elevScale));

    const ctx = this.baseCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, baseW, baseH);

    const scaleX = baseW / map.widthM;
    const scaleY = baseH / map.heightM;
    const scale = (scaleX + scaleY) * 0.5;
    const palette = isSnow ? MML_SNOW_RGB : MML_RGB;

    // 1. Puhdista teiden/ojien/rakennusten alle jääneet solut lähimpään luonnolliseen biotooppiin
    const naturalCells = this.buildNaturalTerrainGrid(map.baseCells, map.gridX, map.gridY);

    // 2. Tasainen bilineaarinen korkeusmalli käyriä ja rinnevarjostusta varten
    const elevUp = this.buildUpsampledElevation(map.elevation, map.gridX, map.gridY, elevUpX, elevUpY);

    // 3. Orgaaninen MML-maastopohja + kevyt luode-rinnevarjostus
    this.renderTerrainTexture(
      map.seed,
      naturalCells,
      map.elevation,
      map.gridX,
      map.gridY,
      map.cellSizeM,
      map.widthM,
      map.heightM,
      texW,
      texH,
      palette
    );
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.texCanvas, 0, 0, baseW, baseH);
    ctx.restore();

    // 4. Peltojen, hakkuiden, soiden ja vesistöjen siistit MML-kuviorajaukset
    this.renderBiomeBoundaries(
      ctx,
      naturalCells,
      map.gridX,
      map.gridY,
      map.cellSizeM,
      scale,
      isSnow,
      map.waterPolygons,
      map.rockPolygons,
      palette
    );

    // 5. MML-suoviivoitus (siniset vaakakatkoviivat suo- ja soistuma-alueilla)
    this.renderSwampHatching(
      ctx,
      naturalCells,
      map.gridX,
      map.gridY,
      map.cellSizeM,
      baseW,
      baseH,
      scaleX,
      scaleY,
      isSnow
    );

    // 6. Taimikko-, kuusikko-, hakkuu- ja kalliorinne-mikrosymbolit
    this.renderMicroSymbols(
      ctx,
      map.seed,
      naturalCells,
      map.elevation,
      map.gridX,
      map.gridY,
      map.cellSizeM,
      map.widthM,
      map.heightM,
      scaleX,
      scaleY,
      isSnow
    );

    // 7. Jatkuvat MML-korkeuskäyrät (5 m peruskäyrät + 20 m pääkäyrät + korkeusluvut)
    this.renderMmlContours(
      ctx,
      elevUp,
      elevUpX,
      elevUpY,
      naturalCells,
      map.gridX,
      map.gridY,
      map.cellSizeM,
      map.widthM,
      map.heightM,
      scale,
      isSnow,
      palette
    );

    // 8. Ojat, purot ja valtaojat (MML-vesistösininen, erätelty leveysluokittain)
    this.renderDitches(ctx, map.ditches, scale, isSnow);

    // 9. Polut (tummanruskea katkoviiva)
    if (map.paths.length > 0) {
      const path2D = new Path2D();
      for (const path of map.paths) {
        this.appendSmoothPolyline(path2D, path.points, scale);
      }
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#3B2D22';
      ctx.lineWidth = 1.7;
      ctx.setLineDash([7, 5]);
      ctx.stroke(path2D);
      ctx.restore();
    }

    // 10. MML-tieluokat kerroksittain (peltotiet -> metsätiet -> maantiet)
    this.renderRoads(ctx, map.roads, map.presetId, map.isRealMapPack, scale, isSnow);

    // 11. Rautatiet (MML-ratapölkkykuvio)
    if (map.railways.length > 0) {
      this.renderRailways(ctx, map.railways, scale);
    }

    // 12. Rakennukset (MML tummanruskea/musta pohja)
    if (map.buildings.length > 0) {
      this.renderBuildings(ctx, map.buildings, scale, isSnow);
    }

    // 13. MML-koordinaattiruudukko (500 m ohut + 1000 m selkeä siniharmaa)
    ctx.save();
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(22, 82, 124, 0.62)';
    ctx.textAlign = 'left';
    for (let m = 500; m < map.widthM; m += 500) {
      const px = m * scaleX;
      const isKm = m % 1000 === 0;
      ctx.strokeStyle = isKm ? 'rgba(22, 82, 124, 0.28)' : 'rgba(28, 88, 130, 0.12)';
      ctx.lineWidth = isKm ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, baseH);
      ctx.stroke();
      if (isKm) {
        ctx.fillText(`${m / 1000} km`, px + 6, 18);
      }
    }
    for (let m = 500; m < map.heightM; m += 500) {
      const py = m * scaleY;
      const isKm = m % 1000 === 0;
      ctx.strokeStyle = isKm ? 'rgba(22, 82, 124, 0.28)' : 'rgba(28, 88, 130, 0.12)';
      ctx.lineWidth = isKm ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(baseW, py);
      ctx.stroke();
      if (isKm) {
        ctx.fillText(`${m / 1000} km`, 6, py - 6);
      }
    }
    ctx.restore();

    // Karttalehden ohut tumma reunaviiva
    ctx.strokeStyle = 'rgba(38, 52, 44, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, baseW - 2, baseH - 2);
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
      t === 'SOISTUMA' ||
      t === 'KALLIO' ||
      t === 'VESI'
    );
  }

  private buildNaturalTerrainGrid(
    baseCells: TerrainType[],
    gridX: number,
    gridY: number
  ): NaturalTerrain[] {
    const out = new Array<NaturalTerrain>(gridX * gridY);
    for (let gy = 0; gy < gridY; gy++) {
      for (let gx = 0; gx < gridX; gx++) {
        const t = baseCells[gy * gridX + gx];
        if (this.isNaturalTerrain(t)) {
          out[gy * gridX + gx] = t;
          continue;
        }
        // Etsi yleisin ympäröivä luonnollinen maasto 1..4 solun säteeltä
        const counts = new Int32Array(NATURAL_TYPES.length);
        let found = false;
        for (let r = 1; r <= 4 && !found; r++) {
          for (let dy = -r; dy <= r; dy++) {
            const ny = gy + dy;
            if (ny < 0 || ny >= gridY) continue;
            for (let dx = -r; dx <= r; dx++) {
              const nx = gx + dx;
              if (nx < 0 || nx >= gridX) continue;
              const nt = baseCells[ny * gridX + nx];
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
        out[gy * gridX + gx] = bestCount > 0 ? NATURAL_TYPES[bestIdx] : 'SEKAMETSA';
      }
    }
    return out;
  }

  private sampleElevationGrid(
    elevation: Float32Array,
    gridX: number,
    gridY: number,
    gxF: number,
    gyF: number
  ): number {
    const cx = Math.max(0, Math.min(gridX - 1.0001, gxF));
    const cy = Math.max(0, Math.min(gridY - 1.0001, gyF));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const x1 = Math.min(gridX - 1, x0 + 1);
    const y1 = Math.min(gridY - 1, y0 + 1);
    const tx = cx - x0;
    const ty = cy - y0;

    const e00 = elevation[y0 * gridX + x0];
    const e10 = elevation[y0 * gridX + x1];
    const e01 = elevation[y1 * gridX + x0];
    const e11 = elevation[y1 * gridX + x1];

    const top = e00 + (e10 - e00) * tx;
    const bot = e01 + (e11 - e01) * tx;
    return top + (bot - top) * ty;
  }

  private buildUpsampledElevation(
    elevation: Float32Array,
    gridX: number,
    gridY: number,
    elevUpX: number,
    elevUpY: number
  ): Float32Array {
    const out = new Float32Array(elevUpX * elevUpY);
    for (let uy = 0; uy < elevUpY; uy++) {
      const gyF = ((uy + 0.5) / elevUpY) * gridY - 0.5;
      for (let ux = 0; ux < elevUpX; ux++) {
        const gxF = ((ux + 0.5) / elevUpX) * gridX - 0.5;
        out[uy * elevUpX + ux] = this.sampleElevationGrid(elevation, gridX, gridY, gxF, gyF);
      }
    }
    return out;
  }

  private renderTerrainTexture(
    seed: number,
    naturalCells: NaturalTerrain[],
    elevation: Float32Array,
    gridX: number,
    gridY: number,
    cellSizeM: number,
    widthM: number,
    heightM: number,
    texW: number,
    texH: number,
    palette: Record<NaturalTerrain, Rgb>
  ): void {
    const tCtx = this.texCanvas.getContext('2d');
    if (!tCtx) return;

    const img = tCtx.createImageData(texW, texH);
    const data = img.data;
    const wobbleNoiseX = new ValueNoise2D(seed ^ 0x4b1d2f91);
    const wobbleNoiseY = new ValueNoise2D(seed ^ 0x91e3a715);

    const cellIdxMap = new Uint8Array(gridX * gridY);
    for (let i = 0; i < naturalCells.length; i++) {
      cellIdxMap[i] = NATURAL_TYPES.indexOf(naturalCells[i]);
    }
    const peltoIdx = NATURAL_TYPES.indexOf('PELTO');
    const vesiIdx = NATURAL_TYPES.indexOf('VESI');
    const kallioIdx = NATURAL_TYPES.indexOf('KALLIO');
    const paletteArr = NATURAL_TYPES.map((t) => palette[t]);
    const weights = new Float32Array(NATURAL_TYPES.length);

    for (let py = 0; py < texH; py++) {
      const baseGy = ((py + 0.5) / texH) * gridY - 0.5;
      const wy = ((py + 0.5) / texH) * heightM;

      for (let px = 0; px < texW; px++) {
        const baseGx = ((px + 0.5) / texW) * gridX - 0.5;
        const wx = ((px + 0.5) / texW) * widthM;

        // Tarkista onko lähellä peltoa/vettä/kalliota -> pidä selkeämpi reunamuoto
        const cx0 = Math.max(0, Math.min(gridX - 1, Math.floor(baseGx)));
        const cy0 = Math.max(0, Math.min(gridY - 1, Math.floor(baseGy)));
        const cx1 = Math.min(gridX - 1, cx0 + 1);
        const cy1 = Math.min(gridY - 1, cy0 + 1);
        const c00 = cellIdxMap[cy0 * gridX + cx0];
        const c10 = cellIdxMap[cy0 * gridX + cx1];
        const c01 = cellIdxMap[cy1 * gridX + cx0];
        const c11 = cellIdxMap[cy1 * gridX + cx1];
        const nearSharpFeature =
          c00 === peltoIdx ||
          c10 === peltoIdx ||
          c01 === peltoIdx ||
          c11 === peltoIdx ||
          c00 === vesiIdx ||
          c10 === vesiIdx ||
          c01 === vesiIdx ||
          c11 === vesiIdx ||
          c00 === kallioIdx ||
          c10 === kallioIdx ||
          c01 === kallioIdx ||
          c11 === kallioIdx;

        const wobbleAmp = nearSharpFeature ? 0.14 : 0.62;
        const nX = (wobbleNoiseX.sample(wx / 42, wy / 42) - 0.5) * wobbleAmp;
        const nY = (wobbleNoiseY.sample(wx / 42 + 17.3, wy / 42 + 9.1) - 0.5) * wobbleAmp;

        const fx = Math.max(0, Math.min(gridX - 1.0001, baseGx + nX));
        const fy = Math.max(0, Math.min(gridY - 1.0001, baseGy + nY));

        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = Math.min(gridX - 1, x0 + 1);
        const y1 = Math.min(gridY - 1, y0 + 1);
        const tx = fx - x0;
        const ty = fy - y0;

        weights.fill(0);
        weights[cellIdxMap[y0 * gridX + x0]] += (1 - tx) * (1 - ty);
        weights[cellIdxMap[y0 * gridX + x1]] += tx * (1 - ty);
        weights[cellIdxMap[y1 * gridX + x0]] += (1 - tx) * ty;
        weights[cellIdxMap[y1 * gridX + x1]] += tx * ty;

        let bestIdx = 0;
        let bestW = -1;
        for (let k = 0; k < weights.length; k++) {
          if (weights[k] > bestW) {
            bestW = weights[k];
            bestIdx = k;
          }
        }

        const rgb = paletteArr[bestIdx];

        // Hienovarainen luode-kaakko -rinnevarjostus (MML rinnevarjostus; vesi täysin tasaisena)
        let hillDelta = 0;
        if (bestIdx !== vesiIdx) {
          const eL = this.sampleElevationGrid(elevation, gridX, gridY, baseGx - 0.5, baseGy);
          const eR = this.sampleElevationGrid(elevation, gridX, gridY, baseGx + 0.5, baseGy);
          const eU = this.sampleElevationGrid(elevation, gridX, gridY, baseGx, baseGy - 0.5);
          const eD = this.sampleElevationGrid(elevation, gridX, gridY, baseGx, baseGy + 0.5);
          const dzdx = (eR - eL) / cellSizeM;
          const dzdy = (eD - eU) / cellSizeM;
          hillDelta = Math.max(-13, Math.min(9, (-dzdx - dzdy) * 145));
        }

        const off = (py * texW + px) * 4;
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
    gridX: number,
    gridY: number,
    cellSizeM: number,
    scale: number,
    isSnow: boolean,
    waterPolygons: PolygonFeature[],
    rockPolygons: PolygonFeature[],
    palette: Record<NaturalTerrain, Rgb>
  ): void {
    const drawMaskContour = (
      target: NaturalTerrain,
      strokeStyle: string,
      lineWidth: number,
      dash: number[] | null
    ) => {
      const mask = new Float32Array(gridX * gridY);
      for (let gy = 0; gy < gridY; gy++) {
        for (let gx = 0; gx < gridX; gx++) {
          let sum = 0;
          let count = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = gy + dy;
            if (ny < 0 || ny >= gridY) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = gx + dx;
              if (nx < 0 || nx >= gridX) continue;
              const w = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1;
              if (naturalCells[ny * gridX + nx] === target) sum += w;
              count += w;
            }
          }
          mask[gy * gridX + gx] = sum / count;
        }
      }

      ctx.save();
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      const cellPx = cellSizeM * scale;
      this.appendMarchingSquares(ctx, mask, gridX, gridY, cellPx, 0.5 * cellPx, 0.48);
      ctx.stroke();
      ctx.restore();
    };

    // Pellon selkeä MML-reunaviiva (tummanruskea/oliivi)
    drawMaskContour('PELTO', isSnow ? '#8A7B56' : '#6A562C', 1.45, null);
    // Hakkuuaukean hienovarainen katkoreuna
    drawMaskContour('HAKKUU', isSnow ? 'rgba(130,122,90,0.45)' : 'rgba(135,118,68,0.58)', 1.0, [6, 5]);
    // Suon hienovarainen reunaraja
    drawMaskContour('SUO', isSnow ? 'rgba(72,135,168,0.42)' : 'rgba(54,122,158,0.48)', 0.9, [4, 4]);

    // Avokalliopaljastumat (vektoripolygonit aidolla kartalla tai maskikontuuri)
    if (rockPolygons.length > 0) {
      const rockPath = new Path2D();
      for (const poly of rockPolygons) {
        this.appendPolygonRings(rockPath, poly.rings, scale);
      }
      const rockRgb = palette.KALLIO;
      ctx.save();
      ctx.fillStyle = `rgba(${rockRgb[0]}, ${rockRgb[1]}, ${rockRgb[2]}, 0.72)`;
      ctx.fill(rockPath, 'evenodd');
      ctx.strokeStyle = isSnow ? 'rgba(98, 102, 100, 0.58)' : 'rgba(84, 88, 82, 0.62)';
      ctx.lineWidth = 0.9;
      ctx.stroke(rockPath);
      ctx.restore();
    } else {
      drawMaskContour('KALLIO', isSnow ? 'rgba(98,102,100,0.50)' : 'rgba(84,88,82,0.55)', 1.0, null);
    }

    // Järvet ja lammet: aidon karttapaketin vektoripolygonit (saaret huomioiden evenodd-säännöllä) tai Marching Squares
    if (waterPolygons.length > 0) {
      const waterPath = new Path2D();
      for (const poly of waterPolygons) {
        this.appendPolygonRings(waterPath, poly.rings, scale);
      }
      const wRgb = palette.VESI;
      ctx.save();
      ctx.fillStyle = `rgb(${wRgb[0]}, ${wRgb[1]}, ${wRgb[2]})`;
      ctx.fill(waterPath, 'evenodd');
      ctx.strokeStyle = isSnow ? '#2D88C8' : '#0B74C4';
      ctx.lineWidth = 1.65;
      ctx.lineJoin = 'round';
      ctx.stroke(waterPath);
      ctx.restore();
    } else {
      drawMaskContour('VESI', isSnow ? '#2D88C8' : '#0B74C4', 1.75, null);
    }
  }

  private renderSwampHatching(
    ctx: CanvasRenderingContext2D,
    naturalCells: NaturalTerrain[],
    gridX: number,
    gridY: number,
    cellSizeM: number,
    baseW: number,
    baseH: number,
    scaleX: number,
    scaleY: number,
    isSnow: boolean
  ): void {
    const rowStepPx = 8;
    const sampleStepPx = 6;

    const suoPath = new Path2D();
    const soistumaPath = new Path2D();

    for (let y = 4; y < baseH; y += rowStepPx) {
      const wy = y / scaleY;
      const gy = Math.max(0, Math.min(gridY - 1, Math.floor(wy / cellSizeM)));
      const rowIdx = Math.floor(y / rowStepPx);
      const rowPhase = (rowIdx % 2) * 10;

      let inSuoRun = false;
      let suoStart = 0;
      let inSoiRun = false;
      let soiStart = 0;

      for (let x = 0; x <= baseW; x += sampleStepPx) {
        const wx = x / scaleX;
        const gx = Math.max(0, Math.min(gridX - 1, Math.floor(wx / cellSizeM)));
        const cell = x < baseW ? naturalCells[gy * gridX + gx] : null;
        const isSuo = cell === 'SUO';
        const isSoi = cell === 'SOISTUMA' && rowIdx % 2 === 0;

        if (isSuo && !inSuoRun) {
          inSuoRun = true;
          suoStart = x;
        } else if (!isSuo && inSuoRun) {
          inSuoRun = false;
          this.appendDashedHorizSegment(suoPath, suoStart + 2, x - 2, y, rowPhase);
        }

        if (isSoi && !inSoiRun) {
          inSoiRun = true;
          soiStart = x;
        } else if (!isSoi && inSoiRun) {
          inSoiRun = false;
          this.appendDashedHorizSegment(soistumaPath, soiStart + 2, x - 2, y, rowPhase);
        }
      }
    }

    ctx.save();
    ctx.strokeStyle = isSnow ? 'rgba(54, 130, 168, 0.56)' : 'rgba(34, 118, 166, 0.68)';
    ctx.lineWidth = 1.25;
    ctx.stroke(suoPath);

    ctx.strokeStyle = isSnow ? 'rgba(54, 130, 168, 0.42)' : 'rgba(34, 118, 166, 0.50)';
    ctx.lineWidth = 1.1;
    ctx.stroke(soistumaPath);
    ctx.restore();
  }

  private appendDashedHorizSegment(
    target: Path2D | CanvasRenderingContext2D,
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
          target.moveTo(cur, y);
          target.lineTo(segEnd, y);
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
    gridX: number,
    gridY: number,
    cellSizeM: number,
    widthM: number,
    heightM: number,
    scaleX: number,
    scaleY: number,
    isSnow: boolean
  ): void {
    const rng = new SeededRandom(seed ^ 0x77119933);

    const taimikkoPath = new Path2D();
    const kuusikkoPath = new Path2D();
    const hakkuuPath = new Path2D();
    const rockPath = new Path2D();

    const spacingM = 36;
    for (let wyBase = 18; wyBase < heightM - 18; wyBase += spacingM) {
      for (let wxBase = 18; wxBase < widthM - 18; wxBase += spacingM) {
        const wx = wxBase + rng.range(-13, 13);
        const wy = wyBase + rng.range(-13, 13);
        const gx = Math.max(0, Math.min(gridX - 1, Math.floor(wx / cellSizeM)));
        const gy = Math.max(0, Math.min(gridY - 1, Math.floor(wy / cellSizeM)));
        const t = naturalCells[gy * gridX + gx];
        const px = wx * scaleX;
        const py = wy * scaleY;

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
        } else if (t === 'KALLIO' && rng.next() < 0.46) {
          // Avokallion hienovarainen kivimerkintä
          rockPath.moveTo(px - 2.4, py + 1.3);
          rockPath.lineTo(px - 0.2, py - 1.8);
          rockPath.lineTo(px + 2.4, py + 1.3);
        }

        // Jyrkemmät rinteet -> pieni MML-kivi/kalliopaljastuma-täplä
        if (gx > 1 && gx < gridX - 2 && gy > 1 && gy < gridY - 2) {
          if (t !== 'SUO' && t !== 'PELTO' && t !== 'VESI' && t !== 'KALLIO') {
            const slopeX = Math.abs(elevation[gy * gridX + gx + 1] - elevation[gy * gridX + gx - 1]);
            const slopeY = Math.abs(elevation[(gy + 1) * gridX + gx] - elevation[(gy - 1) * gridX + gx]);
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
    elevUpX: number,
    elevUpY: number,
    naturalCells: NaturalTerrain[],
    gridX: number,
    gridY: number,
    cellSizeM: number,
    widthM: number,
    heightM: number,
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
    const cellPx = (widthM / elevUpX) * scale;
    const offsetPx = 0.5 * cellPx;

    const minorPath = new Path2D();
    const majorPath = new Path2D();
    const labels: ContourLabel[] = [];

    for (let level = startLevel; level <= endLevel; level += 5) {
      const isMajor = level % 20 === 0;
      const targetPath = isMajor ? majorPath : minorPath;
      const collectLabel = isMajor ? ([] as ContourLabel[]) : null;

      this.appendMarchingSquares(
        targetPath,
        elevUp,
        elevUpX,
        elevUpY,
        cellPx,
        offsetPx,
        level,
        collectLabel,
        scale
      );

      if (collectLabel && collectLabel.length > 0) {
        // Valitse korkeintaan 2–4 hyvin erillään olevaa korkeuslukupaikkaa per pääkäyrä
        const maxPerLevel = widthM > 4000 ? 4 : 3;
        const step = Math.max(1, Math.floor(collectLabel.length / maxPerLevel));
        const picked: ContourLabel[] = [];
        for (let i = Math.floor(step * 0.4); i < collectLabel.length; i += step) {
          const cand = collectLabel[i];
          if (cand.wx < 160 || cand.wx > widthM - 160 || cand.wy < 160 || cand.wy > heightM - 160) {
            continue;
          }
          if (picked.every((p) => Math.hypot(p.wx - cand.wx, p.wy - cand.wy) > 650)) {
            picked.push(cand);
            if (picked.length >= maxPerLevel) break;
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
      const gx = Math.max(0, Math.min(gridX - 1, Math.floor(lbl.wx / cellSizeM)));
      const gy = Math.max(0, Math.min(gridY - 1, Math.floor(lbl.wy / cellSizeM)));
      const bg = palette[naturalCells[gy * gridX + gx]];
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

  private renderDitches(
    ctx: CanvasRenderingContext2D,
    ditches: PolylineFeature[],
    scale: number,
    isSnow: boolean
  ): void {
    if (ditches.length === 0) return;
    const thinPath = new Path2D();
    const mainPath = new Path2D();
    let hasThin = false;
    let hasMain = false;

    for (const d of ditches) {
      if (d.points.length < 2) continue;
      if (d.widthM >= 5.3) {
        this.appendSmoothPolyline(mainPath, d.points, scale);
        hasMain = true;
      } else {
        this.appendSmoothPolyline(thinPath, d.points, scale);
        hasThin = true;
      }
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isSnow ? '#3A89C4' : '#1872B8';
    if (hasThin) {
      ctx.lineWidth = 1.85;
      ctx.stroke(thinPath);
    }
    if (hasMain) {
      ctx.lineWidth = 2.7;
      ctx.stroke(mainPath);
    }
    ctx.restore();
  }

  private renderRoads(
    ctx: CanvasRenderingContext2D,
    roads: PolylineFeature[],
    presetId: MapPresetId,
    isRealMapPack: boolean,
    scale: number,
    isSnow: boolean
  ): void {
    if (roads.length === 0) return;

    const farmPath = new Path2D();
    const forestPath = new Path2D();
    const highwayPath = new Path2D();
    let hasFarm = false;
    let hasForest = false;
    let hasHighway = false;

    for (const road of roads) {
      if (road.points.length < 2) continue;
      if (road.kind === 'PELTOTIE') {
        this.appendSmoothPolyline(farmPath, road.points, scale);
        hasFarm = true;
      } else if (road.kind === 'TIE') {
        this.appendSmoothPolyline(highwayPath, road.points, scale);
        hasHighway = true;
      } else if (
        !isRealMapPack &&
        (presetId === 'poyrysjarvi' || presetId === 'riihioja' || presetId === 'kangasmaki')
      ) {
        this.appendSmoothPolyline(highwayPath, road.points, scale);
        hasHighway = true;
      } else {
        this.appendSmoothPolyline(forestPath, road.points, scale);
        hasForest = true;
      }
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (hasFarm) {
      ctx.strokeStyle = '#3A2D21';
      ctx.lineWidth = 4.4;
      ctx.stroke(farmPath);
      ctx.strokeStyle = isSnow ? '#F3EAD4' : '#F2E3BE';
      ctx.lineWidth = 2.2;
      ctx.stroke(farmPath);
    }

    if (hasForest) {
      const isVillage = !isRealMapPack && presetId === 'peltokyla';
      ctx.strokeStyle = isVillage ? '#1D1814' : '#241D17';
      ctx.lineWidth = isVillage ? 7.4 : 6.0;
      ctx.stroke(forestPath);
      ctx.strokeStyle = isVillage
        ? isSnow
          ? '#F09751'
          : '#ED7D2B'
        : isSnow
        ? '#E6B770'
        : '#E5A346';
      ctx.lineWidth = isVillage ? 4.6 : 3.6;
      ctx.stroke(forestPath);
    }

    if (hasHighway) {
      ctx.strokeStyle = '#1D1614';
      ctx.lineWidth = 7.6;
      ctx.stroke(highwayPath);
      ctx.strokeStyle = isSnow ? '#E36B58' : '#D63826';
      ctx.lineWidth = 4.8;
      ctx.stroke(highwayPath);
    }

    ctx.restore();
  }

  private renderRailways(ctx: CanvasRenderingContext2D, railways: PolylineFeature[], scale: number): void {
    const linePath = new Path2D();
    const tiePath = new Path2D();
    const tieStepPx = 12;
    const halfTiePx = 3.6;

    for (const rw of railways) {
      if (rw.points.length < 2) continue;
      linePath.moveTo(rw.points[0].x * scale, rw.points[0].y * scale);
      let carryPx = 0;

      for (let i = 1; i < rw.points.length; i++) {
        const x0 = rw.points[i - 1].x * scale;
        const y0 = rw.points[i - 1].y * scale;
        const x1 = rw.points[i].x * scale;
        const y1 = rw.points[i].y * scale;
        linePath.lineTo(x1, y1);

        const segLen = Math.hypot(x1 - x0, y1 - y0);
        if (segLen < 1e-3) continue;
        const nx = -(y1 - y0) / segLen;
        const ny = (x1 - x0) / segLen;
        const ux = (x1 - x0) / segLen;
        const uy = (y1 - y0) / segLen;

        let d = carryPx;
        while (d <= segLen) {
          const tx = x0 + ux * d;
          const ty = y0 + uy * d;
          tiePath.moveTo(tx - nx * halfTiePx, ty - ny * halfTiePx);
          tiePath.lineTo(tx + nx * halfTiePx, ty + ny * halfTiePx);
          d += tieStepPx;
        }
        carryPx = d - segLen;
      }
    }

    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 4.2;
    ctx.stroke(linePath);
    ctx.strokeStyle = '#1E2429';
    ctx.lineWidth = 2.1;
    ctx.stroke(linePath);
    ctx.lineWidth = 1.4;
    ctx.stroke(tiePath);
    ctx.restore();
  }

  private renderBuildings(
    ctx: CanvasRenderingContext2D,
    buildings: PolygonFeature[],
    scale: number,
    isSnow: boolean
  ): void {
    const path = new Path2D();
    for (const b of buildings) {
      this.appendPolygonRings(path, b.rings, scale);
    }
    ctx.save();
    ctx.fillStyle = isSnow ? '#332922' : '#261E18';
    ctx.fill(path, 'evenodd');
    ctx.strokeStyle = '#120E0B';
    ctx.lineWidth = 0.8;
    ctx.stroke(path);
    ctx.restore();
  }

  private appendPolygonRings(target: Path2D, rings: Vec2[][], scale: number): void {
    for (const ring of rings) {
      if (ring.length < 3) continue;
      target.moveTo(ring[0].x * scale, ring[0].y * scale);
      for (let i = 1; i < ring.length; i++) {
        target.lineTo(ring[i].x * scale, ring[i].y * scale);
      }
      target.closePath();
    }
  }

  private appendMarchingSquares(
    target: Path2D | CanvasRenderingContext2D,
    grid: Float32Array,
    nx: number,
    ny: number,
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

    for (let gy = 0; gy < ny - 1; gy++) {
      const yTop = gy * cellPx + offsetPx;
      const yBot = yTop + cellPx;
      const row0 = gy * nx;
      const row1 = (gy + 1) * nx;

      for (let gx = 0; gx < nx - 1; gx++) {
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

  private appendSmoothPolyline(target: Path2D, points: Vec2[], scale: number): void {
    if (points.length === 0) return;
    target.moveTo(points[0].x * scale, points[0].y * scale);
    if (points.length === 2) {
      target.lineTo(points[1].x * scale, points[1].y * scale);
      return;
    }
    for (let i = 1; i < points.length - 1; i++) {
      const xc = (points[i].x + points[i + 1].x) * 0.5 * scale;
      const yc = (points[i].y + points[i + 1].y) * 0.5 * scale;
      target.quadraticCurveTo(points[i].x * scale, points[i].y * scale, xc, yc);
    }
    const last = points[points.length - 1];
    target.lineTo(last.x * scale, last.y * scale);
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
    const drawW = engine.map.widthM * cam.pxPerMeter;
    const drawH = engine.map.heightM * cam.pxPerMeter;
    ctx.drawImage(this.baseCanvas, topLeft.x, topLeft.y, drawW, drawH);

    // 1b. Terävät karttanimistöt (MML-typografia valkoisella reunuksella ruututarkkuudella)
    this.renderMapLabels(ctx, width, height, engine, worldToScreen, cam.pxPerMeter);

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
    width: number,
    height: number,
    engine: SimulationEngine,
    worldToScreen: (wx: number, wy: number) => Vec2,
    pxPerMeter: number
  ): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    const baseSize = Math.max(10, Math.min(13.5, 9.5 + pxPerMeter * 3.2));
    const placedBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
    const collides = (x0: number, y0: number, x1: number, y1: number): boolean =>
      placedBoxes.some((b) => x0 < b.x1 && x1 > b.x0 && y0 < b.y1 && y1 > b.y0);

    // Järjestä tärkeimmät paikat ensin, jotta MML-nimistö ei mene päällekkäin
    const sortedPlaces =
      engine.map.places.length > 20
        ? [...engine.map.places].sort((a, b) => (b.importance ?? 160) - (a.importance ?? 160))
        : engine.map.places;

    // Maastopaikkojen nimet MML-tyyliin
    for (const place of sortedPlaces) {
      const sp = worldToScreen(place.pos.x, place.pos.y);
      if (sp.x < -140 || sp.x > width + 140 || sp.y < -60 || sp.y > height + 60) {
        continue;
      }

      const imp = place.importance ?? 165;
      if (pxPerMeter < 0.24 && imp < 185) continue;
      if (pxPerMeter < 0.34 && imp < 155) continue;

      const sizeAdjust = imp >= 220 ? 1.5 : imp <= 145 ? -1.0 : 0;
      const fontPx = Math.max(9.5, Math.round(baseSize + sizeAdjust));
      let label = place.name;

      if (place.kind === 'VESI') {
        ctx.font = `italic 700 ${fontPx}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#0A64B0';
      } else if (place.kind === 'SUO') {
        ctx.font = `italic 600 ${fontPx}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#15527C';
      } else if (place.kind === 'PELTO') {
        ctx.font = `600 ${Math.max(9, fontPx - 0.5)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#4A3818';
      } else {
        ctx.font = `700 ${fontPx}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = '#1C241E';
        label = place.name.toUpperCase();
      }

      const tw = ctx.measureText(label).width;
      const padX = 8;
      const padY = 5;
      const bx0 = sp.x - tw * 0.5 - padX;
      const bx1 = sp.x + tw * 0.5 + padX;
      const by0 = sp.y - fontPx * 0.5 - padY;
      const by1 = sp.y + fontPx * 0.5 + padY;

      if (engine.map.places.length > 25 && collides(bx0, by0, bx1, by1)) {
        continue;
      }
      placedBoxes.push({ x0: bx0, y0: by0, x1: bx1, y1: by1 });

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

    // Teiden nimet suoraan tien suuntaisesti lähempänä zoomatessa (vältetään saman tien toistuvaa nimeämistä)
    if (pxPerMeter >= 0.36) {
      ctx.font = 'italic 600 10px "Plus Jakarta Sans", sans-serif';
      const labeledRoadPositions = new Map<string, Vec2[]>();

      for (const road of engine.map.roads) {
        if (!road.nameFi || road.points.length < 2) continue;

        let roadLen = 0;
        for (let i = 1; i < road.points.length; i++) {
          roadLen += Math.hypot(road.points[i].x - road.points[i - 1].x, road.points[i].y - road.points[i - 1].y);
        }
        if (roadLen < 120) continue;

        const midIdx = Math.floor(road.points.length * 0.45);
        const pA = road.points[Math.max(0, midIdx - 1)];
        const pB = road.points[Math.min(road.points.length - 1, midIdx + 1)];
        const sp = worldToScreen(road.points[midIdx].x, road.points[midIdx].y);
        if (sp.x < -80 || sp.x > width + 80 || sp.y < -40 || sp.y > height + 40) {
          continue;
        }

        const prevList = labeledRoadPositions.get(road.nameFi) ?? [];
        if (prevList.some((p) => Math.hypot(p.x - sp.x, p.y - sp.y) < 280)) {
          continue;
        }
        if (collides(sp.x - 42, sp.y - 14, sp.x + 42, sp.y + 4)) {
          continue;
        }
        prevList.push(sp);
        labeledRoadPositions.set(road.nameFi, prevList);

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
