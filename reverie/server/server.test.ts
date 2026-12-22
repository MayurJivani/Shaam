import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer } from './app';
import { memoryStore } from './store';
import { groupSizes } from '../shared/modes';

// A temporary art folder with 200 tiny cards, so tests never depend on the bundled catalogue.
const dir = mkdtempSync(join(tmpdir(), 'reverie-'));
const art = join(dir, 'art');
for (const d of ['cards', 'thumbs', 'avatars']) mkdirSync(join(art, d), { recursive: true });
const cards = Array.from({ length: 200 }, (_, i) => {
  for (const d of ['cards', 'thumbs']) writeFileSync(join(art, d, `t${i}.webp`), 'x');
  return { id: `t${i}`, title: `T${i}`, artist: 'A', source: 'S', sourceUrl: '', imageUrl: '', path: `cards/t${i}.webp`, thumb: `thumbs/t${i}.webp`, license: 'CC0', licenseUrl: '', attribution: '', category: i < 100 ? 'cosmic' : 'nature', tags: [], width: 1, height: 1, aspect: 1, hash: '' };
});
// One card whose file is missing: it must never be dealt.
cards.push({ ...cards[0], id: 'ghost', path: 'cards/ghost.webp', thumb: 'thumbs/ghost.webp' });
writeFileSync(join(art, 'catalog.json'), JSON.stringify({ cards, avatars: [] }));

let srv: Awaited<ReturnType<typeof startServer>>;
let url = '';
const sockets: Socket[] = [];
beforeAll(async () => { srv = await startServer({ port: 0, store: memoryStore(), dataDir: join(dir, 'data'), artDir: art }); url = `http://localhost:${srv.port}`; });
afterAll(async () => { sockets.forEach(s => s.close()); await srv.close(); rmSync(dir, { recursive: true, force: true }); });

type Snap = any;
function client() {
  const s = connect(url, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  const c = {
    s, last: null as Snap,
    send: (ev: string, p: object = {}) => new Promise<any>(res => s.emit(ev, p, res)),
    next: (pred: (x: Snap) => boolean = () => true) => new Promise<Snap>(res => {
      if (c.last && pred(c.last)) return res(c.last);
      const h = (x: Snap) => { if (pred(x)) { s.off('state', h); res(x); } };
      s.on('state', h);
    }),
  };
  s.on('state', x => (c.last = x));
  return c;
}

async function room(n: number, settings: object = {}) {
  const host = client();
  const made = await host.send('create', { settings });
  expect(made.ok).toBe(true);
  const players = [];
  for (let i = 0; i < n; i++) {
    const p = client();
    const r = await p.send('join', { code: made.code, name: `P${i}`, avatar: i });
    expect(r.ok, r.error).toBe(true);
    players.push(Object.assign(p, { id: r.id, token: r.token }));
  }
  return { host, code: made.code as string, hostToken: made.hostToken as string, players };
}

const flush = () => new Promise(r => setTimeout(r, 60));

describe('rooms', () => {
  it('creates unique codes and serves health', async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 20; i++) codes.add((await client().send('create')).code);
    expect(codes.size).toBe(20);
    const h = await (await fetch(`${url}/health`)).json();
    expect(h.ok).toBe(true);
    expect(h.cards).toBe(200); // the ghost card was dropped
  });

  it('validates joins: names, duplicates, unknown and locked rooms', async () => {
    const { host, code } = await room(1);
    const p = client();
    expect((await p.send('join', { code, name: '  ' })).error).toMatch(/nickname/);
    expect((await p.send('join', { code, name: 'p0' })).error).toMatch(/taken/);
    expect((await p.send('join', { code: 'ZZZZ', name: 'x' })).error).toMatch(/No room/);
    await host.send('control', { type: 'lock', on: true });
    expect((await p.send('join', { code, name: 'late' })).error).toMatch(/locked/);
    expect((await p.send('control', { type: 'lock', on: false })).error).toMatch(/Only the host|Join/);
  });

  it('gives every player a unique avatar and colour', async () => {
    const { players } = await room(5);
    const s = await players[0].next(x => x.members.length === 5);
    expect(new Set(s.members.map((m: any) => m.avatar)).size).toBe(5);
    expect(new Set(s.members.map((m: any) => m.color)).size).toBe(5);
  });

  it('restricts host controls to the host token', async () => {
    const { code, players, hostToken } = await room(3);
    expect((await players[0].send('control', { type: 'start' })).error).toMatch(/Only the host/);
    const imposter = client();
    expect((await imposter.send('host', { code, token: 'nope' })).error).toMatch(/Only the screen/);
    expect((await imposter.send('host', { code, token: hostToken })).ok).toBe(true);
  });
});

describe('a classic game over sockets', () => {
  it('deals private hands, plays a turn, scores, rotates and reconnects', async () => {
    const { host, code, players } = await room(4, { decks: ['cosmic'] });
    expect((await host.send('control', { type: 'start' })).ok).toBe(true);
    const views = await Promise.all(players.map(p => p.next(x => x.table?.hand?.length === 6)));
    // only cosmic cards; no duplicates across hands; nobody sees anyone else's hand
    const hands = views.map(v => v.table.hand as string[]);
    expect(new Set(hands.flat()).size).toBe(24);
    expect(hands.flat().every(id => Number(id.slice(1)) < 100)).toBe(true);
    for (const [i, v] of views.entries()) for (const [j, h] of hands.entries()) if (i !== j) for (const c of h) expect(JSON.stringify(v)).not.toContain(`"${c}"`);
    const hostView = await host.next(x => x.tables.length === 1);
    expect(JSON.stringify(hostView)).not.toContain(`"${hands[0][0]}"`);

    const tellerId = views[0].table.teller;
    const teller = players.find(p => p.id === tellerId)!;
    const others = players.filter(p => p !== teller);
    expect((await others[0].send('act', { action: { t: 'tell', card: hands[0][0], clue: 'x' } })).error).toMatch(/storyteller/);
    const tv = teller.last.table;
    expect((await teller.send('act', { action: { t: 'tell', card: tv.hand[0], clue: 'Rebirth' } })).ok).toBe(true);
    const story = tv.hand[0];
    const hostSees = await host.next(x => x.tables[0].phase === 'submit');
    expect(hostSees.tables[0].clue).toBe('Rebirth');
    expect(JSON.stringify(hostSees)).not.toContain(`"${story}"`);

    for (const [i, p] of others.entries()) {
      const h = p.last.table.hand;
      expect((await p.send('act', { action: { t: 'submit', cards: [h[0]] } })).ok).toBe(true);
      // the last submission reveals the cards, so a repeat then is out of phase rather than a duplicate
      expect((await p.send('act', { action: { t: 'submit', cards: [h[1]] } })).error).toMatch(i < 2 ? /already/ : /not time/);
    }
    const voting = await host.next(x => x.tables[0].phase === 'vote');
    expect(voting.tables[0].order).toHaveLength(4);
    expect(voting.tables[0].results).toBeNull();

    // reconnection: a fresh socket with the saved token lands back in the same seat with the same hand
    const p0 = others[0];
    p0.s.close();
    await flush();
    expect((await host.next(x => x.members.some((m: any) => m.id === p0.id && !m.connected)))).toBeTruthy();
    const again = client();
    expect((await again.send('resume', { code, id: p0.id, token: 'wrong' })).error).toMatch(/no longer/);
    expect((await again.send('resume', { code, id: p0.id, token: p0.token })).ok).toBe(true);
    const back = await again.next(x => x.table?.phase === 'vote');
    expect(back.table.mine).toHaveLength(1);

    const own = back.table.mine[0];
    expect((await again.send('act', { action: { t: 'vote', choice: own } })).error).toMatch(/own card/);
    expect((await teller.send('act', { action: { t: 'vote', choice: story } })).error).toMatch(/storyteller does not vote/);
    expect((await again.send('act', { action: { t: 'vote', choice: story } })).ok).toBe(true);
    expect((await again.send('act', { action: { t: 'vote', choice: story } })).error).toMatch(/already voted/);
    for (const p of others.slice(1)) {
      const pick = p.last.table.order.find((c: string) => c !== story && !p.last.table.mine.includes(c));
      await p.send('act', { action: { t: 'vote', choice: pick } });
    }
    const res = await host.next(x => x.tables[0].phase === 'results');
    const r = res.tables[0].results;
    expect(r.story).toBe(story);
    expect(r.delta[tellerId]).toBe(3);
    expect(r.delta[p0.id]).toBeGreaterThanOrEqual(3);
    expect(res.board[0].score).toBeGreaterThan(0);

    await host.send('control', { type: 'skip' });
    const nextTurn = await again.next(x => x.table?.phase === 'story' && x.table.round === 2);
    expect(nextTurn.table.hand).toHaveLength(6);
    expect(nextTurn.table.teller).not.toBe(tellerId);
  });

  it('ends at the winning score and reports winners', async () => {
    const { host, players } = await room(3, { winScore: 1 });
    await host.send('control', { type: 'start' });
    const v = await players[0].next(x => x.table?.hand);
    const teller = players.find(p => p.id === v.table.teller)!;
    await teller.next(x => x.table?.hand);
    await teller.send('act', { action: { t: 'tell', card: teller.last.table.hand[0], clue: 'x' } });
    await host.send('control', { type: 'skip' }); // auto-submit
    await host.send('control', { type: 'skip' }); // nobody voted: abstain, 0 points
    await host.send('control', { type: 'skip' }); // results -> next turn, nobody has 1 yet
    const t = await host.next(x => x.tables[0].round === 2);
    expect(t.stage).toBe('playing');
    const teller2 = players.find(p => p.id === t.tables[0].teller)!;
    await teller2.next(x => x.table?.round === 2);
    await teller2.send('act', { action: { t: 'tell', card: teller2.last.table.hand[0], clue: 'y' } });
    await host.send('control', { type: 'skip' });
    const story = (await host.next(x => x.tables[0].phase === 'vote')).tables[0];
    for (const p of players.filter(p => p !== teller2)) {
      const me = await p.next(x => x.table?.phase === 'vote');
      await p.send('act', { action: { t: 'vote', choice: me.table.order.find((c: string) => !me.table.mine.includes(c)) } });
    }
    await host.next(x => x.tables[0].phase === 'results');
    await host.send('control', { type: 'skip' });
    const over = await host.next(x => x.stage === 'over');
    expect(over.winners.length).toBeGreaterThan(0);
    expect(story.round).toBe(2);
  });
});

describe('timers', () => {
  it('sends deadlines with server time, pauses, extends and auto-advances', async () => {
    const { host, players } = await room(3, { timers: { story: 1, submit: 1, vote: 1, write: 0, results: 0 } });
    await host.send('control', { type: 'start' });
    const s = await host.next(x => x.stage === 'playing');
    const d = s.deadlines.g1;
    expect(Math.abs(d - s.now - 1000)).toBeLessThan(200);
    await host.send('control', { type: 'pause' });
    const paused = await host.next(x => x.paused);
    expect(paused.deadlines.g1).toBeNull();
    await new Promise(r => setTimeout(r, 1300));
    expect(host.last.tables[0].round).toBe(1);
    expect((await players[0].send('act', { action: { t: 'tell', card: 'x', clue: 'x' } })).error).toMatch(/paused/);
    await host.send('control', { type: 'resume' });
    const resumed = await host.next(x => !x.paused);
    expect(resumed.deadlines.g1 - resumed.now).toBeGreaterThanOrEqual(4800); // resumes with at least 5 s
    await host.send('control', { type: 'extend' });
    const ext = await host.next(x => x.deadlines.g1 - x.now > 30_000);
    expect(ext.deadlines.g1 - ext.now).toBeLessThan(36_000);
  });

  it('storyteller timeout passes the turn on', async () => {
    const { host } = await room(3, { timers: { story: 1, submit: 0, vote: 0, write: 0, results: 0 } });
    await host.send('control', { type: 'start' });
    const first = (await host.next(x => x.tables.length)).tables[0].teller;
    const after = await host.next(x => x.tables[0]?.teller && x.tables[0].teller !== first);
    expect(after.tables[0].phase).toBe('story');
  });
});

describe('players leaving and joining', () => {
  it('kicks a player mid-game: their socket is told and the table carries on', async () => {
    const { host, players } = await room(4);
    await host.send('control', { type: 'start' });
    await players[3].next(x => x.table);
    const kicked = new Promise(res => players[3].s.once('kicked', res));
    await host.send('control', { type: 'kick', id: players[3].id });
    await kicked;
    const s = await host.next(x => x.members.length === 3);
    expect(s.tables[0].seats).toHaveLength(3);
    expect((await players[0].next(x => x.table?.hand?.length === 7)).table.hand).toHaveLength(7);
  });

  it('late joiners are dealt in at the next turn; disabled late join refuses them', async () => {
    const { host, code } = await room(3);
    await host.send('control', { type: 'start' });
    const late = client();
    expect((await late.send('join', { code, name: 'Late' })).ok).toBe(true);
    const wait = await late.next(x => x.table);
    expect(wait.table.hand).toBeNull();
    await host.send('control', { type: 'skipRound' });
    expect((await late.next(x => x.table?.hand)).table.hand).toHaveLength(6);
    await host.send('control', { type: 'settings', settings: { lateJoin: false } });
    expect((await client().send('join', { code, name: 'Later' })).error).toMatch(/started/);
  });
});

describe('large group mode', () => {
  it('splits into balanced groups of 3 to 8', () => {
    for (let n = 3; n <= 70; n++) {
      const g = groupSizes(n);
      expect(g.reduce((a, b) => a + b, 0)).toBe(n);
      expect(Math.min(...g)).toBeGreaterThanOrEqual(3);
      expect(Math.max(...g)).toBeLessThanOrEqual(8);
      expect(Math.max(...g) - Math.min(...g)).toBeLessThanOrEqual(1);
    }
  });

  it('runs 20 players as independent tables with a global board, regroups and holds a final', async () => {
    const { host, players } = await room(20, { mode: 'championship', rounds: 2, decks: ['mixed'] });
    expect((await host.send('control', { type: 'start' })).ok).toBe(true);
    const s = await host.next(x => x.tables.length === 3);
    expect(s.tables.map((t: any) => t.seats.length).sort()).toEqual([6, 7, 7]);
    const all = s.tables.flatMap((t: any) => t.seats);
    expect(new Set(all).size).toBe(20);
    // each player sees only their own table
    const mine = await players[0].next(x => x.table);
    expect(mine.tables).toEqual([]);
    // every storyteller gives a clue, then the host skips submit and vote: all three tables reach results
    const tellAll = async () => {
      const snap = host.last;
      for (const t of snap.tables) {
        const p = players.find(x => x.id === t.teller)!;
        const v = await p.next(x => x.table?.id === t.id && x.table.hand && x.table.teller === p.id);
        expect((await p.send('act', { action: { t: 'tell', card: v.table.hand[0], clue: 'go' } })).ok).toBe(true);
      }
      await host.next(x => x.tables.every((t: any) => t.phase === 'submit'));
    };
    await tellAll();
    for (let i = 0; i < 2; i++) await host.send('control', { type: 'skip' });
    await host.next(x => x.tables.every((t: any) => t.phase === 'results'));
    expect((await host.send('control', { type: 'regroup' })).ok).toBe(true);
    const regrouped = await host.next(x => x.roundBase === 1);
    expect(regrouped.tables).toHaveLength(3);
    expect(regrouped.tables.every((t: any) => t.round === 1 && t.phase === 'story')).toBe(true);
    expect(regrouped.stage).toBe('playing');
    await tellAll();
    for (let i = 0; i < 3; i++) await host.send('control', { type: 'skip' });
    const heats = await host.next(x => x.stage === 'interlude');
    expect(heats.board).toHaveLength(20);
    expect((await host.send('control', { type: 'championship' })).ok).toBe(true);
    const fin = await host.next(x => x.final && x.stage === 'playing');
    expect(fin.tables).toHaveLength(1);
    expect(fin.tables[0].seats).toHaveLength(6);
    expect(fin.board.every((b: any) => b.score === 0)).toBe(true);
  });

  it('team mode pairs players who share one hand', async () => {
    const { host, players } = await room(6, { mode: 'team' });
    await host.send('control', { type: 'start' });
    const s = await host.next(x => x.teams.length === 3);
    const team = s.teams[0];
    const [a, b] = team.members.map((id: string) => players.find(p => p.id === id)!);
    const [va, vb] = await Promise.all([a.next((x: any) => x.table?.hand), b.next((x: any) => x.table?.hand)]);
    expect(va.table.hand).toEqual(vb.table.hand);
    expect(va.seat).toBe(team.id);
  });
});

describe('artwork', () => {
  it('serves bundled images and 404s missing ones instead of a placeholder', async () => {
    expect((await fetch(`${url}/art/cards/t1.webp`)).status).toBe(200);
    expect((await fetch(`${url}/art/cards/ghost.webp`)).status).toBe(404);
    expect((await fetch(`${url}/art/catalog.json`)).status).toBe(404);
    const cat = await (await fetch(`${url}/api/catalog`)).json();
    expect(cat.cards.some((c: any) => c.id === 'ghost')).toBe(false);
    expect(cat.decks.find((d: any) => d.id === 'cosmic').count).toBe(100);
  });

  it('only hosts of an open room can upload, and licences are checked', async () => {
    const { code, hostToken } = await room(0);
    const post = (q: string, headers: Record<string, string>, body: BodyInit = 'not an image') => fetch(`${url}/api/uploads?${q}`, { method: 'POST', body, headers: { 'content-type': 'image/png', ...headers } });
    expect((await post('title=a&artist=b&license=CC0&sourceUrl=https://x.org', {})).status).toBe(403);
    const auth = { 'x-room': code, 'x-host-token': hostToken };
    expect((await (await post('title=a&artist=b&license=All rights reserved&sourceUrl=https://x.org', auth)).json()).error).toMatch(/Only CC0/);
    expect((await (await post('title=a&artist=b&license=CC0&sourceUrl=https://x.org', auth)).json()).error).toMatch(/not an image|Choose/);
  });
});
