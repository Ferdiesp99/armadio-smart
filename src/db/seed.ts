import type { ArmadioDB } from './schema';
import { buildSeedData } from './seedData';

export const SEEDED_KEY = 'seededAt';

/**
 * Seeds the sample data on first start. Idempotent: it runs only if the DB has never been
 * seeded and holds no wardrobe; and even if it ran twice, deterministic ids prevent duplicates.
 * Returns true if data was written.
 */
export async function seedIfNeeded(db: ArmadioDB, now = Date.now()): Promise<boolean> {
  return db.transaction(
    'rw',
    [db.wardrobes, db.compartments, db.boxes, db.garments, db.meta],
    async () => {
      const seeded = await db.meta.get(SEEDED_KEY);
      if (seeded) return false;
      if ((await db.wardrobes.count()) > 0) {
        await db.meta.put({ key: SEEDED_KEY, value: now });
        return false;
      }
      await writeSeed(db, now);
      return true;
    },
  );
}

async function writeSeed(db: ArmadioDB, now: number): Promise<void> {
  const data = buildSeedData(now);
  await db.wardrobes.bulkPut(data.wardrobes);
  await db.compartments.bulkPut(data.compartments);
  await db.boxes.bulkPut(data.boxes);
  await db.garments.bulkPut(data.garments);
  await db.meta.put({ key: SEEDED_KEY, value: now });
}

/** "Ripristina dati di esempio": wipes inventory data (settings are kept) and re-seeds. */
export async function resetToSampleData(db: ArmadioDB, now = Date.now()): Promise<void> {
  await db.transaction(
    'rw',
    [db.wardrobes, db.compartments, db.boxes, db.garments, db.garmentMoves, db.moveLogs, db.meta],
    async () => {
      await Promise.all([
        db.wardrobes.clear(),
        db.compartments.clear(),
        db.boxes.clear(),
        db.garments.clear(),
        db.garmentMoves.clear(),
        db.moveLogs.clear(),
      ]);
      await writeSeed(db, now);
    },
  );
}
