import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import { sqlStore } from './store';

// Runs the real SQL against an in-process Postgres (PGlite).
it('persists rooms, decks and uploads in Postgres', async () => {
  const db = new PGlite();
  const store = sqlStore(async (sql, params) => (params?.length ? db.query(sql, params) : db.exec(sql).then(r => r.at(-1)!)));
  await store.init();
  await store.init(); // idempotent
  await store.saveRoom('ABCD', { code: 'ABCD', n: 1 });
  await store.saveRoom('ABCD', { code: 'ABCD', n: 2 });
  expect(await store.loadRooms(3600_000)).toEqual([{ code: 'ABCD', n: 2 }]);
  await db.query(`UPDATE rooms SET touched = now() - interval '2 days'`);
  expect(await store.loadRooms(3600_000)).toEqual([]);
  await store.saveDeck({ id: 'd1', name: 'Moons', cards: ['a', 'b'] });
  expect(await store.decks()).toEqual([{ id: 'd1', name: 'Moons', cards: ['a', 'b'] }]);
  await store.deleteDeck('d1');
  expect(await store.decks()).toEqual([]);
  await store.saveUpload({ id: 'up-1', title: 'T' } as any);
  expect((await store.uploads())[0].title).toBe('T');
  await db.close();
});
