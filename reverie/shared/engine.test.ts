import { describe, expect, it } from 'vitest';
import { addSeat, apply, handSize, newTable, removeSeat, RuleError, skipRound, view, type Table } from './engine';

const pool = (n = 120) => Array.from({ length: n }, (_, i) => `c${i}`);
const seatsOf = (n: number) => ['pink', 'blue', 'green', 'violet', 'yellow', 'red', 'orange', 'teal'].slice(0, n);
const teller = (t: Table) => t.seats[t.teller];
const tell = (t: Table) => apply(t, { t: 'tell', seat: teller(t), card: t.hands[teller(t)][0], clue: '  Rebirth ' });
const submitAll = (t: Table) => { for (const s of t.seats) if (s !== teller(t)) apply(t, { t: 'submit', seat: s, cards: t.hands[s].slice(0, t.seats.length === 3 ? 2 : 1) }); };
const cardOf = (t: Table, s: string) => t.submissions[s][0];

describe('setup', () => {
  it('deals 6 cards (7 with 3 players), no duplicates anywhere', () => {
    for (const n of [3, 4, 8]) {
      const t = newTable('x', 'dixit', seatsOf(n), pool(), 1);
      for (const s of t.seats) expect(t.hands[s]).toHaveLength(handSize(n));
      const all = [...t.deck, ...Object.values(t.hands).flat()];
      expect(new Set(all).size).toBe(all.length);
      expect(all).toHaveLength(120);
    }
  });
  it('rejects tiny tables, duplicate cards and short decks', () => {
    expect(() => newTable('x', 'dixit', seatsOf(2), pool(), 1)).toThrow(RuleError);
    expect(() => newTable('x', 'dixit', seatsOf(4), ['a', 'a', ...pool()], 1)).toThrow(/Duplicate/);
    expect(() => newTable('x', 'dixit', seatsOf(8), pool(40), 1)).toThrow(/Not enough/);
  });
  it('picks a random first storyteller', () => {
    const firsts = new Set(Array.from({ length: 30 }, (_, i) => newTable('x', 'dixit', seatsOf(5), pool(), i).teller));
    expect(firsts.size).toBeGreaterThan(2);
  });
});

describe('a classic turn', () => {
  it('validates clue, submissions and votes', () => {
    const t = newTable('x', 'dixit', seatsOf(4), pool(), 7);
    const other = t.seats.find(s => s !== teller(t))!;
    expect(() => apply(t, { t: 'tell', seat: other, card: t.hands[other][0], clue: 'x' })).toThrow(/storyteller/);
    expect(() => apply(t, { t: 'tell', seat: teller(t), card: 'nope', clue: 'x' })).toThrow(/not in your hand/);
    expect(() => apply(t, { t: 'tell', seat: teller(t), card: t.hands[teller(t)][0], clue: '   ' })).toThrow(/clue/);
    expect(() => apply(t, { t: 'submit', seat: other, cards: [t.hands[other][0]] })).toThrow(/not time/);
    tell(t);
    expect(t.clue).toBe('Rebirth');
    expect(t.phase).toBe('submit');
    expect(() => apply(t, { t: 'submit', seat: other, cards: [t.hands[other][0], t.hands[other][1]] })).toThrow(/exactly one/);
    expect(() => apply(t, { t: 'submit', seat: other, cards: [t.order[0] ?? 'zzz'] })).toThrow(/not in your hand/);
    expect(() => apply(t, { t: 'submit', seat: 'stranger', cards: ['c1'] })).toThrow(/not at this table/);
    apply(t, { t: 'submit', seat: other, cards: [t.hands[other][0]] });
    expect(() => apply(t, { t: 'submit', seat: other, cards: [t.hands[other][0]] })).toThrow(/already submitted/);
    submitAll2(t);
    expect(t.phase).toBe('vote');
    expect(t.order).toHaveLength(4);
    expect(() => apply(t, { t: 'vote', seat: other, choice: cardOf(t, other) })).toThrow(/your own card/);
    expect(() => apply(t, { t: 'vote', seat: teller(t), choice: t.order[0] })).toThrow(/storyteller does not vote/);
    expect(() => apply(t, { t: 'vote', seat: other, choice: 'zzz' })).toThrow(/No such card/);
    apply(t, { t: 'vote', seat: other, choice: cardOf(t, teller(t)) });
    expect(() => apply(t, { t: 'vote', seat: other, choice: cardOf(t, teller(t)) })).toThrow(/already voted/);
  });

  it('scores the rulebook example: 3, 5, 3, 1, 0, 0', () => {
    const t = newTable('x', 'dixit', seatsOf(6), pool(), 3);
    t.teller = 0; // pink tells
    tell(t); submitAll(t);
    const [pink, blue, green, violet, yellow, red] = t.seats;
    const v = (s: string, target: string) => apply(t, { t: 'vote', seat: s, choice: cardOf(t, target) });
    v(blue, pink); v(green, pink); v(red, violet); v(violet, blue); v(yellow, blue);
    expect(t.phase).toBe('results');
    expect(t.delta).toEqual({ pink: 3, blue: 5, green: 3, violet: 1, yellow: 0, red: 0 });
  });

  it('everyone or nobody finding it: storyteller 0, others 2 plus decoy bonuses', () => {
    const all = newTable('x', 'dixit', seatsOf(4), pool(), 3);
    all.teller = 0; tell(all); submitAll(all);
    for (const s of all.seats.slice(1)) apply(all, { t: 'vote', seat: s, choice: cardOf(all, all.seats[0]) });
    expect(all.delta).toEqual({ pink: 0, blue: 2, green: 2, violet: 2 });

    const none = newTable('x', 'dixit', seatsOf(4), pool(), 3);
    none.teller = 0; tell(none); submitAll(none);
    const [, b, g, v] = none.seats;
    apply(none, { t: 'vote', seat: b, choice: cardOf(none, g) });
    apply(none, { t: 'vote', seat: g, choice: cardOf(none, b) });
    apply(none, { t: 'vote', seat: v, choice: cardOf(none, b) });
    expect(none.delta).toEqual({ pink: 0, blue: 4, green: 3, violet: 2 });
  });

  it('3 players: 7 cards, two submissions each, bonus per vote on either card, draw back to 7', () => {
    const t = newTable('x', 'dixit', seatsOf(3), pool(), 5);
    t.teller = 0; tell(t);
    const [p, b, g] = t.seats;
    expect(() => apply(t, { t: 'submit', seat: b, cards: [t.hands[b][0]] })).toThrow(/2 different/);
    expect(() => apply(t, { t: 'submit', seat: b, cards: [t.hands[b][0], t.hands[b][0]] })).toThrow(/2 different/);
    submitAll(t);
    expect(t.order).toHaveLength(5);
    apply(t, { t: 'vote', seat: b, choice: cardOf(t, p) });
    apply(t, { t: 'vote', seat: g, choice: t.submissions[b][1] });
    expect(t.delta).toEqual({ pink: 3, blue: 4, green: 0 });
    apply(t, { t: 'advance' });
    for (const s of t.seats) expect(t.hands[s]).toHaveLength(7);
  });

  it('rotates the storyteller left, refills hands, and reshuffles the discard when the deck runs dry', () => {
    const t = newTable('x', 'dixit', seatsOf(4), pool(32), 9); // 24 dealt, 8 in the deck
    const start = t.teller;
    for (let r = 0; r < 6; r++) {
      expect(t.teller).toBe((start + r) % 4);
      tell(t); submitAll(t);
      for (const s of t.seats) if (s !== teller(t)) apply(t, { t: 'vote', seat: s, choice: t.order.find(c => !t.submissions[s].includes(c))! });
      apply(t, { t: 'advance' });
      for (const s of t.seats) expect(t.hands[s]).toHaveLength(6);
      const all = [...t.deck, ...t.discard, ...Object.values(t.hands).flat()];
      expect(new Set(all).size).toBe(all.length);
    }
    expect(t.round).toBe(7);
  });

  it('timeouts: skipped storyteller passes the turn, missing cards are auto-played, missing votes abstain', () => {
    const t = newTable('x', 'dixit', seatsOf(4), pool(), 2);
    const first = t.teller;
    apply(t, { t: 'advance' });
    expect(t.phase).toBe('story');
    expect(t.teller).toBe((first + 1) % 4);
    tell(t);
    apply(t, { t: 'advance' });
    expect(t.phase).toBe('vote');
    expect(t.order).toHaveLength(4);
    apply(t, { t: 'advance' });
    expect(t.phase).toBe('results');
    expect(Object.values(t.delta).every(v => v === 0)).toBe(true);
  });
});

describe('host changes mid-game', () => {
  it('skip round returns played cards and passes the storyteller on, no points', () => {
    const t = newTable('x', 'dixit', seatsOf(4), pool(), 6);
    const first = t.teller;
    tell(t); submitAll(t);
    skipRound(t);
    expect(t.phase).toBe('story');
    expect(t.teller).toBe((first + 1) % 4);
    for (const s of t.seats) expect(t.hands[s]).toHaveLength(6);
    expect(Object.values(t.scores).every(v => v === 0)).toBe(true);
  });
  it('late joiners sit down at the next turn with a full hand; 3 to 4 players shrinks hands to 6', () => {
    const t = newTable('x', 'dixit', seatsOf(3), pool(), 6);
    addSeat(t, 'late', 8);
    tell(t);
    expect(t.seats).not.toContain('late');
    skipRound(t);
    expect(t.seats).toContain('late');
    for (const s of t.seats) expect(t.hands[s]).toHaveLength(6);
    expect(() => { for (let i = 0; i < 5; i++) addSeat(t, `x${i}`, 8); }).toThrow(/full/);
  });
  it('removing the storyteller hands the turn to the next seat; never below 3', () => {
    const t = newTable('x', 'dixit', seatsOf(4), pool(), 6);
    t.teller = 1; tell(t);
    const nextUp = t.seats[2];
    removeSeat(t, t.seats[1]);
    expect(teller(t)).toBe(nextUp);
    expect(t.phase).toBe('story');
    for (const s of t.seats) expect(t.hands[s]).toHaveLength(7);
    expect(() => removeSeat(t, t.seats[0])).toThrow(/below 3/);
  });
});

describe('privacy', () => {
  it('never shows other hands, the story card, owners or votes before results', () => {
    const t = newTable('x', 'dixit', seatsOf(4), pool(), 4);
    tell(t);
    const story = t.submissions[teller(t)][0];
    const other = t.seats.find(s => s !== teller(t))!;
    for (const who of [null, other]) {
      const v = JSON.stringify(view(t, who));
      expect(v).not.toContain(`"${story}"`);
      for (const s of t.seats) if (s !== who) for (const c of t.hands[s]) expect(v).not.toContain(`"${c}"`);
      expect(v).not.toContain('"rng"');
    }
    expect(view(t, teller(t)).mine).toEqual([story]);
    submitAll(t);
    const pub = view(t, null);
    expect(pub.order).toHaveLength(4);
    expect(pub.results).toBeNull();
    apply(t, { t: 'vote', seat: other, choice: t.order.find(c => c !== cardOf(t, other))! });
    expect(JSON.stringify(view(t, null))).not.toContain('"votes"');
    expect(view(t, other).myVote).toBeTruthy();
  });
});

describe('reverse and gallery modes', () => {
  it('reverse: everyone writes for one image, votes for a favourite, no self-votes', () => {
    const t = newTable('x', 'reverse', seatsOf(4), pool(), 1);
    expect(t.phase).toBe('write');
    expect(t.image).toBeTruthy();
    t.seats.forEach((s, i) => apply(t, { t: 'write', seat: s, text: `clue ${i}` }));
    expect(t.phase).toBe('vote');
    const pub = view(t, t.seats[0]);
    expect(pub.entries.every(e => e.seat === undefined)).toBe(true);
    const own = pub.entries.findIndex(e => e.mine);
    expect(() => apply(t, { t: 'vote', seat: t.seats[0], choice: String(own) })).toThrow(/own entry/);
    const idx = (s: string) => String(t.entryOrder.indexOf(s));
    const [a, b, c, d] = t.seats;
    apply(t, { t: 'vote', seat: a, choice: idx(b) });
    apply(t, { t: 'vote', seat: c, choice: idx(b) });
    apply(t, { t: 'vote', seat: d, choice: idx(a) });
    apply(t, { t: 'vote', seat: b, choice: idx(a) });
    expect(t.delta).toEqual({ [a]: 4, [b]: 4, [c]: 0, [d]: 0 });
  });
  it('gallery: entries must use a gallery picture', () => {
    const t = newTable('x', 'gallery', seatsOf(3), pool(), 1);
    expect(t.gallery).toHaveLength(8);
    expect(t.prompt).toBeTruthy();
    expect(() => apply(t, { t: 'write', seat: t.seats[0], text: 'hi', card: 'zzz' })).toThrow(/gallery/);
    apply(t, { t: 'write', seat: t.seats[0], text: 'hi', card: t.gallery[0] });
    apply(t, { t: 'advance' });
    expect(t.phase).toBe('vote');
    expect(t.entryOrder).toEqual([t.seats[0]]);
    apply(t, { t: 'vote', seat: t.seats[1], choice: '0' });
    expect(t.phase).toBe('vote');
    apply(t, { t: 'vote', seat: t.seats[2], choice: '0' });
    expect(t.phase).toBe('results');
    expect(t.delta[t.seats[0]]).toBe(4);
    apply(t, { t: 'advance' });
    expect(t.round).toBe(2);
    expect(t.gallery).toHaveLength(8);
  });
});

function submitAll2(t: Table) { for (const s of t.seats) if (s !== teller(t) && !t.submissions[s]) apply(t, { t: 'submit', seat: s, cards: [t.hands[s][0]] }); }
