import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { DECKS, type Card } from '../shared/cards.ts';
import type { Settings } from '../shared/modes.ts';
import type { CustomDeck } from './store.ts';

// Cards whose image file is missing are dropped at load, so a broken image is never dealt.
export class Catalog {
  cards = new Map<string, Card>();
  avatars: Card[] = [];
  custom: CustomDeck[] = [];

  constructor(private artDir: string, private uploadDir: string) {
    const raw = JSON.parse(readFileSync(join(artDir, 'catalog.json'), 'utf8')) as { cards: Card[]; avatars: Card[] };
    for (const c of raw.cards) this.add(c);
    this.avatars = raw.avatars.filter(a => existsSync(join(artDir, a.path)));
  }

  file(c: Card, thumb = false) { return join(c.custom ? this.uploadDir : this.artDir, thumb ? c.thumb : c.path); }

  add(c: Card) {
    if (existsSync(this.file(c)) && existsSync(this.file(c, true))) { this.cards.set(c.id, c); return true; }
    console.warn(`card ${c.id}: image file missing, left out`);
    return false;
  }

  // Owner's own cards (e.g. scans of a deck they own) from DATA_DIR/private-cards. Never bundled or committed.
  async loadPrivate(dataDir: string) {
    const src = join(dataDir, 'private-cards'), out = join(this.uploadDir, 'private');
    mkdirSync(src, { recursive: true });
    mkdirSync(out, { recursive: true });
    for (const f of readdirSync(src).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort()) {
      const id = `pv-${f.replace(/\.\w+$/, '').replace(/[^\w-]+/g, '-').toLowerCase()}`;
      const path = `private/${id}.webp`, thumb = `private/${id}-t.webp`;
      try {
        if (!existsSync(join(this.uploadDir, thumb))) {
          await sharp(join(src, f)).rotate().resize(800, 800, { fit: 'inside' }).webp({ quality: 80 }).toFile(join(this.uploadDir, path));
          await sharp(join(src, f)).rotate().resize(360, 360, { fit: 'inside' }).webp({ quality: 70 }).toFile(join(this.uploadDir, thumb));
        }
        const { width = 1, height = 1 } = await sharp(join(this.uploadDir, path)).metadata();
        this.add({
          id, title: f.replace(/\.\w+$/, '').replace(/[_-]+/g, ' '), artist: 'Private collection', source: 'Owner-supplied', sourceUrl: '', imageUrl: '',
          path, thumb, license: 'Private, not redistributed', licenseUrl: '', attribution: 'Owner-supplied image for private play.', category: 'private',
          tags: ['private'], width, height, aspect: Math.round((width / height) * 1000) / 1000, hash: '', custom: true,
        });
      } catch { console.warn(`private card ${f}: not a readable image, skipped`); }
    }
  }

  deckCards(deck: string): string[] {
    const all = [...this.cards.values()];
    if (deck === 'mixed') return all.filter(c => !c.custom).map(c => c.id);
    if (deck === 'uploads' || deck === 'private') return all.filter(c => c.category === deck).map(c => c.id);
    const custom = this.custom.find(d => d.id === deck);
    if (custom) return custom.cards.filter(id => this.cards.has(id));
    return all.filter(c => c.category === deck).map(c => c.id);
  }

  pool(s: Settings) {
    const out = new Set(s.decks.flatMap(d => this.deckCards(d)));
    for (const x of s.exclude) out.delete(x);
    return [...out];
  }

  decks() {
    const count = (id: string) => this.deckCards(id);
    return [
      ...DECKS.map(d => { const ids = count(d.id); return { ...d, count: ids.length, cover: ids.slice(0, 3), custom: false }; }),
      ...(count('private').length ? [{ id: 'private', name: 'Private Deck', blurb: 'Your own cards from data/private-cards. Only on this server.', color: '#FF80B5', issue: 0, count: count('private').length, cover: count('private').slice(0, 3), custom: true }] : []),
      ...(count('uploads').length ? [{ id: 'uploads', name: 'Uploads', blurb: 'Images uploaded by hosts on this server.', color: '#64D8A0', issue: 16, count: count('uploads').length, cover: count('uploads').slice(0, 3), custom: true }] : []),
      ...this.custom.map((d, i) => { const ids = count(d.id); return { id: d.id, name: d.name, blurb: `A custom deck of ${ids.length} cards.`, color: ['#FF80B5', '#3685FF', '#A45CFF'][i % 3], issue: 17 + i, count: ids.length, cover: ids.slice(0, 3), custom: true }; }),
    ];
  }
}
