import { useState } from 'react';
import { reloadCatalog, useCatalog, type DeckInfo } from '../catalog';
import { BASE, lastHosted } from '../net';
import { Link } from '../main';
import { DeckCover, DeckPreview } from '../settings';
import { ArtCard, Narration, Panel, Toast } from '../ui';
import { Footer, Nav } from './Landing';

const LICENSES = ['CC0', 'Public domain', 'CC BY 4.0', 'CC BY-SA 4.0'];

export default function Decks() {
  const cat = useCatalog();
  const host = lastHosted();
  const [preview, setPreview] = useState<DeckInfo | null>(null);
  const [name, setName] = useState('');
  const [pick, setPick] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [up, setUp] = useState({ title: '', artist: '', license: 'CC0', sourceUrl: '' });
  const [file, setFile] = useState<File | null>(null);
  const auth = host ? { 'x-room': host.code, 'x-host-token': host.token } : null;

  const saveDeck = async () => {
    const r = await fetch(`${BASE}/api/decks`, { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify({ name, cards: pick }) });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setName(''); setPick([]); await reloadCatalog(); setMsg(`Deck “${j.name}” saved`);
  };
  const remove = async (id: string) => {
    if (!confirm('Delete this custom deck? The cards stay in the library.')) return;
    await fetch(`${BASE}/api/decks/${id}`, { method: 'DELETE', headers: { ...auth } });
    await reloadCatalog();
  };
  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const r = await fetch(`${BASE}/api/uploads?${new URLSearchParams(up)}`, { method: 'POST', headers: { 'content-type': file.type || 'image/jpeg', ...auth }, body: file });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setFile(null); setUp({ title: '', artist: '', license: 'CC0', sourceUrl: '' }); await reloadCatalog(); setMsg('Image added to the Uploads deck');
  };

  return (
    <div className="min-h-dvh">
      <Nav />
      <main className="mx-auto max-w-7xl px-4 pb-20">
        <Narration className="-rotate-1">The spinner rack</Narration>
        <h1 className="display mt-3 text-7xl">Decks</h1>
        <p className="mt-2 max-w-2xl text-lg">Every deck has its own cover. Pick decks, leave cards out and shuffle when you create a game. Private cards go in <code className="chunky">data/private-cards</code> on the server and appear as the Private Deck after a restart.</p>
        <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-5">
          {cat?.decks.map(d => (
            <div key={d.id} className="flex flex-col gap-2">
              <DeckCover d={d} onClick={() => setPreview(d)} />
              {d.id.startsWith('deck-') && auth && <button className="btn btn-paper btn-sm" onClick={() => remove(d.id)}>Delete</button>}
            </div>
          ))}
        </div>
        <DeckPreview deck={preview} exclude={[]} onClose={() => setPreview(null)} />

        {!auth ? (
          <Panel className="mt-12 p-6"><p className="text-lg">To build custom decks or upload images, <Link to="/create" className="underline">create a game</Link> on this browser first. Those tools need the host's key.</p></Panel>
        ) : (
          <>
            <Panel className="mt-12 p-6">
              <h2 className="display text-5xl">Build a custom deck</h2>
              <p className="mt-1 text-lg">Tap at least 12 cards. <span className="chunky tabular">{pick.length}</span> picked.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <input className="field max-w-xs" placeholder="Deck name" value={name} maxLength={40} onChange={e => setName(e.target.value)} aria-label="Deck name" />
                <button className="btn btn-red" disabled={!name.trim() || pick.length < 12} onClick={saveDeck}>Save deck</button>
              </div>
              <div className="mt-6 grid max-h-[70vh] grid-cols-3 gap-4 overflow-y-auto p-2 sm:grid-cols-5 lg:grid-cols-8">
                {cat?.cards.map(c => <ArtCard key={c.id} id={c.id} selected={pick.includes(c.id)} onClick={() => setPick(p => (p.includes(c.id) ? p.filter(x => x !== c.id) : [...p, c.id]))} />)}
              </div>
            </Panel>
            <Panel className="mt-10 p-6">
              <h2 className="display text-5xl">Upload an image</h2>
              <p className="mt-1 text-lg">Openly licensed images only, with the page that shows the licence. Credits are shown on the credits page.</p>
              <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={upload}>
                <input className="field" placeholder="Title" value={up.title} onChange={e => setUp({ ...up, title: e.target.value })} aria-label="Title" required />
                <input className="field" placeholder="Artist" value={up.artist} onChange={e => setUp({ ...up, artist: e.target.value })} aria-label="Artist" required />
                <select className="field" value={up.license} onChange={e => setUp({ ...up, license: e.target.value })} aria-label="Licence">{LICENSES.map(l => <option key={l}>{l}</option>)}</select>
                <input className="field" type="url" placeholder="https://source page" value={up.sourceUrl} onChange={e => setUp({ ...up, sourceUrl: e.target.value })} aria-label="Source URL" required />
                <input className="field" type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} aria-label="Image file" required />
                <button className="btn btn-red" disabled={!file}>Upload</button>
              </form>
            </Panel>
          </>
        )}
      </main>
      <Toast text={msg} onDone={() => setMsg('')} />
      <Footer />
    </div>
  );
}
