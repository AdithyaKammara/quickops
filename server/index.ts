import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { openStore } from './store.ts';

const fromRoot = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const port = Number(process.env.PORT ?? 3000);
const store = openStore(process.env.DATABASE_PATH ?? fromRoot('data/quickops.db'), fromRoot('seed.json'));

const server = createApp(store, fromRoot('dist')).listen(port, (error?: Error) => {
  if (error) {
    console.error(`Could not start on port ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`QuickOps is running at http://localhost:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => {
      store.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  });
}
