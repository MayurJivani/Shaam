import express from 'express';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { Server, type Socket } from 'socket.io';
import { RuleError } from '../shared/engine.ts';
import type { Card } from '../shared/cards.ts';
import { Catalog } from './catalog.ts';
import { Rooms, type Room } from './rooms.ts';
import type { Store } from './store.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LICENSES: Record<string, string> = {
  'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'Public domain': 'https://creativecommons.org/publicdomain/mark/1.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
};

export async function startServer({ port, store, dataDir, artDir = join(root, 'art'), publicUrl }: { port: number; store: Store; dataDir: string; artDir?: string; publicUrl?: string }) {
  const uploadDir = join(dataDir, 'uploads');
  mkdirSync(uploadDir, { recursive: true });
  const catalog = new Catalog(artDir, uploadDir);
  for (const c of await store.uploads()) catalog.add(c);
  await catalog.loadPrivate(dataDir);
  catalog.custom = await store.decks();
  const rooms = new Rooms(store, s => catalog.pool(s));
  await rooms.load();

  // BASE_PATH (e.g. /reverie) lets the game live under another site's path, like Shaam's.
  const BASE = (process.env.BASE_PATH ?? '').replace(/\/$/, '');
  const web = express();
  web.disable('x-powered-by');
  web.set('trust proxy', true);
  const health: express.RequestHandler = (_req, res) => { res.json({ ok: true, rooms: rooms.rooms.size, cards: catalog.cards.size }); };
  web.get('/health', health);
  const app = express.Router();
  web.use(BASE || '/', app);
  app.get('/health', health);
  const pub = (c: Card) => { const { hash: _h, ...rest } = c; return rest; };
  app.get('/api/catalog', (_req, res) => {
    res.set('cache-control', 'no-cache');
    res.json({ cards: [...catalog.cards.values()].map(pub), avatars: catalog.avatars.map(pub), decks: catalog.decks() });
  });
  const art = express.static(artDir, { maxAge: '30d', immutable: true, index: false });
  app.use('/art', (req, res, next) => (/^\/(cards|thumbs|avatars)\//.test(req.path) ? art(req, res, next) : res.status(404).end()));
  app.use('/uploads', express.static(uploadDir, { maxAge: '30d', immutable: true, index: false }));
  app.get('/api/qr/:code', async (req, res) => {
    const code = String(req.params.code).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    const base = publicUrl ?? `${req.protocol}://${req.get('host')}`;
    res.type('image/svg+xml').send(await QRCode.toString(`${base}${BASE}/join/${code}`, { type: 'svg', margin: 1, color: { dark: '#171717', light: '#FFF4D6' } }));
  });

  // Deck and upload changes need the host token of an open room: no accounts, but no anonymous writes either.
  const hostOnly: express.RequestHandler = (req, res, next) => {
    const r = rooms.rooms.get(String(req.get('x-room') ?? '').toUpperCase());
    if (!r || !rooms.isHost(r, req.get('x-host-token'))) { res.status(403).json({ error: 'Open a game as host to manage decks' }); return; }
    next();
  };
  app.post('/api/decks', hostOnly, express.json({ limit: '200kb' }), async (req, res) => {
    const name = String(req.body?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const cards = [...new Set((Array.isArray(req.body?.cards) ? req.body.cards : []).map(String))].filter(id => catalog.cards.has(id as string)) as string[];
    if (!name || cards.length < 12) { res.status(400).json({ error: 'A deck needs a name and at least 12 cards' }); return; }
    const deck = { id: `deck-${randomBytes(4).toString('hex')}`, name, cards };
    await store.saveDeck(deck);
    catalog.custom.push(deck);
    res.json(deck);
  });
  app.delete('/api/decks/:id', hostOnly, async (req, res) => {
    await store.deleteDeck(String(req.params.id));
    catalog.custom = catalog.custom.filter(d => d.id !== req.params.id);
    res.json({ ok: true });
  });
  app.post('/api/uploads', hostOnly, express.raw({ type: 'image/*', limit: '12mb' }), async (req, res) => {
    const q = (k: string, max: number) => String(req.query[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
    const title = q('title', 120), artist = q('artist', 80), license = q('license', 20), sourceUrl = q('sourceUrl', 400);
    if (!title || !artist) { res.status(400).json({ error: 'Title and artist are required for attribution' }); return; }
    if (!LICENSES[license]) { res.status(400).json({ error: 'Only CC0, public domain, CC BY 4.0 or CC BY-SA 4.0 images can be added' }); return; }
    if (!/^https?:\/\/\S+$/.test(sourceUrl)) { res.status(400).json({ error: 'Give the page where the image and its licence are published' }); return; }
    if (!Buffer.isBuffer(req.body) || !req.body.length) { res.status(400).json({ error: 'Choose an image file' }); return; }
    try {
      const meta = await sharp(req.body).metadata();
      if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < 500) { res.status(400).json({ error: 'The image must be at least 500 pixels on its short side' }); return; }
      const cid = `up-${randomBytes(5).toString('hex')}`;
      const out = await sharp(req.body).rotate().resize(800, 800, { fit: 'inside' }).webp({ quality: 78 }).toFile(join(uploadDir, `${cid}.webp`));
      await sharp(req.body).rotate().resize(360, 360, { fit: 'inside' }).webp({ quality: 68 }).toFile(join(uploadDir, `${cid}-t.webp`));
      const card: Card = {
        id: cid, title, artist, source: 'Uploaded by a host', sourceUrl, imageUrl: sourceUrl, path: `${cid}.webp`, thumb: `${cid}-t.webp`,
        license, licenseUrl: LICENSES[license], attribution: `${title} by ${artist}, ${license} (${sourceUrl})`, category: 'uploads',
        tags: ['uploads'], width: out.width, height: out.height, aspect: Math.round((out.width / out.height) * 1000) / 1000, hash: '', custom: true,
      };
      await store.saveUpload(card);
      catalog.add(card);
      res.json(pub(card));
    } catch {
      res.status(400).json({ error: 'That file is not an image we can read' });
    }
  });

  const dist = join(root, 'dist');
  if (existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api|art|uploads|socket\.io).*/, (_req, res) => { res.sendFile(join(dist, 'index.html')); });
  }

  const http = createServer(web);
  const io = new Server(http, { path: `${BASE}/socket.io`, cors: { origin: false }, maxHttpBufferSize: 32_000 });

  const broadcast = async (r: Room) => {
    for (const s of await io.in(r.code).fetchSockets()) {
      const member = s.data.member ? r.members.find(m => m.id === s.data.member) ?? null : null;
      if (s.data.member && !member) { s.emit('kicked'); s.leave(r.code); continue; }
      s.emit('state', rooms.snapshot(r, { host: !!s.data.host, member }));
    }
  };
  const live = new Map<string, number>();
  const online = (r: Room, mid: string, d: number) => {
    const n = (live.get(mid) ?? 0) + d;
    n > 0 ? live.set(mid, n) : live.delete(mid);
    const m = r.members.find(x => x.id === mid);
    if (m) m.connected = n > 0;
  };

  type Ack = (res: { ok: true; [k: string]: unknown } | { ok: false; error: string }) => void;
  io.on('connection', (socket: Socket) => {
    let budget = 40;
    const refill = setInterval(() => (budget = Math.min(40, budget + 10)), 1000);
    const bind = (r: Room, member: string | null, host: boolean) => {
      const prev = socket.data.code && rooms.rooms.get(socket.data.code);
      if (prev && socket.data.member) online(prev, socket.data.member, -1);
      if (prev) socket.leave(prev.code);
      Object.assign(socket.data, { code: r.code, member, host });
      socket.join(r.code);
      if (member) online(r, member, 1);
    };
    const room = () => rooms.get(socket.data.code);
    const me = (r: Room) => r.members.find(m => m.id === socket.data.member) ?? (() => { throw new RuleError('Join the room first'); })();
    const on = (event: string, fn: (p: any) => Room | void | { r: Room; [k: string]: unknown }) => {
      socket.on(event, async (payload: any, ack?: Ack) => {
        const reply: Ack = typeof ack === 'function' ? ack : () => {};
        if (--budget < 0) return reply({ ok: false, error: 'Slow down a little' });
        try {
          const out = fn(payload ?? {});
          const r = out && 'r' in out ? out.r : (out as Room | undefined);
          const extra = out && 'r' in out ? { ...out, r: undefined } : {};
          if (r) await broadcast(r);
          reply({ ok: true, ...extra });
        } catch (e) {
          if (e instanceof RuleError) reply({ ok: false, error: e.message });
          else { console.error(event, e); reply({ ok: false, error: 'Something went wrong on the server' }); }
        }
      });
    };

    on('create', p => { const r = rooms.create(p.settings); bind(r, null, true); return { r, code: r.code, hostToken: r.hostToken }; });
    on('host', p => {
      const r = rooms.get(p.code);
      if (!rooms.isHost(r, p.token)) throw new RuleError('Only the screen that created this room can host it');
      bind(r, null, true);
      return r;
    });
    on('join', p => { const { r, m } = rooms.join(p.code, p.name, p.avatar); bind(r, m.id, false); return { r, id: m.id, token: m.token }; });
    on('resume', p => { const { r, m } = rooms.auth(p.code, p.id, p.token); bind(r, m.id, false); return r; });
    on('act', p => { const r = room(); rooms.act(r, me(r), p.action); return r; });
    on('profile', p => { const r = room(); rooms.profile(r, me(r), p.avatar); return r; });
    on('leave', () => { const r = room(); rooms.leave(r, me(r)); socket.leave(r.code); socket.data.member = null; return r; });
    on('control', p => {
      if (!socket.data.host) throw new RuleError('Only the host can do that');
      const r = room();
      rooms.control(r, p);
      return r;
    });
    socket.on('disconnect', () => {
      clearInterval(refill);
      const r = socket.data.code && rooms.rooms.get(socket.data.code);
      if (r && socket.data.member) { online(r, socket.data.member, -1); void broadcast(r); }
    });
  });

  const timers = [
    setInterval(() => { for (const r of rooms.rooms.values()) try { if (rooms.tick(r)) void broadcast(r); } catch (e) { console.error('tick', r.code, e); } }, 500),
    setInterval(() => void rooms.flush(), 1000),
    setInterval(() => rooms.sweep(), 3600_000),
  ];
  timers.forEach(t => t.unref());

  await new Promise<void>(res => (process.env.HOST ? http.listen(port, process.env.HOST, res) : http.listen(port, res)));
  const close = async () => { timers.forEach(clearInterval); await rooms.flush(); io.close(); http.close(); };
  return { http, io, rooms, catalog, close, port: (http.address() as { port: number }).port };
}
