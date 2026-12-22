import { useCatalog } from '../catalog';
import { Narration, Panel } from '../ui';
import { Footer, Nav } from './Landing';

export default function Credits() {
  const cat = useCatalog();
  const cards = (cat?.cards ?? []).filter(c => c.category !== 'private');
  const all = [...cards, ...(cat?.avatars ?? [])];
  const sources = [...new Set(all.map(c => c.source))];
  return (
    <div className="min-h-dvh">
      <Nav />
      <main className="mx-auto max-w-5xl px-4 pb-20">
        <Narration className="-rotate-1">The fine print</Narration>
        <h1 className="display mt-3 text-7xl">Artwork credits</h1>
        <Panel className="mt-6 p-6">
          <p className="text-lg leading-relaxed">Reverie is a fan-made game inspired by Dixit by Jean-Louis Roubira (Libellud). It is not affiliated with Libellud and ships none of Dixit's art, logo or branding. The bundled pictures are public-domain or CC0 works from: {sources.join(', ')}. Cards a host uploads or keeps in a private deck stay on that server and are not listed here.</p>
          <p className="mt-3 text-lg">Fonts: Bangers, Lilita One and Comic Neue (SIL Open Font License). Sound effects are synthesised in the browser.</p>
        </Panel>
        <ul className="mt-8 divide-y-2 divide-ink/20 border-[3px] border-ink bg-paper">
          {all.map(c => (
            <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 px-4 py-2 text-base">
              <span className="chunky">{c.title}</span>
              <span>{c.artist}{c.date ? `, ${c.date}` : ''}</span>
              <span className="text-ink-soft">{c.source}</span>
              <span className="flex-1" />
              {c.licenseUrl ? <a className="underline underline-offset-2" href={c.licenseUrl} target="_blank" rel="noreferrer">{c.license}</a> : <span>{c.license}</span>}
              {c.sourceUrl && <a className="underline underline-offset-2" href={c.sourceUrl} target="_blank" rel="noreferrer">source</a>}
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </div>
  );
}
