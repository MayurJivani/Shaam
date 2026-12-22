// Pure rules for one Reverie table. The server owns tables; clients only ever see view().
// Rules follow the 2021 Dixit rulebook: 6 cards (7 with 3 players), clue, secret submissions (2 each with 3 players),
// shuffled reveal, secret votes, no self-votes, scoring 3/3 or 0/2 plus 1 per decoy vote, refill, storyteller passes left.
// "reverse" and "gallery" are Reverie's own modes: everyone writes, everyone votes for a favourite entry.

export type Kind = 'dixit' | 'reverse' | 'gallery';
export type Phase = 'story' | 'submit' | 'write' | 'vote' | 'results';

export interface Entry { text: string; card?: string }
export interface Table {
  id: string;
  kind: Kind;
  seats: string[];
  teller: number;
  round: number;
  phase: Phase;
  deck: string[];
  discard: string[];
  hands: Record<string, string[]>;
  clue: string | null;
  submissions: Record<string, string[]>;
  order: string[];
  image: string | null;
  gallery: string[];
  prompt: string | null;
  entries: Record<string, Entry>;
  entryOrder: string[];
  votes: Record<string, string>;
  scores: Record<string, number>;
  delta: Record<string, number>;
  joining: string[];
  rng: number;
}

export class RuleError extends Error {}
const fail = (msg: string): never => { throw new RuleError(msg); };

export const PROMPTS = [
  'Your Monday morning', 'The last day of summer', 'A secret you never told', 'What the cat is thinking',
  'The group chat at 3 a.m.', 'Your first day at a new job', 'A dream you keep having', 'How the universe ends',
  'Your inner child', 'The moment before the plot twist', 'A love letter', 'The villain origin story',
  'What hides under the bed', 'The best excuse ever', 'A song stuck in your head', 'Your future self',
  'Running late', 'The museum after closing', 'Homesick', 'A very small victory',
];

export const handSize = (seats: number) => (seats === 3 ? 7 : 6);
export const picks = (seats: number) => (seats === 3 ? 2 : 1);
export const CLUE_MAX = 120;
const GALLERY = 8;

// mulberry32: shuffles are reproducible from the table's private seed, which never leaves the server.
function next(t: Table) {
  let x = (t.rng = (t.rng + 0x6d2b79f5) | 0);
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(t: Table, list: T[]) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next(t) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function draw(t: Table) {
  if (!t.deck.length) { t.deck = shuffle(t, t.discard); t.discard = []; }
  return t.deck.pop() ?? fail('The deck is empty');
}

export const minCards = (kind: Kind, seats: number) =>
  kind === 'dixit' ? seats * handSize(seats) + seats * picks(seats) : kind === 'gallery' ? GALLERY * 2 : 4;

export function newTable(id: string, kind: Kind, seats: string[], pool: string[], seed: number): Table {
  if (seats.length < 3) fail('A table needs at least 3 players');
  if (new Set(pool).size !== pool.length) fail('Duplicate cards in the deck');
  if (pool.length < minCards(kind, seats.length)) fail(`Not enough cards: this table needs at least ${minCards(kind, seats.length)}`);
  const t: Table = {
    id, kind, seats: [...seats], teller: 0, round: 1, phase: 'story', deck: [], discard: [], hands: {}, clue: null,
    submissions: {}, order: [], image: null, gallery: [], prompt: null, entries: {}, entryOrder: [], votes: {},
    scores: Object.fromEntries(seats.map(s => [s, 0])), delta: {}, joining: [], rng: seed | 0,
  };
  t.deck = shuffle(t, pool);
  t.teller = Math.floor(next(t) * seats.length);
  for (const s of seats) t.hands[s] = [];
  begin(t);
  return t;
}

function begin(t: Table) {
  // Late joiners take their seat between turns, and every hand is evened out to the (maybe new) hand size.
  for (const s of t.joining) if (!t.seats.includes(s)) { t.seats.push(s); t.scores[s] ??= 0; t.hands[s] = []; }
  t.joining = [];
  if (t.kind === 'dixit') for (const s of t.seats) {
    while (t.hands[s].length > handSize(t.seats.length)) t.discard.push(t.hands[s].pop()!);
    while (t.hands[s].length < handSize(t.seats.length)) t.hands[s].push(draw(t));
  }
  Object.assign(t, { clue: null, submissions: {}, order: [], image: null, gallery: [], prompt: null, entries: {}, entryOrder: [], votes: {}, delta: {} });
  if (t.kind === 'dixit') t.phase = 'story';
  else {
    t.phase = 'write';
    if (t.kind === 'reverse') t.image = draw(t);
    else { t.gallery = Array.from({ length: GALLERY }, () => draw(t)); t.prompt = PROMPTS[Math.floor(next(t) * PROMPTS.length)]; }
  }
}

const tellerId = (t: Table) => t.seats[t.teller];
const voters = (t: Table) => t.seats.filter(s => s !== tellerId(t));
const need = (t: Table, seat: string) => t.seats.includes(seat) || fail('You are not at this table');
export const cleanText = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CLUE_MAX);

export type Action =
  | { t: 'tell'; seat: string; card: string; clue: string }
  | { t: 'submit'; seat: string; cards: string[] }
  | { t: 'write'; seat: string; text: string; card?: string }
  | { t: 'vote'; seat: string; choice: string }
  | { t: 'advance' }; // timeout or host skip: fills in for whoever is missing, or starts the next round

export function apply(t: Table, a: Action): void {
  if (a.t === 'advance') return advance(t);
  need(t, a.seat);
  if (a.t === 'tell') {
    if (t.kind !== 'dixit' || t.phase !== 'story') fail('It is not time for a clue');
    if (a.seat !== tellerId(t)) fail('Only the storyteller gives the clue');
    if (!t.hands[a.seat].includes(a.card)) fail('That card is not in your hand');
    const clue = cleanText(a.clue);
    if (!clue) fail('Write a clue first');
    t.clue = clue;
    take(t, a.seat, [a.card]);
    t.phase = 'submit';
  } else if (a.t === 'submit') {
    if (t.phase !== 'submit') fail('It is not time to submit cards');
    if (a.seat === tellerId(t)) fail('The storyteller has already played');
    if (t.submissions[a.seat]) fail('You have already submitted');
    const cards = Array.isArray(a.cards) ? a.cards.map(String) : [];
    const n = picks(t.seats.length);
    if (cards.length !== n || new Set(cards).size !== n) fail(n === 1 ? 'Pick exactly one card' : `Pick exactly ${n} different cards`);
    if (!cards.every(c => t.hands[a.seat].includes(c))) fail('That card is not in your hand');
    take(t, a.seat, cards);
    if (voters(t).every(s => t.submissions[s])) reveal(t);
  } else if (a.t === 'write') {
    if (t.phase !== 'write') fail('It is not time to write');
    if (t.entries[a.seat]) fail('You have already written');
    const text = cleanText(a.text);
    if (!text) fail('Write something first');
    if (t.kind === 'gallery' && !t.gallery.includes(String(a.card))) fail('Pick a picture from the gallery');
    t.entries[a.seat] = t.kind === 'gallery' ? { text, card: String(a.card) } : { text };
    if (t.seats.every(s => t.entries[s])) reveal(t);
  } else if (a.t === 'vote') {
    if (t.phase !== 'vote') fail('It is not time to vote');
    if (t.kind === 'dixit' && a.seat === tellerId(t)) fail('The storyteller does not vote');
    if (t.votes[a.seat] != null) fail('You have already voted');
    const choice = String(a.choice);
    if (t.kind === 'dixit') {
      if (!t.order.includes(choice)) fail('No such card on the table');
      if (t.submissions[a.seat]?.includes(choice)) fail('You cannot vote for your own card');
    } else {
      const owner = t.entryOrder[Number(choice)];
      if (!/^\d+$/.test(choice) || owner == null) fail('No such entry');
      if (owner === a.seat) fail('You cannot vote for your own entry');
    }
    t.votes[a.seat] = choice;
    if (eligible(t).every(s => t.votes[s] != null)) score(t);
  }
}

// Who still has to vote: dixit non-storytellers; free modes everyone who could vote for someone else's entry.
export const eligible = (t: Table) =>
  t.kind === 'dixit' ? t.seats.filter(s => s !== tellerId(t)) : t.seats.filter(s => t.entryOrder.some(o => o !== s));

function take(t: Table, seat: string, cards: string[]) {
  t.hands[seat] = t.hands[seat].filter(c => !cards.includes(c));
  t.submissions[seat] = cards;
}

function reveal(t: Table) {
  if (t.kind === 'dixit') t.order = shuffle(t, t.seats.flatMap(s => t.submissions[s] ?? []));
  else t.entryOrder = shuffle(t, t.seats.filter(s => t.entries[s]));
  t.phase = 'vote';
  if (!eligible(t).length) score(t);
}

export function advance(t: Table) {
  if (t.phase === 'story') { // storyteller ran out of time: the turn passes on
    t.teller = (t.teller + 1) % t.seats.length;
  } else if (t.phase === 'submit') {
    for (const s of voters(t)) if (!t.submissions[s]) take(t, s, shuffle(t, t.hands[s]).slice(0, picks(t.seats.length)));
    reveal(t);
  } else if (t.phase === 'write') {
    reveal(t);
  } else if (t.phase === 'vote') {
    score(t); // missing votes abstain
  } else {
    nextRound(t);
  }
}

function score(t: Table) {
  const d: Record<string, number> = Object.fromEntries(t.seats.map(s => [s, 0]));
  if (t.kind === 'dixit') {
    const teller = tellerId(t), story = t.submissions[teller][0];
    const cast = Object.entries(t.votes);
    const found = cast.filter(([, c]) => c === story).length;
    if (cast.length) {
      if (found === 0 || found === cast.length) { for (const s of t.seats) if (s !== teller) d[s] += 2; }
      else { d[teller] += 3; for (const [s, c] of cast) if (c === story) d[s] += 3; }
    }
    for (const [, c] of cast) { const owner = ownerOf(t, c); if (owner && owner !== teller) d[owner] += 1; }
  } else {
    const got: Record<string, number> = {};
    for (const c of Object.values(t.votes)) { const o = t.entryOrder[Number(c)]; got[o] = (got[o] ?? 0) + 1; }
    const top = Math.max(0, ...Object.values(got));
    for (const [s, n] of Object.entries(got)) d[s] += n + (n === top ? 2 : 0);
  }
  for (const s of t.seats) t.scores[s] += d[s];
  t.delta = d;
  t.phase = 'results';
}

// Host "skip round": the turn is void. Played cards go back to their hands, nobody scores, the storyteller passes on.
export function skipRound(t: Table) {
  if (t.phase === 'results') return nextRound(t);
  for (const [s, cs] of Object.entries(t.submissions)) t.hands[s]?.push(...cs);
  t.order = [];
  t.submissions = {};
  if (t.kind === 'dixit') t.teller = (t.teller + 1) % t.seats.length;
  else t.discard.push(...(t.image ? [t.image] : []), ...t.gallery);
  begin(t);
}

export function addSeat(t: Table, seat: string, maxSeats: number) {
  if (t.seats.includes(seat) || t.joining.includes(seat)) return;
  if (t.seats.length + t.joining.length >= maxSeats) fail('This table is full');
  t.joining.push(seat);
}

// A removed player leaves at once: the current turn is voided so no hidden card goes missing mid-vote.
export function removeSeat(t: Table, seat: string) {
  t.joining = t.joining.filter(s => s !== seat);
  const i = t.seats.indexOf(seat);
  if (i < 0) return;
  if (t.seats.length <= 3) fail('A table cannot drop below 3 players');
  const teller = tellerId(t);
  for (const [s, cs] of Object.entries(t.submissions)) t.hands[s]?.push(...cs);
  t.submissions = {}; t.order = [];
  t.discard.push(...(t.hands[seat] ?? []));
  delete t.hands[seat];
  t.seats.splice(i, 1);
  t.teller = teller === seat ? i % t.seats.length : t.seats.indexOf(teller);
  if (t.kind !== 'dixit') t.discard.push(...(t.image ? [t.image] : []), ...t.gallery);
  begin(t);
}

export const ownerOf = (t: Table, card: string) => Object.keys(t.submissions).find(s => t.submissions[s].includes(card));

function nextRound(t: Table) {
  if (t.kind === 'dixit') {
    t.discard.push(...t.order);
    for (const s of t.seats) while (t.hands[s].length < handSize(t.seats.length)) t.hands[s].push(draw(t));
    t.teller = (t.teller + 1) % t.seats.length;
  } else t.discard.push(...(t.image ? [t.image] : []), ...t.gallery);
  t.round++;
  begin(t);
}

// Who the table is waiting on in the current phase.
export function waiting(t: Table): string[] {
  if (t.phase === 'story') return [tellerId(t)];
  if (t.phase === 'submit') return voters(t).filter(s => !t.submissions[s]);
  if (t.phase === 'write') return t.seats.filter(s => !t.entries[s]);
  if (t.phase === 'vote') return eligible(t).filter(s => t.votes[s] == null);
  return [];
}

export interface TableView {
  id: string; kind: Kind; seats: string[]; teller: string | null; round: number; phase: Phase;
  clue: string | null; image: string | null; gallery: string[]; prompt: string | null;
  picks: number; hand: string[] | null; mine: string[]; myVote: string | null; myEntry: Entry | null;
  waiting: string[]; order: string[]; entries: (Entry & { mine: boolean; seat?: string })[];
  scores: Record<string, number>; deckLeft: number;
  results: null | { story: string | null; owners: Record<string, string>; votes: Record<string, string>; delta: Record<string, number> };
}

// The only shape that leaves the server. Hands, the story card, owners and votes stay hidden until results.
export function view(t: Table, seat: string | null): TableView {
  const me = seat && t.seats.includes(seat) ? seat : null;
  const open = t.phase === 'vote' || t.phase === 'results';
  const done = t.phase === 'results';
  return {
    id: t.id, kind: t.kind, seats: t.seats, teller: t.kind === 'dixit' ? tellerId(t) : null, round: t.round, phase: t.phase,
    clue: t.clue, image: t.image, gallery: t.gallery, prompt: t.prompt, picks: picks(t.seats.length),
    hand: me && t.kind === 'dixit' ? t.hands[me] : null,
    mine: (me && t.submissions[me]) || [],
    myVote: (me && t.votes[me]) ?? null,
    myEntry: (me && t.entries[me]) || null,
    waiting: waiting(t),
    order: open ? t.order : [],
    entries: open ? t.entryOrder.map(s => ({ ...t.entries[s], mine: s === me, ...(done ? { seat: s } : {}) })) : [],
    scores: t.scores, deckLeft: t.deck.length,
    results: done ? {
      story: t.kind === 'dixit' ? t.submissions[tellerId(t)][0] : null,
      owners: Object.fromEntries(Object.entries(t.submissions).flatMap(([s, cs]) => cs.map(c => [c, s]))),
      votes: t.votes, delta: t.delta,
    } : null,
  };
}
