import { useMemo, useState } from 'react';
import { useCatalog } from '../catalog';
import { ArtCard, cx, Lightbox, Narration } from '../ui';
import { Footer, Nav } from './Landing';

export default function Gallery() {
  const cat = useCatalog();
  const [deck, setDeck] = useState('all');
  const [q, setQ] = useState('');
  const [zoom, setZoom] = useState<string | null>(null);
  const [shown, setShown] = useState(60);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (cat?.cards ?? []).filter(c => (deck === 'all' || c.category === deck) && (!needle || `${c.title} ${c.artist} ${c.tags.join(' ')}`.toLowerCase().includes(needle)));
  }, [cat, deck, q]);
  return (
    <div className="min-h-dvh">
      <Nav />
      <main className="mx-auto max-w-7xl px-4 pb-20">
        <Narration className="-rotate-1">The archive</Narration>
        <h1 className="display mt-3 text-7xl">Explore the cards</h1>
        <p className="mt-2 max-w-2xl text-lg">{cat?.cards.length ?? '...'} pictures. Tap one to see it large with its credit.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <input className="field max-w-xs" type="search" placeholder="Search moon, dragon, Rackham..." value={q} onChange={e => { setQ(e.target.value); setShown(60); }} aria-label="Search cards" />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by deck">
            {[{ id: 'all', name: 'All' }, ...(cat?.decks.filter(d => d.id !== 'mixed' && d.count) ?? [])].map(d => (
              <button key={d.id} aria-pressed={deck === d.id} className={cx('btn btn-sm', deck === d.id ? '' : 'btn-paper')} onClick={() => { setDeck(d.id); setShown(60); }}>{d.name}</button>
            ))}
          </div>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {list.slice(0, shown).map((c, i) => <ArtCard key={c.id} id={c.id} tilt={[-2, 1.5, -1, 2][i % 4]} onClick={() => setZoom(c.id)} />)}
        </div>
        {!list.length && cat && <p className="display mt-10 text-4xl">Nothing matches. Try another word.</p>}
        {shown < list.length && <div className="mt-10 text-center"><button className="btn" onClick={() => setShown(n => n + 60)}>Show more ({list.length - shown} left)</button></div>}
      </main>
      <Lightbox id={zoom} onClose={() => setZoom(null)} />
      <Footer />
    </div>
  );
}
