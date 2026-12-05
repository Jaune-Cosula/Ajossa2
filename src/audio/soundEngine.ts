import { DogStateMode } from '../sim/types';

/**
 * Äänimoottori (Web Audio API).
 * Rakenteeltaan suunniteltu niin, että synteettisten väliaikaisäänien rinnalle tai tilalle
 * voidaan myöhemmin ladata oikeita ajokoiran haukkuäänitteitä (AudioBuffer).
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private enabled = true;
  private volume = 0.75;
  private externalBuffers = new Map<string, AudioBuffer>();
  private lastBarkAudioMs = 0;

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? this.volume : 0;
    this.masterGain.connect(this.ctx.destination);

    this.setupForestAmbience();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume : 0, this.ctx.currentTime, 0.08);
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  updateAmbience(windSpeedMs: number, rainIntensity: number): void {
    if (!this.ctx || !this.ambienceGain || !this.ambienceFilter) return;
    const windLevel = Math.min(0.11, 0.018 + windSpeedMs * 0.009 + rainIntensity * 0.04);
    this.ambienceGain.gain.setTargetAtTime(windLevel, this.ctx.currentTime, 0.4);
    const freq = 260 + windSpeedMs * 55 + rainIntensity * 450;
    this.ambienceFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.4);
  }

  /**
   * Mahdollisuus rekisteröidä oikeita äänitiedostoja tulevaisuudessa.
   */
  registerBarkSample(key: string, buffer: AudioBuffer): void {
    this.externalBuffers.set(key, buffer);
  }

  /**
   * Toistaa koiran haukun stereosuunnattuna etäisyyden, suunnan ja maastovaimennuksen mukaan.
   * Satunnaistaa hieman taajuutta ja kestoa, jotta haukku ei ole identtinen silmukka.
   */
  playDogBark(
    distToHunterM: number,
    bearingRad: number,
    propagationFactor: number,
    intensity: number,
    mode: DogStateMode,
    toneQuality = 0.72
  ): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') return;

    const perfNow = performance.now();
    if (perfNow - this.lastBarkAudioMs < 95) return;
    this.lastBarkAudioMs = perfNow;

    const now = this.ctx.currentTime;
    // Etäisyysvaimennus + maaston ja tuulen vaikutus
    const distAtten = Math.max(0, 1 - distToHunterM / 1350);
    const gainLevel = Math.min(0.65, Math.pow(distAtten, 1.35) * propagationFactor * (0.45 + intensity * 0.55));
    if (gainLevel < 0.015) return;

    // Stereosuuntaus karttanäkymän mukaan: itä = oikea (+1), länsi = vasen (-1)
    const pan = Math.max(-0.92, Math.min(0.92, Math.cos(bearingRad) * Math.min(1, distToHunterM / 140)));
    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, now);
    panner.connect(this.masterGain);

    // Kaukainen haukku vaimenee korkeilta taajuuksilta (maasto ja ilma suodattavat)
    const distFilter = this.ctx.createBiquadFilter();
    distFilter.type = 'lowpass';
    distFilter.frequency.setValueAtTime(Math.max(420, 2600 - distToHunterM * 1.7), now);
    distFilter.connect(panner);

    // Jos ulkoinen äänite on ladattu, käytä sitä
    const sample = this.externalBuffers.get(mode === 'YLOSOTTO' ? 'jump' : 'drive');
    if (sample) {
      const src = this.ctx.createBufferSource();
      src.buffer = sample;
      src.playbackRate.value = 0.94 + Math.random() * 0.12;
      const g = this.ctx.createGain();
      g.gain.value = gainLevel;
      src.connect(g);
      g.connect(distFilter);
      src.start(now);
      return;
    }

    // Synteettinen suomenajokoiran kaksois-/yksittäishaukku (formantti + rintaääni + sointuvuus)
    const isDouble =
      (mode === 'AJO' && Math.random() < 0.34 + toneQuality * 0.18) ||
      (mode === 'SEISONTAHAUKKU' && Math.random() < 0.55);
    const count = isDouble ? 2 : 1;

    for (let i = 0; i < count; i++) {
      const t0 = now + i * (0.17 + Math.random() * 0.05);
      const dur =
        mode === 'YLOSOTTO' || mode === 'SEISONTAHAUKKU'
          ? 0.11 + Math.random() * 0.03
          : 0.13 + toneQuality * 0.04 + Math.random() * 0.04;
      const baseFreq =
        (mode === 'YLOSOTTO' ? 285 : mode === 'SEISONTAHAUKKU' ? 270 : mode === 'HUKKATYOSKENTELY' ? 235 : 255) +
        (toneQuality - 0.7) * 26 +
        (Math.random() - 0.5) * 30;

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';

      osc1.frequency.setValueAtTime(baseFreq * 1.18, t0);
      osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.82, t0 + dur);
      osc2.frequency.setValueAtTime(baseFreq * 2.02, t0);
      osc2.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, t0 + dur);

      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(700 + toneQuality * 90 + Math.random() * 140, t0);
      formant.Q.setValueAtTime(2.2 + toneQuality * 1.1, t0);

      const env = this.ctx.createGain();
      const peak = gainLevel * (i === 0 ? 1 : 0.78);
      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + 0.018);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      osc1.connect(formant);
      osc2.connect(formant);
      formant.connect(env);
      env.connect(distFilter);

      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(t0 + dur + 0.02);
      osc2.stop(t0 + dur + 0.02);
    }
  }

  playHunterStep(terrainSpeedMult: number): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;
    const bufSize = Math.floor(this.ctx.sampleRate * 0.06);
    const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.35));
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = terrainSpeedMult > 1.1 ? 1100 : 620;
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  playShotgunBlast(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;

    // 1. Terävä haulikkolaukauksen pamaus (suodatettu kohina + metsäkaiku)
    const dur = 0.48;
    const len = Math.floor(sr * dur);
    const buffer = this.ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const crack = t < 0.03 ? 1.0 : Math.exp(-(t - 0.03) * 14);
      const echo = t > 0.14 ? 0.24 * Math.exp(-(t - 0.14) * 7.5) : 0;
      data[i] = (Math.random() * 2 - 1) * (crack + echo);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3800, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.36);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.55, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + dur);

    src.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    src.start(now);

    // 2. Matala rintaäänen isku laukauksen alussa
    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(125, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.14);

    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(0.4, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.17);
  }

  private setupForestAmbience(): void {
    if (!this.ctx || !this.masterGain) return;

    // 3 sekunnin suodatettu kohinapuskuri tuulen ja metsän huminaan
    const sr = this.ctx.sampleRate;
    const len = sr * 3;
    const buffer = this.ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    this.ambienceFilter = this.ctx.createBiquadFilter();
    this.ambienceFilter.type = 'lowpass';
    this.ambienceFilter.frequency.value = 340;

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0.028;

    src.connect(this.ambienceFilter);
    this.ambienceFilter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.masterGain);
    src.start();
  }
}
