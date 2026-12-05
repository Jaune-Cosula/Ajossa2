# PROJECT_MEMORY.md — Ajossa (Project State & Handoff Memory)

> **Purpose:** Persistent, compact project memory for **Ajossa**. When starting a new chat or resuming development later, instruct the assistant:
> *"Lue `PROJECT_MEMORY.md` ensin ja jatketaan siitä."*

---

## 1. Project Overview
- **Name:** Ajossa (`metadata.json` -> `Ajossa`)
- **Concept:** Realistic, challenging Finnish hound hunting simulator (*suomalainen ajokoirametsästyssimulaattori*) running client-side in the browser.
- **Languages:** Bilingual **Finnish (`fi`) & English (`en`)** UI + translated simulation logs (`src/i18n/index.tsx`, `src/i18n/simTranslator.ts`).
- **Philosophy:** Realistic scent physics, delayed GPS collar pings (not omniscient telemetry), subtle terrain reading, patient waiting/positioning, and authentic Finnish hound mechanics (night tracks, cold trailing, jump, drive, losses, backtracking, raccoon dog baying, fox denning).

---

## 2. Tech Stack, Scripts & Deployment
- **Core:** React 19 (`19.0.1`), TypeScript (`7.0.2`), Vite (`8.3.0`), Tailwind CSS v4 (`4.3.3`), `lucide-react`, `motion`.
- **Rendering & Audio:** Custom HTML5 2D Canvas (`src/render/mapRenderer.ts`) + synthesized Web Audio API soundscape & directional barks (`src/audio/soundEngine.ts`).
- **No external backend/DB:** All persistence is browser `localStorage` + portable `.json` export/import.
- **Commands (`package.json`):**
  - `npm run dev` — Vite dev server on port `3000`
  - `npm run build` — Production build to `dist/`
  - `npm run lint` — `tsc --noEmit`
- **GitHub Pages Ready:**
  - `vite.config.ts` sets `base: './'`.
  - `.github/workflows/deploy.yml` auto-builds & deploys `dist/` on push to `main` / `master`.

---

## 3. Codebase Architecture (`src/`)

| File | Responsibility |
| :--- | :--- |
| `src/App.tsx` | Main HUD, game loop (`FIXED_SIM_DT = 0.5s`), camera/map interaction, tools (`LIIKU`/`PASSI`/`MERKINTA`), sound & encounter integration, file export/import, `localStorage` autosave. |
| `src/sim/types.ts` | Core domain types (`TerrainType`, `HareSpecies`, `HareState`, `DogTraits`, `DogState`, `HuntingEncounter`, `DaySummary`, `HuntLogEntry`, `KennelDog`, etc.). |
| `src/sim/prng.ts` | Deterministic `SeededRandom` + 2D noise. |
| `src/sim/weather.ts` | 5 Finnish weather presets (`kuulas_syysaamu`, `ensilumi`, `sateinen_lokakuu`, `kirea_pakkanen`, `tuulinen_marraskuu`), `TERRAIN_TABLE`, clock formatting. |
| `src/sim/terrain.ts` | `WorldMap` (`3000 × 3000 m`, `15 × 15 m` grid + vectors). Two presets (`salokangas`, `peltokyla`). Roads, paths, ditches, elevation, cover/food/bedding, and helper queries (`findDitchRunPoint`, `findFieldEdgeRunPoint`, `findNearestDen`, etc.). |
| `src/sim/scent.ts` | `ScentGrid` indexed into `25 × 25 m` spatial cells; exponential terrain/weather scent decay + wind drift (`~14 m` max); hunter limited track inspection. |
| `src/sim/hareAi.ts` | Independent quarry AI for all 4 species (`METSAJANIS`, `RUSAKKO`, `KETTU`, `SUPIKOIRA`), including night feeding, bedding, jump, drive, backtracks (`PALUUPERA`), road running, fox ditch/field-edge/terrain-turn routing, fox denning (`LUOLASSA`), and raccoon dog exhaustion/baying (`SEISONNASSA`). |
| `src/sim/dogAi.ts` | Independent hound AI (`KYTKETTYNA`, `VAPAA_HAKU`, `YOJALJEN_SELVITYS`, `YLOSOTTO`, `AJO`, `HUKKA`, `HUKKATYOSKENTELY`, `HAUN_JATKAMINEN`, `PALUU`, `SEISONTAHAUKKU`), 4 hound presets (`Reki`, `Tähti`, `Vilkas`, `Kajo`), bark rate/audibility, predator drive (`petoverisyys`), quarry switching. |
| `src/sim/engine.ts` | Fixed-step `SimulationEngine`, pre-dawn night-trail pre-simulation, GPS collar interval pings, hunter movement & `computeHunterSightRange()`, shooting distance-only encounter window, `autoShoot`, `dispatchBayedAnimal`, `inspectTracksAt`, day summary & snapshot serialization (`EngineSnapshot`). |
| `src/sim/kennel.ts` | Kennel state (`reki` + `vilkas` starter dogs), `createYoungTraineeDog`, verbal skill ratings (`describeDogSkills`), skill progression & hunt diary recording (`isUnofficial` flag for Dev Mode). |
| `src/sim/saveFiles.ts` | Portable `.json` save/load (`ajossa-dog-v1`, `ajossa-kennel-v1`, `ajossa-session-v1`), validation/sanitization, ID-based kennel merge without duplicates. |
| `src/sim/scenarios.ts` | 8 deterministic developer test scenarios (`STANDARD_MORNING` .. `DOG_RETURN`). |
| `src/render/mapRenderer.ts` | Canvas rendering of Finnish terrain, contours, roads, ditches, fox dens, snow/night tints, hunter/pass/tracks, GPS pings/trail, and Dev Mode overlays (true quarry paths, scent heatmap, dog vision/scent). |
| `src/audio/soundEngine.ts` | Web Audio API forest ambiance + stereo-panned, distance- & terrain-attenuated dog barks + gunshot + dispatch shot. |
| `src/components/StartModal.tsx` | Hunt setup: map preset, weather preset, seed, dog selection from kennel, direct `.json` file import, kennel modal trigger, replay summary load. |
| `src/components/KennelModal.tsx` | Kennel & Progression view: verbal skill cards, hunt diary (`Epävirallinen` badge supported), train new pup, breed support (`suomenajokoira`, etc.), dog/kennel `.json` export & import. |
| `src/components/EncounterOverlay.tsx` | Live shooting/dispatch modal: distance-only closing (`<= 56 m`), hit/wound probability bar, shot safety indicator (dog behind/line warning), dispatch button for bayed raccoon dog, `autoShoot` toggle. |
| `src/components/DaySummaryModal.tsx` | End-of-day stats (species breakdown, drive/barking mins, solved losses, fatigue) + skill improvements + replay mode trigger. |
| `src/components/DeveloperPanel.tsx` | Dev Mode toggles (omniscient layers, 8 test scenarios, scent/nose/backtrack/GPS/hare-count sliders). |
| `src/components/BarkTimeline.tsx` | Recent bark-rate & GPS speed chart. |
| `src/i18n/index.tsx` & `simTranslator.ts` | Language switcher (`FI | EN`), static UI dictionary, dynamic translator for engine logs, weather/terrain/pass names. |

---

## 4. Implemented Gameplay & Simulation Mechanics

### Map & Environment
- **World:** `3 × 3 km` (`3000 × 3000 m`), 2 map presets:
  - `salokangas` (classic spruce/pine forest wilderness)
  - `peltokyla` (more open fields, ditches, farm tracks — favors brown hare & fox)
- **Terrain Types (11):** `KUUSIKKO`, `MANNIKKO`, `SEKAMETSA`, `TAIMIKKO`, `HAKKUU`, `PELTO`, `SUO`, `METSATIE`, `PELTOTIE`, `POLKU`, `OJA`.
- **Weather Presets (5):** Affect temperature, humidity, wind vector (scent drift + sound carry), rain (scent washout), snow depth (hare vs brown hare vs raccoon dog mobility), and daylight hours.

### Quarry Species (4)
1. **Metsäjänis (`METSAJANIS`):** Prefers spruce/thicket cover (`KUUSIKKO`, `TAIMIKKO`), strong snowshoes (minimal snow penalty), tighter home range, frequent loops & backtracks (`PALUUPERA`).
2. **Rusakko (`RUSAKKO`):** Prefers fields/edges (`PELTO`, `PELTOTIE`), uses roads & packed paths heavily (especially in snow since it sinks more), wider straighter runs, looser territory boundaries.
3. **Kettu (`KETTU`):** Rare (`0–1` per map), fast & straight-running; turns subtly (`±20°–48°`) on terrain transitions, rides ditches (`OJA`), field edges (`PELTO`), and short stretches of forest/field roads; seeks a den (`LUOLASSA`: earth den, rocky outcrop, or barn foundation — marked on map/dev) after sustained chase (`~300–450 s`). Can trigger quarry switch in high-`petoverisyys` hounds.
4. **Supikoira (`SUPIKOIRA`):** Occasional (`0` or `2` per map). Slow runner with strong scent (`1.75×` trail strength, `+30%` air-scent range), drains stamina rapidly, bogged down in snow (`0.42` min). Hound tracks/drives it faster (`1.22–1.32×`), quickly catches up, and the raccoon dog stops (`SEISONNASSA`) while the hound switches to **`SEISONTAHAUKKU`**. Hunter walks in and either dispatches it or hound grabs it if `petoverisyys` is high.

### Hound AI & Traits
- **Traits (`0..1`):** `experience`, `haunLaajuus`, `haunTehokkuus`, `jaljenvainu`, `ilmavainu`, `yojaljenSelvitys`, `ajonopeus`, `ajovarmuus`, `hukkatyoskentely`, `haukkuherkkyys`, `haukunKuuluvuus`, `metsastysinto`, `sitkeys`, `tottelevaisuus`, `yhteydenpito`, `kestavyys`, **`petoverisyys`** (predator drive: low ignores raccoon dog/fox; moderate bays raccoon dog; high actively chases/switches onto fox).
- **Verbal UI:** Kennel intentionally shows verbal Finnish/English assessments instead of raw decimals to keep immersion realistic.

### Shooting, Encounters & Auto-Shoot
- **Distance-Only Window:** Shooting encounter opens on visual sighting within close/medium range (`~56 m`) and stays open **without a countdown timer** — closes only when target moves `> 56 m` away, enters `LUOLASSA`, or is harvested.
- **Success Indicator:** Live calculated `cleanChance` / `woundChance` progress bar + `dogBehindLineDanger` safety check.
- **Auto-Shoot (`autoShoot`):** Optional setting (persisted in `ajossa_autoshoot_v1`); automatically takes a clean opportunity when close/high-probability or departing before passing `56 m`, respecting dog line safety.
- **Wounded Quarry:** Can collapse in cover (`isCollapsed`) for hound/hunter recovery.

### Progression, Dev Mode & Portable Saves
- **Kennel (`ajossa_kennel_v1`):** Tracks hunts, drive minutes, barking drive minutes, harvested counts, distance, and evolves traits organically after genuine hunts.
- **Dev Mode Unofficial Rule (`devModeUsedInHunt`):** If Dev Mode is enabled at any point during a hunt (or if running a test scenario), **no XP/trait gains and no official harvest tallies** are awarded; the hunt still logs to the diary marked **`Epävirallinen` / `Unofficial`**.
- **Portable `.json` Files (`src/sim/saveFiles.ts`):**
  - `ajossa-dog-v1` — Export/import a single trained dog + its diary/history.
  - `ajossa-kennel-v1` — Export/import full kennel.
  - `ajossa-session-v1` — Export/import an active/mid-hunt snapshot (`SavedSession`) + active dog so players can move sessions or dogs across computers.

---

## 5. Critical Invariants & Design Rules
1. **No Omniscient UI in Normal Mode:** Only Dev Mode reveals true hare paths, scent grid heatmaps, or real-time exact dog position outside GPS pings.
2. **Unified Hunter Sighting Logic:** `SimulationEngine.computeHunterSightRange()` is shared by `checkHunterHareSighting()` and `getVisibleHaresForHunter()` so anything rendered visually on the canvas for the hunter is also guaranteed to log in the Field Log (25s per-animal cooldown).
3. **Bilingual Parity:** Any new log string in `engine.ts` / `hareAi.ts` / `dogAi.ts` must have matching pattern/translation support in `src/i18n/simTranslator.ts`, and UI keys in `src/i18n/index.tsx`.
4. **No Native Popups:** Never use `window.alert` or `window.confirm` (iframe/UX constraint).
5. **LocalStorage Keys:**
   - `ajossa_kennel_v1`
   - `ajossa_active_session_v1`
   - `ajossa_autoshoot_v1`
   - `ajossa_lang_v1`

---

## 6. Current Status & Suggested Next Steps
- **Status as of 2026-12-05:** Clean compile (`npm run build`) and clean TypeScript lint (`tsc --noEmit`), zero known bugs. All recent features (brown hare, fox + ditch/field-edge/den behavior, raccoon dog + baying, predator drive trait, auto-shoot + hit odds, distance-only shooting window, Dev Mode unofficial diary rule, portable `.json` save/load, synced hunter sighting logs) are implemented and verified.
- **Natural Future Ideas (Backlog / If User Wants):**
  - *Ajokoe* (Finnish Hound Trial mode with official scoring, 120 min heat limits, *supi*-pause rule).
  - Real `.wav`/`.mp3` bark samples wired via `SoundEngine.registerBarkSample()`.
  - Multi-breed behavior differentiation (`venajanajokoira`, `beagle`, `mayrakoira` presets already exist as `DogBreedId` union in `types.ts` and can be expanded with breed-specific presets).
  - Additional map regions (e.g., northern fell/swamp terrain) or seasonal weather variations.
