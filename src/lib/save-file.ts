const KNOWN_VERSION = "0.8.69EA";
const UTF8_BOM = "﻿";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SaveFileMeta {
  firstSaveVersion: string;
  lastSaveVersion: string;
  timestamp: string;
  [key: string]: unknown;
}

export interface Character {
  id: number;
  studioId: unknown | null;
  professions: Record<string, string>;
  limit: string;
  Limit: string;
  mood: string;
  attitude: string;
  selfEsteem: string;
  xp: number;
  firstNameId: string;
  lastNameId: string;
  labels: string[];
  BonusCardMoney?: number;
  BonusCardInfluencePoints?: number;
  bonusCards?: number[];
  birthDate?: string;
  contract?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface Technology {
  id: number;
  configId: string;
  type: number;
  format: string;
  owned: boolean;
  created: boolean;
  releaseYear: number;
  isOutDated: boolean;
  currentPointsQPE?: number[];
  [key: string]: unknown;
}

export interface TagPoolEntry {
  Item1: string;
  Item2: string;
  [key: string]: unknown;
}

export interface Building {
  configId: string;
  id: number;
  state: number;
  constructionDuration: number;
  constructionQuality: string;
  developerId: unknown | null;
  [key: string]: unknown;
}

export interface Milestone {
  id: string;
  group: string;
  finished: boolean;
  locked: boolean;
  progress: string;
  chains: unknown[];
  [key: string]: unknown;
}

export interface CompetitorStudio {
  isUnderRaid: boolean;
  lastBudget: number;
  aggression: string;
  isDead: boolean;
  [key: string]: unknown;
}

export interface StateJson {
  budget: number;
  cash: number;
  reputation: string;
  influence: number;
  availableWater: string;
  availableElectricity: string;
  studioName: string;
  characters: Character[];
  technologies: Technology[];
  openedPerks: string[];
  persistentVariables?: Record<string, unknown>;
  // Befriended "titans" (police chief, bootlegger, etc.). Item2 is the favour
  // points counter: verified via quest/service triggers (MAYOR_DAUGHTER +75,
  // POLICE_FILM +50, POLICE_STUDIO_RAID -40). Item1's role is unverified.
  openedTitans?: Record<string, { Item1?: number; Item2?: number }>;
  tagPool: TagPoolEntry[];
  buildings: Building[];
  milestones: Record<string, Milestone>;
  functionalities: Record<string, boolean>;
  competitorStudios: Record<string, CompetitorStudio>;
  tagResearchProcessesData: Record<string, unknown>;
  techProcessesData: Record<string, unknown>;
  trashTagResearchProcessesData: Record<string, unknown>;
  trashRecipeResearchProcessesData: Record<string, unknown>;
  partyProcessesData: Record<string, unknown>;
  overallPerkResearchSpeedup: string;
  nextCharacterId: number;
  nextBuildingId: number;
  nextTechId: number;
  tagRecipesPool: string[];
  joinedAssociation?: boolean;
  currentTagsInCodex?: Record<string, { id: string; addingDate: string; fromStudioId: string; [key: string]: unknown }>;
  queueTagsForCodex?: Record<string, { id: string; addingDate: string; fromStudioId: string; [key: string]: unknown }>;
  movieScriptIdeas?: unknown[];
  otherCountableResources?: Record<string, number>;
  requestedCountableResources?: Record<string, number>;
  [key: string]: unknown;
}

export interface SaveFile {
  currentMeta: SaveFileMeta;
  stateJson: StateJson;
  isDemoEndSave: boolean;
  isDemoTransition: boolean;
  isEmptyData: boolean;
  path: string;
  [key: string]: unknown;
}

// ── Parsing ───────────────────────────────────────────────────────────────────

export interface ParseResult {
  data: SaveFile;
  versionWarning: string | null;
}

const NOT_A_SAVE_FILE =
  "This doesn't look like a Hollywood Animal save file. Make sure you're uploading the correct .json file from your game's save folder.";

export function parseSaveFile(text: string): ParseResult {
  const stripped = text.startsWith(UTF8_BOM) ? text.slice(1) : text;

  let data: SaveFile;
  try {
    data = JSON.parse(stripped) as SaveFile;
  } catch {
    throw new Error(NOT_A_SAVE_FILE);
  }

  if (!data.stateJson || typeof data.stateJson !== "object") {
    throw new Error(NOT_A_SAVE_FILE);
  }

  let versionWarning: string | null = null;
  const version = data.currentMeta?.lastSaveVersion;
  if (version && version > KNOWN_VERSION) {
    versionWarning = `This save is from a newer game version (${version}) than this editor was built for (${KNOWN_VERSION}). Most features will still work, but some newer fields may not appear correctly. Proceed with caution and keep a backup of your original save.`;
  }

  return { data, versionWarning };
}

// ── Serialisation ─────────────────────────────────────────────────────────────

export function serialiseSaveFile(data: SaveFile): string {
  return UTF8_BOM + JSON.stringify(data);
}

export function downloadSaveFile(data: SaveFile, filename: string): void {
  const text = serialiseSaveFile(data);
  const blob = new Blob([text], { type: "application/json; charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function formatDecimalString(value: number): string {
  return value.toFixed(3);
}

export function hasActiveResearch(stateJson: StateJson): boolean {
  return (
    Object.keys(stateJson.tagResearchProcessesData ?? {}).length > 0 ||
    Object.keys(stateJson.techProcessesData ?? {}).length > 0 ||
    Object.keys(stateJson.trashTagResearchProcessesData ?? {}).length > 0 ||
    Object.keys(stateJson.trashRecipeResearchProcessesData ?? {}).length > 0 ||
    Object.keys(stateJson.partyProcessesData ?? {}).length > 0
  );
}

export function hasActiveConstruction(stateJson: StateJson): boolean {
  return (stateJson.buildings ?? []).some((b) => b.state === 1);
}

export interface MovieStageProcessData {
  status: number;
  plannedDuration: number;
  progress: string;
  daysSpent: number;
  suspensionDays: number;
  [key: string]: unknown;
}

export interface Movie {
  id: number;
  name: string | null;
  currentStage: number;
  currentStageProcessData: MovieStageProcessData | null;
  [key: string]: unknown;
}

// Verified from save v0.8.74EA live movies: 0 script, 1 pre-production,
// 2 production, 4 post-production, 5 released. 3 and 6 not observed.
export const MOVIE_STAGE_LABELS: Record<number, string> = {
  0: "Script",
  1: "Pre-Production",
  2: "Production",
  3: "Stage 3",
  4: "Post-Production",
  5: "Released",
  6: "Stage 6",
};

// Process status verified from saves: 0 idle/none, 2 in progress, 3 complete.
export function getActiveMovieStages(stateJson: StateJson): Movie[] {
  const movies = (stateJson.movies ?? []) as Movie[];
  return movies.filter(
    (m) =>
      m.currentStageProcessData != null &&
      m.currentStageProcessData.status === 2 &&
      typeof m.currentStageProcessData.plannedDuration === "number" &&
      m.currentStageProcessData.plannedDuration > 0
  );
}

// ── Player staff ──────────────────────────────────────────────────────────────

// The player's own staff: studioId is set (they're employed somewhere) but is
// NOT one of the competitor studio ids keyed in competitorStudios. Verified
// against save v0.8.74EA: player studio "PL", competitors GB/EM/HE/MA/SU.
export function getPlayerStaff(stateJson: StateJson): Character[] {
  const competitors = stateJson.competitorStudios ?? {};
  return (stateJson.characters ?? []).filter(
    (c) =>
      typeof c.studioId === "string" &&
      c.studioId !== "" &&
      !(c.studioId in competitors)
  );
}

// ── Perk effects on persistentVariables ───────────────────────────────────────
// Unlocking a perk is not enough for some of them: their SET_* triggers also
// write gameplay caps into stateJson.persistentVariables when research completes
// in-game. The editor's perk toggles bypass that flow, so we recompute the caps
// from openedPerks here. Verified against Perks.json (game v0.8.74EA):
//   SET_TAG_SLOT_MAX (triggerType 65)     -> TAG_SLOT_MAX
//   CONTRACT_YEARS_MAX (67)               -> CONTRACT_YEARS_MAX
//   CONTRACT_MOVIES_MAX (68)              -> CONTRACT_MOVIES_MAX
// Other trigger types (66, 69-78) use storage that hasn't been verified yet.

export const PERK_PERSISTENT_EFFECTS: Record<string, Record<string, number>> = {
  TAGS_SLOTS_6: { TAG_SLOT_MAX: 6 },
  TAGS_SLOTS_7: { TAG_SLOT_MAX: 7 },
  TAGS_SLOTS_8: { TAG_SLOT_MAX: 8 },
  TAGS_SLOTS_9: { TAG_SLOT_MAX: 9 },
  TAGS_SLOTS_10: { TAG_SLOT_MAX: 10 },
  CONTRACT_5_YEARS: { CONTRACT_YEARS_MAX: 5 },
  CONTRACT_10_YEARS: { CONTRACT_YEARS_MAX: 10 },
  CONTRACT_5_MOVIES: { CONTRACT_MOVIES_MAX: 5 },
  CONTRACT_10_MOVIES: { CONTRACT_MOVIES_MAX: 10 },
};

// Recompute persistent perk-effect variables from the unlocked perk list.
// Only ever raises values; never downgrades a cap the game itself set higher.
export function syncPersistentPerkEffects(stateJson: StateJson): void {
  const opened = new Set(stateJson.openedPerks ?? []);
  if (!opened.size) return;
  if (
    !stateJson.persistentVariables ||
    typeof stateJson.persistentVariables !== "object"
  ) {
    stateJson.persistentVariables = {};
  }
  const vars = stateJson.persistentVariables;

  const best: Record<string, number> = {};
  for (const perkId of opened) {
    const effects = PERK_PERSISTENT_EFFECTS[perkId];
    if (!effects) continue;
    for (const [name, value] of Object.entries(effects)) {
      if (!(name in best) || value > best[name]) best[name] = value;
    }
  }

  for (const [name, value] of Object.entries(best)) {
    const current = vars[name];
    if (typeof current === "number" && current >= value) continue;
    vars[name] = value;
  }
}
