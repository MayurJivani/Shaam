import { useMemo, useState } from 'react';
import { useCatalog } from '../catalog';
import { go, Link } from '../main';
import { play } from '../sound';
import { ArtCard, Bubble, Burst, Narration, Panel } from '../ui';
import { Footer, Nav } from './Landing';

const PANELS = [
  ['Pick a card', 'You are the storyteller. Look at your six pictures and choose one in secret.'],
  ['Give a mysterious clue', 'Say a word, a line, a sound. Aim for some players to get it, never all of them.'],
  ['Everyone plays a match', 'The others each play the picture from their own hand that best fits your clue.'],
  ['Shuffle and reveal', 'All the pictures appear on the big screen, shuffled and numbered. Nobody knows whose is whose.'],
  ['Vote for the original', 'Everyone except the storyteller secretly votes for the storyteller\'s picture. Never your own.'],
  ['Earn points', 'Some but not all found it: storyteller and finders +3. Everyone or nobody: storyteller 0, the rest +2. Each vote a decoy attracts: +1 to its owner.'],
];

// A full turn against three bots: you tell, they play and vote, the real scoring rules settle it.
function Demo() {
  const cat = useCatalog();
  const cards = useMemo(() => (cat ? [...cat.cards].sort((a, b) => a.id.localeCompare(b.id)).filter((_, i) => i % 7 === 3).slice(0, 9) : []), [cat]);
  const [step, setStep] = useState<'pick' | 'clue' | 'reveal' | 'done'>('pick');
  const [mine, setMine] = useState<string | null>(null);
  const [clue, setClue] = useState('');
  const [votes, setVotes] = useState<number[]>([]);
  if (cards.length < 9) return null;
  const hand = cards.slice(0, 6), decoys = cards.slice(6, 9);
  const spread = mine ? [decoys[0], mine, decoys[1], decoys[2]].map(c => (typeof c === 'string' ? c : c.id)) : [];
  const found = votes.filter(v => spread[v] === mine).length;
  const storyPts = found === 0 || found === 3 ? 0 : 3;
  const finish = () => {
    // bots guess: the longer your clue, the likelier they find you
    const p = Math.min(.85, .25 + clue.trim().split(/\s+/).length * .12);
    const v = [0, 1, 2].map(i => ((i * 37 + clue.length * 11) % 100) / 100 < p ? 1 : [0, 2, 3][i]);
    setVotes(v); setStep('done');
    play(v.filter(x => x === 1).length % 3 ? 'correct' : 'wrong');
  };
  return (
    <Panel className="mt-12 p-6" color="bg-paper">
      <h2 className="display text-5xl">Play a practice turn</h2>
      {step === 'pick' && (
        <>
          <p className="mt-2 text-lg">You are the storyteller. Tap the picture you want to tell a story about.</p>
          <div className="mt-6 grid grid-cols-3 gap-5 md:grid-cols-6">{hand.map((c, i) => <ArtCard key={c.id} id={c.id} tilt={i % 2 ? 2 : -2} selected={mine === c.id} onClick={() => { setMine(c.id); play('select'); }} />)}</div>
          <button className="btn btn-red mt-6" disabled={!mine} onClick={() => setStep('clue')}>Use this picture</button>
        </>
      )}
      {step === 'clue' && mine && (
        <form className="mt-4 flex flex-col gap-4 md:flex-row md:items-end" onSubmit={e => { e.preventDefault(); if (clue.trim()) { setStep('reveal'); play('reveal'); } }}>
          <div className="w-40"><ArtCard id={mine} /></div>
          <label className="flex flex-1 flex-col gap-1"><span className="chunky">Your clue</span><input className="field display text-2xl" value={clue} onChange={e => setClue(e.target.value)} placeholder="Homesick" autoFocus /></label>
          <button className="btn btn-red" disabled={!clue.trim()}>Tell it</button>
        </form>
      )}
      {(step === 'reveal' || step === 'done') && (
        <>
          <Bubble className="mx-auto mt-4 max-w-xl"><p className="display text-4xl">“{clue}”</p></Bubble>
          <p className="mt-10 text-center text-lg">Three bots played their decoys. Everything is shuffled:</p>
          <div className="mx-auto mt-6 grid max-w-3xl grid-cols-2 gap-6 md:grid-cols-4">
            {spread.map((c, i) => (
              <div key={c} className="relative">
                <ArtCard id={c} number={i + 1} tilt={[-2, 1, -1, 2][i]} dim={step === 'done' && c !== mine && !votes.includes(i)} />
                {step === 'done' && <p className="chunky mt-2 text-center">{c === mine ? 'Yours' : `Bot ${['A', 'B', 'C'][[0, 2, 3].indexOf(i)]}`} · {votes.filter(v => v === i).length} vote{votes.filter(v => v === i).length === 1 ? '' : 's'}</p>}
              </div>
            ))}
          </div>
          {step === 'reveal' && <div className="mt-6 text-center"><button className="btn btn-red btn-xl" onClick={finish}>Let the bots vote</button></div>}
          {step === 'done' && (
            <div className="mt-8 flex flex-col items-center gap-3 text-center">
              <Burst text={storyPts ? 'BRILLIANT!' : found ? 'TOO OBVIOUS!' : 'TOO OBSCURE!'} className="size-40" textClass="text-2xl" color={storyPts ? '#64D8A0' : '#F04444'} />
              <p className="text-xl">{found} of 3 found your picture, so you score <b>{storyPts}</b>. {storyPts ? 'Perfect balance.' : found ? 'Everyone found it: make the clue less literal.' : 'Nobody found it: give them a little more to hold.'}</p>
              <button className="btn btn-paper" onClick={() => { setStep('pick'); setMine(null); setClue(''); setVotes([]); }}>Try another turn</button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

export default function Tutorial() {
  const cat = useCatalog();
  const art = cat?.cards.filter((_, i) => i % 11 === 5).slice(0, 6) ?? [];
  return (
    <div className="min-h-dvh">
      <Nav />
      <main className="mx-auto max-w-6xl px-4 pb-20">
        <Narration className="-rotate-1">Origin story</Narration>
        <h1 className="display mt-3 text-7xl md:text-8xl">How to play</h1>
        <p className="mt-2 max-w-2xl text-lg">3 to 8 players. First to 30 points wins. With 3 players everyone holds 7 cards and plays 2 decoys each.</p>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {PANELS.map(([t, b], i) => (
            <li key={t}>
              <Panel as="div" className="h-full p-4" tilt={[-1.5, 1, -.5, 1.2, -1, .6][i]}>
                <span className="display absolute -left-3 -top-5 grid size-14 place-items-center rounded-full border-4 border-ink bg-yellow text-4xl shadow-ink-sm">{i + 1}</span>
                {art[i] && <div className="mx-auto w-2/3"><ArtCard id={art[i].id} tilt={i % 2 ? 3 : -3} /></div>}
                <h2 className="display mt-4 text-4xl">{t}</h2>
                <p className="mt-1 text-lg leading-snug">{b}</p>
              </Panel>
            </li>
          ))}
        </ol>
        <Demo />
        <Panel className="mt-12 p-6" color="bg-mint">
          <h2 className="display text-5xl">Reverie's own rules</h2>
          <ul className="mt-3 list-disc space-y-1 pl-6 text-lg">
            <li>Classic follows the official Dixit rulebook. Timers are optional: a storyteller who runs out of time passes the turn; missing cards are played at random; missing votes are skipped.</li>
            <li>Quick Play, Team, Reverse, Gallery, Large Group and Championship are Reverie adaptations. Their rules are shown when the host picks them.</li>
          </ul>
          <a className="btn btn-paper mt-5" href="https://cdn.svc.asmodee.net/production-libellud/uploads/2022/03/DIXIT_REFRESH_RULES_US-UK-AU_BD.pdf" target="_blank" rel="noreferrer">Official Dixit rulebook (PDF)</a>
        </Panel>
        <div className="mt-10 flex flex-wrap gap-4"><button className="btn btn-red btn-xl" onClick={() => go('/create')}>Create a game</button><Link to="/join" className="btn btn-blue btn-xl">Join a game</Link></div>
      </main>
      <Footer />
    </div>
  );
}
