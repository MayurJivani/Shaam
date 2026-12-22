import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type { Snapshot as S } from '../server/rooms';

export type Snapshot = S & { skew: number };
type Reply = { ok: true; [k: string]: any } | { ok: false; error: string };

// '' at the site root, '/reverie' when served under Shaam (vite base).
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
export const socket = io({ path: `${BASE}/socket.io`, autoConnect: true, transports: ['websocket', 'polling'] });

let snapshot: Snapshot | null = null;
const listeners = new Set<(s: Snapshot | null) => void>();
const kickedSubs = new Set<() => void>();
socket.on('state', (s: S) => {
  snapshot = { ...s, skew: s.now - Date.now() };
  (window as any).__reverie = snapshot; // QA scripts read the client's own view; it holds nothing the page doesn't
  listeners.forEach(fn => fn(snapshot));
});
socket.on('kicked', () => kickedSubs.forEach(f => f()));
export const onKicked = (f: () => void) => (kickedSubs.add(f), () => void kickedSubs.delete(f));

export function useSnapshot() {
  const [s, set] = useState(snapshot);
  useEffect(() => { listeners.add(set); set(snapshot); return () => void listeners.delete(set); }, []);
  return s;
}

export function useConnected() {
  const [c, set] = useState(socket.connected);
  useEffect(() => {
    const on = () => set(true), off = () => set(false);
    socket.on('connect', on); socket.on('disconnect', off);
    return () => { socket.off('connect', on); socket.off('disconnect', off); };
  }, []);
  return c;
}

export const send = (event: string, payload: object = {}) =>
  new Promise<Reply>(resolve => socket.timeout(8000).emit(event, payload, (err: unknown, res: Reply) =>
    resolve(err ? { ok: false, error: 'The server did not answer. Check your connection.' } : res)));

// The binding is replayed after every reconnect so a dropped phone lands back in its seat.
let bound: { event: string; payload: object } | null = null;
export async function bind(event: 'resume' | 'host', payload: object) {
  bound = { event, payload };
  return send(event, payload);
}
socket.on('connect', () => { if (bound) void send(bound.event, bound.payload); });
export const unbind = () => { bound = null; snapshot = null; listeners.forEach(fn => fn(null)); };

export const act = (action: object) => send('act', { action });
export const control = (c: object) => send('control', c);

const key = (kind: 'seat' | 'host', code: string) => `reverie:${kind}:${code.toUpperCase()}`;
export const seatFor = (code: string): { id: string; token: string } | null => { try { return JSON.parse(localStorage.getItem(key('seat', code)) ?? 'null'); } catch { return null; } };
export const saveSeat = (code: string, id: string, token: string) => localStorage.setItem(key('seat', code), JSON.stringify({ id, token }));
export const forgetSeat = (code: string) => localStorage.removeItem(key('seat', code));
export const hostTokenFor = (code: string) => localStorage.getItem(key('host', code));
export const saveHost = (code: string, token: string) => { localStorage.setItem(key('host', code), token); localStorage.setItem('reverie:lastHost', code); };
export const lastHosted = () => { const c = localStorage.getItem('reverie:lastHost'); return c && hostTokenFor(c) ? { code: c, token: hostTokenFor(c)! } : null; };

// Deadlines are server timestamps; skew converts them to this device's clock.
export function useCountdown(deadline: number | null | undefined, skew: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!deadline) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - (now + skew)) / 1000)) : null;
}
