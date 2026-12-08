import { ArmadioDB } from '../db/schema';

let counter = 0;

/** Fresh, isolated in-memory database for a test. */
export async function freshDb(): Promise<ArmadioDB> {
  const db = new ArmadioDB(`test-${Date.now()}-${counter++}`);
  await db.open();
  return db;
}
