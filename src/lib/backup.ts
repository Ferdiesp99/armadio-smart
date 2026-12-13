import type { Box, Compartment, Frequency, Item, MoveLog, Season, Wardrobe } from '../db/types';
import { FREQUENCIES, SEASONS } from './labels';
import type { AppSettings } from './settings';
import { normalizeSettings } from './settings';
import { fitsModel, formatPositionKey, isValidPosition, positionOf } from './positions';
import { upgradeBox, upgradeCompartments } from './migration';

export const BACKUP_APP = 'armadio-smart';
/** 2 = real wardrobe configuration (codes, rows × columns, box models). Format 1 is still read. */
export const BACKUP_FORMAT = 2;

/** A box as stored in the backup file: the photo is base64. */
export type BackupBox = Omit<Box, 'photoBlob'> & { photoBase64?: string; photoType?: string };

export interface BackupData {
  wardrobes: Wardrobe[];
  compartments: Compartment[];
  boxes: BackupBox[];
  items: Item[];
  moveLogs: MoveLog[];
  settings: AppSettings;
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: number;
  exportedAt: number;
  data: BackupData;
}

export interface BackupCounts {
  wardrobes: number;
  compartments: number;
  boxes: number;
  items: number;
  photos: number;
  moveLogs: number;
}

export type ValidationResult =
  { ok: true; file: BackupFile; counts: BackupCounts } | { ok: false; errors: string[] };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const optStr = (v: unknown) => v === undefined || isStr(v);
const optNum = (v: unknown) => v === undefined || isNum(v);

function checkList(
  errors: string[],
  data: Rec,
  key: string,
  label: string,
  check: (r: Rec) => boolean,
): Rec[] {
  const list = data[key];
  if (!Array.isArray(list)) {
    errors.push(`Manca l’elenco «${label}».`);
    return [];
  }
  const bad = list.filter((r) => !isRec(r) || !check(r)).length;
  if (bad > 0) errors.push(`${bad} ${label} non validi.`);
  const ids = list.filter(isRec).map((r) => r.id ?? r.key);
  if (new Set(ids).size !== ids.length) errors.push(`${label}: identificativi duplicati.`);
  return list.filter(isRec);
}

/** Validates a parsed JSON value as a backup file; collects human-readable Italian errors. */
export function validateBackup(raw: unknown): ValidationResult {
  if (!isRec(raw) || raw.app !== BACKUP_APP) {
    return { ok: false, errors: ['Il file non è un backup di Armadio Smart.'] };
  }
  if (!isInt(raw.format) || raw.format > BACKUP_FORMAT || raw.format < 1) {
    return { ok: false, errors: [`Versione del backup non supportata (${String(raw.format)}).`] };
  }
  if (!isRec(raw.data)) return { ok: false, errors: ['Il backup non contiene dati.'] };
  const d = raw.format === 1 ? upgradeV1Data(raw.data) : raw.data;
  const errors: string[] = [];

  checkList(errors, d, 'wardrobes', 'armadi', (r) => isStr(r.id) && isStr(r.name));
  const compartments = checkList(
    errors,
    d,
    'compartments',
    'vani',
    (r) =>
      isStr(r.id) &&
      isStr(r.wardrobeId) &&
      isStr(r.name) &&
      Array.isArray(r.heightFromFloorCm) &&
      r.heightFromFloorCm.length === 2 &&
      r.heightFromFloorCm.every(isNum) &&
      isRec(r.innerSizeCm) &&
      isNum(r.innerSizeCm.width) &&
      isNum(r.innerSizeCm.height) &&
      isNum(r.innerSizeCm.depth) &&
      isNum(r.openingWidthCm) &&
      isStr(r.code) &&
      typeof r.available === 'boolean' &&
      (r.pocket === null || isRec(r.pocket)) &&
      isInt(r.rows) &&
      isInt(r.cols) &&
      (r.rows as number) >= 0 &&
      (r.cols as number) >= 0 &&
      (r.boxModel === null || r.boxModel === 'S' || r.boxModel === 'L') &&
      isNum(r.order),
  ) as unknown as Compartment[];
  const boxes = checkList(
    errors,
    d,
    'boxes',
    'box',
    (r) =>
      isStr(r.id) &&
      isStr(r.label) &&
      isStr(r.name) &&
      (r.model === 'S' || r.model === 'L') &&
      (r.compartmentId === null || isStr(r.compartmentId)) &&
      (r.slot === null || (isRec(r.slot) && isInt(r.slot.row) && isInt(r.slot.col))) &&
      FREQUENCIES.includes(r.frequency as Frequency) &&
      SEASONS.includes(r.season as Season) &&
      isStr(r.color) &&
      optStr(r.notes) &&
      optNum(r.photoUpdatedAt) &&
      optStr(r.photoBase64) &&
      optStr(r.photoType) &&
      isNum(r.updatedAt),
  ) as unknown as BackupBox[];
  const items = checkList(
    errors,
    d,
    'items',
    'capi',
    (r) =>
      isStr(r.id) &&
      isStr(r.boxId) &&
      isStr(r.name) &&
      isInt(r.quantity) &&
      (r.quantity as number) >= 0 &&
      Array.isArray(r.tags) &&
      r.tags.every(isStr) &&
      isNum(r.updatedAt),
  );
  const moveLogs = checkList(
    errors,
    d,
    'moveLogs',
    'spostamenti',
    (r) => isStr(r.id) && isStr(r.boxId) && isStr(r.from) && isStr(r.to) && isNum(r.at),
  );

  if (errors.length === 0) {
    const boxIds = new Set(boxes.map((b) => b.id));
    const orphans = items.filter((i) => !boxIds.has(i.boxId as string)).length;
    if (orphans > 0) errors.push(`${orphans} capi appartengono a box inesistenti.`);
    const seen = new Set<string>();
    for (const b of boxes) {
      const pos = positionOf(b);
      if (!isValidPosition(pos, compartments)) {
        errors.push(`La box ${b.label} ha una posizione non valida.`);
        continue;
      }
      const key = formatPositionKey(pos);
      if (key !== 'outside' && seen.has(key))
        errors.push(`Due box nella stessa posizione (${b.label}).`);
      seen.add(key);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  const file: BackupFile = {
    app: BACKUP_APP,
    format: raw.format,
    exportedAt: isNum(raw.exportedAt) ? raw.exportedAt : 0,
    data: {
      wardrobes: d.wardrobes as Wardrobe[],
      compartments: compartments.map((c) => ({ ...c, slots: c.rows * c.cols })),
      boxes,
      items: items as unknown as Item[],
      moveLogs: moveLogs as unknown as MoveLog[],
      settings: normalizeSettings(d.settings),
    },
  };
  return { ok: true, file, counts: countBackup(file.data) };
}

/** Brings the records of a format-1 backup to the current shape (positions unchanged). */
function upgradeV1Data(d: Rec): Rec {
  const list = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]) : null);
  const comps = list('compartments');
  const boxes = list('boxes');
  return {
    ...d,
    compartments: comps && comps.every(isRec) ? upgradeCompartments(comps) : comps,
    boxes: boxes && boxes.every(isRec) ? boxes.map((b) => upgradeBox(b)) : boxes,
  };
}

export function countBackup(d: BackupData): BackupCounts {
  return {
    wardrobes: d.wardrobes.length,
    compartments: d.compartments.length,
    boxes: d.boxes.length,
    items: d.items.length,
    photos: d.boxes.filter((b) => b.photoBase64).length,
    moveLogs: d.moveLogs.length,
  };
}

/** Parses the text of a backup file. */
export function parseBackupText(text: string): ValidationResult {
  let raw: unknown;
  try {
    // Files passed through other apps may start with a byte-order mark.
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, errors: ['Il file non è un JSON valido.'] };
  }
  return validateBackup(raw);
}

export function backupFileName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `armadio-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

/**
 * Merge rule for positions: boxes already in the database keep their place; an incoming box
 * whose position is taken (or no longer valid) goes outside the wardrobe.
 * Returns the ids of boxes to move outside.
 */
export function resolveMergeConflicts(
  existing: readonly Pick<Box, 'id' | 'compartmentId' | 'slot' | 'model'>[],
  incoming: readonly Pick<Box, 'id' | 'compartmentId' | 'slot' | 'model'>[],
  compartments: readonly Compartment[],
): string[] {
  const incomingIds = new Set(incoming.map((b) => b.id));
  const taken = new Map<string, string>();
  for (const b of existing) {
    if (incomingIds.has(b.id)) continue;
    const key = formatPositionKey(positionOf(b));
    if (key !== 'outside') taken.set(key, b.id);
  }
  const outside: string[] = [];
  for (const b of incoming) {
    const pos = positionOf(b);
    const key = formatPositionKey(pos);
    if (key === 'outside') continue;
    if (
      !isValidPosition(pos, compartments) ||
      !fitsModel(b.model, pos, compartments) ||
      taken.has(key)
    )
      outside.push(b.id);
    else taken.set(key, b.id);
  }
  return outside;
}
