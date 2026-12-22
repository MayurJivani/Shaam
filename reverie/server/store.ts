import { readFileSync } from 'node:fs';
import type { Card } from '../shared/cards.ts';

export interface CustomDeck { id: string; name: string; cards: string[] }
type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

// Rooms, custom decks and uploaded cards. Postgres in production; memory when DATABASE_URL is unset (dev, tests).
export interface Store {
  init(): Promise<void>;
  loadRooms(maxAgeMs: number): Promise<any[]>;
  saveRoom(code: string, data: unknown): Promise<void>;
  deleteRoom(code: string): Promise<void>;
  decks(): Promise<CustomDeck[]>;
  saveDeck(d: CustomDeck): Promise<void>;
  deleteDeck(id: string): Promise<void>;
  uploads(): Promise<Card[]>;
  saveUpload(c: Card): Promise<void>;
}

export function sqlStore(query: Query): Store {
  return {
    async init() { await query(readFileSync(new URL('../db/init.sql', import.meta.url), 'utf8')); },
    async loadRooms(maxAgeMs) {
      await query(`DELETE FROM rooms WHERE touched < now() - ($1::text || ' milliseconds')::interval`, [String(maxAgeMs)]);
      return (await query('SELECT data FROM rooms')).rows.map(r => r.data);
    },
    async saveRoom(code, data) {
      await query('INSERT INTO rooms (code, data, touched) VALUES ($1, $2, now()) ON CONFLICT (code) DO UPDATE SET data = $2, touched = now()', [code, JSON.stringify(data)]);
    },
    async deleteRoom(code) { await query('DELETE FROM rooms WHERE code = $1', [code]); },
    async decks() { return (await query('SELECT id, name, cards FROM decks ORDER BY created')).rows; },
    async saveDeck(d) {
      await query('INSERT INTO decks (id, name, cards) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $2, cards = $3', [d.id, d.name, JSON.stringify(d.cards)]);
    },
    async deleteDeck(id) { await query('DELETE FROM decks WHERE id = $1', [id]); },
    async uploads() { return (await query('SELECT card FROM uploads ORDER BY created')).rows.map(r => r.card); },
    async saveUpload(c) { await query('INSERT INTO uploads (id, card) VALUES ($1, $2)', [c.id, JSON.stringify(c)]); },
  };
}

export function memoryStore(): Store {
  const rooms = new Map<string, unknown>(), decks = new Map<string, CustomDeck>(), ups: Card[] = [];
  return {
    async init() {},
    async loadRooms() { return [...rooms.values()].map(r => structuredClone(r)); },
    async saveRoom(code, data) { rooms.set(code, structuredClone(data)); },
    async deleteRoom(code) { rooms.delete(code); },
    async decks() { return [...decks.values()]; },
    async saveDeck(d) { decks.set(d.id, d); },
    async deleteDeck(id) { decks.delete(id); },
    async uploads() { return [...ups]; },
    async saveUpload(c) { ups.push(c); },
  };
}

export async function openStore(url = process.env.DATABASE_URL): Promise<Store> {
  if (!url) { console.warn('DATABASE_URL not set: rooms and decks live in memory only'); return memoryStore(); }
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  const store = sqlStore((sql, params) => pool.query(sql, params));
  // The database container may still be starting.
  for (let i = 0; ; i++) {
    try { await store.init(); return store; } catch (e) {
      if (i >= 20) throw e;
      console.warn(`database not ready (${(e as Error).message}); retrying`);
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}
