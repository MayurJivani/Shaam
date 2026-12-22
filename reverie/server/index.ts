import { join } from 'node:path';
import { startServer } from './app.ts';
import { openStore } from './store.ts';

const port = Number(process.env.PORT ?? 4461);
const server = await startServer({
  port,
  store: await openStore(),
  dataDir: process.env.DATA_DIR ?? join(import.meta.dirname, '..', 'data'),
  publicUrl: process.env.PUBLIC_URL?.replace(/\/$/, '') || undefined,
});
console.log(`reverie on :${server.port}`);
const stop = async () => { await server.close(); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
