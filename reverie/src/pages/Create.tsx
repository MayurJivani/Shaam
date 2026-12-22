import { useEffect, useState } from 'react';
import { useCatalog } from '../catalog';
import { defaultSettings, MODES, type Settings } from '../../shared/modes';
import { go } from '../main';
import { saveHost, send } from '../net';
import { SettingsEditor } from '../settings';
import { Narration, Panel, Toast } from '../ui';
import { Footer, Nav } from './Landing';

export default function Create() {
  const [s, setS] = useState<Settings>(defaultSettings());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const cat = useCatalog();
  // The owner's private deck, when present, is the default deck.
  useEffect(() => { if (cat?.decks.some(d => d.id === 'private')) setS(p => (p.decks.join() === 'mixed' ? { ...p, decks: ['private'] } : p)); }, [cat]);
  const change = (p: Partial<Settings>) => setS(prev => (p.mode && p.mode !== prev.mode ? { ...defaultSettings(p.mode), decks: prev.decks, exclude: prev.exclude } : { ...prev, ...p }));
  const create = async () => {
    setBusy(true);
    const r = await send('create', { settings: s });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    saveHost(r.code, r.hostToken);
    go(`/host/${r.code}`);
  };
  return (
    <div className="min-h-dvh">
      <Nav />
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6">
        <Narration className="-rotate-1">Chapter one</Narration>
        <h1 className="display mt-3 text-7xl md:text-8xl">Create a game</h1>
        <p className="mt-2 max-w-2xl text-lg">Open this on the screen everyone can see. You can change all of this in the lobby too.</p>
        <Panel className="mt-8 p-5 md:p-8">
          <SettingsEditor s={s} onChange={change} />
        </Panel>
        <div className="sticky bottom-4 z-30 mt-8 flex justify-end">
          <button className="btn btn-red btn-xl" disabled={busy} onClick={create}>{busy ? 'Printing...' : `Create ${MODES[s.mode].name} room`}</button>
        </div>
      </main>
      <Toast text={err} onDone={() => setErr('')} />
      <Footer />
    </div>
  );
}
