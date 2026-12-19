import React, { createContext, useContext, useEffect, useState } from 'react';
import { Language } from './simTranslator';

export const LANG_STORAGE_KEY = 'ajossa_lang_v1';

interface TranslationDict {
  appSubtitle: string;
  tabLaunch: string;
  tabKennel: (count: number) => string;
  selectMapLabel: string;
  selectWeatherLabel: string;
  seedLabel: string;
  rollNewSeed: string;
  dayConditionsTitle: string;
  humidity: string;
  snowDepth: string;
  wind: string;
  rain: string;
  rainYes: string;
  rainNo: string;
  autoShootLabel: string;
  autoShootHint: string;
  chooseDogFromKennel: string;
  manageKennel: string;
  ageYearsShort: (age: number) => string;
  huntsAndDriveShort: (hunts: number, barkMin: number) => string;
  huntModeLabel: string;
  modeHuntBtn: string;
  modeTrialBtn: string;
  trialRulesSummary: string;
  resumeHuntBtn: string;
  startHuntBtn: (dogName: string) => string;
  startTrialBtn: (dogName: string) => string;

  // Kennel
  myKennelCount: (count: number) => string;
  selectedSuffix: string;
  kennelRowStats: (hunts: number, barkMin: number, harvests: number) => string;
  removeDogTitle: string;
  acquireDogTitle: string;
  traineeNamePlaceholder: string;
  renameDogTitle: string;
  saveNameTitle: string;
  cancelRenameTitle: string;
  addYoungTrainee: string;
  addYoungRussianTrainee: string;
  otherPresetDogs: string;
  selectForHunt: string;
  huntDiaryCount: (count: number) => string;
  kennelTotals: (km: string, barkMin: number) => string;
  noDiaryEntriesYet: string;
  diaryDriveMinutes: string;
  diaryJumps: string;
  diaryLosses: string;
  diaryHarvests: string;
  diaryDistance: string;
  unofficialBadge: string;
  diaryUnofficialNote: string;
  diaryTrialTag: string;
  kennelAjok1Count: (n: number) => string;
  kennelModalTitle: string;
  kennelModalSubtitle: string;
  closeBtn: string;
  saveTransferTitle: string;
  saveTransferHint: string;
  saveDogFileBtn: string;
  saveDogFileTitle: string;
  exportKennelFileBtn: string;
  importSaveFileBtn: string;
  loadGameFileBtn: string;
  saveHuntFileBtn: string;
  saveHuntFileTitle: string;
  importedDogNotice: (dogName: string, hunts: number, updated: boolean) => string;
  importedKennelNotice: (added: number, updated: number) => string;
  importedSessionNotice: (dogName: string, clock: string) => string;
  importedCareerNotice: (season: number, dateStr: string, dogsCount: number) => string;
  importInvalidFileError: string;
  saveSessionErrorNotice: string;
  importCollisionTitle: string;
  importCollisionDesc: (existingInfo: string, importedInfo: string) => string;
  importCollisionOverwriteBtn: string;
  importCollisionKeepBothBtn: string;
  importCollisionCancelBtn: string;
  importDogStatsShort: (name: string, hunts: number, latestDate: string) => string;

  // Career Mode (Uramoodi)
  playStyleLabel: string;
  playStyleSingle: string;
  playStyleCareer: string;
  careerSeasonHeader: (season: number, seasonLabel: string) => string;
  careerWeekLabel: (week: number, totalWeeks: number) => string;
  careerSeasonWindowHint: string;
  careerAugustTrainingHint: string;
  careerWeekForecastTitle: string;
  careerDaylightRange: (sunrise: string, sunset: string) => string;
  careerSeasonStatsLine: (hunts: number, trials: number, harvests: number, ajok1: number) => string;
  careerPastSeasonsTitle: (n: number) => string;
  careerPastSeasonRow: (season: number, seasonLabel: string, hunts: number, trials: number, ajok1: number, harvests: number) => string;
  careerExportBtn: string;
  careerResetBtn: string;
  careerResetConfirmBtn: string;
  careerResetCancelBtn: string;
  careerSeasonEndTitle: (season: number, seasonLabel: string) => string;
  careerSeasonEndDesc: (nextSeason: number, nextDateStr: string, dogsCount: number) => string;
  careerContinueNewSeasonBtn: (nextSeason: number) => string;
  careerWeekAdvancedNotice: (nextDateStr: string) => string;
  careerSeasonEndedNotice: (endedSeason: number, nextSeason: number, nextDateStr: string) => string;
  careerKennelBadge: (season: number, dateStr: string) => string;
  kennelModalTitleCareer: string;
  kennelModalSubtitleCareer: string;

  // Top Header & Controls
  headerConditions: (
    mapName: string,
    weatherName: string,
    tempStr: string,
    windDir: string,
    windSpeed: string,
    daylight: string
  ) => string;
  pauseLabel: string;
  guideBtn: string;
  guideBtnTitle: string;
  guideModalTitle: string;
  guideModalSubtitle: string;
  kennelDiaryHeaderBtn: string;
  kennelDiaryHeaderTitle: string;
  soundOn: string;
  soundMuted: string;
  muteTitle: string;
  unmuteTitle: string;
  devModeBtn: string;
  endDayBtn: string;
  endTrialBtn: string;

  // Map Tools & Hover
  zoomInTitle: string;
  zoomOutTitle: string;
  centerHunterTitle: string;
  centerDogGpsTitle: string;
  replayBarTitle: string;
  replayHares: string;
  replayDog: string;
  replayHunter: string;
  showSummaryBtn: string;
  newDayBtn: string;
  elevUnit: string;
  hoverPassPrefix: string;

  // Tabs & GPS Radar
  tabRadarControls: string;
  tabDevView: string;
  dogRadarTitle: (name: string) => string;
  dogLeashed: string;
  dogLoose: string;
  gpsDistance: string;
  gpsSpeed: string;
  barkInfo: string;
  silent: string;
  barkRateUnit: string;
  lastBarkAgo: (sec: number) => string;
  noBarks: string;
  dogDistanceTraveled: string;
  hunterDistance: (km: string) => string;
  barkingDriveMinutes: string;
  jumpsCountSub: (n: number) => string;
  dogBarksTotal: string;
  barksUnit: (n: number) => string;
  accumulatedBarkTime: string;

  // Bark Timeline
  barkHistoryTitle: string;
  peakLabel: (rate: number) => string;
  barkTimelineAria: string;
  barkHoverUnit: (rate: number) => string;
  barkLegend: string;

  // Field Actions & Pass Spots & Logs
  fieldActionsTitle: string;
  hunterMoving: string;
  hunterStill: string;
  mapClickActionLabel: string;
  toolMove: string;
  toolPass: string;
  toolMarker: string;
  defaultMarkerLabel: string;
  defaultMarkerNote: (x: number, y: number) => string;
  releaseDogBtn: string;
  recallAgainBtn: string;
  recallDogBtn: string;
  leashDogBtn: (canLeash: boolean) => string;
  inspectTracksBtn: string;
  holdStillBtn: string;
  trackSightingTitle: string;
  passSpotsTitle: (n: number) => string;
  passSightApprox: (m: number) => string;
  removePassTitle: string;
  observationsTitle: string;
  noObservationsYet: string;

  // Encounter Overlay & Baying Standoff
  encounterTitle: string;
  encounterTitleMountain: string;
  encounterTitleEuropean: string;
  encounterTitleFox: string;
  encounterTitleRaccoonDog: string;
  bayedAlertBadge: string;
  bayedBannerTitle: string;
  bayedBannerDesc: (dogName: string, distM: number) => string;
  dispatchRaccoonDogBtn: string;
  dispatchRaccoonDogNoGunBtn: string;
  releaseRaccoonDogBtn: string;
  coverOpen: string;
  coverHalf: string;
  coverDense: string;
  distanceLabel: string;
  terrainLabel: string;
  shooterLabel: string;
  shooterSteady: string;
  shooterMoving: string;
  assessmentLabel: string;
  dogInLineWarning: (distM: number) => string;
  shotOddsTitle: string;
  shotOddsBreakdown: (cleanPct: number, woundPct: number, missPct: number) => string;
  shotLongRangeWarn: string;
  autoShootWaiting: string;
  shootBtn: string;
  letPassBtn: string;

  // Day Summary Modal
  summaryTitle: string;
  summarySubtitle: string;
  summaryHuntingTime: string;
  summaryMapWeatherSeed: string;
  summaryDogDist: string;
  summaryHunterDist: string;
  summaryFreeSearch: string;
  summaryNightTrail: string;
  summaryJumps: string;
  summaryDriveTime: string;
  summaryBarkingDriveTime: string;
  summaryLosses: string;
  summarySightings: string;
  summaryShots: string;
  summaryHarvests: string;
  summaryHarvestBreakdown: (total: number, clean: number, wounded: number) => string;
  summarySpeciesBreakdown: (mountain: number, european: number, foxes?: number, raccoonDogs?: number) => string;
  summaryTotalBarks: string;
  summaryTotalBarksVal: (n: number) => string;
  summaryFatigue: string;
  pcsUnit: (n: number) => string;
  progressionTitle: (dogName: string) => string;
  progressionTestNotice: string;
  progressionUnofficialNotice: string;
  progressionTooShortNotice: string;
  progressionNoBreakthrough: string;
  inspectRoutesBtn: string;
  newHuntingDayBtn: string;

  // AJOK Field Trial (live HUD & Scorecard)
  trialPanelTitle: string;
  trialSearchBudget: string;
  trialHeatLabel: (n: 1 | 2) => string;
  trialActiveGap: string;
  trialMoveToHeat2Btn: string;
  trialMoveToHeat2Hint: string;
  trialFoxWarning: (min: number) => string;
  trialSupiPausedTitle: string;
  trialSupiPausedDesc: string;
  trialFaultPenaltyLive: (hakuPen: number, ajoPen: number) => string;
  trialScorecardTitle: string;
  trialPrizeLabel: string;
  trialTotalPoints: string;
  trialDrivePoints: string;
  trialSearchPoints: string;
  trialVoicePoints: string;
  trialDriveSkillPoints: string;
  trialSearchLoosePenalty: string;
  trialDriveLoosePenalty: string;
  trialOver5Losses: (n: number, min: number) => string;
  trialExtraRatingsTitle: string;
  trialAttrInto: string;
  trialAttrAudibility: string;
  trialAttrTone: string;
  trialAttrExpressive: string;
  trialAttrRoad: string;
  trialAttrLoss: string;
  trialAttrGeneral: string;
  trialJudgeNotesTitle: string;
  trialUnofficialNotice: string;

  // Developer Panel
  devDogAiState: string;
  devTrueSpeed: string;
  devFatigue: string;
  devPerceivedScents: string;
  devRecallActive: string;
  yes: string;
  no: string;
  devLossReason: (reason: string, sec: number) => string;
  devMapLayers: string;
  devShowScent: string;
  devShowHareRanges: string;
  devSimulatedHares: (n: number) => string;
  devStressSpeed: (stressPct: number, kmh: string) => string;
  devSimParams: string;
  devScentDecay: string;
  devDogNose: string;
  devBacktrackFreq: string;
  devGpsInterval: string;
  devTestScenarios: string;
  devTestScenariosSub: string;
  devAiLog: string;

  // Mobile HUD & Device Mode
  mobileSpeedBtnTitle: string;
  mobileMenuBtn: string;
  mobileDogBtn: string;
  mobileFieldBtn: string;
  mobileRadarBtn: string;
  mobileTabRadar: string;
  mobileTabField: string;
  mobileTabTrial: string;
  mobileTabDev: string;
  mobileLayoutSectionTitle: string;
  mobileLayoutAuto: (detectedMobile: boolean) => string;
  mobileLayoutMobile: string;
  mobileLayoutDesktop: string;
  mobileCloseMenu: string;
  mobileSwitchToMobileBtn: string;
  mobileTapToolHint: (toolLabel: string) => string;
  mobileHeat2ReadyShort: string;
}

const FI_DICT: TranslationDict = {
  appSubtitle: 'Suomalainen ajokoirametsästyssimulaattori · 3 × 3 – 5 × 5 km maastot',
  tabLaunch: 'Lähtö jahtiin',
  tabKennel: (count) => `Koiratarha & Päiväkirjat (${count})`,
  selectMapLabel: 'Valitse metsästysalue (kartta)',
  selectWeatherLabel: 'Valitse päivän sääolosuhde',
  seedLabel: 'Maaston ja yön siemenluku',
  rollNewSeed: 'Arvo uusi',
  dayConditionsTitle: 'Päivän olosuhteet',
  humidity: 'Ilmankosteus',
  snowDepth: 'Lumipeite',
  wind: 'Tuuli',
  rain: 'Sade',
  rainYes: 'Sadetta',
  rainNo: 'Poutaa',
  autoShootLabel: 'Automaattiampuminen',
  autoShootHint: 'Metsästäjä yrittää ampua riistan automaattisesti hyvän ja turvallisen hollipaikan tullessa.',
  chooseDogFromKennel: 'Valitse koira omasta tarhasta',
  manageKennel: 'Hallinnoi tarhaa →',
  ageYearsShort: (age) => `${age} v`,
  huntsAndDriveShort: (hunts, barkMin) => `${hunts} jahtia · ${barkMin} min ajoa`,
  huntModeLabel: 'Päivän muoto',
  modeHuntBtn: 'Metsästyspäivä',
  modeTrialBtn: 'Ajokoe (AJOK)',
  trialRulesSummary:
    'Virallinen AJOK-koe: 2 × 120 min ajoerää, yhteensä 240 min hakuaikaa. Ei asetta — haku, haukku, ajotaito, rehellisyys ja tieominaisuudet arvostellaan pöytäkirjalle.',
  resumeHuntBtn: 'Jatka nykyistä jahtia',
  startHuntBtn: (dogName) => `Aloita metsästyspäivä (${dogName})`,
  startTrialBtn: (dogName) => `Aloita ajokoe (${dogName})`,

  myKennelCount: (count) => `Oma koiratarha (${count})`,
  selectedSuffix: ' · valittu',
  kennelRowStats: (hunts, barkMin, harvests) => `${hunts} jahtia · ${barkMin} min ajoa · ${harvests} kaatoa`,
  removeDogTitle: 'Poista koira tarhasta',
  acquireDogTitle: 'Hanki koira tarhaan',
  traineeNamePlaceholder: 'Koiran nimi (tyhjä arpoo)',
  renameDogTitle: 'Nimeä koira uudelleen',
  saveNameTitle: 'Tallenna nimi',
  cancelRenameTitle: 'Peruuta',
  addYoungTrainee: 'Nuori koulutettava suomenajokoira',
  addYoungRussianTrainee: 'Nuori koulutettava venäjänajokoira',
  otherPresetDogs: 'Muut valmiit koirat:',
  selectForHunt: 'Valitse jahtiin',
  huntDiaryCount: (count) => `Jahtipäiväkirja (${count})`,
  kennelTotals: (km, barkMin) => `Yht. ${km} km · ${barkMin} min ajoa`,
  noDiaryEntriesYet:
    'Ei vielä kirjattuja jahtipäiviä. Päättyneet metsästyspäivät ja koiran kehitysaskeleet tallentuvat tänne automaattisesti.',
  diaryDriveMinutes: 'Ajominuutit',
  diaryJumps: 'Ylösotot',
  diaryLosses: 'Hukat',
  diaryHarvests: 'Kaadot',
  diaryDistance: 'Matka',
  unofficialBadge: 'Epävirallinen',
  diaryUnofficialNote: 'Kehittäjätila käytössä — ei kokemusta eikä saalista kirjattu.',
  diaryTrialTag: 'Ajokoe (AJOK)',
  kennelAjok1Count: (n) => `${n} × AJOK-1`,
  kennelModalTitle: 'Koiratarha ja jahtipäiväkirjat',
  kennelModalSubtitle: 'Tarkastele koirien sanallisia taitoja, kokemusta ja menneitä metsästyspäiviä.',
  closeBtn: 'Sulje',
  saveTransferTitle: 'Siirrä ja varmuuskopioi',
  saveTransferHint: 'Tallenna koulutettu koira tai tarha tiedostoon ja avaa se toisella koneella.',
  saveDogFileBtn: 'Tallenna koira',
  saveDogFileTitle: 'Tallenna tämä koira ja sen jahtipäiväkirja tiedostoon',
  exportKennelFileBtn: 'Tallenna koko tarha',
  importSaveFileBtn: 'Lataa tiedostosta (.json)',
  loadGameFileBtn: 'Lataa koira tai jahti (.json)',
  saveHuntFileBtn: 'Tallenna jahti',
  saveHuntFileTitle: 'Tallenna kesken oleva jahti ja koira tiedostoon',
  importedDogNotice: (dogName, hunts, updated) =>
    updated
      ? `Päivitettiin koira ${dogName} (${hunts} jahtia) tiedostosta.`
      : `Ladattiin koira ${dogName} (${hunts} jahtia) tarhaan.`,
  importedKennelNotice: (added, updated) =>
    `Tarha ladattu tiedostosta (${added} uutta, ${updated} päivitettyä koiraa).`,
  importedSessionNotice: (dogName, clock) =>
    `Jahti ladattu (${dogName}, klo ${clock}).`,
  importedCareerNotice: (season, dateStr, dogsCount) =>
    `Uramoodi ladattu (Kausi ${season}, ${dateStr}, ${dogsCount} koiraa).`,
  importInvalidFileError: 'Tiedostoa ei tunnistettu Ajossa-tallennustiedostoksi.',
  saveSessionErrorNotice: 'Automaattitallennus epäonnistui (selaimen tallennustila voi olla täynnä tai estetty). Suosittelemme tallentamaan jahdin tai koiran tiedostoon.',
  importCollisionTitle: 'Samalla tunnuksella oleva koira löytyy jo tarhasta',
  importCollisionDesc: (existingInfo, importedInfo) =>
    `Nykyinen tarhassa: ${existingInfo}. Tuotava tiedosto: ${importedInfo}. Haluatko päivittää nykyisen koiran vai tuoda sen uutena kopiona?`,
  importCollisionOverwriteBtn: 'Päivitä nykyinen',
  importCollisionKeepBothBtn: 'Tuo uutena kopiona',
  importCollisionCancelBtn: 'Peruuta',
  importDogStatsShort: (name, hunts, latestDate) =>
    latestDate ? `${name} (${hunts} jahtia, viimeisin ${latestDate})` : `${name} (${hunts} jahtia)`,

  playStyleLabel: 'Pelimuoto',
  playStyleSingle: 'Yksittäinen jahti',
  playStyleCareer: 'Uramoodi',
  careerSeasonHeader: (season, seasonLabel) => `Kausi ${season} (${seasonLabel})`,
  careerWeekLabel: (week, totalWeeks) => `Viikko ${week} / ${totalWeeks}`,
  careerSeasonWindowHint: 'Kausi 20.8.–helmikuun loppu · +1 viikko / päivä · koirat +1 v / kausi',
  careerAugustTrainingHint: '20.8.–31.8. koulutus- ja koekauden avaus (myös metsästyspäivä sallittu).',
  careerWeekForecastTitle: 'Tämän viikon sää ja valoisuus',
  careerDaylightRange: (sunrise, sunset) => `Valoisaa ${sunrise}–${sunset}`,
  careerSeasonStatsLine: (hunts, trials, harvests, ajok1) =>
    `Kaudella: ${hunts} jahtia · ${trials} koetta (${ajok1} AJOK-1) · ${harvests} saalista`,
  careerPastSeasonsTitle: (n) => `Aiemmat kaudet (${n})`,
  careerPastSeasonRow: (season, seasonLabel, hunts, trials, ajok1, harvests) =>
    `Kausi ${season} (${seasonLabel}): ${hunts} jahtia, ${trials} koetta (${ajok1} AJOK-1), ${harvests} saalista`,
  careerExportBtn: 'Tallenna ura',
  careerResetBtn: 'Aloita uusi ura',
  careerResetConfirmBtn: 'Vahvista uusi ura',
  careerResetCancelBtn: 'Peruuta',
  careerSeasonEndTitle: (season, seasonLabel) => `Kausi ${season} (${seasonLabel}) päättyi!`,
  careerSeasonEndDesc: (nextSeason, nextDateStr, dogsCount) =>
    `Helmikuu tuli täyteen. Kaikki uratarhan ${dogsCount} koiraa vanhenivat vuodella, ja kausi ${nextSeason} alkaa ${nextDateStr}.`,
  careerContinueNewSeasonBtn: (nextSeason) => `Aloita kausi ${nextSeason} (20.8.)`,
  careerWeekAdvancedNotice: (nextDateStr) =>
    `Uramoodi eteni viikon eteenpäin → Seuraava päivä: ${nextDateStr}.`,
  careerSeasonEndedNotice: (endedSeason, nextSeason, nextDateStr) =>
    `Kausi ${endedSeason} päättyi helmikuun loppuun! Koirat vanhenivat vuodella ja kausi ${nextSeason} alkaa ${nextDateStr}.`,
  careerKennelBadge: (season, dateStr) => `Uramoodi · Kausi ${season} · ${dateStr}`,
  kennelModalTitleCareer: 'Uratarha ja jahtipäiväkirjat',
  kennelModalSubtitleCareer: 'Uramoodin oma tarha: koirat ikääntyvät vuodella jokaisen kauden vaihtuessa.',

  headerConditions: (mapName, weatherName, tempStr, windDir, windSpeed, daylight) =>
    `${mapName} · ${weatherName} · ${tempStr} °C · Tuuli ${windDir.toLowerCase()} ${windSpeed} m/s · Valoisaa ${daylight}`,
  pauseLabel: 'Tauko',
  guideBtn: 'Ohjeet',
  guideBtnTitle: 'Avaa pelin kattavat ohjeet',
  guideModalTitle: 'Ajossa — Peliohjeet ja käsikirja',
  guideModalSubtitle: 'Pelimuodot, ajokoe, MML-kartta, riistalajit, koirarodut ja ampuminen',
  kennelDiaryHeaderBtn: 'Tarha & Päiväkirja',
  kennelDiaryHeaderTitle: 'Avaa koiratarha ja jahtipäiväkirjat',
  soundOn: 'Ääni',
  soundMuted: 'Mykkä',
  muteTitle: 'Mykistä äänet',
  unmuteTitle: 'Ota äänet käyttöön',
  devModeBtn: 'Kehittäjätila',
  endDayBtn: 'Lopeta päivä',
  endTrialBtn: 'Päätä koe',

  zoomInTitle: 'Lähennä',
  zoomOutTitle: 'Loitonna',
  centerHunterTitle: 'Keskitä metsästäjään',
  centerDogGpsTitle: 'Keskitä koiran GPS-pisteeseen',
  replayBarTitle: 'Reittien jälkianalyysi:',
  replayHares: 'Violetti = Metsäjänis · Meripihka = Rusakko · Oranssi = Kettu · Harmaa = Supi',
  replayDog: 'Punainen = Koiran reitti',
  replayHunter: 'Sininen = Metsästäjä',
  showSummaryBtn: 'Näytä yhteenveto',
  newDayBtn: 'Uusi päivä',
  elevUnit: 'm mpy',
  hoverPassPrefix: 'Passi: näkyvyys',

  tabRadarControls: 'Koiratutka & Toimet',
  tabDevView: 'Kehittäjänäkymä',
  dogRadarTitle: (name) => `Koiratutka · ${name}`,
  dogLeashed: 'Kytkettynä',
  dogLoose: 'Irti maastossa',
  gpsDistance: 'Etäisyys (GPS)',
  gpsSpeed: 'Nopeus (GPS)',
  barkInfo: 'Haukkutieto',
  silent: 'Hiljainen',
  barkRateUnit: 'h/min',
  lastBarkAgo: (sec) => `Viimeksi ${sec} s sitten`,
  noBarks: 'Ei haukkuja',
  dogDistanceTraveled: 'Koiran kulkema matka',
  hunterDistance: (km) => `Metsästäjä ${km} km`,
  barkingDriveMinutes: 'Ajominuutit (haukulla)',
  jumpsCountSub: (n) => `Ylösottoja ${n} kpl`,
  dogBarksTotal: 'Koiran haukut',
  barksUnit: (n) => `${n} kpl`,
  accumulatedBarkTime: 'Kertynyt haukkuaika',

  barkHistoryTitle: 'Haukkuhistoria (15 min)',
  peakLabel: (rate) => `Huippu ${rate} h/min`,
  barkTimelineAria: 'Koiran haukkutiheys viimeisen 15 minuutin ajalta',
  barkHoverUnit: (rate) => `${rate} haukkua/min`,
  barkLegend: 'Pun. = ajo · Ruusu = herättely',

  fieldActionsTitle: 'Toiminnot maastossa',
  hunterMoving: 'Liikkeessä',
  hunterStill: 'Paikallaan',
  mapClickActionLabel: 'Kartan klikkaustoiminto',
  toolMove: 'Siirry',
  toolPass: 'Passi',
  toolMarker: 'Merkintä',
  defaultMarkerLabel: 'Merkintä',
  defaultMarkerNote: (x, y) => `Karttapiste ${x}, ${y}`,
  releaseDogBtn: 'Päästä koira irti',
  recallAgainBtn: 'Kutsu uudelleen',
  recallDogBtn: 'Kutsu koiraa',
  leashDogBtn: (canLeash) => (canLeash ? 'Ota kiinni' : 'Ota kiinni (alle 28 m)'),
  inspectTracksBtn: 'Tutki jäljet',
  holdStillBtn: 'Odota paikallaan',
  trackSightingTitle: 'Jälkihavainto',
  passSpotsTitle: (n) => `Passipaikat (${n})`,
  passSightApprox: (m) => `näkö ~${m} m`,
  removePassTitle: 'Poista passipaikka',
  observationsTitle: 'Havainnot',
  noObservationsYet: 'Ei kirjattuja havaintoja vielä.',

  encounterTitle: 'Ampumatilanne · Riista hollilla',
  encounterTitleMountain: 'Ampumatilanne · Metsäjänis hollilla',
  encounterTitleEuropean: 'Ampumatilanne · Rusakko hollilla',
  encounterTitleFox: 'Ampumatilanne · Kettu hollilla',
  encounterTitleRaccoonDog: 'Ampumatilanne · Supikoira hollilla',
  bayedAlertBadge: 'Seisontahaukku',
  bayedBannerTitle: 'Supikoira seisontahaukussa!',
  bayedBannerDesc: (dogName, distM) =>
    `${dogName} pitää supikoiraa paikoillaan (${distM} m päässä). Voit lopettaa supin, päästää sen pois tai kutsua koiran luokse.`,
  dispatchRaccoonDogBtn: 'Lopeta supikoira',
  dispatchRaccoonDogNoGunBtn: 'Lopeta supikoira (ilman asetta)',
  releaseRaccoonDogBtn: 'Päästä supi pois',
  coverOpen: 'Avoin',
  coverHalf: 'Puolipeitteinen',
  coverDense: 'Tiheä suoja',
  distanceLabel: 'Etäisyys',
  terrainLabel: 'Maasto',
  shooterLabel: 'Ampuja',
  shooterSteady: 'Paikallaan (vakaa)',
  shooterMoving: 'Liikkeessä',
  assessmentLabel: 'Arvio',
  dogInLineWarning: (distM) => `Varoitus: Koira on lähellä ampumalinjaa (${distM} m riistasta).`,
  shotOddsTitle: 'Onnistumismahdollisuus',
  shotOddsBreakdown: (cleanPct, woundPct, missPct) => `Kaato ${cleanPct} % · Haavakko ${woundPct} % · Ohi ${missPct} %`,
  shotLongRangeWarn: 'Pitkä ampumamatka — odota lähemmäs jos riista tulee kohti.',
  autoShootWaiting: 'Automaattiampuminen päällä — odottaa hyvää hollipaikkaa.',
  shootBtn: 'Ammu (haulikko)',
  letPassBtn: 'Anna mennä',

  summaryTitle: 'Metsästyspäivän yhteenveto',
  summarySubtitle: 'Tarkastele koiran työskentelyä ja maastopäivän kulkua tai vertaa reittejä kartalla.',
  summaryHuntingTime: 'Metsästysaika',
  summaryMapWeatherSeed: 'Kartta, sää ja siemenluku',
  summaryDogDist: 'Koiran kulkema matka',
  summaryHunterDist: 'Metsästäjän kulkema matka',
  summaryFreeSearch: 'Vapaa haku',
  summaryNightTrail: 'Yöjäljen selvittäminen',
  summaryJumps: 'Ylösotot',
  summaryDriveTime: 'Aktiivinen ajoaika',
  summaryBarkingDriveTime: 'Ajominuutit (haukulla)',
  summaryLosses: 'Hukat (selvitetyt / kaikki)',
  summarySightings: 'Näköhavainnot riistasta',
  summaryShots: 'Ammutut laukaukset',
  summaryHarvests: 'Saalis (kaadot)',
  summaryHarvestBreakdown: (total, clean, wounded) => `${total} kpl (${clean} puhdasta, ${wounded} haavakkoa)`,
  summarySpeciesBreakdown: (mountain, european, foxes = 0, raccoonDogs = 0) => {
    const parts: string[] = [];
    if (mountain > 0) parts.push(`${mountain} metsäjänistä`);
    if (european > 0) parts.push(`${european} rusakkoa`);
    if (foxes > 0) parts.push(`${foxes} kettua`);
    if (raccoonDogs > 0) parts.push(`${raccoonDogs} supikoiraa`);
    return parts.length > 0 ? parts.join(', ') : `${mountain} metsäjänistä`;
  },
  summaryTotalBarks: 'Koiran haukkujen määrä',
  summaryTotalBarksVal: (n) => `${n} haukkua`,
  summaryFatigue: 'Koiran rasitus päivän lopussa',
  pcsUnit: (n) => `${n} kpl`,
  progressionTitle: (dogName) => `Koiran kehitys ja päiväkirja (${dogName})`,
  progressionTestNotice: 'Testitilanteen tuloksia ei kirjata koiratarhan päiväkirjaan.',
  progressionUnofficialNotice:
    'Kehittäjätila oli käytössä — päivältä ei kertynyt koiralle kokemusta eikä saalista kirjattu. Jahti merkittiin päiväkirjaan epävirallisena.',
  progressionTooShortNotice:
    'Jahti kirjattiin päiväkirjaan, mutta lyhyestä kestosta johtuen uusia taitokehityksiä ei vielä kertynyt.',
  progressionNoBreakthrough: 'Jahti kirjattiin koiran päiväkirjaan. Tällä kertaa ei tullut uusia läpimurtoja taidoissa.',
  inspectRoutesBtn: 'Tarkastele reittejä kartalla',
  newHuntingDayBtn: 'Uusi metsästyspäivä',

  trialPanelTitle: 'Ajokoe (AJOK) · Maastokortti',
  trialSearchBudget: 'Hakuaikaa jäljellä',
  trialHeatLabel: (n) => `${n}. erä`,
  trialActiveGap: 'Katkos / hukka',
  trialMoveToHeat2Btn: 'Siirry 2. erän maastoon',
  trialMoveToHeat2Hint: 'Koira on kytketty 1. erän jälkeen. Siirry uuteen maastonkohtaan ja laske koira irti 2. erään.',
  trialFoxWarning: (min) => `Kettuajoa ${min}/30 min`,
  trialSupiPausedTitle: 'Koe ja hakuaika pysäytetty · Seisontahaukku',
  trialSupiPausedDesc:
    'Mene koiran luo (< 28 m) lopettamaan tai päästämään supikoira pois, tai kutsu koira luokse.',
  trialFaultPenaltyLive: (hakuPen, ajoPen) => `Löysyysarvio: haku -${hakuPen} p · ajo -${ajoPen} p`,
  trialScorecardTitle: 'AJOK-koepöytäkirja',
  trialPrizeLabel: 'Palkinto',
  trialTotalPoints: 'Yhteispisteet',
  trialDrivePoints: 'Ajoaikapisteet (max 70)',
  trialSearchPoints: 'Haku (1–10)',
  trialVoicePoints: 'Haukku (1–10)',
  trialDriveSkillPoints: 'Ajotaito (1–10)',
  trialSearchLoosePenalty: 'Hakulöysyys (0–10)',
  trialDriveLoosePenalty: 'Ajolöysyys (0–10)',
  trialOver5Losses: (n, min) => `yli 5 min hukat: ${n} kpl (${min} min)`,
  trialExtraRatingsTitle: 'Lisäominaisuudet (1–5)',
  trialAttrInto: 'Metsästysinto',
  trialAttrAudibility: 'Haukun kuuluvuus',
  trialAttrTone: 'Haukun sointi',
  trialAttrExpressive: 'Haukun kertovuus',
  trialAttrRoad: 'Tie- ja estetyöskentely',
  trialAttrLoss: 'Hukkatyöskentely',
  trialAttrGeneral: 'Yleisvaikutus',
  trialJudgeNotesTitle: 'Tuomarin lausunto',
  trialUnofficialNotice:
    'Kehittäjätila oli käytössä — koetulosta ei kirjata viralliseksi palkinnoksi eikä koiralle kerry kokemusta.',

  devDogAiState: 'Koiran sisäinen tekoälytila',
  devTrueSpeed: 'Todellinen vauhti',
  devFatigue: 'Väsymys',
  devPerceivedScents: 'Havaitut jäljet',
  devRecallActive: 'Kutsu päällä',
  yes: 'Kyllä',
  no: 'Ei',
  devLossReason: (reason, sec) => `Hukan syy: ${reason} (${sec} s)`,
  devMapLayers: 'Karttatasot (kehittäjätila)',
  devShowScent: 'Näytä hajujäljet (voimakkuus ja ikä)',
  devShowHareRanges: 'Näytä elinalueet, makuut ja ketunluolat',
  devSimulatedHares: (n) => `Simuloidut riistaeläimet (${n} kpl)`,
  devStressSpeed: (stressPct, kmh) => `Stressi ${stressPct}% · ${kmh} km/h`,
  devSimParams: 'Simulaatioparametrit',
  devScentDecay: 'Hajun haihtumisnopeus',
  devDogNose: 'Koiran vainuherkkyys',
  devBacktrackFreq: 'Jäniksen paluuperätiheys',
  devGpsInterval: 'GPS-paikannusväli',
  devTestScenarios: 'Toistettavat testitilanteet',
  devTestScenariosSub: 'Lataa valmis siemenlukuasetelma tekoälyn arviointiin:',
  devAiLog: 'Tekoälyn tapahtumaloki',

  mobileSpeedBtnTitle: 'Valitse simulaation nopeus',
  mobileMenuBtn: 'Valikko',
  mobileDogBtn: 'Koira',
  mobileFieldBtn: 'Maasto',
  mobileRadarBtn: 'Tutka',
  mobileTabRadar: 'Tutka',
  mobileTabField: 'Passit & Loki',
  mobileTabTrial: 'Ajokoe',
  mobileTabDev: 'Kehitys',
  mobileLayoutSectionTitle: 'Käyttöliittymä',
  mobileLayoutAuto: (detectedMobile) =>
    detectedMobile ? 'Automaattinen (Mobiili)' : 'Automaattinen (Selain)',
  mobileLayoutMobile: 'Mobiili',
  mobileLayoutDesktop: 'Työpöytä',
  mobileCloseMenu: 'Sulje valikko',
  mobileSwitchToMobileBtn: 'Mobiilinäkymä',
  mobileTapToolHint: (toolLabel) => `Napauta karttaa: ${toolLabel}`,
  mobileHeat2ReadyShort: 'Siirry 2. erään',
};

const EN_DICT: TranslationDict = {
  appSubtitle: 'Finnish Hound Hare-Hunting Simulator · 3 × 3 – 5 × 5 km terrain',
  tabLaunch: 'Start Hunt',
  tabKennel: (count) => `Kennel & Diaries (${count})`,
  selectMapLabel: 'Select hunting area (map)',
  selectWeatherLabel: 'Select weather conditions',
  seedLabel: 'Terrain & night-phase seed',
  rollNewSeed: 'Randomize',
  dayConditionsTitle: 'Day Conditions',
  humidity: 'Humidity',
  snowDepth: 'Snow depth',
  wind: 'Wind',
  rain: 'Rain',
  rainYes: 'Rainy',
  rainNo: 'Dry',
  autoShootLabel: 'Auto-shoot',
  autoShootHint: 'Hunter automatically shoots when a good, hound-safe opportunity opens.',
  chooseDogFromKennel: 'Choose hound from your kennel',
  manageKennel: 'Manage kennel →',
  ageYearsShort: (age) => `${age} yr`,
  huntsAndDriveShort: (hunts, barkMin) => `${hunts} hunts · ${barkMin} min drive`,
  huntModeLabel: 'Session Mode',
  modeHuntBtn: 'Hunting Day',
  modeTrialBtn: 'Field Trial (AJOK)',
  trialRulesSummary:
    'Official AJOK trial: 2 × 120 min drive heats, 240 min total search budget. No firearm — search, voice, driving skill, honesty & road work are scored.',
  resumeHuntBtn: 'Resume current hunt',
  startHuntBtn: (dogName) => `Start Hunting Day (${dogName})`,
  startTrialBtn: (dogName) => `Start AJOK Trial (${dogName})`,

  myKennelCount: (count) => `Your Kennel (${count})`,
  selectedSuffix: ' · selected',
  kennelRowStats: (hunts, barkMin, harvests) => `${hunts} hunts · ${barkMin} min drive · ${harvests} bagged`,
  removeDogTitle: 'Remove hound from kennel',
  acquireDogTitle: 'Add hound to kennel',
  traineeNamePlaceholder: 'Hound name (blank = random)',
  renameDogTitle: 'Rename hound',
  saveNameTitle: 'Save name',
  cancelRenameTitle: 'Cancel',
  addYoungTrainee: 'Young trainee Finnish Hound',
  addYoungRussianTrainee: 'Young trainee Russian Hound',
  otherPresetDogs: 'Other preset hounds:',
  selectForHunt: 'Select for hunt',
  huntDiaryCount: (count) => `Hunt Diary (${count})`,
  kennelTotals: (km, barkMin) => `Total ${km} km · ${barkMin} min drive`,
  noDiaryEntriesYet:
    'No recorded hunts yet. Completed hunting days and hound skill progression are saved here automatically.',
  diaryDriveMinutes: 'Drive time',
  diaryJumps: 'Jumps',
  diaryLosses: 'Checks',
  diaryHarvests: 'Bagged',
  diaryDistance: 'Distance',
  unofficialBadge: 'Unofficial',
  diaryUnofficialNote: 'Dev Mode used — no experience or harvest recorded.',
  diaryTrialTag: 'AJOK Trial',
  kennelAjok1Count: (n) => `${n} × AJOK-1`,
  kennelModalTitle: 'Kennel & Hunt Diaries',
  kennelModalSubtitle: 'Review each hound’s verbal skill profile, experience, and past hunting days.',
  closeBtn: 'Close',
  saveTransferTitle: 'Transfer & Backup',
  saveTransferHint: 'Save a trained hound or your kennel to a file and open it on another computer.',
  saveDogFileBtn: 'Save hound',
  saveDogFileTitle: 'Save this hound and its hunt diary to a file',
  exportKennelFileBtn: 'Save whole kennel',
  importSaveFileBtn: 'Load from file (.json)',
  loadGameFileBtn: 'Load hound or hunt (.json)',
  saveHuntFileBtn: 'Save hunt',
  saveHuntFileTitle: 'Save current hunt and hound to a file',
  importedDogNotice: (dogName, hunts, updated) =>
    updated
      ? `Updated hound ${dogName} (${hunts} hunts) from file.`
      : `Loaded hound ${dogName} (${hunts} hunts) into kennel.`,
  importedKennelNotice: (added, updated) =>
    `Kennel loaded from file (${added} added, ${updated} updated).`,
  importedSessionNotice: (dogName, clock) =>
    `Hunt loaded (${dogName}, ${clock}).`,
  importedCareerNotice: (season, dateStr, dogsCount) =>
    `Career loaded (Season ${season}, ${dateStr}, ${dogsCount} hounds).`,
  importInvalidFileError: 'File could not be recognized as an Ajossa save file.',
  saveSessionErrorNotice: 'Autosave failed (browser storage may be full or restricted). Consider exporting your hunt or hound to a file.',
  importCollisionTitle: 'A hound with the same ID already exists in your kennel',
  importCollisionDesc: (existingInfo, importedInfo) =>
    `Current in kennel: ${existingInfo}. Imported file: ${importedInfo}. Do you want to update the existing hound or import as a separate copy?`,
  importCollisionOverwriteBtn: 'Update existing',
  importCollisionKeepBothBtn: 'Import as new copy',
  importCollisionCancelBtn: 'Cancel',
  importDogStatsShort: (name, hunts, latestDate) =>
    latestDate ? `${name} (${hunts} hunts, latest ${latestDate})` : `${name} (${hunts} hunts)`,

  playStyleLabel: 'Game Mode',
  playStyleSingle: 'Single Hunt',
  playStyleCareer: 'Career Mode',
  careerSeasonHeader: (season, seasonLabel) => `Season ${season} (${seasonLabel})`,
  careerWeekLabel: (week, totalWeeks) => `Week ${week} / ${totalWeeks}`,
  careerSeasonWindowHint: 'Season Aug 20 – end of Feb · +1 week / day · hounds +1 yr / season',
  careerAugustTrainingHint: 'Aug 20–31 early training & trial window (both hunting days & trials allowed).',
  careerWeekForecastTitle: 'This Week’s Weather & Daylight',
  careerDaylightRange: (sunrise, sunset) => `Daylight ${sunrise}–${sunset}`,
  careerSeasonStatsLine: (hunts, trials, harvests, ajok1) =>
    `This season: ${hunts} hunts · ${trials} trials (${ajok1} AJOK-1) · ${harvests} bagged`,
  careerPastSeasonsTitle: (n) => `Past Seasons (${n})`,
  careerPastSeasonRow: (season, seasonLabel, hunts, trials, ajok1, harvests) =>
    `Season ${season} (${seasonLabel}): ${hunts} hunts, ${trials} trials (${ajok1} AJOK-1), ${harvests} bagged`,
  careerExportBtn: 'Save Career',
  careerResetBtn: 'New Career',
  careerResetConfirmBtn: 'Confirm Reset',
  careerResetCancelBtn: 'Cancel',
  careerSeasonEndTitle: (season, seasonLabel) => `Season ${season} (${seasonLabel}) Complete!`,
  careerSeasonEndDesc: (nextSeason, nextDateStr, dogsCount) =>
    `February has ended. All ${dogsCount} hounds in your career kennel have aged by 1 year, and Season ${nextSeason} begins on ${nextDateStr}.`,
  careerContinueNewSeasonBtn: (nextSeason) => `Start Season ${nextSeason} (Aug 20)`,
  careerWeekAdvancedNotice: (nextDateStr) =>
    `Career calendar advanced 1 week → Next date: ${nextDateStr}.`,
  careerSeasonEndedNotice: (endedSeason, nextSeason, nextDateStr) =>
    `Season ${endedSeason} ended at the close of February! Hounds aged +1 year and Season ${nextSeason} begins ${nextDateStr}.`,
  careerKennelBadge: (season, dateStr) => `Career · Season ${season} · ${dateStr}`,
  kennelModalTitleCareer: 'Career Kennel & Hunt Diaries',
  kennelModalSubtitleCareer: 'Dedicated Career kennel: hounds age by 1 year at the end of every season.',

  headerConditions: (mapName, weatherName, tempStr, windDir, windSpeed, daylight) =>
    `${mapName} · ${weatherName} · ${tempStr} °C · Wind ${windDir.toLowerCase()} ${windSpeed} m/s · Daylight ${daylight}`,
  pauseLabel: 'Pause',
  guideBtn: 'Guide',
  guideBtnTitle: 'Open comprehensive game guide',
  guideModalTitle: 'Ajossa — Game Guide & Manual',
  guideModalSubtitle: 'Modes, AJOK trial rules, MML map, wildlife, breeds & shooting',
  kennelDiaryHeaderBtn: 'Kennel & Diary',
  kennelDiaryHeaderTitle: 'Open kennel and hunt diaries',
  soundOn: 'Sound',
  soundMuted: 'Muted',
  muteTitle: 'Mute audio',
  unmuteTitle: 'Enable audio',
  devModeBtn: 'Dev Mode',
  endDayBtn: 'End Day',
  endTrialBtn: 'End Trial',

  zoomInTitle: 'Zoom in',
  zoomOutTitle: 'Zoom out',
  centerHunterTitle: 'Center on hunter',
  centerDogGpsTitle: 'Center on hound GPS',
  replayBarTitle: 'Post-Hunt Route Analysis:',
  replayHares: 'Purple = Mtn hare · Amber = Eur hare · Orange = Fox · Slate = Raccoon dog',
  replayDog: 'Red = Hound route',
  replayHunter: 'Blue = Hunter',
  showSummaryBtn: 'Show summary',
  newDayBtn: 'New day',
  elevUnit: 'm asl',
  hoverPassPrefix: 'Stand: sight',

  tabRadarControls: 'GPS Collar & Actions',
  tabDevView: 'Developer View',
  dogRadarTitle: (name) => `GPS Collar · ${name}`,
  dogLeashed: 'On leash',
  dogLoose: 'Loose in field',
  gpsDistance: 'Distance (GPS)',
  gpsSpeed: 'Speed (GPS)',
  barkInfo: 'Barking',
  silent: 'Silent',
  barkRateUnit: 'b/min',
  lastBarkAgo: (sec) => `Last bark ${sec} s ago`,
  noBarks: 'No barks',
  dogDistanceTraveled: 'Hound distance',
  hunterDistance: (km) => `Hunter ${km} km`,
  barkingDriveMinutes: 'Drive time (with voice)',
  jumpsCountSub: (n) => `${n} jumps`,
  dogBarksTotal: 'Total barks',
  barksUnit: (n) => `${n}`,
  accumulatedBarkTime: 'Accumulated drive voice',

  barkHistoryTitle: 'Bark History (15 min)',
  peakLabel: (rate) => `Peak ${rate} b/min`,
  barkTimelineAria: 'Hound bark rate over the last 15 minutes',
  barkHoverUnit: (rate) => `${rate} barks/min`,
  barkLegend: 'Red = drive · Rose = cold trailing',

  fieldActionsTitle: 'Field Actions',
  hunterMoving: 'Moving',
  hunterStill: 'Stationary',
  mapClickActionLabel: 'Map click tool',
  toolMove: 'Move',
  toolPass: 'Stand',
  toolMarker: 'Marker',
  defaultMarkerLabel: 'Marker',
  defaultMarkerNote: (x, y) => `Map point ${x}, ${y}`,
  releaseDogBtn: 'Release hound',
  recallAgainBtn: 'Recall again',
  recallDogBtn: 'Recall hound',
  leashDogBtn: (canLeash) => (canLeash ? 'Leash hound' : 'Leash (within 28 m)'),
  inspectTracksBtn: 'Inspect tracks',
  holdStillBtn: 'Hold position',
  trackSightingTitle: 'Track Inspection',
  passSpotsTitle: (n) => `Stands (${n})`,
  passSightApprox: (m) => `sight ~${m} m`,
  removePassTitle: 'Remove stand',
  observationsTitle: 'Field Log',
  noObservationsYet: 'No observations recorded yet.',

  encounterTitle: 'Shot Opportunity · Quarry in Range',
  encounterTitleMountain: 'Shot Opportunity · Mountain Hare in Range',
  encounterTitleEuropean: 'Shot Opportunity · European Hare in Range',
  encounterTitleFox: 'Shot Opportunity · Red Fox in Range',
  encounterTitleRaccoonDog: 'Shot Opportunity · Raccoon Dog in Range',
  bayedAlertBadge: 'Baying alert',
  bayedBannerTitle: 'Raccoon dog held at bay!',
  bayedBannerDesc: (dogName, distM) =>
    `${dogName} is holding a raccoon dog at bay (${distM} m away). Dispatch it, chase it away, or recall the hound.`,
  dispatchRaccoonDogBtn: 'Dispatch raccoon dog',
  dispatchRaccoonDogNoGunBtn: 'Dispatch raccoon dog (no firearm)',
  releaseRaccoonDogBtn: 'Chase away / let go',
  coverOpen: 'Open',
  coverHalf: 'Partial cover',
  coverDense: 'Dense cover',
  distanceLabel: 'Distance',
  terrainLabel: 'Terrain',
  shooterLabel: 'Shooter',
  shooterSteady: 'Stationary (steady)',
  shooterMoving: 'Moving',
  assessmentLabel: 'Assessment',
  dogInLineWarning: (distM) => `Warning: Hound is near the line of fire (${distM} m from target).`,
  shotOddsTitle: 'Shot success probability',
  shotOddsBreakdown: (cleanPct, woundPct, missPct) => `Clean kill ${cleanPct}% · Wound ${woundPct}% · Miss ${missPct}%`,
  shotLongRangeWarn: 'Long range — wait for a closer shot if the quarry is approaching.',
  autoShootWaiting: 'Auto-shoot active — waiting for a clean shot.',
  shootBtn: 'Shoot (shotgun)',
  letPassBtn: 'Let pass',

  summaryTitle: 'Hunting Day Summary',
  summarySubtitle: 'Review the hound’s work and field metrics or inspect all routes on the map.',
  summaryHuntingTime: 'Hunting time',
  summaryMapWeatherSeed: 'Map, weather & seed',
  summaryDogDist: 'Hound distance covered',
  summaryHunterDist: 'Hunter distance covered',
  summaryFreeSearch: 'Free search',
  summaryNightTrail: 'Night trail work',
  summaryJumps: 'Jumps',
  summaryDriveTime: 'Active drive time',
  summaryBarkingDriveTime: 'Drive minutes (with voice)',
  summaryLosses: 'Checks (solved / total)',
  summarySightings: 'Wildlife sightings',
  summaryShots: 'Shots fired',
  summaryHarvests: 'Bagged (harvests)',
  summaryHarvestBreakdown: (total, clean, wounded) => `${total} (${clean} clean, ${wounded} wounded)`,
  summarySpeciesBreakdown: (mountain, european, foxes = 0, raccoonDogs = 0) => {
    const parts: string[] = [];
    if (mountain > 0) parts.push(`${mountain} mountain`);
    if (european > 0) parts.push(`${european} European`);
    if (foxes > 0) parts.push(`${foxes} fox`);
    if (raccoonDogs > 0) parts.push(`${raccoonDogs} raccoon dog`);
    return parts.length > 0 ? parts.join(', ') : `${mountain} mountain`;
  },
  summaryTotalBarks: 'Total hound barks',
  summaryTotalBarksVal: (n) => `${n} barks`,
  summaryFatigue: 'Hound fatigue at day end',
  pcsUnit: (n) => `${n}`,
  progressionTitle: (dogName) => `Hound Progression & Diary (${dogName})`,
  progressionTestNotice: 'Developer test scenario results are not recorded to the kennel diary.',
  progressionUnofficialNotice:
    'Dev Mode was enabled — no hound experience was gained and harvests were not recorded. Logged to the diary as unofficial.',
  progressionTooShortNotice:
    'Hunt was logged to the diary, though too brief for new skill progression.',
  progressionNoBreakthrough: 'Hunt logged to the diary. No new skill breakthroughs rolled this time.',
  inspectRoutesBtn: 'Inspect routes on map',
  newHuntingDayBtn: 'New Hunting Day',

  trialPanelTitle: 'AJOK Trial · Field Card',
  trialSearchBudget: 'Search budget left',
  trialHeatLabel: (n) => `Heat ${n}`,
  trialActiveGap: 'Active gap',
  trialMoveToHeat2Btn: 'Move to Heat 2 Sector',
  trialMoveToHeat2Hint: 'Hound leashed after Heat 1. Relocate to a fresh sector and release for Heat 2.',
  trialFoxWarning: (min) => `Fox drive ${min}/30 min`,
  trialSupiPausedTitle: 'Trial & search clock paused · Baying',
  trialSupiPausedDesc:
    'Walk within 28 m to dispatch or chase off the raccoon dog, or recall your hound.',
  trialFaultPenaltyLive: (hakuPen, ajoPen) => `Fault estimate: search -${hakuPen} · drive -${ajoPen}`,
  trialScorecardTitle: 'AJOK Trial Scorecard',
  trialPrizeLabel: 'Prize',
  trialTotalPoints: 'Total Score',
  trialDrivePoints: 'Drive time points (max 70)',
  trialSearchPoints: 'Search (1–10)',
  trialVoicePoints: 'Voice (1–10)',
  trialDriveSkillPoints: 'Driving skill (1–10)',
  trialSearchLoosePenalty: 'Search looseness (0–10)',
  trialDriveLoosePenalty: 'Drive looseness (0–10)',
  trialOver5Losses: (n, min) => `>5 min losses: ${n} (${min} min)`,
  trialExtraRatingsTitle: 'Extra Attributes (1–5)',
  trialAttrInto: 'Hunting drive',
  trialAttrAudibility: 'Voice audibility',
  trialAttrTone: 'Voice tone',
  trialAttrExpressive: 'Voice expressiveness',
  trialAttrRoad: 'Road & obstacle work',
  trialAttrLoss: 'Check work',
  trialAttrGeneral: 'General impression',
  trialJudgeNotesTitle: 'Judge Remarks',
  trialUnofficialNotice:
    'Dev Mode was active — trial result is unofficial and awards no official prize or experience.',

  devDogAiState: 'Hound internal AI state',
  devTrueSpeed: 'True speed',
  devFatigue: 'Fatigue',
  devPerceivedScents: 'Perceived scents',
  devRecallActive: 'Recall active',
  yes: 'Yes',
  no: 'No',
  devLossReason: (reason, sec) => `Loss cause: ${reason} (${sec} s)`,
  devMapLayers: 'Map layers (dev mode)',
  devShowScent: 'Show scent nodes (strength & age)',
  devShowHareRanges: 'Show home ranges, bedding & fox dens',
  devSimulatedHares: (n) => `Simulated wildlife (${n})`,
  devStressSpeed: (stressPct, kmh) => `Stress ${stressPct}% · ${kmh} km/h`,
  devSimParams: 'Simulation parameters',
  devScentDecay: 'Scent decay rate',
  devDogNose: 'Hound nose sensitivity',
  devBacktrackFreq: 'Hare backtrack frequency',
  devGpsInterval: 'GPS collar interval',
  devTestScenarios: 'Deterministic test scenarios',
  devTestScenariosSub: 'Load a preset seed & state to evaluate AI behavior:',
  devAiLog: 'AI event log',

  mobileSpeedBtnTitle: 'Select simulation speed',
  mobileMenuBtn: 'Menu',
  mobileDogBtn: 'Hound',
  mobileFieldBtn: 'Field',
  mobileRadarBtn: 'Radar',
  mobileTabRadar: 'Radar',
  mobileTabField: 'Stands & Log',
  mobileTabTrial: 'Trial',
  mobileTabDev: 'Dev',
  mobileLayoutSectionTitle: 'Interface Layout',
  mobileLayoutAuto: (detectedMobile) =>
    detectedMobile ? 'Auto (Mobile)' : 'Auto (Desktop)',
  mobileLayoutMobile: 'Mobile',
  mobileLayoutDesktop: 'Desktop',
  mobileCloseMenu: 'Close menu',
  mobileSwitchToMobileBtn: 'Mobile view',
  mobileTapToolHint: (toolLabel) => `Tap map: ${toolLabel}`,
  mobileHeat2ReadyShort: 'Move to Heat 2',
};

interface I18nContextValue {
  lang: Language;
  setLang: (next: Language) => void;
  t: TranslationDict;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'fi',
  setLang: () => {},
  t: FI_DICT,
});

function loadInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'fi') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'fi';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(loadInitialLanguage);

  const setLang = (next: Language) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'en'
        ? 'Ajossa – Finnish Hound Hare-Hunting Simulator'
        : 'Ajossa – Suomalainen ajokoirametsästyssimulaattori';
  }, [lang]);

  const t = lang === 'en' ? EN_DICT : FI_DICT;

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export const LanguageSwitcher: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { lang, setLang } = useI18n();
  return (
    <div
      className="flex items-center gap-0.5 rounded-lg border border-[#D4D9D2] bg-[#EFF2ED] p-0.5 text-xs font-semibold shrink-0"
      role="group"
      aria-label="Language / Kieli"
    >
      <button
        type="button"
        onClick={() => setLang('fi')}
        className={`rounded-md ${compact ? 'px-2 py-1' : 'px-2.5 py-1'} transition-colors whitespace-nowrap ${
          lang === 'fi' ? 'bg-white text-[#1A201C] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
        }`}
      >
        FI
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`rounded-md ${compact ? 'px-2 py-1' : 'px-2.5 py-1'} transition-colors whitespace-nowrap ${
          lang === 'en' ? 'bg-white text-[#1A201C] shadow-xs' : 'text-[#5A655E] hover:text-[#1A201C]'
        }`}
      >
        EN
      </button>
    </div>
  );
};
