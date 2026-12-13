/**
 * Siemenluvulla ohjattu deterministinen satunnaislukugeneraattori (Mulberry32)
 * sekä deterministinen 2D-kohina maaston korkeuskäyrien ja biotooppien luontiin.
 */
export class SeededRandom {
  private state: number;

  constructor(seed: number | string) {
    this.state = typeof seed === 'string' ? SeededRandom.hashString(seed) : (seed >>> 0) || 1;
  }

  getState(): number {
    return this.state >>> 0;
  }

  setState(state: number): void {
    this.state = (state >>> 0) || 1;
  }

  static hashString(str: string): number {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0 || 1;
  }

  /** Palauttaa tasaisesti jakautuneen luvun väliltä [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Palauttaa luvun väliltä [min, max) */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Palauttaa kokonaisluvun väliltä [min, max] */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Palauttaa normaalijakautuneen likiarvon (Box-Muller) */
  gaussian(mean = 0, stdDev = 1): number {
    const u1 = Math.max(1e-7, this.next());
    const u2 = this.next();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return mean + z * stdDev;
  }

  /** Palauttaa satunnaisen kulman radiaaneina [0, 2π) */
  angle(): number {
    return this.next() * Math.PI * 2;
  }

  /** Valitsee satunnaisen alkion taulukosta */
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }
}

/**
 * 2D-hilakohina siemenluvulla – käytetään maaston korkeuseroihin ja metsätyyppien klustereihin.
 */
export class ValueNoise2D {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed >>> 0;
  }

  private hash2(ix: number, iy: number): number {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(this.seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  private smoothstep(t: number): number {
    return t * t * (3 - 2 * t);
  }

  sample(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = this.smoothstep(x - ix);
    const fy = this.smoothstep(y - iy);

    const v00 = this.hash2(ix, iy);
    const v10 = this.hash2(ix + 1, iy);
    const v01 = this.hash2(ix, iy + 1);
    const v11 = this.hash2(ix + 1, iy + 1);

    const i1 = v00 + (v10 - v00) * fx;
    const i2 = v01 + (v11 - v01) * fx;
    return i1 + (i2 - i1) * fy;
  }

  fbm(x: number, y: number, octaves = 4, persistence = 0.5, lacunarity = 2.0): number {
    let total = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxVal = 0;

    for (let i = 0; i < octaves; i++) {
      total += this.sample(x * frequency, y * frequency) * amplitude;
      maxVal += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    return total / maxVal;
  }
}
