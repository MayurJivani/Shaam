import { randomBytes, randomInt } from 'node:crypto';
import * as E from '../shared/engine.ts';
import { RuleError, type Table } from '../shared/engine.ts';
import { COLORS, defaultSettings, groupSizes, MAX_NAME, MODES, type Mode, type Settings } from '../shared/modes.ts';
import type { Store } from './store.ts';

export interface Member { id: string; token: string; name: string; avatar: number; color: number; connected: boolean }
export interface Team { id: string; name: string; members: string[] }
export type Stage = 'lobby' | 'playing' | 'interlude' | 'over';
export interface Room {
  code: string;
  hostToken: string;
  touched: number;
  settings: Settings;
  members: Member[];
  teams: Team[];
  stage: Stage;
  paused: Record<string, number> | null; // table id -> ms left when paused
  tables: Table[];
  deadlines: Record<string, number | null>;
  phaseKey: Record<string, string>;
  finished: string[];
  banked: Record<string, number>;       // scores from earlier groupings (large mode)
  roundBase: number;
  final: boolean;
}

const ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
const TTL = 24 * 3600_000;
const MAX_ROOMS = 300;
const TEAM_NAMES = ['Team Kapow', 'Team Zing', 'Team Whoosh', 'Team Splat', 'Team Bonk', 'Team Fizz', 'Team Krak', 'Team Blam'];
const ACTIONS = ['tell', 'submit', 'write', 'vote'] as const;
export const AVATARS = 16;

const fail = (m: string): never => { throw new RuleError(m); };
const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const id = () => randomBytes(6).toString('hex');
function shuffled<T>(a: T[]) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = randomInt(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; }

export class Rooms {
  rooms = new Map<string, Room>();
  private dirty = new Set<string>();

  // pool(settings) returns the card ids a room may deal from.
  constructor(private store: Store, private pool: (s: Settings) => string[]) {}

  async load() {
    for (const r of await this.store.loadRooms(TTL) as Room[]) {
      r.members.forEach(m => (m.connected = false));
      this.rooms.set(r.code, r);
    }
  }

  save(r: Room) { r.touched = Date.now(); this.dirty.add(r.code); }

  async flush() {
    const codes = [...this.dirty];
    this.dirty.clear();
    for (const code of codes) {
      const r = this.rooms.get(code);
      try { r ? await this.store.saveRoom(code, r) : await this.store.deleteRoom(code); }
      catch (e) { this.dirty.add(code); console.error('save', code, (e as Error).message); }
    }
  }

  sweep() {
    for (const [code, r] of this.rooms) if (Date.now() - r.touched > TTL) { this.rooms.delete(code); this.dirty.add(code); }
  }

  create(settings?: Partial<Settings>) {
    if (this.rooms.size >= MAX_ROOMS) fail('Too many rooms are open on this server. Try again later.');
    let code = '';
    do code = Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    while (this.rooms.has(code));
    const r: Room = {
      code, hostToken: randomBytes(18).toString('base64url'), touched: Date.now(), settings: defaultSettings(), members: [], teams: [],
      stage: 'lobby', paused: null, tables: [], deadlines: {}, phaseKey: {}, finished: [], banked: {}, roundBase: 0, final: false,
    };
    if (settings) this.configure(r, settings);
    this.rooms.set(code, r);
    this.save(r);
    return r;
  }

  get(code: unknown) {
    return this.rooms.get(String(code ?? '').toUpperCase().trim()) ?? fail('No room with that code. Check the big screen.');
  }

  isHost(r: Room, token: unknown) { return typeof token === 'string' && token === r.hostToken; }

  // ---------- players ----------
  join(code: unknown, name: unknown, avatar: unknown) {
    const r = this.get(code);
    const mode = MODES[r.settings.mode];
    if (r.settings.locked) fail('The host has locked this room');
    if (r.stage !== 'lobby' && !(r.stage === 'playing' && r.settings.lateJoin && !r.final)) fail('This game has already started');
    if (r.members.length >= mode.max) fail(`This room is full (${mode.max} players)`);
    const nm = clean(name, MAX_NAME);
    if (!nm) fail('Enter a nickname');
    if (r.members.some(m => m.name.toLowerCase() === nm.toLowerCase())) fail('That nickname is taken in this room');
    const m: Member = { id: id(), token: randomBytes(18).toString('base64url'), name: nm, avatar: 0, color: 0, connected: true };
    this.pickLook(r, m, Number(avatar));
    r.members.push(m);
    if (r.stage === 'playing') {
      try { this.seatLate(r, m); } catch (e) { r.members.pop(); throw e; }
    }
    this.save(r);
    return { r, m };
  }

  // Avatar as asked when free; colour is the least used one, so every avatar+colour pair is unique.
  private pickLook(r: Room, m: Member, avatar: number) {
    const others = r.members.filter(x => x !== m);
    const usedAv = new Set(others.map(x => x.avatar));
    const want = Number.isInteger(avatar) && avatar >= 0 && avatar < AVATARS ? avatar : randomInt(AVATARS);
    m.avatar = !usedAv.has(want) || usedAv.size >= AVATARS ? want : [...Array(AVATARS).keys()].find(a => !usedAv.has(a))!;
    const uses = COLORS.map((_, c) => others.filter(x => x.color === c).length + (others.some(x => x.color === c && x.avatar === m.avatar) ? 1000 : 0));
    m.color = uses.indexOf(Math.min(...uses));
  }

  auth(code: unknown, mid: unknown, token: unknown) {
    const r = this.get(code);
    const m = r.members.find(x => x.id === mid && x.token === token) ?? fail('You are no longer in this room');
    return { r, m };
  }

  profile(r: Room, m: Member, avatar: unknown) {
    if (r.stage !== 'lobby') fail('Avatars are fixed once the game starts');
    const a = Number(avatar);
    if (!(Number.isInteger(a) && a >= 0 && a < AVATARS)) fail('No such avatar');
    if (r.members.some(x => x !== m && x.avatar === a) && r.members.length <= AVATARS) fail('Someone already picked that one');
    m.avatar = a;
    this.pickLook(r, m, a);
    this.save(r);
  }

  leave(r: Room, m: Member) {
    if (r.stage !== 'lobby') fail('Ask the host to remove you during a game');
    r.members = r.members.filter(x => x !== m);
    this.save(r);
  }

  seatOf(r: Room, mid: string) {
    return r.settings.mode === 'team' ? r.teams.find(t => t.members.includes(mid))?.id ?? null : mid;
  }
  tableOf(r: Room, seat: string | null) {
    return seat ? r.tables.find(t => t.seats.includes(seat) || t.joining.includes(seat)) ?? null : null;
  }

  private seatLate(r: Room, m: Member) {
    if (r.settings.mode === 'team') {
      const team = [...r.teams].sort((a, b) => a.members.length - b.members.length)[0];
      team.members.push(m.id);
      return;
    }
    const max = MODES[r.settings.mode].kind === 'dixit' ? 8 : 12;
    const open = r.tables.filter(t => !r.finished.includes(t.id)).sort((a, b) => a.seats.length + a.joining.length - b.seats.length - b.joining.length)[0];
    if (!open) fail('The game is finishing. Join the next one.');
    E.addSeat(open, m.id, max);
  }

  act(r: Room, m: Member, raw: any) {
    if (r.stage !== 'playing') fail('The game is not running');
    if (r.paused) fail('The game is paused');
    const seat = this.seatOf(r, m.id);
    const t = this.tableOf(r, seat);
    if (!t || !seat || !t.seats.includes(seat)) fail('You will be dealt in at the next turn');
    if (r.finished.includes(t!.id)) fail('Your group has finished');
    const type = String(raw?.t);
    if (!(ACTIONS as readonly string[]).includes(type)) fail('Unknown action');
    // The seat always comes from the authenticated socket, never from the client.
    const a = { t: type, seat, card: String(raw.card ?? ''), clue: String(raw.clue ?? ''), cards: Array.isArray(raw.cards) ? raw.cards.slice(0, 2).map(String) : [], text: String(raw.text ?? ''), choice: String(raw.choice ?? '') } as E.Action;
    E.apply(t!, a);
    this.settle(r);
  }

  // ---------- host ----------
  configure(r: Room, patch: Partial<Settings>) {
    const s = r.settings;
    const lobby = r.stage === 'lobby';
    if (patch.mode && patch.mode !== s.mode) {
      if (!lobby) fail('Change the mode in the lobby');
      if (!MODES[patch.mode as Mode]) fail('Unknown mode');
      Object.assign(s, structuredClone(MODES[patch.mode as Mode].defaults), { mode: patch.mode });
    }
    if (patch.decks) {
      if (!lobby) fail('Change decks in the lobby');
      const decks = [...new Set(patch.decks.map(String))].slice(0, 40);
      if (!decks.length) fail('Pick at least one deck');
      s.decks = decks;
    }
    if (patch.exclude) { if (!lobby) fail('Change decks in the lobby'); s.exclude = [...new Set(patch.exclude.map(String))].slice(0, 5000); }
    const int = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
    if (patch.winScore != null) s.winScore = int(patch.winScore, 0, 200);
    if (patch.rounds != null) s.rounds = int(patch.rounds, 0, 100);
    if (!s.winScore && !s.rounds) s.rounds = 6;
    if (patch.timers) for (const k of Object.keys(s.timers) as (keyof Settings['timers'])[]) if (patch.timers[k] != null) s.timers[k] = int(patch.timers[k], 0, 600);
    if (patch.lateJoin != null) s.lateJoin = !!patch.lateJoin;
    if (patch.locked != null) s.locked = !!patch.locked;
    this.save(r);
  }

  start(r: Room) {
    if (r.stage === 'playing') fail('The game is already running');
    const mode = MODES[r.settings.mode];
    const n = r.members.length;
    if (n < mode.min) fail(`${mode.name} needs at least ${mode.min} players`);
    if (n > mode.max) fail(`${mode.name} allows at most ${mode.max} players`);
    const pool = this.pool(r.settings);
    r.final = false;
    const people = shuffled(r.members.map(m => m.id));
    let groups: string[][];
    r.teams = [];
    if (r.settings.mode === 'team') {
      const k = Math.floor(n / 2);
      r.teams = Array.from({ length: k }, (_, i) => ({ id: `team-${i}`, name: TEAM_NAMES[i], members: people.slice(i * 2, i * 2 + 2) }));
      if (n % 2) r.teams[k - 1].members.push(people[n - 1]);
      groups = [r.teams.map(t => t.id)];
    } else if (r.settings.mode === 'large' || r.settings.mode === 'championship') {
      groups = this.split(people);
    } else groups = [people];
    this.deal(r, groups, pool);
    Object.assign(r, { stage: 'playing', paused: null, finished: [], banked: {}, roundBase: 0, final: false });
    this.settle(r);
  }

  private split(people: string[]) {
    let at = 0;
    return groupSizes(people.length).map(size => people.slice(at, (at += size)));
  }

  private deal(r: Room, groups: string[][], pool: string[]) {
    const kind = MODES[r.settings.mode].kind;
    r.tables = groups.map((seats, i) => E.newTable(`g${i + 1}`, r.final ? 'dixit' : kind, seats, pool, randomInt(2 ** 31)));
    r.deadlines = {}; r.phaseKey = {};
  }

  total(r: Room, seat: string) {
    return (r.final ? 0 : r.banked[seat] ?? 0) + r.tables.reduce((n, t) => n + (t.scores[seat] ?? 0), 0);
  }

  private done(r: Room, t: Table) {
    const s = r.settings;
    if (r.final) return t.round >= t.seats.length;
    if (s.rounds && t.round >= s.rounds - r.roundBase) return true;
    return !!s.winScore && t.seats.some(seat => this.total(r, seat) >= s.winScore);
  }

  // Advance one table: past results it either deals the next turn or closes the table.
  private advance(r: Room, t: Table) {
    if (r.finished.includes(t.id)) return;
    if (t.phase === 'results' && this.done(r, t)) {
      r.finished.push(t.id);
      if (r.tables.every(x => r.finished.includes(x.id))) {
        r.stage = r.settings.mode === 'championship' && !r.final ? 'interlude' : 'over';
      }
    } else E.advance(t);
  }

  control(r: Room, c: any) {
    const type = String(c?.type);
    const table = (tid: unknown) => (tid ? r.tables.filter(t => t.id === tid) : r.tables).filter(t => !r.finished.includes(t.id));
    const playing = () => r.stage === 'playing' || fail('No game is running');
    switch (type) {
      case 'start': this.start(r); break;
      case 'settings': this.configure(r, c.settings ?? {}); break;
      case 'lock': r.settings.locked = !!c.on; break;
      case 'pause':
        playing();
        if (!r.paused) {
          r.paused = Object.fromEntries(r.tables.map(t => [t.id, r.deadlines[t.id] ? Math.max(0, r.deadlines[t.id]! - Date.now()) : -1]));
          for (const t of r.tables) r.deadlines[t.id] = null;
        }
        break;
      case 'resume':
        if (r.paused) {
          for (const [tid, left] of Object.entries(r.paused)) r.deadlines[tid] = left >= 0 ? Date.now() + Math.max(left, 5000) : null;
          r.paused = null;
        }
        break;
      case 'skip': playing(); for (const t of table(c.table)) this.advance(r, t); break;
      case 'skipRound': playing(); for (const t of table(c.table)) E.skipRound(t); break;
      case 'extend':
        playing();
        for (const t of table(c.table)) if (r.deadlines[t.id]) r.deadlines[t.id]! += 30_000;
        if (r.paused) for (const k of Object.keys(r.paused)) if (r.paused[k] >= 0) r.paused[k] += 30_000;
        break;
      case 'kick': this.kick(r, String(c.id)); break;
      case 'regroup': {
        playing();
        if (r.final || !['large', 'championship'].includes(r.settings.mode)) fail('Groups only exist in Large Group mode');
        if (!r.tables.every(t => t.phase === 'results' || r.finished.includes(t.id))) fail('Wait until every group is showing results');
        this.bank(r);
        this.deal(r, this.split(shuffled(r.members.map(m => m.id))), this.pool(r.settings));
        r.finished = [];
        break;
      }
      case 'championship': {
        if (!['interlude', 'over'].includes(r.stage) || r.final || !['large', 'championship'].includes(r.settings.mode)) fail('The final starts after the heats');
        this.bank(r);
        const top = r.members.map(m => m.id).sort((a, b) => (r.banked[b] ?? 0) - (r.banked[a] ?? 0)).slice(0, 6);
        if (top.length < 3) fail('The final needs at least 3 players');
        Object.assign(r, { final: true, finished: [], stage: 'playing', paused: null });
        this.deal(r, [top], this.pool(r.settings));
        break;
      }
      case 'restart': if (r.stage === 'lobby') fail('Start the game from the lobby'); r.stage = 'lobby'; this.start(r); break;
      case 'lobby': Object.assign(r, { stage: 'lobby', tables: [], teams: [], paused: null, finished: [], banked: {}, roundBase: 0, final: false, deadlines: {} }); break;
      case 'end': playing(); r.finished = r.tables.map(t => t.id); r.stage = 'over'; r.paused = null; break;
      default: fail('Unknown control');
    }
    this.settle(r);
  }

  private bank(r: Room) {
    if (r.final) return;
    for (const t of r.tables) for (const [s, v] of Object.entries(t.scores)) r.banked[s] = (r.banked[s] ?? 0) + v;
    r.roundBase += Math.max(0, ...r.tables.map(t => t.round));
    r.tables = [];
  }

  kick(r: Room, mid: string) {
    const m = r.members.find(x => x.id === mid) ?? fail('No such player');
    if (r.stage === 'playing') {
      if (r.settings.mode === 'team') {
        const team = r.teams.find(t => t.members.includes(mid));
        if (team && team.members.length === 1) { const t = this.tableOf(r, team.id); if (t) E.removeSeat(t, team.id); r.teams = r.teams.filter(x => x !== team); }
        else if (team) team.members = team.members.filter(x => x !== mid);
      } else {
        const t = this.tableOf(r, mid);
        if (t && !r.finished.includes(t.id)) E.removeSeat(t, mid);
      }
    }
    r.members = r.members.filter(x => x !== m);
  }

  // After any change: re-arm timers whose phase moved on, then persist.
  settle(r: Room) {
    for (const t of r.tables) {
      const key = r.finished.includes(t.id) ? 'done' : `${t.round}:${t.phase}:${t.teller}:${t.seats.length}`;
      if (r.phaseKey[t.id] === key) continue;
      r.phaseKey[t.id] = key;
      const secs = key === 'done' ? 0 : r.settings.timers[t.phase === 'story' ? 'story' : t.phase === 'submit' ? 'submit' : t.phase === 'write' ? 'write' : t.phase === 'vote' ? 'vote' : 'results'];
      if (r.paused) r.paused[t.id] = secs ? secs * 1000 : -1;
      else r.deadlines[t.id] = secs ? Date.now() + secs * 1000 : null;
    }
    this.save(r);
  }

  // Called twice a second. Returns true when the room changed.
  tick(r: Room, now = Date.now()) {
    if (r.stage !== 'playing' || r.paused) return false;
    let changed = false;
    for (const t of r.tables) {
      const d = r.deadlines[t.id];
      if (d && now >= d) { r.deadlines[t.id] = null; this.advance(r, t); changed = true; }
    }
    if (changed) this.settle(r);
    return changed;
  }

  // ---------- views ----------
  seatInfo(r: Room) {
    const info: Record<string, { name: string; avatar: number; color: number; members?: string[] }> = {};
    for (const m of r.members) info[m.id] = { name: m.name, avatar: m.avatar, color: m.color };
    r.teams.forEach((t, i) => {
      const first = r.members.find(m => t.members.includes(m.id));
      info[t.id] = { name: t.name, avatar: first?.avatar ?? 0, color: i % COLORS.length, members: t.members };
    });
    return info;
  }

  board(r: Room) {
    const seats = r.final ? r.tables[0]?.seats ?? [] : r.settings.mode === 'team' ? r.teams.map(t => t.id) : r.members.map(m => m.id);
    const deltaOf = (s: string) => { const t = this.tableOf(r, s); return t?.phase === 'results' ? t.delta[s] ?? 0 : 0; };
    const rows = seats.map(s => ({ seat: s, score: this.total(r, s), delta: deltaOf(s), table: this.tableOf(r, s)?.id ?? null }));
    const rank = (key: (x: (typeof rows)[0]) => number) => {
      const sorted = [...rows].sort((a, b) => key(b) - key(a));
      return (x: (typeof rows)[0]) => sorted.findIndex(y => key(y) === key(x)) + 1;
    };
    const now = rank(x => x.score), before = rank(x => x.score - x.delta);
    return rows.map(x => ({ ...x, rank: now(x), prev: before(x) })).sort((a, b) => a.rank - b.rank);
  }

  snapshot(r: Room, who: { host: boolean; member: Member | null }) {
    const seat = who.member ? this.seatOf(r, who.member.id) : null;
    const mine = this.tableOf(r, seat);
    const board = this.board(r);
    return {
      now: Date.now(),
      code: r.code, stage: r.stage, settings: r.settings, paused: !!r.paused, final: r.final, roundBase: r.roundBase,
      members: r.members.map(({ id, name, avatar, color, connected }) => ({ id, name, avatar, color, connected })),
      teams: r.teams, seats: this.seatInfo(r),
      host: who.host,
      me: who.member ? { id: who.member.id, name: who.member.name, avatar: who.member.avatar, color: who.member.color } : null,
      seat,
      table: mine ? E.view(mine, seat) : null,
      tables: who.host ? r.tables.map(t => E.view(t, null)) : [],
      deadlines: r.deadlines,
      finished: r.finished,
      board,
      winners: r.stage === 'over' || r.stage === 'interlude' ? board.filter(b => b.rank === 1).map(b => b.seat) : [],
    };
  }
}
export type Snapshot = ReturnType<Rooms['snapshot']>;
