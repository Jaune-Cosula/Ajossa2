import React, { useRef, useState } from 'react';
import { BookOpen, Check, Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { LanguageSwitcher, useI18n } from '../i18n';
import {
  formatDurationLoc,
  getDogBreedLoc,
  getDogDescriptionLoc,
  getDogSkillsLoc,
  getExperienceLevelLoc,
  getWeatherNameFromFi,
  Language,
  translateSimText,
} from '../i18n/simTranslator';
import {
  CareerState,
  formatCareerDateLoc,
  getSeasonLabel,
} from '../sim/career';
import { DOG_PRESETS } from '../sim/dogAi';
import {
  createKennelDogFromTraits,
  createYoungTraineeDog,
  KennelState,
} from '../sim/kennel';
import {
  DogCollisionInfo,
  exportCareerToFile,
  exportDogToFile,
  exportKennelToFile,
  findDogCollisions,
  mergeImportedDogs,
  parseSaveFileText,
  SavedSession,
} from '../sim/saveFiles';
import { KennelDog } from '../sim/types';
import { formatClockTime } from '../sim/weather';

interface KennelBoardProps {
  kennel: KennelState;
  onUpdateKennel: (next: KennelState) => void;
  onSelectForHunt?: (dogId: string) => void;
  onImportSession?: (session: SavedSession, activeDog?: KennelDog) => void;
  onImportCareer?: (career: CareerState) => void;
  isCareerMode?: boolean;
  careerState?: CareerState;
  allowSelection?: boolean;
}

function formatDateLoc(ms: number, lang: Language, careerDateText?: string, careerSeason?: number): string {
  if (careerDateText) {
    const parts = careerDateText.split('.').map((n) => Number(n));
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      const formatted = formatCareerDateLoc({ day: parts[0], month: parts[1], year: parts[2] }, lang);
      return careerSeason ? (lang === 'en' ? `S${careerSeason} · ${formatted}` : `Kausi ${careerSeason} · ${formatted}`) : formatted;
    }
    return careerDateText;
  }
  try {
    return new Date(ms).toLocaleDateString(lang === 'en' ? 'en-US' : 'fi-FI', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export const KennelBoard: React.FC<KennelBoardProps> = ({
  kennel,
  onUpdateKennel,
  onSelectForHunt,
  onImportSession,
  onImportCareer,
  isCareerMode = false,
  careerState,
  allowSelection = true,
}) => {
  const { lang, t } = useI18n();
  const [inspectedId, setInspectedId] = useState<string>(kennel.selectedDogId);
  const [traineeNameInput, setTraineeNameInput] = useState<string>('');
  const [editingName, setEditingName] = useState<boolean>(false);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [fileFeedback, setFileFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingDogImport, setPendingDogImport] = useState<{
    kind: 'DOG' | 'KENNEL';
    dogs: KennelDog[];
    preferredSelectId?: string;
    collisions: DogCollisionInfo[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inspectedDog: KennelDog =
    kennel.dogs.find((d) => d.id === inspectedId) ?? kennel.dogs[0];

  const availablePresets = DOG_PRESETS.filter(
    (p) => !kennel.dogs.some((kd) => kd.id === (p.id ?? p.name) || kd.traits.name === p.name)
  );

  const handleAddPreset = (presetIdx: number) => {
    const preset = availablePresets[presetIdx];
    if (!preset) return;
    const newDog = createKennelDogFromTraits(preset, preset.id ?? preset.name.toLowerCase());
    const nextDogs = [...kennel.dogs, newDog];
    onUpdateKennel({
      dogs: nextDogs,
      selectedDogId: kennel.selectedDogId,
    });
    setInspectedId(newDog.id);
    setEditingName(false);
  };

  const handleAddYoungTrainee = (breedId: 'suomenajokoira' | 'venajanajokoira' = 'suomenajokoira') => {
    const newDog = createYoungTraineeDog(
      kennel.dogs.map((d) => d.traits.name),
      breedId,
      traineeNameInput
    );
    const nextDogs = [...kennel.dogs, newDog];
    onUpdateKennel({
      dogs: nextDogs,
      selectedDogId: kennel.selectedDogId,
    });
    setTraineeNameInput('');
    setInspectedId(newDog.id);
    setEditingName(false);
  };

  const handleCommitRename = () => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setEditingName(false);
      return;
    }
    const nextDogs = kennel.dogs.map((d) =>
      d.id === inspectedDog.id ? { ...d, traits: { ...d.traits, name: trimmed } } : d
    );
    onUpdateKennel({
      ...kennel,
      dogs: nextDogs,
    });
    setEditingName(false);
  };

  const handleRemoveDog = (dogId: string) => {
    if (kennel.dogs.length <= 1) return;
    const nextDogs = kennel.dogs.filter((d) => d.id !== dogId);
    const nextSelected = kennel.selectedDogId === dogId ? nextDogs[0].id : kennel.selectedDogId;
    onUpdateKennel({
      dogs: nextDogs,
      selectedDogId: nextSelected,
    });
    if (inspectedId === dogId) {
      setInspectedId(nextDogs[0].id);
    }
  };

  const applyDogImport = (
    kind: 'DOG' | 'KENNEL',
    dogs: KennelDog[],
    preferredSelectId: string | undefined,
    policy: 'OVERWRITE' | 'KEEP_BOTH'
  ) => {
    const res = mergeImportedDogs(kennel, dogs, preferredSelectId, policy);
    onUpdateKennel(res.nextKennel);
    setInspectedId(res.importedSelectedId);
    setPendingDogImport(null);
    if (kind === 'DOG') {
      setFileFeedback({
        ok: true,
        text: t.importedDogNotice(dogs[0].traits.name, dogs[0].huntsCount, res.updatedCount > 0),
      });
    } else {
      setFileFeedback({
        ok: true,
        text: t.importedKennelNotice(res.addedCount, res.updatedCount),
      });
    }
  };

  const describeDogForCollision = (dog: KennelDog) => {
    const latest = dog.history[0];
    const latestDate = latest
      ? formatDateLoc(latest.createdAtMs, lang, latest.careerDateText, latest.careerSeason)
      : '';
    return t.importDogStatsShort(dog.traits.name, dog.huntsCount, latestDate);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSaveFileText(text);
      if ('error' in parsed) {
        setFileFeedback({ ok: false, text: t.importInvalidFileError });
        return;
      }
      if (parsed.kind === 'DOG') {
        const collisions = findDogCollisions(kennel, [parsed.dog]);
        if (collisions.length > 0) {
          setPendingDogImport({
            kind: 'DOG',
            dogs: [parsed.dog],
            preferredSelectId: parsed.dog.id,
            collisions,
          });
          setFileFeedback(null);
          return;
        }
        applyDogImport('DOG', [parsed.dog], parsed.dog.id, 'OVERWRITE');
      } else if (parsed.kind === 'KENNEL') {
        const collisions = findDogCollisions(kennel, parsed.kennel.dogs);
        if (collisions.length > 0) {
          setPendingDogImport({
            kind: 'KENNEL',
            dogs: parsed.kennel.dogs,
            preferredSelectId: parsed.kennel.selectedDogId,
            collisions,
          });
          setFileFeedback(null);
          return;
        }
        applyDogImport('KENNEL', parsed.kennel.dogs, parsed.kennel.selectedDogId, 'OVERWRITE');
      } else if (parsed.kind === 'SESSION') {
        if (onImportSession) {
          onImportSession(parsed.session, parsed.activeDog);
        } else {
          setFileFeedback({ ok: false, text: t.importInvalidFileError });
        }
      } else if (parsed.kind === 'CAREER') {
        if (onImportCareer) {
          onImportCareer(parsed.career);
          setInspectedId(parsed.career.kennel.selectedDogId);
          setFileFeedback({
            ok: true,
            text: t.importedCareerNotice(
              parsed.career.seasonNumber,
              formatCareerDateLoc(parsed.career.currentDate, lang),
              parsed.career.kennel.dogs.length
            ),
          });
        } else {
          setFileFeedback({ ok: false, text: t.importInvalidFileError });
        }
      }
    } catch {
      setFileFeedback({ ok: false, text: t.importInvalidFileError });
    }
  };

  const skills = getDogSkillsLoc(inspectedDog.traits, lang);
  const dogDesc = getDogDescriptionLoc(inspectedDog.traits, lang);

  return (
    <div className="grid gap-5 md:grid-cols-[270px_1fr]">
      {/* Vasen sarake: Koiratarhan koirat ja rekrytointi */}
      <div className="space-y-4">
        {isCareerMode && careerState && (
          <div className="rounded-lg border border-[#2F5233]/35 bg-[#EDF3EE] px-3 py-2 text-xs text-[#234127]">
            <div className="font-semibold">
              {t.careerSeasonHeader(careerState.seasonNumber, getSeasonLabel(careerState.seasonStartYear))}
            </div>
            <div className="mt-0.5 text-[11px] text-[#355439]">
              {formatCareerDateLoc(careerState.currentDate, lang)} · {t.kennelModalSubtitleCareer}
            </div>
          </div>
        )}
        <div>
          <div className="text-xs font-semibold text-[#3C463F]">{t.myKennelCount(kennel.dogs.length)}</div>
          <div className="mt-2 space-y-1.5">
            {kennel.dogs.map((dog) => {
              const isInspected = dog.id === inspectedDog.id;
              const isSelected = dog.id === kennel.selectedDogId;
              const barkMin = Math.round(dog.totalBarkingDriveTimeSec / 60);
              return (
                <div
                  key={dog.id}
                  className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    isInspected
                      ? 'border-[#2F5233] bg-[#EDF3EE] text-[#1A201C]'
                      : 'border-[#E1E5DF] bg-white text-[#3C463F] hover:border-[#BFC7BD]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setInspectedId(dog.id);
                      setEditingName(false);
                      if (allowSelection && onSelectForHunt) {
                        onSelectForHunt(dog.id);
                      }
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-baseline justify-between gap-1.5">
                      <span className="font-semibold text-[#1A201C]">
                        {dog.traits.name}
                        {isSelected ? t.selectedSuffix : ''}
                      </span>
                      <span className="font-mono text-[11px] text-[#5A655E]">
                        {t.ageYearsShort(dog.traits.ageYears)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#4C5850]">
                      {getDogBreedLoc(dog.traits.breed, lang)} · {getExperienceLevelLoc(dog.traits.experience, lang)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#66726A] tabular-nums">
                      {t.kennelRowStats(dog.huntsCount, barkMin, dog.totalHarvested)}
                      {(() => {
                        const ajok1Count = dog.history.filter(
                          (h) => !h.isUnofficial && h.trialResult?.prizeClass === 'AJOK-1'
                        ).length;
                        return ajok1Count > 0 ? ` · ${t.kennelAjok1Count(ajok1Count)}` : '';
                      })()}
                    </div>
                  </button>
                  {kennel.dogs.length > 1 && (
                    <button
                      type="button"
                      title={t.removeDogTitle}
                      onClick={() => handleRemoveDog(dog.id)}
                      className="mt-0.5 shrink-0 rounded p-1 text-[#7A847D] hover:bg-black/5 hover:text-[#991B1B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Lisää koira tarhaan */}
        <div className="rounded-lg border border-[#E1E5DF] bg-white p-3 space-y-2">
          <div className="text-xs font-semibold text-[#1A201C]">{t.acquireDogTitle}</div>
          <input
            type="text"
            maxLength={24}
            value={traineeNameInput}
            onChange={(e) => setTraineeNameInput(e.target.value)}
            placeholder={t.traineeNamePlaceholder}
            className="w-full rounded-md border border-[#D4D9D2] bg-[#FAFBF9] px-2.5 py-1.5 text-xs text-[#1A201C] placeholder:text-[#7A847D] focus:border-[#2F5233] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleAddYoungTrainee('suomenajokoira')}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#2F5233]/35 bg-[#EDF3EE] px-2.5 py-2 text-xs font-semibold text-[#234127] transition-colors hover:bg-[#DFEBE1] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.addYoungTrainee}</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddYoungTrainee('venajanajokoira')}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#2F5233]/35 bg-[#EDF3EE] px-2.5 py-2 text-xs font-semibold text-[#234127] transition-colors hover:bg-[#DFEBE1] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.addYoungRussianTrainee}</span>
          </button>

          {availablePresets.length > 0 && (
            <div className="space-y-1 pt-1">
              <div className="text-[11px] text-[#5A655E]">{t.otherPresetDogs}</div>
              {availablePresets.map((p, idx) => (
                <button
                  key={p.id ?? p.name}
                  type="button"
                  onClick={() => handleAddPreset(idx)}
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-[#E1E5DF] bg-[#FAFBF9] px-2.5 py-1.5 text-left text-[11px] hover:border-[#2F5233] hover:bg-[#F3F7F3]"
                >
                  <span className="font-medium text-[#1A201C]">
                    + {p.name} ({t.ageYearsShort(p.ageYears)})
                  </span>
                  <span className="text-right text-[#5A655E]">
                    {getDogBreedLoc(p.breed, lang)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        {/* Siirrä ja varmuuskopioi tiedostoon */}
        <div className="rounded-lg border border-[#E1E5DF] bg-white p-3 space-y-2">
          <div className="text-xs font-semibold text-[#1A201C]">{t.saveTransferTitle}</div>
          <p className="text-[11px] leading-snug text-[#5A655E]">{t.saveTransferHint}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFilePicked}
            className="hidden"
          />
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#2F5233]/35 bg-[#EDF3EE] px-2.5 py-1.5 text-xs font-semibold text-[#234127] transition-colors hover:bg-[#DFEBE1] whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{t.importSaveFileBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => exportKennelToFile(kennel)}
              className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#D4D9D2] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-medium text-[#28312B] transition-colors hover:bg-[#EFF2ED] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#5A655E]" />
              <span>{t.exportKennelFileBtn}</span>
            </button>
            {isCareerMode && careerState && (
              <button
                type="button"
                onClick={() => exportCareerToFile(careerState)}
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#2F5233]/30 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#234127] transition-colors hover:bg-[#EDF3EE] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#2F5233]" />
                <span>{t.careerExportBtn}</span>
              </button>
            )}
          </div>
          {pendingDogImport && (
            <div className="rounded-md border border-[#D97706]/50 bg-[#FFFBEB] p-2.5 text-[11px] text-[#78350F] space-y-2">
              <div className="font-semibold">{t.importCollisionTitle}</div>
              <p className="leading-snug">
                {t.importCollisionDesc(
                  describeDogForCollision(pendingDogImport.collisions[0].existing),
                  describeDogForCollision(pendingDogImport.collisions[0].imported)
                )}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    applyDogImport(
                      pendingDogImport.kind,
                      pendingDogImport.dogs,
                      pendingDogImport.preferredSelectId,
                      'OVERWRITE'
                    )
                  }
                  className="rounded border border-[#D97706]/50 bg-white px-2 py-1 font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                >
                  {t.importCollisionOverwriteBtn}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyDogImport(
                      pendingDogImport.kind,
                      pendingDogImport.dogs,
                      pendingDogImport.preferredSelectId,
                      'KEEP_BOTH'
                    )
                  }
                  className="rounded bg-[#2F5233] px-2 py-1 font-semibold text-white hover:bg-[#254229]"
                >
                  {t.importCollisionKeepBothBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDogImport(null)}
                  className="rounded px-2 py-1 font-medium text-[#5A655E] hover:bg-black/5"
                >
                  {t.importCollisionCancelBtn}
                </button>
              </div>
            </div>
          )}
          {fileFeedback && (
            <div
              className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
                fileFeedback.ok
                  ? 'border-[#BBF7D0] bg-[#ECFDF3] text-[#15803D]'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
              }`}
            >
              {fileFeedback.text}
            </div>
          )}
        </div>
      </div>

      {/* Oikea sarake: Koiran sanallinen taitoprofiili ja jahtipäiväkirja */}
      <div className="space-y-4">
        <div className="rounded-lg border border-[#E1E5DF] bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              {editingName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCommitRename();
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    maxLength={24}
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    className="w-40 rounded-md border border-[#2F5233] bg-[#FAFBF9] px-2 py-0.5 font-display text-sm font-bold text-[#1A201C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    title={t.saveNameTitle}
                    className="rounded p-1 text-[#2F5233] hover:bg-[#EDF3EE]"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title={t.cancelRenameTitle}
                    onClick={() => setEditingName(false)}
                    className="rounded p-1 text-[#5A655E] hover:bg-black/5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1.5">
                  <h3 className="font-display text-base font-bold text-[#1A201C]">
                    {inspectedDog.traits.name} · {getDogBreedLoc(inspectedDog.traits.breed, lang)}
                  </h3>
                  <button
                    type="button"
                    title={t.renameDogTitle}
                    onClick={() => {
                      setRenameDraft(inspectedDog.traits.name);
                      setEditingName(true);
                    }}
                    className="rounded p-1 text-[#66726A] hover:bg-[#EDF3EE] hover:text-[#2F5233]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="text-xs text-[#5A655E]">
                {t.ageYearsShort(inspectedDog.traits.ageYears)} · {getExperienceLevelLoc(inspectedDog.traits.experience, lang)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                title={t.saveDogFileTitle}
                onClick={() => exportDogToFile(inspectedDog)}
                className="flex items-center gap-1.5 rounded-md border border-[#D4D9D2] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-medium text-[#28312B] transition-colors hover:bg-[#EFF2ED] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#2F5233]" />
                <span>{t.saveDogFileBtn}</span>
              </button>
              {allowSelection && onSelectForHunt && inspectedDog.id !== kennel.selectedDogId && (
                <button
                  type="button"
                  onClick={() => onSelectForHunt(inspectedDog.id)}
                  className="rounded-md bg-[#2F5233] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#254229] whitespace-nowrap"
                >
                  {t.selectForHunt}
                </button>
              )}
            </div>
          </div>

          {dogDesc && (
            <p className="mt-2 text-xs leading-relaxed text-[#4C5850]">
              {dogDesc}
            </p>
          )}

          <div className="mt-3 grid gap-x-6 gap-y-2 border-t border-[#ECEFE9] pt-3 sm:grid-cols-2 text-xs">
            {skills.map((s) => (
              <div key={s.key}>
                <div className="text-[11px] text-[#5A655E]">{s.label}</div>
                <div className="font-medium text-[#1A201C]">{s.rating}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Koiran jahtipäiväkirja */}
        <div className="rounded-lg border border-[#E1E5DF] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-[#2F5233]" />
              <h4 className="font-display text-sm font-bold text-[#1A201C]">
                {t.huntDiaryCount(inspectedDog.history.length)}
              </h4>
            </div>
            <span className="font-mono text-[11px] text-[#5A655E] tabular-nums">
              {t.kennelTotals(
                (inspectedDog.totalDistanceM / 1000).toFixed(1),
                Math.round(inspectedDog.totalBarkingDriveTimeSec / 60)
              )}
            </span>
          </div>

          {inspectedDog.history.length === 0 ? (
            <p className="mt-2.5 text-xs text-[#66726A]">
              {t.noDiaryEntriesYet}
            </p>
          ) : (
            <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {inspectedDog.history.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-md border p-2.5 text-xs ${
                    entry.isUnofficial
                      ? 'border-[#E6D5A9] bg-[#FFFDF7]'
                      : 'border-[#ECEFE9] bg-[#FAFBF9]'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#1A201C]">
                        {formatDateLoc(entry.createdAtMs, lang, entry.careerDateText, entry.careerSeason)} ·{' '}
                        {entry.mapNameFi ? `${entry.mapNameFi} · ` : ''}
                        {getWeatherNameFromFi(entry.weatherNameFi, lang)}
                      </span>
                      {entry.mode === 'AJOKOE' && (
                        <span className="rounded border border-[#2F5233]/30 bg-[#EDF3EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#2F5233]">
                          {entry.trialResult && !entry.isUnofficial
                            ? `${entry.trialResult.prizeClass} · ${entry.trialResult.totalScore.toFixed(2)} p`
                            : t.diaryTrialTag}
                        </span>
                      )}
                      {entry.isUnofficial && (
                        <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                          {t.unofficialBadge}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[#5A655E] tabular-nums">
                      {formatClockTime(entry.startTimeSec)}–{formatClockTime(entry.endTimeSec)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#434D46] tabular-nums">
                    {entry.mode === 'AJOKOE' && entry.trialResult && !entry.isUnofficial ? (
                      <>
                        <span>{t.trialHeatLabel(1)}: {Math.min(120, Math.round(entry.trialResult.heats[0].approvedDriveSec / 60))} min</span>
                        <span>{t.trialHeatLabel(2)}: {Math.min(120, Math.round(entry.trialResult.heats[1].approvedDriveSec / 60))} min</span>
                        <span>{t.diaryJumps}: {entry.jumpsCount}</span>
                        <span>{t.diaryDistance}: {(entry.dogDistanceM / 1000).toFixed(1)} km</span>
                      </>
                    ) : (
                      <>
                        <span>{t.diaryDriveMinutes}: {formatDurationLoc(entry.barkingDriveTimeSec, lang)}</span>
                        <span>{t.diaryJumps}: {entry.jumpsCount}</span>
                        <span>{t.diaryLosses}: {entry.solvedLossesCount}/{entry.lossesCount}</span>
                        <span>{t.diaryHarvests}: {entry.isUnofficial ? '—' : entry.harvestedCount}</span>
                        <span>{t.diaryDistance}: {(entry.dogDistanceM / 1000).toFixed(1)} km</span>
                      </>
                    )}
                  </div>
                  {entry.isUnofficial ? (
                    <div className="mt-1.5 border-t border-[#EFE4C4] pt-1.5 text-[11px] text-[#92400E]">
                      {t.diaryUnofficialNote}
                    </div>
                  ) : (
                    entry.improvementsFi.length > 0 && (
                      <div className="mt-1.5 border-t border-[#E6EAE3] pt-1.5 text-[11px] font-medium text-[#2F5233]">
                        {entry.improvementsFi.map((imp, idx) => (
                          <div key={idx}>• {translateSimText(imp, lang)}</div>
                        ))}
                      </div>
                    )
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface KennelModalProps {
  kennel: KennelState;
  onUpdateKennel: (next: KennelState) => void;
  onImportSession?: (session: SavedSession, activeDog?: KennelDog) => void;
  onImportCareer?: (career: CareerState) => void;
  isCareerMode?: boolean;
  careerState?: CareerState;
  onClose: () => void;
}

export const KennelModal: React.FC<KennelModalProps> = ({
  kennel,
  onUpdateKennel,
  onImportSession,
  onImportCareer,
  isCareerMode = false,
  careerState,
  onClose,
}) => {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#141A16]/65 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#D4D9D2] bg-[#FAFBF9] shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E3E7E1] px-4 py-3 sm:px-6 sm:py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1A201C]">
              {isCareerMode ? t.kennelModalTitleCareer : t.kennelModalTitle}
            </h2>
            <p className="text-xs text-[#5A655E]">
              {isCareerMode ? t.kennelModalSubtitleCareer : t.kennelModalSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg p-1.5 text-[#5A655E] hover:bg-[#ECEEE9] hover:text-[#1A201C]"
              title={t.closeBtn}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <KennelBoard
            kennel={kennel}
            onUpdateKennel={onUpdateKennel}
            onImportSession={onImportSession}
            onImportCareer={onImportCareer}
            isCareerMode={isCareerMode}
            careerState={careerState}
            allowSelection={false}
          />
        </div>

        <div className="flex shrink-0 justify-end border-t border-[#E3E7E1] bg-[#FAFBF9] px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg bg-[#28312B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1A201C]"
          >
            {t.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
