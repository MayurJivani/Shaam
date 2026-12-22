import { useEffect, useState } from 'react';
import type { Card } from '../shared/cards';
import { BASE } from './net';

export type PublicCard = Omit<Card, 'hash'>;
export interface DeckInfo { id: string; name: string; blurb: string; color: string; issue: number; count: number; cover: string[]; custom: boolean }
export interface Catalog { cards: PublicCard[]; avatars: PublicCard[]; decks: DeckInfo[]; byId: Map<string, PublicCard> }

let cat: Catalog | null = null;
let pending: Promise<void> | null = null;
const subs = new Set<(c: Catalog) => void>();
export function reloadCatalog() {
  pending = fetch(`${BASE}/api/catalog`).then(r => r.json()).then((c: Omit<Catalog, 'byId'>) => {
    cat = { ...c, byId: new Map(c.cards.map(x => [x.id, x])) };
    subs.forEach(f => f(cat!));
  }).catch(() => { pending = null; });
  return pending;
}

export function useCatalog() {
  const [c, set] = useState(cat);
  useEffect(() => { subs.add(set); if (!pending) void reloadCatalog(); return () => void subs.delete(set); }, []);
  return c;
}
export const cardById = (id?: string | null) => (id ? cat?.byId.get(id) : undefined);
export const imgSrc = (c: PublicCard, thumb = false) => `${BASE}${c.custom ? '/uploads/' : '/art/'}${thumb ? c.thumb : c.path}`;
export const avatarSrc = (i: number) => (cat?.avatars[i % Math.max(1, cat.avatars.length)] ? `${BASE}/art/${cat.avatars[i % cat.avatars.length].path}` : undefined);
export const avatarCard = (i: number) => cat?.avatars[i % Math.max(1, cat?.avatars.length ?? 1)];
