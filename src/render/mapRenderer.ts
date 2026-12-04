import {
  getHareBehaviorLoc,
  getMarkerLabelLoc,
  getPassNameLoc,
  Language,
} from '../i18n/simTranslator';
import { SimulationEngine } from '../sim/engine';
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

const TERRAIN_COLORS: Record<TerrainType, string> = {
  KUUSIKKO: '#BDD1B0',
  MANNIKKO: '#DDE4C9',
  SEKAMETSA: '#CADBC0',
  TAIMIKKO: '#A5C199',
  HAKKUU: '#EDE6C2',
  PELTO: '#F1DB97',
  SUO: '#D3E1D8',
  METSATIE: '#D9A76A',
  PELTOTIE: '#CFAF82',
  POLKU: '#CEB68E',
  OJA: '#6CA1C2',
};

const SNOW_TERRAIN_COLORS: Record<TerrainType, string> = {
  KUUSIKKO: '#DCE5DE',
  MANNIKKO: '#EAEFE8',
  SEKAMETSA: '#E2EAE3',
  TAIMIKKO: '#CEDBCE',
  HAKKUU: '#F4F6F0',
  PELTO: '#F8F9F5',
  SUO: '#DFE9EA',
  METSATIE: '#D9C5A8',
  PELTOTIE: '#DFD2BD',
  POLKU: '#DFD9CC',
  OJA: '#7AA8C4',
};

/**
 * Suomalaisen maastokartan ja koiratutkan Canvas-piirtäjä.
 * Esirenderöi 3 × 3 km maastopohjan välimuistiin nopeaa zoomausta ja panorointia varten.
 */
export class MapRenderer {
  private baseCanvas: HTMLCanvasElement;
  private cachedSeed: number | null = null;
  private cachedMapId: MapPresetId | null = null;
  private cachedSnow: boolean | null = null;

  constructor() {
    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = 1200;
    this.baseCanvas.height = 1200;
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

    const scale = this.baseCanvas.width / WORLD_SIZE_M;
    const palette = isSnow ? SNOW_TERRAIN_COLORS : TERRAIN_COLORS;

    // 1. Maastosolut
    const cellPx = CELL_SIZE_M * scale;
    for (let gy = 0; gy < GRID_DIM; gy++) {
      for (let gx = 0; gx < GRID_DIM; gx++) {
        const t = engine.map.baseCells[gy * GRID_DIM + gx];
        ctx.fillStyle = palette[t];
        ctx.fillRect(gx * cellPx, gy * cellPx, cellPx + 0.6, cellPx + 0.6);

        // Suo-viivoitus, taimikkotäplät ja pelto-uurteet
        if (t === 'SUO' && (gx + gy) % 2 === 0) {
          ctx.fillStyle = isSnow ? 'rgba(92,135,152,0.22)' : 'rgba(67,118,125,0.28)';
          ctx.fillRect(gx * cellPx + 1, gy * cellPx + cellPx * 0.5, cellPx - 2, 1);
        } else if (t === 'TAIMIKKO' && (gx * 7 + gy * 13) % 5 === 0) {
          ctx.fillStyle = isSnow ? 'rgba(72,102,75,0.22)' : 'rgba(56,94,54,0.24)';
          ctx.beginPath();
          ctx.arc(gx * cellPx + cellPx * 0.5, gy * cellPx + cellPx * 0.5, 1.3, 0, Math.PI * 2);
          ctx.fill();
        } else if (t === 'PELTO' && gy % 2 === 0 && gx % 2 === 0) {
          ctx.fillStyle = isSnow ? 'rgba(180,188,176,0.18)' : 'rgba(176,145,62,0.16)';
          ctx.fillRect(gx * cellPx + 0.5, gy * cellPx + cellPx * 0.5, cellPx - 1, 0.8);
        }
      }
    }

    // 2. Korkeuskäyrät (5 m välein marching squares -approksimaationa)
    ctx.strokeStyle = isSnow ? 'rgba(130, 108, 84, 0.28)' : 'rgba(138, 98, 52, 0.30)';
    ctx.lineWidth = 0.9;
    const contourInterval = 5;
    for (let gy = 0; gy < GRID_DIM - 1; gy++) {
      for (let gx = 0; gx < GRID_DIM - 1; gx++) {
        const e0 = engine.map.elevation[gy * GRID_DIM + gx];
        const eR = engine.map.elevation[gy * GRID_DIM + gx + 1];
        const eD = engine.map.elevation[(gy + 1) * GRID_DIM + gx];
        const b0 = Math.floor(e0 / contourInterval);
        const bR = Math.floor(eR / contourInterval);
        const bD = Math.floor(eD / contourInterval);
        if (b0 !== bR || b0 !== bD) {
          ctx.beginPath();
          ctx.rect(gx * cellPx + cellPx * 0.4, gy * cellPx + cellPx * 0.4, 1.4, 1.4);
          ctx.stroke();
        }
      }
    }

    // 3. Ojat
    ctx.strokeStyle = '#4B89B0';
    ctx.lineWidth = 1.6;
    for (const d of engine.map.ditches) {
      ctx.beginPath();
      d.points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * scale, p.y * scale);
        else ctx.lineTo(p.x * scale, p.y * scale);
      });
      ctx.stroke();
    }

    // 4. Polut (katkoviiva)
    ctx.save();
    ctx.strokeStyle = '#6B553B';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    for (const path of engine.map.paths) {
      ctx.beginPath();
      path.points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * scale, p.y * scale);
        else ctx.lineTo(p.x * scale, p.y * scale);
      });
      ctx.stroke();
    }
    ctx.restore();

    // 5. Metsätiet ja peltotiet (reunaviiva + ajoura)
    for (const road of engine.map.roads) {
      const isFarmRoad = road.kind === 'PELTOTIE';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = isFarmRoad ? '#7A6345' : '#5F462A';
      ctx.lineWidth = isFarmRoad ? 3.5 : 4.6;
      ctx.beginPath();
      road.points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * scale, p.y * scale);
        else ctx.lineTo(p.x * scale, p.y * scale);
      });
      ctx.stroke();

      ctx.strokeStyle = isFarmRoad ? '#DFC79F' : '#E0AE6E';
      ctx.lineWidth = isFarmRoad ? 2.1 : 2.8;
      ctx.stroke();
    }

    // 6. Karttaruudukko (500 m jako)
    ctx.strokeStyle = 'rgba(28, 42, 34, 0.11)';
    ctx.lineWidth = 0.8;
    for (let m = 500; m < WORLD_SIZE_M; m += 500) {
      const px = m * scale;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, this.baseCanvas.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, px);
      ctx.lineTo(this.baseCanvas.width, px);
      ctx.stroke();
    }

    // 7. Maastopaikkojen nimet
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const place of engine.map.places) {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText(place.name, place.pos.x * scale + 0.8, place.pos.y * scale + 0.8);
      ctx.fillStyle = place.kind === 'SUO' ? '#2A5A64' : '#2C382E';
      ctx.fillText(place.name, place.pos.x * scale, place.pos.y * scale);
    }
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
    ctx.fillStyle = '#E5E8E2';
    ctx.fillRect(0, 0, width, height);

    const worldToScreen = (wx: number, wy: number): Vec2 => ({
      x: width / 2 + (wx - cam.centerX) * cam.pxPerMeter,
      y: height / 2 + (wy - cam.centerY) * cam.pxPerMeter,
    });

    // 1. Piirrä esirenderöity maastopohja
    const topLeft = worldToScreen(0, 0);
    const sizePx = WORLD_SIZE_M * cam.pxPerMeter;
    ctx.drawImage(this.baseCanvas, topLeft.x, topLeft.y, sizePx, sizePx);

    // 2. Kehittäjätilan tai jälkianalyysin tiedot
    if (opts.devMode || opts.replayMode) {
      this.renderDevAndReplayOverlays(ctx, engine, worldToScreen, cam.pxPerMeter, opts);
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
        for (let i = 1; i < track.length; i++) {
          const a = worldToScreen(track[i - 1].x, track[i - 1].y);
          const b = worldToScreen(track[i].x, track[i].y);
          const rate = track[i].barkRate;
          if (rate >= 18) {
            ctx.strokeStyle = 'rgba(220, 38, 38, 0.90)';
            ctx.lineWidth = 2.8;
          } else if (rate >= 4) {
            ctx.strokeStyle = 'rgba(225, 29, 72, 0.60)';
            ctx.lineWidth = 2.2;
          } else {
            ctx.strokeStyle = 'rgba(234, 88, 12, 0.62)';
            ctx.lineWidth = 1.8;
          }
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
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
      ctx.beginPath();
      engine.hunter.path.forEach((p, idx) => {
        const sp = worldToScreen(p.x, p.y);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.stroke();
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

  private renderDevAndReplayOverlays(
    ctx: CanvasRenderingContext2D,
    engine: SimulationEngine,
    worldToScreen: (wx: number, wy: number) => Vec2,
    pxPerMeter: number,
    opts: RenderOptions
  ): void {
    // Hajujäljet kehittäjätilassa
    if (opts.devMode && opts.showScentOverlay) {
      const nodes = engine.scent.getAllNodes();
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const { strength, ageSec, driftedX, driftedY } = engine.scent.evaluateNode(
          n,
          engine.timeSec,
          engine.weather,
          engine.params.scentDecayRateMult
        );
        if (strength < 0.03) continue;
        const p = worldToScreen(driftedX, driftedY);
        const alpha = Math.min(0.85, strength * 0.72);
        if (n.isBacktrack) {
          ctx.fillStyle = `rgba(217, 70, 239, ${alpha})`;
        } else if (n.isFlight && ageSec < 300) {
          ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
        } else if (ageSec < 1800) {
          ctx.fillStyle = `rgba(245, 158, 11, ${alpha})`;
        } else {
          ctx.fillStyle = `rgba(37, 99, 235, ${alpha * 0.75})`;
        }
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      }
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
        ctx.beginPath();
        h.nightPath.forEach((pt, idx) => {
          const spPt = worldToScreen(pt.x, pt.y);
          if (idx === 0) ctx.moveTo(spPt.x, spPt.y);
          else ctx.lineTo(spPt.x, spPt.y);
        });
        ctx.stroke();
      }

      // Päiväreitti (todellinen pakoreitti)
      if (h.truePath.length > 1) {
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        h.truePath.forEach((pt, idx) => {
          const spPt = worldToScreen(pt.x, pt.y);
          if (idx === 0) ctx.moveTo(spPt.x, spPt.y);
          else ctx.lineTo(spPt.x, spPt.y);
        });
        ctx.stroke();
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
      ctx.beginPath();
      engine.dog.truePath.forEach((pt, idx) => {
        const sp = worldToScreen(pt.x, pt.y);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.stroke();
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

    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.strokeStyle = 'rgba(26, 32, 28, 0.25)';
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
