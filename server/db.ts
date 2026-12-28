import { join } from 'node:path';
import { openStore, type Store } from './store.ts';

// Kept on globalThis because development mode reloads this module on every
// edit, and each reload would otherwise open another database connection.
const shared = globalThis as typeof globalThis & { quickopsStore?: Store | undefined };

/** The app's database, opened (and seeded if it is new) the first time it is needed. */
export function getStore(): Store {
  shared.quickopsStore ??= openStore(
    process.env.DATABASE_PATH ?? join(process.cwd(), 'data', 'quickops.db'),
    join(process.cwd(), 'seed.json'),
  );
  return shared.quickopsStore;
}

export function closeStore() {
  shared.quickopsStore?.close();
  shared.quickopsStore = undefined;
}
