import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { TableView } from '../../shared/engine';
import { MODES, type Settings } from '../../shared/modes';
import { useCatalog } from '../catalog';
import { Board, Clue, Envelope, PHASE_COLOR, phaseName, Spread, TellerIntro, verdict, Winner, type SeatInfo } from '../game';
import { go, Link } from '../main';
import { BASE, bind, control, hostTokenFor, unbind, useConnected, useCountdown, useSnapshot, type Snapshot } from '../net';
import { SettingsEditor } from '../settings';
import { play } from '../sound';
import { ArtCard, Avatar, Bubble, Burst, Confirm, Countdown, cx, Icon, Logo, Narration, Panel, SoundToggle, SpeedLines, Toast } from '../ui';

type Ask = { title: string; body: string; yes: string; run: () => void } | null;

export default function Host({ code }: { code: string }) {
  const s = useSnapshot();
  const online = useConnected();
  const [err, setErr] = useState('');
  const [denied, setDenied] = useState(false);
  useCatalog();

  useEffect(() => {
    const token = hostTokenFor(code);
    if (!token) { setDenied(true); return; }
    void bind('host', { code, token }).then(r => { if (!r.ok) { setErr(r.error); setDenied(true); } });
    return () => unbind();
  }, [code]);

  const run = async (c: object) => { const r = await control(c); if (!r.ok) setErr(r.error); };

  if (denied) return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <Panel className="max-w-lg p-8">
        <h1 className="display text-5xl">This screen is not the host</h1>
        <p className="mt-3 text-lg">Room {code} was created on another browser. Players join from their phones; hosts create a new room.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3"><button className="btn btn-blue" onClick={() => go(`/join/${code}`)}>Join as a player</button><button className="btn btn-red" onClick={() => go('/create')}>Create a room</button></div>
      </Panel>
    </div>
  );
  if (!s) return <div className="grid min-h-dvh place-items-center"><Logo className="wiggle" /></div>;

  return (
    <div className="relative min-h-dvh overflow-hidden">
      {!online && <div role="status" className="fixed inset-x-0 top-0 z-50 border-b-4 border-ink bg-red py-1 text-center chunky text-paper">Reconnecting to the server...</div>}
      {s.stage === 'lobby' ? <Lobby s={s} run={run} /> : <Stage s={s} run={run} />}
      <Toast text={err} onDone={() => setErr('')} />
    </div>
  );
}

function JoinCard({ s, small }: { s: Snapshot; small?: boolean }) {
  const url = `${location.host}/join`;
  return (
    <Panel as="div" className={cx('flex items-center gap-4 bg-paper', small ? 'p-2' : 'flex-col p-5')} tilt={small ? 0 : 1.5}>
      <img src={`${BASE}/api/qr/${s.code}`} alt={`QR code to join room ${s.code}`} className={cx('border-[3px] border-ink bg-cream', small ? 'size-24' : 'size-56 xl:size-64')} />
      <div className={small ? '' : 'text-center'}>
        <p className={cx('chunky', small ? 'text-sm' : 'text-xl')}>Scan, or go to <span className="underline decoration-red decoration-4 underline-offset-4">{url}</span></p>
        <p className={cx('display tracking-[.14em] text-red [-webkit-text-stroke:3px_#171717] [paint-order:stroke_fill]', small ? 'text-5xl' : 'text-8xl xl:text-9xl')} aria-label={`Room code ${s.code.split('').join(' ')}`}>{s.code}</p>
      </div>
    </Panel>
  );
}

function Lobby({ s, run }: { s: Snapshot; run: (c: object) => void }) {
  const [ask, setAsk] = useState<Ask>(null);
  const [edit, setEdit] = useState(false);
  const mode = MODES[s.settings.mode];
  const prev = useRef(s.members.length);
  const [fresh, setFresh] = useState<string | null>(null);
  useEffect(() => {
    if (s.members.length > prev.current) { play('join'); setFresh(s.members.at(-1)!.id); const t = setTimeout(() => setFresh(null), 2200); prev.current = s.members.length; return () => clearTimeout(t); }
    prev.current = s.members.length;
  }, [s.members.length]);
  const enough = s.members.length >= mode.min;
  const decks = useCatalog()?.decks.filter(d => s.settings.decks.includes(d.id)).map(d => d.name).join(', ');

  return (
    <div className="relative min-h-dvh bg-yellow">
      <div className="halftone-lg absolute inset-0 opacity-50" aria-hidden />
      <div className="absolute -right-32 top-0 h-full w-1/3 -skew-x-6 border-l-4 border-ink bg-pink" aria-hidden />
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <Link to="/"><Logo size="text-5xl" /></Link>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-paper btn-sm" onClick={() => run({ type: 'lock', on: !s.settings.locked })} aria-pressed={s.settings.locked}><Icon name={s.settings.locked ? 'lock' : 'unlock'} />{s.settings.locked ? 'Locked' : 'Lock room'}</button>
          <button className="btn btn-paper btn-sm" onClick={() => setEdit(true)}><Icon name="gear" />Settings</button>
          <SoundToggle />
        </div>
      </header>
      <main className="relative z-10 grid gap-8 px-6 pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="flex flex-col gap-6">
          <Narration className="w-fit -rotate-2 text-xl">Grab your phones!</Narration>
          <JoinCard s={s} />
          <Panel as="div" className="p-4" color="bg-paper">
            <p className="display text-3xl">{mode.name}{mode.custom && <span className="chunky ml-2 align-middle text-sm uppercase text-ink-soft">Reverie rules</span>}</p>
            <p className="text-lg">{mode.tagline}</p>
            <p className="mt-1 text-base">Decks: {decks || '...'} · {s.settings.winScore ? `first to ${s.settings.winScore}` : ''}{s.settings.winScore && s.settings.rounds ? ' or ' : ''}{s.settings.rounds ? `${s.settings.rounds} ${s.settings.mode === 'large' || s.settings.mode === 'championship' ? 'turns per group' : 'rounds'}` : ''}</p>
          </Panel>
        </div>
        <section aria-label="Players" className="flex flex-col">
          <div className="flex items-end justify-between gap-3">
            <h1 className="display text-6xl xl:text-7xl">The cast</h1>
            <p className="display tabular text-5xl" aria-live="polite">{s.members.length}<span className="text-3xl"> / {mode.max}</span></p>
          </div>
          <AnimatePresence>
            {fresh && (
              <motion.div className="pointer-events-none fixed left-1/2 top-1/3 z-40 -translate-x-1/2" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0, opacity: 0 }}>
                <Burst text="NEW PLAYER JOINED!" className="size-72" textClass="text-4xl" color="#64D8A0" />
              </motion.div>
            )}
          </AnimatePresence>
          <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            <AnimatePresence>
              {s.members.map((m, i) => (
                <motion.li key={m.id} layout initial={{ scale: 0, rotate: -15 }} animate={{ scale: 1, rotate: [-2, 1.5, -1, 2][i % 4] }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                  className={cx('group relative flex flex-col items-center gap-1 border-4 border-ink bg-paper p-2 shadow-ink wobbly', !m.connected && 'opacity-60')}>
                  <Avatar avatar={m.avatar} color={m.color} name={m.name} size="size-24 xl:size-28" />
                  <span className="chunky max-w-full truncate text-xl">{m.name}</span>
                  {!m.connected && <span className="text-xs">offline</span>}
                  <button className="absolute -right-3 -top-3 grid size-9 place-items-center rounded-full border-[3px] border-ink bg-red text-paper opacity-0 shadow-ink-sm transition-opacity focus:opacity-100 group-hover:opacity-100" aria-label={`Remove ${m.name}`}
                    onClick={() => setAsk({ title: `Remove ${m.name}?`, body: 'They can join again unless you lock the room.', yes: 'Remove', run: () => run({ type: 'kick', id: m.id }) })}>
                    <Icon name="x" className="size-4" />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!s.members.length && <Bubble className="mt-10 max-w-md self-center"><p className="display text-3xl">Waiting for the first brave soul...</p></Bubble>}
          <div className="mt-auto flex flex-wrap items-center justify-end gap-4 pt-10">
            {!enough && <p className="chunky text-xl">{mode.min - s.members.length} more to start</p>}
            <button className="btn btn-red btn-xl" disabled={!enough} onClick={() => run({ type: 'start' })}>Start game</button>
          </div>
        </section>
      </main>
      <AnimatePresence>
        {edit && (
          <motion.div className="fixed inset-0 z-50 overflow-y-auto bg-ink/80 p-4" role="dialog" aria-modal aria-label="Game settings" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mx-auto max-w-6xl ink-4 wobbly bg-cream p-6 shadow-ink-lg">
              <div className="mb-6 flex items-center justify-between"><h2 className="display text-5xl">Host settings</h2><button className="btn btn-paper" onClick={() => setEdit(false)} autoFocus><Icon name="check" />Done</button></div>
              <SettingsEditor s={s.settings} onChange={(p: Partial<Settings>) => run({ type: 'settings', settings: p })} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Confirm open={!!ask} title={ask?.title ?? ''} body={ask?.body} yes={ask?.yes ?? ''} onYes={() => { ask?.run(); setAsk(null); }} onNo={() => setAsk(null)} />
    </div>
  );
}

function Controls({ s, run, table }: { s: Snapshot; run: (c: object) => void; table?: string }) {
  const [ask, setAsk] = useState<Ask>(null);
  const [open, setOpen] = useState(false);
  const [players, setPlayers] = useState(false);
  const [settings, setSettings] = useState(false);
  const confirm = (title: string, body: string, yes: string, c: object) => setAsk({ title, body, yes, run: () => run(c) });
  const playing = s.stage === 'playing';
  return (
    <>
      <div className="fixed bottom-3 right-3 z-30 flex flex-col items-end gap-2">
        <AnimatePresence>
          {open && (
            <motion.div className="flex max-w-[95vw] flex-wrap justify-end gap-2 border-4 border-ink bg-paper p-3 shadow-ink wobbly" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}>
              {playing && <button className="btn btn-sm" onClick={() => run({ type: s.paused ? 'resume' : 'pause' })}><Icon name={s.paused ? 'play' : 'pause'} />{s.paused ? 'Resume' : 'Pause'}</button>}
              {playing && <button className="btn btn-paper btn-sm" onClick={() => run({ type: 'skip', table })}><Icon name="skip" />Skip phase</button>}
              {playing && <button className="btn btn-paper btn-sm" onClick={() => confirm('Skip this round?', 'Played cards go back to their owners, nobody scores, and the next storyteller starts.', 'Skip round', { type: 'skipRound', table })}><Icon name="skip" />Skip round</button>}
              {playing && <button className="btn btn-paper btn-sm" onClick={() => run({ type: 'extend', table })}><Icon name="clock" />+30 s</button>}
              {playing && (s.settings.mode === 'large' || s.settings.mode === 'championship') && !s.final && <button className="btn btn-paper btn-sm" onClick={() => run({ type: 'regroup' })}><Icon name="shuffle" />Shuffle groups</button>}
              <button className="btn btn-paper btn-sm" onClick={() => setPlayers(true)}><Icon name="users" />Players</button>
              <button className="btn btn-paper btn-sm" onClick={() => setSettings(true)}><Icon name="gear" />Settings</button>
              <button className="btn btn-paper btn-sm" onClick={() => run({ type: 'lock', on: !s.settings.locked })}><Icon name={s.settings.locked ? 'lock' : 'unlock'} />{s.settings.locked ? 'Unlock' : 'Lock'}</button>
              <button className="btn btn-paper btn-sm" onClick={() => confirm('Restart the game?', 'Everyone keeps their seat, but all scores reset and new hands are dealt.', 'Restart', { type: 'restart' })}>Restart</button>
              <button className="btn btn-paper btn-sm" onClick={() => confirm('Back to the lobby?', 'The current game and its scores are dropped. Players stay connected.', 'To lobby', { type: 'lobby' })}>Lobby</button>
              {playing && <button className="btn btn-red btn-sm" onClick={() => confirm('End the game now?', 'Scores are final and the winner is announced.', 'End game', { type: 'end' })}>End game</button>}
              <SoundToggle />
            </motion.div>
          )}
        </AnimatePresence>
        <button className="btn btn-ink" onClick={() => setOpen(o => !o)} aria-expanded={open}><Icon name="gear" />Host</button>
      </div>
      {players && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/80 p-4" role="dialog" aria-modal aria-label="Players">
          <div className="mx-auto max-w-2xl ink-4 wobbly bg-cream p-6 shadow-ink-lg">
            <div className="mb-4 flex items-center justify-between"><h2 className="display text-5xl">Players</h2><button className="btn btn-paper" onClick={() => setPlayers(false)} autoFocus>Done</button></div>
            <label className="mb-4 flex items-center gap-3 text-lg"><input type="checkbox" className="size-6" checked={s.settings.lateJoin} onChange={e => run({ type: 'settings', settings: { lateJoin: e.target.checked } })} />Late joining allowed</label>
            <ul className="flex flex-col gap-2">
              {s.members.map(m => (
                <li key={m.id} className="flex items-center gap-3 border-[3px] border-ink bg-paper p-2 wobbly-2">
                  <Avatar avatar={m.avatar} color={m.color} name={m.name} size="size-10" />
                  <span className="chunky flex-1 text-xl">{m.name}</span>
                  <span className={cx('text-sm', m.connected ? 'text-[#13804c]' : 'text-red')}>{m.connected ? 'online' : 'offline'}</span>
                  <button className="btn btn-red btn-sm" onClick={() => confirm(`Remove ${m.name}?`, 'Their cards leave with them and the current turn restarts at their table.', 'Remove', { type: 'kick', id: m.id })}>Remove</button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {settings && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/80 p-4" role="dialog" aria-modal aria-label="Settings">
          <div className="mx-auto max-w-4xl ink-4 wobbly bg-cream p-6 shadow-ink-lg">
            <div className="mb-4 flex items-center justify-between"><h2 className="display text-5xl">Host settings</h2><button className="btn btn-paper" onClick={() => setSettings(false)} autoFocus>Done</button></div>
            <p className="mb-4 text-lg">Mode and decks change in the lobby. Timer changes apply from the next phase.</p>
            <SettingsEditor s={s.settings} inGame onChange={p => run({ type: 'settings', settings: p })} />
          </div>
        </div>
      )}
      <Confirm open={!!ask} title={ask?.title ?? ''} body={ask?.body} yes={ask?.yes ?? ''} onYes={() => { ask?.run(); setAsk(null); }} onNo={() => setAsk(null)} />
    </>
  );
}

function TopBar({ s, t }: { s: Snapshot; t?: TableView }) {
  const secs = useCountdown(t ? s.deadlines[t.id] : null, s.skew);
  const last = useRef(secs);
  useEffect(() => { if (secs != null && secs <= 5 && secs > 0 && secs !== last.current) play('tick'); last.current = secs; }, [secs]);
  const mode = MODES[s.settings.mode];
  return (
    <header className="relative z-20 flex items-center gap-4 border-b-4 border-ink bg-paper px-5 py-2">
      <Logo size="text-4xl" />
      <span className="chunky hidden text-xl md:inline">{s.final ? 'Championship final' : mode.name}{t ? ` · Round ${s.roundBase + t.round}` : ''}</span>
      {t && <span className="chunky border-[3px] border-ink px-3 py-0.5 text-lg uppercase text-paper [text-shadow:2px_2px_0_#171717]" style={{ background: PHASE_COLOR[t.phase] }}>{phaseName(t)}</span>}
      <span className="flex-1" />
      <span className="chunky text-xl">Join: <span className="display text-3xl tracking-widest text-red">{s.code}</span></span>
      <img src={`${BASE}/api/qr/${s.code}`} alt="" className="size-12 border-2 border-ink" />
      {s.paused ? <span className="display grid size-20 place-items-center rounded-full border-4 border-ink bg-yellow text-2xl">PAUSED</span> : <Countdown secs={secs} />}
    </header>
  );
}

function Stage({ s, run }: { s: Snapshot; run: (c: object) => void }) {
  const info = s.seats as SeatInfo;
  if (s.stage === 'over' || s.stage === 'interlude') return <Over s={s} run={run} />;
  if (s.tables.length > 1) return <Groups s={s} run={run} />;
  const t = s.tables[0];
  if (!t) return null;
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar s={s} t={t} />
      <main className="relative flex flex-1 flex-col">
        <TablePanel s={s} t={t} info={info} />
      </main>
      <Controls s={s} run={run} />
    </div>
  );
}

function Waiting({ t, info }: { t: TableView; info: SeatInfo }) {
  return (
    <ul className="flex flex-wrap justify-center gap-3" aria-label="Players">
      {t.seats.map(seat => info[seat] && (
        <li key={seat} className={cx('flex flex-col items-center gap-1 transition-opacity', !t.waiting.includes(seat) ? 'opacity-100' : 'opacity-45')}>
          <span className="relative">
            <Avatar avatar={info[seat].avatar} color={info[seat].color} name={info[seat].name} size="size-14" />
            {!t.waiting.includes(seat) && seat !== t.teller && <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full border-2 border-ink bg-mint"><Icon name="check" className="size-4" /></span>}
          </span>
          <span className="chunky max-w-20 truncate text-sm">{info[seat].name}</span>
        </li>
      ))}
    </ul>
  );
}

function TablePanel({ s, t, info, compact }: { s: Snapshot; t: TableView; info: SeatInfo; compact?: boolean }) {
  const [intro, setIntro] = useState(true);
  useEffect(() => { setIntro(true); const x = setTimeout(() => setIntro(false), compact ? 0 : 2600); return () => clearTimeout(x); }, [t.round, t.teller, compact]);
  const v = verdict(t);
  const total = t.kind === 'dixit' ? t.seats.length - 1 : t.seats.length;

  if (t.kind !== 'dixit') return <FreeTable s={s} t={t} info={info} />;
  if (t.phase === 'story') {
    return intro && t.teller && !compact ? <TellerIntro seat={t.teller} info={info} round={t.round} /> : (
      <div className="relative grid flex-1 place-items-center gap-8 overflow-hidden px-6 py-10">
        <SpeedLines color="rgba(164,92,255,.15)" />
        {t.teller && info[t.teller] && (
          <div className="relative flex flex-col items-center gap-4 text-center">
            <Avatar avatar={info[t.teller].avatar} color={info[t.teller].color} name={info[t.teller].name} size="size-36" />
            <p className="display text-6xl">{info[t.teller].name} is dreaming up a clue...</p>
            <p className="text-2xl">Storyteller: pick a card on your phone and type your clue.</p>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col gap-8 px-4 pb-24 pt-10">
      {t.clue && (
        <div className="relative">
          <Clue text={t.clue} size={t.phase === 'results' ? 'text-4xl md:text-5xl' : 'text-5xl md:text-7xl'} />
          {t.phase === 'results' && v && <div className="absolute -top-6 right-[4%] z-10"><Burst text={v.text} color={v.color} className="size-36" textClass="text-2xl" /></div>}
        </div>
      )}
      {t.phase === 'submit' && (
        <div className="mt-6 flex flex-col items-center gap-8">
          <Envelope done={total - t.waiting.length} total={total} />
          <Waiting t={t} info={info} />
        </div>
      )}
      {(t.phase === 'vote' || t.phase === 'results') && (
        <>
          {t.phase === 'vote' && <p className="display text-center text-4xl" aria-live="polite">Which one is the storyteller's? <span className="tabular">{t.seats.length - 1 - t.waiting.length} / {t.seats.length - 1}</span> voted</p>}
          <div className={cx('grid gap-8', t.phase === 'results' && 'xl:grid-cols-[1fr_22rem]')}>
            <Spread t={t} info={info} big />
            {t.phase === 'results' && <Board rows={s.board} info={info} limit={8} />}
          </div>
          {t.phase === 'vote' && <Waiting t={t} info={info} />}
        </>
      )}
    </div>
  );
}

function FreeTable({ s, t, info }: { s: Snapshot; t: TableView; info: SeatInfo }) {
  const r = t.results;
  return (
    <div className="flex flex-1 flex-col items-center gap-8 px-4 pb-24 pt-8">
      {t.kind === 'reverse' && t.image && (
        <div className="w-full max-w-sm"><ArtCard id={t.image} thumb={false} tilt={-1.5} /></div>
      )}
      {t.kind === 'gallery' && (
        <>
          {t.prompt && <Clue text={t.prompt} label="The prompt" size="text-5xl" />}
          {t.phase === 'write' && <div className="mt-4 grid w-full max-w-6xl grid-cols-4 gap-5 md:grid-cols-8">{t.gallery.map((c, i) => <ArtCard key={c} id={c} number={i + 1} tilt={i % 2 ? 2 : -2} />)}</div>}
        </>
      )}
      {t.phase === 'write' && <><p className="display text-5xl">{t.kind === 'reverse' ? 'Write the perfect clue for this picture!' : 'Pick a picture and say why it fits!'}</p><Envelope done={t.seats.length - t.waiting.length} total={t.seats.length} noun="writers" verb="finished" /><Waiting t={t} info={info} /></>}
      {(t.phase === 'vote' || t.phase === 'results') && (
        <div className="grid w-full max-w-6xl gap-5 md:grid-cols-2 xl:grid-cols-3">
          {t.entries.map((e, i) => {
            const votes = r ? Object.entries(r.votes).filter(([, c]) => c === String(i)).map(([x]) => x) : [];
            const author = e.seat ? info[e.seat] : null;
            return (
              <motion.div key={i} initial={{ scale: .5, opacity: 0, rotate: -6 }} animate={{ scale: 1, opacity: 1, rotate: i % 2 ? 1 : -1 }} transition={{ delay: i * .1, type: 'spring' }}
                className="relative flex gap-3 border-4 border-ink bg-paper p-4 shadow-ink wobbly">
                <span className="display absolute -left-3 -top-4 grid size-11 place-items-center rounded-full border-[3px] border-ink bg-yellow text-2xl">{i + 1}</span>
                {e.card && <div className="w-24 shrink-0"><ArtCard id={e.card} /></div>}
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="display break-words text-3xl">“{e.text}”</p>
                  {author && <p className="chunky flex items-center gap-2"><Avatar avatar={author.avatar} color={author.color} size="size-7" />{author.name} <span className="text-red">+{r?.delta[e.seat!] ?? 0}</span></p>}
                  {votes.length > 0 && <div className="flex flex-wrap gap-1">{votes.map(v => info[v] && <Avatar key={v} avatar={info[v].avatar} color={info[v].color} name={info[v].name} size="size-7" />)}</div>}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
      {t.phase === 'vote' && <p className="display text-4xl">Vote for your favourite on your phone! <span className="tabular">{t.seats.length - t.waiting.length}/{t.seats.length}</span></p>}
      {t.phase === 'results' && <div className="w-full max-w-xl"><Board rows={s.board} info={info} limit={8} /></div>}
    </div>
  );
}

function Groups({ s, run }: { s: Snapshot; run: (c: object) => void }) {
  const info = s.seats as SeatInfo;
  const [focus, setFocus] = useState<string | null>(null);
  const ft = s.tables.find(t => t.id === focus);
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar s={s} />
      <main className="grid flex-1 gap-6 p-5 xl:grid-cols-[1fr_24rem]">
        <section aria-label="Groups">
          <div className="mb-4 flex flex-wrap items-baseline gap-4">
            <h1 className="display text-5xl">{s.tables.length} groups playing</h1>
            <p className="text-lg">A custom large-group adaptation: every group plays its own game. Scores add up on one leaderboard.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {s.tables.map((t, i) => {
              const done = s.finished.includes(t.id);
              const total = t.phase === 'submit' || t.phase === 'vote' ? t.seats.length - 1 : 0;
              return (
                <li key={t.id}>
                  <button className="relative w-full border-4 border-ink bg-paper p-4 text-left shadow-ink wobbly transition-transform hover:-translate-y-1" onClick={() => setFocus(t.id)} style={{ rotate: `${[-1, .8, -.5, 1.2][i % 4]}deg` }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="display text-3xl">Group {i + 1}</span>
                      <span className="chunky border-[3px] border-ink px-2 text-sm uppercase text-paper [text-shadow:1px_1px_0_#171717]" style={{ background: done ? '#171717' : PHASE_COLOR[t.phase] }}>{done ? 'Finished' : phaseName(t)}</span>
                    </div>
                    <p className="mt-1 text-base">Round {s.roundBase + t.round}{t.teller && info[t.teller] ? ` · storyteller ${info[t.teller].name}` : ''}</p>
                    {t.clue && <p className="display mt-2 truncate text-2xl">“{t.clue}”</p>}
                    {total > 0 && <div className="mt-2 h-4 border-[3px] border-ink bg-cream"><div className="h-full bg-blue" style={{ width: `${((total - t.waiting.length) / total) * 100}%` }} /></div>}
                    <div className="mt-3 flex flex-wrap gap-1">{t.seats.map(x => info[x] && <Avatar key={x} avatar={info[x].avatar} color={info[x].color} name={info[x].name} size="size-8" ring={false} />)}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <aside className="max-h-[calc(100dvh-8rem)] overflow-y-auto pr-2"><Board rows={s.board} info={info} title="GLOBAL RANKINGS" limit={20} /></aside>
      </main>
      {ft && (
        <div className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-cream" role="dialog" aria-modal aria-label={`Group ${s.tables.indexOf(ft) + 1}`}>
          <div className="flex items-center justify-between border-b-4 border-ink bg-paper px-5 py-2">
            <span className="display text-4xl">Group {s.tables.indexOf(ft) + 1}</span>
            <button className="btn btn-paper" onClick={() => setFocus(null)} autoFocus>Back to all groups</button>
          </div>
          <TablePanel s={s} t={ft} info={info} compact />
        </div>
      )}
      <Controls s={s} run={run} table={focus ?? undefined} />
    </div>
  );
}

function Over({ s, run }: { s: Snapshot; run: (c: object) => void }) {
  const info = s.seats as SeatInfo;
  const heats = s.stage === 'interlude';
  return (
    <div className="relative min-h-dvh overflow-hidden bg-yellow">
      <div className="halftone-lg absolute inset-0 opacity-50" aria-hidden />
      <main className="relative mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-2 lg:items-center">
        <div>
          <Logo size="text-5xl" />
          {heats ? (
            <div className="mt-8 flex flex-col items-start gap-6">
              <Burst text="HEATS OVER!" className="size-56" textClass="text-4xl" color="#3685FF" />
              <p className="text-2xl">The top six meet at one table for the championship final. Scores start from zero; everyone tells one story.</p>
              <button className="btn btn-red btn-xl" onClick={() => run({ type: 'championship' })}>Start the final</button>
            </div>
          ) : (
            <Winner seats={s.winners} info={info} label={s.final ? 'CHAMPION!' : 'WINNER!'} />
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="btn btn-blue" onClick={() => run({ type: 'restart' })}>Play again</button>
            <button className="btn btn-paper" onClick={() => run({ type: 'lobby' })}>Back to lobby</button>
            {!heats && (s.settings.mode === 'large') && !s.final && <button className="btn btn-paper" onClick={() => run({ type: 'championship' })}><Icon name="trophy" />Championship final</button>}
          </div>
        </div>
        <Panel as="div" className="max-h-[85dvh] overflow-y-auto p-5"><Board rows={s.board} info={info} title={heats ? 'HEAT RESULTS' : 'FINAL RANKINGS'} showMove={false} /></Panel>
      </main>
    </div>
  );
}
