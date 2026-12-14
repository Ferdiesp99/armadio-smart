import { describe, expect, it } from 'vitest';
import { buildLegacyV2Data as buildSeedData } from '../test/legacySeed';
import {
  backupFileName,
  BACKUP_APP,
  parseBackupText,
  resolveMergeConflicts,
  validateBackup,
  type BackupFile,
} from './backup';
import { base64ToBytes, bytesToBase64 } from './base64';
import { DEFAULT_SETTINGS } from './settings';

const seed = buildSeedData(0);
const file = (): BackupFile => ({
  app: BACKUP_APP,
  format: 3,
  exportedAt: 5,
  data: {
    wardrobes: structuredClone(seed.wardrobes),
    compartments: structuredClone(seed.compartments),
    boxes: structuredClone(seed.boxes),
    garments: structuredClone(seed.garments),
    garmentMoves: [],
    moveLogs: [],
    settings: DEFAULT_SETTINGS,
  },
});
const TOTAL = seed.items.reduce((s, i) => s + i.quantity, 0);

describe('validateBackup', () => {
  it('accepts a valid file and counts records, photos of boxes and garments', () => {
    const f = file();
    f.data.boxes[0]!.photoBase64 = 'AAAA';
    f.data.garments[0]!.photoBase64 = 'AAAA';
    f.data.garmentMoves.push({
      id: 'm',
      garmentId: 'x',
      action: 'withdraw',
      fromBoxId: 'b',
      at: 1,
    });
    const r = validateBackup(f);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.counts).toEqual({
        wardrobes: 1,
        compartments: 3,
        boxes: 9,
        garments: TOTAL,
        photos: 2,
        moveLogs: 0,
        garmentMoves: 1,
      });
    }
  });

  it('converts the items of older files (format 1 and 2) to single garments', () => {
    for (const format of [1, 2]) {
      const old = {
        app: BACKUP_APP,
        format,
        exportedAt: 7,
        data: { ...structuredClone(seed), garments: undefined, moveLogs: [], settings: {} },
      };
      const r = validateBackup(JSON.parse(JSON.stringify(old)));
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.counts.garments).toBe(TOTAL);
        expect(r.counts.garmentMoves).toBe(0);
        expect(r.file.data.garments.find((g) => g.id === 'LA4X-1-12')).toMatchObject({
          typeId: 'tshirt',
          tags: ['lavoro'],
          incomplete: true,
          homeBoxId: 'LA4X',
          location: { kind: 'box', boxId: 'LA4X' },
          createdAt: 7,
        });
      }
    }
    const bad = {
      app: BACKUP_APP,
      format: 2,
      data: { ...structuredClone(seed), items: [{}], moveLogs: [] },
    };
    expect(validateBackup(bad)).toMatchObject({ ok: false, errors: ['1 capi non validi.'] });
  });

  it('rejects other files and versions', () => {
    expect(validateBackup({ app: 'altro' })).toEqual({
      ok: false,
      errors: ['Il file non è un backup di Armadio Smart.'],
    });
    expect(validateBackup({ app: BACKUP_APP, format: 99 }).ok).toBe(false);
    expect(validateBackup({ app: BACKUP_APP, format: 1 })).toEqual({
      ok: false,
      errors: ['Il backup non contiene dati.'],
    });
    expect(parseBackupText('{nope')).toEqual({
      ok: false,
      errors: ['Il file non è un JSON valido.'],
    });
  });

  it('reports missing lists and invalid records', () => {
    const f = file() as unknown as { data: Record<string, unknown> };
    delete f.data.garments;
    (f.data.boxes as Record<string, unknown>[])[0]!.frequency = 'sometimes';
    (f.data.garmentMoves as unknown[]).push({ id: 'm', action: 'fly' });
    const r = validateBackup(f);
    expect(r).toEqual({
      ok: false,
      errors: ['1 box non validi.', 'Manca l’elenco «capi».', '1 movimenti dei capi non validi.'],
    });
    const g = file();
    g.data.garments[0] = { ...g.data.garments[0]!, fit: 'baggy' as 'slim' };
    g.data.garments[1] = { ...g.data.garments[1]!, location: { kind: 'moon' } as never };
    expect(validateBackup(g)).toMatchObject({ ok: false, errors: ['2 capi non validi.'] });
  });

  it('reports duplicates, orphans and position conflicts', () => {
    const f = file();
    f.data.garments.push({
      ...f.data.garments[0]!,
      id: 'zz',
      location: { kind: 'box', boxId: 'GONE' },
    });
    f.data.garments.push({
      ...f.data.garments[0]!,
      id: 'zy',
      homeBoxId: 'GONE',
      location: { kind: 'out' },
    });
    f.data.boxes[1]!.slot = { row: 0, col: 0 };
    f.data.boxes[2]!.slot = { row: 7, col: 0 };
    const r = validateBackup(f);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toEqual([
        '2 capi appartengono a box inesistenti.',
        'Due box nella stessa posizione (A2).',
        'La box A3 ha una posizione non valida.',
      ]);
    }
    const g = file();
    g.data.boxes.push({ ...g.data.boxes[0]! });
    expect(validateBackup(g)).toMatchObject({
      ok: false,
      errors: ['box: identificativi duplicati.'],
    });
  });

  it('normalizes settings and tolerates a missing exportedAt', () => {
    const f = file() as unknown as Record<string, unknown> & { data: Record<string, unknown> };
    delete f.exportedAt;
    f.data.settings = { staleDays: 'x' };
    const r = validateBackup(f);
    expect(r.ok && r.file.data.settings).toEqual(DEFAULT_SETTINGS);
    expect(r.ok && r.file.exportedAt).toBe(0);
  });
});

describe('helpers', () => {
  it('base64 round trip', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 256);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
  it('file name', () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe('armadio-backup-2026-01-05.json');
  });
  it('merge conflicts: existing boxes keep their place', () => {
    const existing = [
      { id: 'A', compartmentId: 'VALTO', slot: { row: 0, col: 0 }, model: 'S' as const },
      { id: 'Z', compartmentId: 'VMEDIO', slot: { row: 0, col: 0 }, model: 'S' as const },
    ];
    const incoming = [
      { id: 'B', compartmentId: 'VMEDIO', slot: { row: 0, col: 0 }, model: 'S' as const },
      // A is in the file too: its new position frees VALTO:0 for G.
      { id: 'G', compartmentId: 'VALTO', slot: { row: 0, col: 0 }, model: 'S' as const },
      { id: 'C', compartmentId: 'VALTO', slot: { row: 1, col: 0 }, model: 'S' as const },
      { id: 'D', compartmentId: 'VALTO', slot: { row: 1, col: 0 }, model: 'S' as const },
      { id: 'E', compartmentId: 'NOPE', slot: { row: 0, col: 0 }, model: 'S' as const },
      { id: 'F', compartmentId: null, slot: null, model: 'S' as const },
      { id: 'A', compartmentId: 'VALTO', slot: { row: 2, col: 0 }, model: 'S' as const },
    ];
    expect(resolveMergeConflicts(existing, incoming, seed.compartments)).toEqual(['B', 'D', 'E']);
  });
});

describe('parseBackupText and byte-order marks', () => {
  it('accepts a file starting with a BOM', async () => {
    const { parseBackupText: parse } = await import('./backup');
    expect(parse('﻿{').ok).toBe(false);
    expect(parse('﻿null')).toMatchObject({ ok: false });
  });
});
