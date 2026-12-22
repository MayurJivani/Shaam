import { useEffect, useRef, useState } from 'react';
import { MAX_NAME } from '../../shared/modes';
import { useCatalog } from '../catalog';
import { go } from '../main';
import { saveSeat, seatFor, send } from '../net';
import { play } from '../sound';
import { Avatar, Bubble, cx, Logo, Panel, Toast } from '../ui';

export default function Join({ code: initial }: { code?: string }) {
  const cat = useCatalog();
  const [code, setCode] = useState(initial ?? '');
  const [name, setName] = useState(() => localStorage.getItem('reverie:name') ?? '');
  const [avatar, setAvatar] = useState(() => Number(localStorage.getItem('reverie:avatar') ?? Math.floor(Math.random() * 16)));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = /^[A-Za-z]{4}$/.test(code) && name.trim().length > 0;

  // Already seated in this room on this phone: go straight back in.
  useEffect(() => { if (initial && seatFor(initial)) go(`/play/${initial}`); }, [initial]);

  // Shaam party links carry ?name=: join in one tap, falling back to the form if it fails.
  const auto = useRef(false);
  useEffect(() => {
    const n = new URLSearchParams(location.search).get('name')?.trim().slice(0, MAX_NAME);
    if (!initial || !n || auto.current || seatFor(initial)) return;
    auto.current = true;
    setName(n);
    void join(undefined, n);
  }, [initial]);

  const join = async (e?: React.FormEvent, as = name) => {
    e?.preventDefault();
    if (!/^[A-Za-z]{4}$/.test(code) || !as.trim()) return;
    const c = code.toUpperCase();
    if (seatFor(c)) return go(`/play/${c}`);
    setBusy(true);
    const r = await send('join', { code: c, name: as, avatar });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    localStorage.setItem('reverie:name', as.trim());
    localStorage.setItem('reverie:avatar', String(avatar));
    saveSeat(c, r.id, r.token);
    play('join');
    go(`/play/${c}`);
  };

  return (
    <div className="relative min-h-dvh overflow-hidden bg-blue">
      <div className="halftone-lg absolute inset-0 opacity-50" aria-hidden />
      <main className="relative mx-auto flex max-w-md flex-col gap-6 px-4 py-6">
        <button className="self-start" onClick={() => go('/')} aria-label="Reverie home"><Logo size="text-5xl" /></button>
        <Bubble tail="left"><p className="display text-4xl">Who are you tonight?</p></Bubble>
        <Panel as="div" className="mt-6 p-5">
          <form onSubmit={join} className="flex flex-col gap-5">
            <label className="flex flex-col gap-1">
              <span className="chunky text-lg">Room code</span>
              <input className="field display text-center text-5xl uppercase tracking-[.3em]" value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false} inputMode="text"
                onChange={e => setCode(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())} placeholder="ABCD" aria-describedby="code-help" />
              <span id="code-help" className="text-sm">Four letters, shown on the big screen.</span>
            </label>
            <label className="flex flex-col gap-1">
              <span className="chunky text-lg">Nickname</span>
              <input className="field" value={name} maxLength={MAX_NAME} onChange={e => setName(e.target.value)} placeholder="Captain Clue" autoComplete="nickname" enterKeyHint="go" />
            </label>
            <fieldset>
              <legend className="chunky mb-2 text-lg">Your portrait</legend>
              <div className="grid grid-cols-4 gap-2.5">
                {cat?.avatars.map((_, i) => (
                  <button key={i} type="button" aria-pressed={avatar === i} aria-label={`Portrait ${i + 1}`} onClick={() => { setAvatar(i); play('select'); }}
                    className={cx('rounded-sm transition-transform', avatar === i ? '-translate-y-1 outline-4 outline-offset-2 outline-red' : 'opacity-80')}>
                    <Avatar avatar={i} color={i % 8} size="size-full aspect-square" />
                  </button>
                ))}
              </div>
            </fieldset>
            <button className="btn btn-red btn-xl" disabled={!ready || busy}>{busy ? 'Joining...' : 'Join the game'}</button>
          </form>
        </Panel>
        <p className="text-center text-sm text-paper [text-shadow:1px_1px_0_#171717]">No account needed. Your seat is saved on this phone so you can rejoin.</p>
      </main>
      <Toast text={err} onDone={() => setErr('')} />
    </div>
  );
}
