import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { MODES, type Mode } from '../../shared/modes';
import { useCatalog, type PublicCard } from '../catalog';
import { Link, go } from '../main';
import { play } from '../sound';
import { ArtCard, Bubble, Burst, cx, Logo, Narration, Panel, SoundToggle, SpeedLines, Splash, Stars } from '../ui';

// A few strong cards per deck for the cover; same picks every visit.
function pickCover(cards: PublicCard[], n: number, offset = 0) {
  const byDeck = new Map<string, PublicCard[]>();
  for (const c of cards) byDeck.set(c.category, [...(byDeck.get(c.category) ?? []), c]);
  const out: PublicCard[] = [];
  for (let i = 0; out.length < n && i < 40; i++) for (const list of byDeck.values()) { const c = list[i * 3 + offset]; if (c && out.length < n && c.aspect < 1.1) out.push(c); }
  return out;
}

export function Nav() {
  return (
    <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
      <Link to="/" aria-label="Reverie home"><Logo size="text-4xl" /></Link>
      <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label="Main">
        <Link to="/how-to-play" className="btn btn-paper btn-sm">How to play</Link>
        <Link to="/gallery" className="btn btn-paper btn-sm">Cards</Link>
        <Link to="/decks" className="btn btn-paper btn-sm">Decks</Link>
        <Link to="/join" className="btn btn-blue btn-sm">Join</Link>
        <SoundToggle />
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t-4 border-ink bg-ink px-6 py-8 text-cream">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <Logo size="text-4xl" />
        <p className="max-w-xl text-sm text-cream/80">
          Reverie is an independent fan-made game inspired by Dixit (Libellud). It uses none of Dixit's art or branding.
          Every picture is public-domain or openly licensed art; see the <Link to="/credits" className="underline decoration-yellow decoration-2 underline-offset-4">credits</Link>.
        </p>
        <nav className="flex gap-4 text-sm" aria-label="Footer">
          <Link to="/how-to-play" className="underline underline-offset-4">Rules</Link>
          <Link to="/credits" className="underline underline-offset-4">Credits</Link>
          <a href="https://www.libellud.com/game/dixit/" className="underline underline-offset-4" target="_blank" rel="noreferrer">The original Dixit</a>
        </nav>
      </div>
    </footer>
  );
}

function Preview({ cards }: { cards: PublicCard[] }) {
  const [pick, setPick] = useState<string | null>(null);
  const story = cards[2]?.id;
  if (cards.length < 4) return null;
  const right = pick === story;
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-center">
      <div>
        <Narration className="-rotate-2">Meanwhile, at the table...</Narration>
        <h2 className="display mt-4 text-6xl md:text-7xl">Try a turn</h2>
        <p className="mt-3 max-w-md text-lg leading-relaxed">The storyteller played one of these four pictures and said one word. The other three are decoys from the other players. Which one is the storyteller's?</p>
        <Bubble className="mt-8 max-w-sm" tail="right"><p className="display text-5xl">“Homesick”</p></Bubble>
        <div className="mt-14 min-h-24" aria-live="polite">
          {pick && (
            <div className="flex items-center gap-4">
              <Burst text={right ? 'AHA!' : 'FOOLED!'} color={right ? '#64D8A0' : '#FF80B5'} className="size-28 shrink-0" textClass="text-2xl" />
              <p className="text-lg">{right ? 'You found it: 3 points for you and the storyteller.' : 'That was a decoy. Its owner scores 1 point for fooling you.'} <button className="underline underline-offset-4" onClick={() => setPick(null)}>Try again</button></p>
            </div>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
        {cards.slice(0, 4).map((c, i) => (
          <ArtCard key={c.id} id={c.id} number={i + 1} tilt={[-3, 2, -1.5, 3][i]} selected={pick === c.id}
            onClick={() => { setPick(c.id); play(c.id === story ? 'correct' : 'wrong'); }}
            badge={pick && c.id === story ? <span className="chunky absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap border-[3px] border-ink bg-yellow px-2 text-sm uppercase shadow-ink-sm">The original</span> : null} />
        ))}
      </div>
    </div>
  );
}

const STEPS = [
  ['Pick a card', 'The storyteller looks at six pictures and picks one in secret.', '#FFD43B'],
  ['Give a clue', 'A word, a line, a song lyric, a sound. Not too obvious, not too obscure.', '#FF80B5'],
  ['Everyone plays', 'The others slip in a picture from their own hand that fits the clue.', '#3685FF'],
  ['Shuffle & reveal', 'All the pictures hit the big screen, shuffled and numbered.', '#A45CFF'],
  ['Vote', 'Everyone guesses which picture is the storyteller\'s. Never your own.', '#F04444'],
  ['Score', 'Fool people, find the original, and race to 30 points.', '#64D8A0'],
] as const;

export default function Landing({ notFound }: { notFound?: boolean }) {
  const cat = useCatalog();
  const cover = useMemo(() => (cat ? pickCover(cat.cards, 7) : []), [cat]);
  const preview = useMemo(() => (cat ? pickCover(cat.cards, 4, 1) : []), [cat]);
  const strip = useMemo(() => (cat ? pickCover(cat.cards, 14, 2) : []), [cat]);
  const spots = [
    'left-[2%] top-[8%] w-40 md:w-52 [--r:-9deg]', 'right-[3%] top-[4%] w-36 md:w-48 [--r:8deg]', 'left-[8%] bottom-[2%] w-32 md:w-44 [--r:6deg]',
    'right-[9%] bottom-[6%] w-40 md:w-52 [--r:-6deg]', 'left-[24%] top-[2%] hidden w-28 lg:block [--r:12deg]', 'right-[26%] bottom-[0%] hidden w-28 lg:block [--r:-12deg]', 'right-[30%] top-[6%] hidden w-24 xl:block [--r:4deg]',
  ];

  return (
    <div className="min-h-dvh">
      <div className="relative overflow-hidden border-b-4 border-ink bg-yellow">
        <div className="halftone-lg absolute inset-0 opacity-60" aria-hidden />
        <div className="absolute -left-24 top-1/3 h-[140%] w-1/2 -rotate-12 bg-pink border-4 border-ink" aria-hidden />
        <div className="absolute -right-20 -top-20 h-[60%] w-1/3 rotate-12 bg-blue border-4 border-ink halftone" aria-hidden />
        <SpeedLines color="rgba(23,23,23,.08)" />
        <Nav />
        {notFound && <p className="relative z-20 mx-auto w-fit border-[3px] border-ink bg-red px-4 py-1 chunky text-paper shadow-ink-sm">That page does not exist. Here is the cover instead.</p>}
        <main className="relative z-10 mx-auto flex min-h-[86vh] max-w-7xl flex-col items-center justify-center px-4 pb-20 pt-8 text-center">
          {cover.map((c, i) => (
            <motion.div key={c.id} className={cx('absolute drift', spots[i])} style={{ animationDelay: `${i * -0.9}s` }} initial={{ opacity: 0, scale: .6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: .2 + i * .08, type: 'spring' }} aria-hidden>
              <ArtCard id={c.id} tilt={0} />
            </motion.div>
          ))}
          <Stars className="left-[30%] top-[18%] w-40" />
          <Splash className="right-[18%] top-[30%] w-20 rotate-12" color="#64D8A0" />
          <Narration className="relative -rotate-2 text-lg">Issue #1 · A storytelling party game</Narration>
          <h1 className="relative mt-2"><Logo size="text-[clamp(5rem,17vw,13rem)]" /></h1>
          <Bubble className="relative -mt-2 max-w-2xl" tail="right">
            <p className="display text-3xl md:text-5xl">One picture. A thousand stories. Can they guess yours?</p>
          </Bubble>
          <div className="relative mt-16 flex flex-wrap items-center justify-center gap-4">
            <button className="btn btn-red btn-xl -rotate-1" onClick={() => go('/create')}>Create game</button>
            <button className="btn btn-blue btn-xl rotate-1" onClick={() => go('/join')}>Join game</button>
          </div>
          <div className="relative mt-5 flex flex-wrap justify-center gap-3">
            <Link to="/how-to-play" className="btn btn-paper">How to play</Link>
            <Link to="/gallery" className="btn btn-paper">Explore cards</Link>
          </div>
          <p className="relative mt-6 chunky text-lg">3 to 8 players · up to 70 in Large Group · about 30 minutes</p>
        </main>
      </div>

      <section className="relative overflow-hidden px-4 py-20 md:px-8">
        <div className="mx-auto max-w-6xl"><Preview cards={preview} /></div>
      </section>

      <section className="relative border-y-4 border-ink bg-violet px-4 py-20 md:px-8" aria-labelledby="how">
        <div className="halftone absolute inset-0 opacity-50" aria-hidden />
        <div className="relative mx-auto max-w-6xl">
          <h2 id="how" className="display text-6xl text-paper [-webkit-text-stroke:2px_#171717] [paint-order:stroke_fill] md:text-7xl">How a turn works</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map(([title, body, color], i) => (
              <Panel key={title} tilt={[-1.5, 1, -.5, 1.5, -1, .8][i]} className="p-5" color="bg-paper">
                <span className="display absolute -right-3 -top-5 grid size-14 place-items-center rounded-full border-4 border-ink text-4xl shadow-ink-sm" style={{ background: color }}>{i + 1}</span>
                <h3 className="display text-4xl">{title}</h3>
                <p className="mt-2 text-lg leading-snug">{body}</p>
              </Panel>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link to="/how-to-play" className="btn btn-xl">Play the tutorial</Link>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden px-4 py-20 md:px-8" aria-labelledby="gallery">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="gallery" className="display text-6xl md:text-7xl">{cat ? cat.cards.length : 'Hundreds of'} pictures to argue about</h2>
            <Link to="/gallery" className="btn btn-paper">See them all</Link>
          </div>
          <p className="mt-3 max-w-2xl text-lg">Storybook illustrations, visionary paintings and strange old prints from public collections, sorted into {cat?.decks.length ?? 15} decks.</p>
        </div>
        <div className="scroll-x mt-10 flex gap-6 px-6 pb-6">
          {strip.map((c, i) => <div key={c.id} className="snap w-44 shrink-0 md:w-56"><ArtCard id={c.id} tilt={i % 2 ? 2 : -2} onClick={() => go('/gallery')} /></div>)}
        </div>
      </section>

      <section className="relative border-y-4 border-ink bg-mint px-4 py-20 md:px-8" aria-labelledby="modes">
        <div className="halftone absolute inset-0 opacity-30" aria-hidden />
        <div className="relative mx-auto max-w-6xl">
          <h2 id="modes" className="display text-6xl md:text-7xl">Pick your format</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(MODES) as Mode[]).map((m, i) => (
              <Panel key={m} className="flex flex-col p-5" tilt={i % 2 ? 1 : -1}>
                <span className="absolute inset-x-0 top-0 h-3 border-b-[3px] border-ink" style={{ background: MODES[m].color }} aria-hidden />
                <h3 className="display mt-2 text-4xl">{MODES[m].name}</h3>
                <p className="mt-1 flex-1 text-lg leading-snug">{MODES[m].tagline}</p>
                <p className="chunky mt-3 text-sm uppercase">{MODES[m].min}–{MODES[m].max} players{MODES[m].custom ? ' · Reverie rules' : ' · official rules'}</p>
              </Panel>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-20 md:px-8" aria-labelledby="party">
        <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
          <div>
            <h2 id="party" className="display text-6xl md:text-7xl">One screen. Everyone's phone.</h2>
            <p className="mt-4 text-lg leading-relaxed">Open Reverie on a TV, projector or laptop and create a room. Friends scan the QR code or type the four-letter code: no apps, no accounts. Hands stay private on each phone; the big screen shows the clue, the reveal and the scores.</p>
            <button className="btn btn-red btn-xl mt-8" onClick={() => go('/create')}>Start a room</button>
          </div>
          <div className="relative grid place-items-center py-10">
            <Burst text="BAM!" className="absolute -left-2 -top-2 size-32" textClass="text-4xl" />
            <Panel className="w-full max-w-md p-6 text-center" tilt={2} color="bg-blue">
              <p className="chunky text-paper text-xl [text-shadow:2px_2px_0_#171717]">Join at this address with code</p>
              <p className="display mt-2 text-8xl tracking-[.12em] text-yellow [-webkit-text-stroke:3px_#171717] [paint-order:stroke_fill]">KPWZ</p>
            </Panel>
          </div>
        </div>
      </section>
      <Footer />
    </div>
  );
}
