import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { CLUE_MAX, type TableView } from '../../shared/engine';
import { MODES } from '../../shared/modes';
import { useCatalog } from '../catalog';
import { Clue, Envelope, PHASE_COLOR, phaseName, Spread, verdict, Winner, type SeatInfo } from '../game';
import { go } from '../main';
import { act, bind, forgetSeat, onKicked, seatFor, send, unbind, useConnected, useCountdown, useSnapshot, type Snapshot } from '../net';
import { play } from '../sound';
import { ArtCard, Avatar, Bubble, Burst, Countdown, cx, Icon, Lightbox, Logo, Narration, Panel, SoundToggle, Toast } from '../ui';

export default function Play({ code }: { code: string }) {
  const s = useSnapshot();
  const online = useConnected();
  const [err, setErr] = useState('');
  const [lost, setLost] = useState('');
  useCatalog();

  useEffect(() => {
    const seat = seatFor(code);
    if (!seat) { go(`/join/${code}`); return; }
    void bind('resume', { code, ...seat }).then(r => { if (!r.ok) { forgetSeat(code); setLost(r.error); } });
    const off = onKicked(() => { forgetSeat(code); setLost('The host removed you from this room.'); });
    return () => { off(); unbind(); };
  }, [code]);

  if (lost) return (
    <div className="grid min-h-dvh place-items-center bg-blue p-5">
      <Panel className="max-w-sm p-6 text-center">
        <h1 className="display text-4xl">Off the page!</h1>
        <p className="mt-2 text-lg">{lost}</p>
        <button className="btn btn-red mt-5" onClick={() => go(`/join/${code}`)}>Join again</button>
      </Panel>
    </div>
  );
  if (!s?.me) return <div className="grid min-h-dvh place-items-center"><Logo size="text-6xl" className="wiggle" /></div>;

  const run = async (a: object, sfx: Parameters<typeof play>[0] = 'submit') => {
    const r = await act(a);
    if (r.ok) play(sfx); else setErr(r.error);
    return r.ok;
  };

  return (
    <div className="flex min-h-dvh flex-col">
      {!online && <div role="status" className="sticky top-0 z-50 border-b-4 border-ink bg-red py-1 text-center chunky text-paper">Reconnecting...</div>}
      <PlayerBar s={s} />
      <main className="flex flex-1 flex-col">
        {s.stage === 'lobby' && <Lobby s={s} setErr={setErr} />}
        {s.stage === 'playing' && <Game s={s} run={run} />}
        {(s.stage === 'over' || s.stage === 'interlude') && <Over s={s} />}
      </main>
      <Toast text={err} onDone={() => setErr('')} />
    </div>
  );
}

function PlayerBar({ s }: { s: Snapshot }) {
  const me = s.me!;
  const t = s.table;
  const secs = useCountdown(t ? s.deadlines[t.id] : null, s.skew);
  const mine = s.board.find(b => b.seat === s.seat);
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b-4 border-ink bg-paper px-3 py-2">
      <Avatar avatar={me.avatar} color={me.color} name={me.name} size="size-10" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="chunky truncate text-lg">{me.name}</p>
        <p className="text-xs">{s.code}{t ? ` · Round ${s.roundBase + t.round}` : ''}{s.seat && (s.seats as SeatInfo)[s.seat]?.members ? ` · ${(s.seats as SeatInfo)[s.seat].name}` : ''}</p>
      </div>
      {mine && <span className="display tabular border-[3px] border-ink bg-yellow px-2 text-3xl shadow-ink-sm" aria-label={`Your score ${mine.score}, rank ${mine.rank}`}>{mine.score}<span className="ml-1 text-base">#{mine.rank}</span></span>}
      {s.paused ? <span className="chunky border-[3px] border-ink bg-yellow px-2">PAUSED</span> : <Countdown secs={secs} className="size-12 text-2xl" />}
      <SoundToggle />
    </header>
  );
}

function Lobby({ s, setErr }: { s: Snapshot; setErr: (e: string) => void }) {
  const cat = useCatalog();
  const me = s.me!;
  const taken = new Set(s.members.filter(m => m.id !== me.id).map(m => m.avatar));
  const mode = MODES[s.settings.mode];
  const pick = async (a: number) => { const r = await send('profile', { avatar: a }); if (!r.ok) setErr(r.error); else play('select'); };
  const leave = async () => { await send('leave'); forgetSeat(s.code); go('/'); };
  return (
    <div className="relative flex flex-1 flex-col gap-5 overflow-hidden bg-yellow p-4">
      <div className="halftone-lg absolute inset-0 opacity-40" aria-hidden />
      <Bubble className="relative mt-2" tail="left"><p className="display text-3xl">You're in! Watch the big screen.</p></Bubble>
      <Panel as="div" className="relative mt-6 p-4">
        <p className="display text-3xl">{mode.name}</p>
        <p className="text-base">{mode.tagline}</p>
        <p className="chunky mt-2">{s.members.length} player{s.members.length === 1 ? '' : 's'} so far. The host starts the game.</p>
      </Panel>
      <section className="relative">
        <h2 className="display mb-2 text-3xl">Change your portrait</h2>
        <div className="grid grid-cols-4 gap-2.5">
          {cat?.avatars.map((_, i) => (
            <button key={i} aria-pressed={me.avatar === i} disabled={taken.has(i)} aria-label={`Portrait ${i + 1}${taken.has(i) ? ', taken' : ''}`} onClick={() => pick(i)}
              className={cx('rounded-sm', me.avatar === i && 'outline-4 outline-offset-2 outline-red', taken.has(i) && 'opacity-30')}>
              <Avatar avatar={i} color={me.avatar === i ? me.color : i % 8} size="size-full aspect-square" />
            </button>
          ))}
        </div>
      </section>
      <button className="btn btn-paper btn-sm relative self-center" onClick={leave}>Leave room</button>
    </div>
  );
}

// The hand: a swipeable strip of cards on phones; tap enlarges, the button inside the preview selects.
function Hand({ cards, picked, max, onPick, locked }: { cards: string[]; picked: string[]; max: number; onPick: (ids: string[]) => void; locked?: boolean }) {
  const [zoom, setZoom] = useState<string | null>(null);
  const toggle = (id: string) => {
    play('select');
    onPick(picked.includes(id) ? picked.filter(x => x !== id) : max === 1 ? [id] : [...picked, id].slice(-max));
  };
  return (
    <>
      <div className="scroll-x flex gap-4 px-6 pb-6 pt-4" role="list" aria-label="Your hand">
        {cards.map((c, i) => (
          <div key={c} role="listitem" className="snap w-[62vw] max-w-64 shrink-0">
            <ArtCard id={c} thumb={false} tilt={[-3, 2, -1.5, 2.5, -2, 1.5, -1][i % 7]} selected={picked.includes(c)} dim={locked && !picked.includes(c)} onClick={() => setZoom(c)} label={`Card ${i + 1}, tap to enlarge`} />
          </div>
        ))}
      </div>
      <p className="-mt-3 text-center text-sm">Swipe through your {cards.length} cards · tap one to look closer</p>
      <Lightbox id={zoom} onClose={() => setZoom(null)} actions={!locked && zoom ? (
        <button className={cx('btn', picked.includes(zoom) ? 'btn-paper' : 'btn-red')} onClick={() => { toggle(zoom); setZoom(null); }}>
          <Icon name={picked.includes(zoom) ? 'x' : 'check'} />{picked.includes(zoom) ? 'Unselect' : 'Choose this card'}
        </button>
      ) : undefined} />
    </>
  );
}

function Waiting({ title, sub, burst }: { title: string; sub?: string; burst?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      {burst && <Burst text={burst} className="size-36" textClass="text-2xl" color="#64D8A0" />}
      <p className="display text-4xl">{title}</p>
      {sub && <p className="text-lg">{sub}</p>}
    </div>
  );
}

function Game({ s, run }: { s: Snapshot; run: (a: object, sfx?: Parameters<typeof play>[0]) => Promise<boolean> }) {
  const t = s.table;
  if (!t) return <Waiting title="Dealing you in..." sub="You join the table at the start of the next turn." />;
  if (s.finished.includes(t.id)) return <Waiting title="Your group is done!" sub="Watch the big screen while the other groups finish." burst="THE END" />;
  return (
    <div className="flex flex-1 flex-col">
      <div className="h-2 border-b-[3px] border-ink" style={{ background: PHASE_COLOR[t.phase] }} aria-hidden />
      {t.kind === 'dixit' ? <DixitTurn s={s} t={t} run={run} /> : <FreeTurn s={s} t={t} run={run} />}
    </div>
  );
}

function DixitTurn({ s, t, run }: { s: Snapshot; t: TableView; run: (a: object, sfx?: Parameters<typeof play>[0]) => Promise<boolean> }) {
  const info = s.seats as SeatInfo;
  const amTeller = t.teller === s.seat;
  const [picked, setPicked] = useState<string[]>([]);
  const [clue, setClue] = useState('');
  const [vote, setVote] = useState<string | null>(null);
  useEffect(() => { setPicked([]); setVote(null); }, [t.phase, t.round, t.teller]);
  const teller = t.teller ? info[t.teller] : null;

  if (t.phase === 'story') {
    if (!amTeller) return (
      <div className="flex flex-1 flex-col">
        <Waiting title={`${teller?.name ?? 'The storyteller'} is the storyteller`} sub="Look at your cards while you wait for the clue." />
        {t.hand && <Hand cards={t.hand} picked={[]} max={0} onPick={() => {}} locked />}
      </div>
    );
    return (
      <div className="flex flex-1 flex-col">
        <div className="px-4 pt-4"><Narration className="-rotate-1">You are the storyteller!</Narration><p className="mt-2 text-lg">Pick a card in secret, then give a clue: a word, a line, a sound. Some should guess it, not everyone.</p></div>
        {t.hand && <Hand cards={t.hand} picked={picked} max={1} onPick={setPicked} />}
        <form className="sticky bottom-0 flex flex-col gap-3 border-t-4 border-ink bg-paper p-4" onSubmit={e => { e.preventDefault(); void run({ t: 'tell', card: picked[0], clue }); }}>
          <label className="flex flex-col gap-1">
            <span className="chunky">Your clue</span>
            <input className="field display text-2xl" value={clue} maxLength={CLUE_MAX} onChange={e => setClue(e.target.value)} placeholder="Rebirth" enterKeyHint="send" />
          </label>
          <button className="btn btn-red btn-xl" disabled={!picked.length || !clue.trim()}>{picked.length ? 'Tell the story!' : 'Pick a card first'}</button>
        </form>
      </div>
    );
  }

  if (t.phase === 'submit') {
    const done = t.mine.length > 0;
    if (amTeller) return <div className="flex flex-1 flex-col items-center gap-6 p-4">{t.clue && <Clue text={t.clue} size="text-4xl" />}<div className="mt-6"><Envelope done={t.seats.length - 1 - t.waiting.length} total={t.seats.length - 1} /></div></div>;
    if (done) return <Waiting title="Card in the envelope!" sub="Waiting for the others to play." burst="SLIPPED IN!" />;
    return (
      <div className="flex flex-1 flex-col">
        <div className="px-4 pt-4">{t.clue && <Clue text={t.clue} size="text-4xl" />}<p className="mt-10 text-center text-lg">Play the card{t.picks > 1 ? `s (${t.picks})` : ''} from your hand that best fits the clue. Fool them!</p></div>
        {t.hand && <Hand cards={t.hand} picked={picked} max={t.picks} onPick={setPicked} />}
        <div className="sticky bottom-0 border-t-4 border-ink bg-paper p-4">
          <button className="btn btn-red btn-xl w-full" disabled={picked.length !== t.picks} onClick={() => run({ t: 'submit', cards: picked })}>{picked.length === t.picks ? 'Submit' : `Pick ${t.picks - picked.length} more`}</button>
        </div>
      </div>
    );
  }

  if (t.phase === 'vote') {
    if (amTeller) return <Waiting title="They're voting on your story..." sub="Fingers crossed: some, not all." />;
    if (t.myVote) return <Waiting title="Vote locked!" sub="Waiting for the others." burst="VOTED!" />;
    return (
      <div className="flex flex-1 flex-col gap-4">
        <div className="px-4 pt-4">{t.clue && <Clue text={t.clue} size="text-3xl" />}<p className="mt-10 text-center text-lg">Which picture is the storyteller's? You cannot pick your own.</p></div>
        <Spread t={t} info={info} pick={vote} onPick={c => { setVote(c); play('select'); }} reveal={false} />
        <div className="sticky bottom-0 mt-4 border-t-4 border-ink bg-paper p-4">
          <button className="btn btn-red btn-xl w-full" disabled={!vote} onClick={() => run({ t: 'vote', choice: vote }, 'vote')}>{vote ? `Vote for #${t.order.indexOf(vote) + 1}` : 'Tap a card'}</button>
        </div>
      </div>
    );
  }

  return <Result s={s} t={t} amTeller={amTeller} />;
}

function Result({ s, t, amTeller }: { s: Snapshot; t: TableView; amTeller: boolean }) {
  const r = t.results!;
  const gain = r.delta[s.seat!] ?? 0;
  const v = verdict(t);
  const right = !amTeller && r.votes[s.seat!] === r.story;
  const fooled = Object.entries(r.votes).filter(([, c]) => t.mine.includes(c) && !amTeller).length;
  const shout = amTeller ? v?.text ?? '' : right ? 'PERFECT GUESS!' : fooled ? `YOU FOOLED ${fooled}!` : 'WRONG!';
  useEffect(() => { play(gain >= 3 || right ? 'correct' : gain ? 'score' : 'wrong'); }, []);
  return (
    <div className="flex flex-1 flex-col items-center gap-4 p-4">
      <Burst text={shout} className="size-44" textClass="text-2xl" color={right || (amTeller && gain) ? '#64D8A0' : fooled ? '#FF80B5' : '#F04444'} />
      <motion.p className="display text-6xl text-red [-webkit-text-stroke:2px_#171717]" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: .4, type: 'spring' }}>+{gain}</motion.p>
      <p className="text-center text-lg">{amTeller ? (gain ? 'Some found it, some didn\'t. A perfect clue.' : 'Everyone or no one found it, so the storyteller scores nothing.') : right ? 'You found the original.' : 'That was not the storyteller\'s card.'}{fooled && !amTeller ? ` Your card drew ${fooled} vote${fooled > 1 ? 's' : ''}.` : ''}</p>
      <div className="w-full max-w-xs"><ArtCard id={r.story!} tilt={-2} badge={<span className="chunky absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap border-[3px] border-ink bg-yellow px-2 text-sm uppercase">The original</span>} /></div>
      <p className="text-sm">Next turn starts from the big screen.</p>
    </div>
  );
}

function FreeTurn({ s, t, run }: { s: Snapshot; t: TableView; run: (a: object, sfx?: Parameters<typeof play>[0]) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const [card, setCard] = useState<string | null>(null);
  const [vote, setVote] = useState<number | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  useEffect(() => { setText(''); setCard(null); setVote(null); }, [t.round, t.phase]);

  if (t.phase === 'write') {
    if (t.myEntry) return <Waiting title="Written!" sub="Waiting for the slowest poet." burst="INKED!" />;
    return (
      <div className="flex flex-1 flex-col gap-4 p-4">
        {t.kind === 'reverse' && t.image && <div className="mx-auto w-2/3 max-w-xs"><ArtCard id={t.image} thumb={false} onClick={() => setZoom(t.image)} /></div>}
        {t.kind === 'gallery' && (
          <>
            {t.prompt && <Clue text={t.prompt} size="text-3xl" label="The prompt" />}
            <p className="mt-8 text-center text-lg">Pick the picture that fits, then say why.</p>
            <div className="grid grid-cols-4 gap-3">{t.gallery.map((c, i) => <ArtCard key={c} id={c} number={i + 1} selected={card === c} onClick={() => { setCard(c); play('select'); }} />)}</div>
          </>
        )}
        <form className="sticky bottom-0 mt-auto flex flex-col gap-3 border-t-4 border-ink bg-paper p-3" onSubmit={e => { e.preventDefault(); void run({ t: 'write', text, card }); }}>
          <label className="flex flex-col gap-1">
            <span className="chunky">{t.kind === 'reverse' ? 'Your clue for this picture' : 'Your interpretation'}</span>
            <textarea className="field min-h-24 text-xl" value={text} maxLength={CLUE_MAX} onChange={e => setText(e.target.value)} placeholder={t.kind === 'reverse' ? 'The moment before the plot twist' : 'Because Mondays feel exactly like this'} />
          </label>
          <button className="btn btn-red btn-xl" disabled={!text.trim() || (t.kind === 'gallery' && !card)}>Send it</button>
        </form>
        <Lightbox id={zoom} onClose={() => setZoom(null)} />
      </div>
    );
  }
  if (t.phase === 'vote') {
    if (t.myVote != null) return <Waiting title="Vote locked!" burst="VOTED!" />;
    return (
      <div className="flex flex-1 flex-col gap-3 p-4">
        <h2 className="display text-4xl">Vote for your favourite</h2>
        <ul className="flex flex-col gap-3">
          {t.entries.map((e, i) => (
            <li key={i}>
              <button disabled={e.mine} aria-pressed={vote === i} onClick={() => { setVote(i); play('select'); }}
                className={cx('flex w-full items-center gap-3 border-[3px] border-ink p-3 text-left wobbly-2', vote === i ? 'bg-yellow shadow-[5px_5px_0_#F04444]' : 'bg-paper shadow-ink-sm', e.mine && 'opacity-50')}>
                <span className="display w-8 text-3xl">{i + 1}</span>
                {e.card && <span className="w-14 shrink-0"><ArtCard id={e.card} /></span>}
                <span className="display flex-1 break-words text-2xl">“{e.text}”{e.mine && <span className="chunky ml-2 text-sm">(yours)</span>}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="sticky bottom-0 mt-auto border-t-4 border-ink bg-paper p-3">
          <button className="btn btn-red btn-xl w-full" disabled={vote == null} onClick={() => run({ t: 'vote', choice: String(vote) }, 'vote')}>Vote</button>
        </div>
      </div>
    );
  }
  const gain = t.results?.delta[s.seat!] ?? 0;
  return <Waiting title={gain ? `+${gain} points!` : 'No votes this time'} sub="Results are on the big screen." burst={gain ? 'BRAVO!' : 'OUCH!'} />;
}

function Over({ s }: { s: Snapshot }) {
  const info = s.seats as SeatInfo;
  const mine = s.board.find(b => b.seat === s.seat);
  const won = s.winners.includes(s.seat ?? '');
  return (
    <div className="flex flex-1 flex-col items-center gap-4 p-4 text-center">
      {s.stage === 'interlude' ? (
        <Waiting title="The heats are over!" sub="The host is setting up the championship final." burst="HEATS OVER!" />
      ) : won ? <Winner seats={[s.seat!]} info={info} label="YOU WIN!" /> : <Burst text="THE END" className="size-44" textClass="text-3xl" />}
      {mine && <p className="display text-5xl">#{mine.rank} with {mine.score} points</p>}
      <AnimatePresence>
        <p className="text-lg">See the final rankings on the big screen. The host can start another game.</p>
      </AnimatePresence>
    </div>
  );
}
