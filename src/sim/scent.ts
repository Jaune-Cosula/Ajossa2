import { WORLD_SIZE_M } from './terrain';
import { HareSpecies, ScentNode, TerrainType, TrackInspectionResult, Vec2, WeatherPreset } from './types';
import { computeWeatherScentDecayMultiplier, TERRAIN_TABLE } from './weather';

export const SCENT_BUCKET_SIZE_M = 25;
export const SCENT_GRID_DIM = Math.ceil(WORLD_SIZE_M / SCENT_BUCKET_SIZE_M); // 120 x 120

export interface EvaluatedScentNode {
  node: ScentNode;
  effectiveStrength: number;
  ageSec: number;
  distM: number;
  driftedX: number;
  driftedY: number;
}

/**
 * Alueellisesti indeksoitu hajujälkisegmenttijärjestelmä.
 * Tallentaa jänisten jättämät hajujäljet 25m × 25m hakuruutuihin suorituskykyistä hakua varten.
 *
 * Mallin yksinkertaistukset (dokumentointi):
 * - Jäljet mallinnetaan diskreetteinä segmenttipisteinä (~4-6 m välein liikkuessa).
 * - Hajun haihtuminen on eksponentiaalinen ajan suhteen, skaalattuna maaston ja sään mukaan.
 * - Tuuli aiheuttaa kevyen hajupilven ajautumisen tuulen suuntaan (max ~14 m vanhemmilla jäljillä).
 */
export class ScentGrid {
  readonly gridX: number;
  readonly gridY: number;
  private buckets: ScentNode[][];
  private nextNodeId = 1;
  private allNodes: ScentNode[] = [];

  constructor(worldWidthM = WORLD_SIZE_M, worldHeightM = WORLD_SIZE_M) {
    this.gridX = Math.max(1, Math.ceil(worldWidthM / SCENT_BUCKET_SIZE_M));
    this.gridY = Math.max(1, Math.ceil(worldHeightM / SCENT_BUCKET_SIZE_M));
    this.buckets = Array.from({ length: this.gridX * this.gridY }, () => []);
  }

  clear(): void {
    for (let i = 0; i < this.buckets.length; i++) {
      this.buckets[i].length = 0;
    }
    this.allNodes.length = 0;
    this.nextNodeId = 1;
  }

  private bucketIndex(x: number, y: number): number {
    const bx = Math.max(0, Math.min(this.gridX - 1, Math.floor(x / SCENT_BUCKET_SIZE_M)));
    const by = Math.max(0, Math.min(this.gridY - 1, Math.floor(y / SCENT_BUCKET_SIZE_M)));
    return by * this.gridX + bx;
  }

  addNode(
    hareId: string,
    x: number,
    y: number,
    createdAtSec: number,
    terrain: TerrainType,
    isFlight: boolean,
    vx: number,
    vy: number,
    isBacktrack = false,
    strengthMult = 1.0,
    species: HareSpecies = 'METSAJANIS'
  ): ScentNode {
    const props = TERRAIN_TABLE[terrain];
    // Pakenevan jäniksen jäljessä on enemmän stressihajua ja tuoretta lämpöä, tiellä jälki tarttuu huonosti
    const baseStrength = (isFlight ? 1.18 : 0.72) * props.scentInitialMult * strengthMult;

    const node: ScentNode = {
      id: this.nextNodeId++,
      hareId,
      x,
      y,
      createdAtSec,
      baseStrength,
      terrain,
      isFlight,
      isBacktrack,
      vx,
      vy,
      species,
    };

    const idx = this.bucketIndex(x, y);
    this.buckets[idx].push(node);
    this.allNodes.push(node);
    return node;
  }

  /**
   * Laskee yksittäisen jälkisegmentin tämänhetkisen havaittavuuden.
   */
  evaluateNode(
    node: ScentNode,
    currentTimeSec: number,
    weather: WeatherPreset,
    paramDecayMult: number
  ): { strength: number; ageSec: number; driftedX: number; driftedY: number } {
    const ageSec = Math.max(0, currentTimeSec - node.createdAtSec);
    const props = TERRAIN_TABLE[node.terrain];
    const weatherDecay = computeWeatherScentDecayMultiplier(weather);

    // Puoliintumisaika peruskelissä ~75 min (4500 s) metsämaastossa, tiellä ~15-20 min
    const halfLifeSec = 4600 / (props.scentDecayMult * weatherDecay * paramDecayMult);
    const decay = Math.pow(0.5, ageSec / Math.max(120, halfLifeSec));

    // Aivan tuore jälki on erittäin voimakas, mutta ensimmäisten 15 minuutin jälkeen tasoittuu
    const freshnessBoost = ageSec < 120 ? 1.2 : 1.0;
    const strength = node.baseStrength * decay * freshnessBoost;

    // Tuulen aiheuttama lievä hajukartion ajautuminen
    const driftDist = Math.min(14, weather.windSpeedMs * 0.45 * Math.min(1, ageSec / 90));
    const driftedX = node.x + Math.cos(weather.windDirRad) * driftDist;
    const driftedY = node.y + Math.sin(weather.windDirRad) * driftDist;

    return { strength, ageSec, driftedX, driftedY };
  }

  /**
   * Hakee koiran hajuaistilla havaittavat jäljet annetulla säteellä.
   */
  queryScent(
    x: number,
    y: number,
    radiusM: number,
    currentTimeSec: number,
    weather: WeatherPreset,
    paramDecayMult: number,
    minStrength = 0.03
  ): EvaluatedScentNode[] {
    const minBx = Math.max(0, Math.floor((x - radiusM - 15) / SCENT_BUCKET_SIZE_M));
    const maxBx = Math.min(this.gridX - 1, Math.floor((x + radiusM + 15) / SCENT_BUCKET_SIZE_M));
    const minBy = Math.max(0, Math.floor((y - radiusM - 15) / SCENT_BUCKET_SIZE_M));
    const maxBy = Math.min(this.gridY - 1, Math.floor((y + radiusM + 15) / SCENT_BUCKET_SIZE_M));

    const results: EvaluatedScentNode[] = [];
    const r2 = radiusM * radiusM;

    for (let by = minBy; by <= maxBy; by++) {
      for (let bx = minBx; bx <= maxBx; bx++) {
        const bucket = this.buckets[by * this.gridX + bx];
        for (let i = 0; i < bucket.length; i++) {
          const node = bucket[i];
          const evalRes = this.evaluateNode(node, currentTimeSec, weather, paramDecayMult);
          if (evalRes.strength < minStrength) continue;

          const dx = evalRes.driftedX - x;
          const dy = evalRes.driftedY - y;
          const d2 = dx * dx + dy * dy;
          if (d2 <= r2) {
            results.push({
              node,
              effectiveStrength: evalRes.strength,
              ageSec: evalRes.ageSec,
              distM: Math.sqrt(d2),
              driftedX: evalRes.driftedX,
              driftedY: evalRes.driftedY,
            });
          }
        }
      }
    }

    return results;
  }

  /**
   * Siivoaa hyvin vanhat ja haihtuneet jäljet muistin pitämiseksi kevyenä.
   */
  pruneExpired(currentTimeSec: number, weather: WeatherPreset, paramDecayMult: number): void {
    const kept: ScentNode[] = [];
    for (let i = 0; i < this.buckets.length; i++) {
      this.buckets[i].length = 0;
    }
    for (let i = 0; i < this.allNodes.length; i++) {
      const node = this.allNodes[i];
      const { strength, ageSec } = this.evaluateNode(node, currentTimeSec, weather, paramDecayMult);
      if (strength >= 0.015 && ageSec < 12 * 3600) {
        kept.push(node);
      }
    }
    const areaScale = Math.max(1, (this.gridX * this.gridY) / (120 * 120));
    const maxNodes = Math.min(34000, Math.round(14000 * areaScale));
    let finalNodes = kept;
    if (kept.length > maxNodes) {
      // Säilytä jokaiselta eläimeltä tuorein osa yö- ja pakojäljistä ennen globaalia karsintaa
      const perHareReserve = 1200;
      const hareCounts = new Map<string, number>();
      const selected = new Uint8Array(kept.length);
      let remainingBudget = maxNodes;

      for (let i = kept.length - 1; i >= 0 && remainingBudget > 0; i--) {
        const hid = kept[i].hareId;
        const cnt = hareCounts.get(hid) ?? 0;
        if (cnt < perHareReserve) {
          selected[i] = 1;
          hareCounts.set(hid, cnt + 1);
          remainingBudget--;
        }
      }
      for (let i = kept.length - 1; i >= 0 && remainingBudget > 0; i--) {
        if (selected[i] === 0) {
          selected[i] = 1;
          remainingBudget--;
        }
      }
      finalNodes = [];
      for (let i = 0; i < kept.length; i++) {
        if (selected[i] === 1) finalNodes.push(kept[i]);
      }
    }
    for (let i = 0; i < finalNodes.length; i++) {
      const node = finalNodes[i];
      const idx = this.bucketIndex(node.x, node.y);
      this.buckets[idx].push(node);
    }
    this.allNodes = finalNodes;
  }

  exportSnapshot(): { nextNodeId: number; nodes: unknown[][] } {
    return {
      nextNodeId: this.nextNodeId,
      nodes: this.allNodes.map((n) => [
        n.id,
        n.hareId,
        Math.round(n.x * 10) / 10,
        Math.round(n.y * 10) / 10,
        Math.round(n.createdAtSec * 10) / 10,
        Math.round(n.baseStrength * 1000) / 1000,
        n.terrain,
        n.isFlight ? 1 : 0,
        n.isBacktrack ? 1 : 0,
        Math.round(n.vx * 1000) / 1000,
        Math.round(n.vy * 1000) / 1000,
        n.species ?? 'METSAJANIS',
      ]),
    };
  }

  importSnapshot(snapshot: { nextNodeId: number; nodes: unknown[][] }): void {
    this.clear();
    this.nextNodeId = Math.max(1, Number(snapshot.nextNodeId) || 1);
    for (const row of snapshot.nodes) {
      if (!Array.isArray(row) || row.length < 11) continue;
      const rawSp = row.length >= 12 ? String(row[11]) : 'METSAJANIS';
      const species: HareSpecies =
        rawSp === 'RUSAKKO' || rawSp === 'KETTU' || rawSp === 'SUPIKOIRA'
          ? rawSp
          : 'METSAJANIS';
      const node: ScentNode = {
        id: Number(row[0]),
        hareId: String(row[1]),
        x: Number(row[2]),
        y: Number(row[3]),
        createdAtSec: Number(row[4]),
        baseStrength: Number(row[5]),
        terrain: row[6] as TerrainType,
        isFlight: Boolean(row[7]),
        isBacktrack: Boolean(row[8]),
        vx: Number(row[9]),
        vy: Number(row[10]),
        species,
      };
      this.allNodes.push(node);
      this.buckets[this.bucketIndex(node.x, node.y)].push(node);
    }
  }

  getAllNodes(): readonly ScentNode[] {
    return this.allNodes;
  }

  forEachNodeInRect(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    visitor: (node: ScentNode) => void
  ): void {
    const pad = 20;
    const minBx = Math.max(0, Math.floor((minX - pad) / SCENT_BUCKET_SIZE_M));
    const maxBx = Math.min(this.gridX - 1, Math.floor((maxX + pad) / SCENT_BUCKET_SIZE_M));
    const minBy = Math.max(0, Math.floor((minY - pad) / SCENT_BUCKET_SIZE_M));
    const maxBy = Math.min(this.gridY - 1, Math.floor((maxY + pad) / SCENT_BUCKET_SIZE_M));

    for (let by = minBy; by <= maxBy; by++) {
      for (let bx = minBx; bx <= maxBx; bx++) {
        const bucket = this.buckets[by * this.gridX + bx];
        for (let i = 0; i < bucket.length; i++) {
          visitor(bucket[i]);
        }
      }
    }
  }

  /**
   * Metsästäjän suorittama visuaalinen jälkien tutkiminen lähimaastosta.
   * Palauttaa rajallista ja epätäydellistä tietoa tuoreudesta ja suunnasta.
   */
  inspectTracksNear(
    pos: Vec2,
    radiusM: number,
    currentTimeSec: number,
    weather: WeatherPreset,
    paramDecayMult: number
  ): TrackInspectionResult {
    const minBx = Math.max(0, Math.floor((pos.x - radiusM) / SCENT_BUCKET_SIZE_M));
    const maxBx = Math.min(this.gridX - 1, Math.floor((pos.x + radiusM) / SCENT_BUCKET_SIZE_M));
    const minBy = Math.max(0, Math.floor((pos.y - radiusM) / SCENT_BUCKET_SIZE_M));
    const maxBy = Math.min(this.gridY - 1, Math.floor((pos.y + radiusM) / SCENT_BUCKET_SIZE_M));

    let freshestNode: ScentNode | null = null;
    let freshestAge = Infinity;
    let count = 0;

    for (let by = minBy; by <= maxBy; by++) {
      for (let bx = minBx; bx <= maxBx; bx++) {
        const bucket = this.buckets[by * this.gridX + bx];
        for (const n of bucket) {
          const d = Math.hypot(n.x - pos.x, n.y - pos.y);
          if (d > radiusM) continue;
          const age = currentTimeSec - n.createdAtSec;
          const props = TERRAIN_TABLE[n.terrain];
          // Lumella ja tiellä jälki näkyy selvästi pidempään kuin kuivassa varvikossa
          const visBonus = weather.snowDepthCm >= 2 ? 1.5 : 0.65;
          const maxVisibleAge = 3600 * 8 * props.trackVisibility * visBonus;
          if (age <= maxVisibleAge && !this.isWashedByRain(age, weather)) {
            count++;
            if (age < freshestAge) {
              freshestAge = age;
              freshestNode = n;
            }
          }
        }
      }
    }

    if (!freshestNode || count === 0) {
      return {
        id: `inspect-${Math.round(currentTimeSec)}`,
        pos: { ...pos },
        timeSec: currentTimeSec,
        found: false,
        summaryFi: 'Maastossa ei erotu jäniksen jälkiä tällä kohdalla.',
        freshnessLabelFi: 'Ei havaintoa',
        directionHintFi: '—',
      };
    }

    // Metsästäjän rajallinen arvio tuoreudesta
    let freshnessLabelFi = 'Vanha yöjälki';
    if (freshestAge < 12 * 60) {
      freshnessLabelFi = 'Hyvin tuore jälki';
    } else if (freshestAge < 45 * 60) {
      freshnessLabelFi = 'Tuoreehko aamujälki';
    } else if (freshestAge < 3 * 3600) {
      freshnessLabelFi = 'Yöjälki';
    } else {
      freshnessLabelFi = 'Kulunut vanha jälki';
    }

    const angle = Math.atan2(freshestNode.vy, freshestNode.vx);
    const dirs = ['itään', 'kaakkoon', 'etelään', 'lounaaseen', 'länteen', 'luoteeseen', 'pohjoiseen', 'koilliseen'];
    const dirIdx = ((Math.round((angle * 180) / Math.PI / 45) % 8) + 8) % 8;
    const directionHintFi = count >= 3 ? `Kulku suuntaan ${dirs[dirIdx]}` : 'Risteäviä jälkiä, suunta epävarma';

    const terrainName = TERRAIN_TABLE[freshestNode.terrain].nameFi.toLowerCase();
    const clearPrintSurface =
      weather.snowDepthCm >= 2 || TERRAIN_TABLE[freshestNode.terrain].trackVisibility >= 0.78;
    let speciesHintFi: string | undefined;
    if (clearPrintSurface && freshestNode.species) {
      if (freshestNode.species === 'KETTU') {
        speciesHintFi = 'Suoraviivainen helminauhajälki (kettu)';
      } else if (freshestNode.species === 'SUPIKOIRA') {
        speciesHintFi = 'Pieni töpöttävä käpäläjälki kahden tassun parina (supikoira)';
      } else if (freshestNode.species === 'RUSAKKO') {
        speciesHintFi = 'Kapeampi, terävämpi käpäläjälki (rusakko)';
      } else {
        speciesHintFi = 'Leveä lumikenkäjälki (metsäjänis)';
      }
    }
    return {
      id: `inspect-${Math.round(currentTimeSec)}`,
      pos: { x: freshestNode.x, y: freshestNode.y },
      timeSec: currentTimeSec,
      found: true,
      summaryFi: `Löytyi ${count} jälkipainallusta (${terrainName}).`,
      freshnessLabelFi,
      directionHintFi,
      speciesHintFi,
    };
  }

  private isWashedByRain(ageSec: number, weather: WeatherPreset): boolean {
    if (weather.rainIntensity <= 0.2 || weather.snowDepthCm >= 2) return false;
    return ageSec > 3600 * (4 - weather.rainIntensity * 2.5);
  }
}
