import { useState } from 'react';
import { MODES, type Mode, type Settings, type Timers } from '../shared/modes';
import { imgSrc, useCatalog, type DeckInfo } from './catalog';
import { ArtCard, cx, Icon } from './ui';
import { AnimatePresence, motion } from 'motion/react';

export function DeckCover({ d, on, onClick }: { d: DeckInfo; on?: boolean; onClick?: () => void }) {
  const cat = useCatalog();
  const covers = d.cover.map(id => cat?.byId.get(id)).filter(Boolean);
  const dark = d.color === '#171717';
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} aria-pressed={onClick ? !!on : undefined}
      className={cx('group relative flex aspect-[3/4] w-full flex-col overflow-hidden border-4 border-ink text-left wobbly transition-transform', onClick && 'cursor-pointer hover:-translate-y-1', on ? 'shadow-[7px_7px_0_#F04444]' : 'shadow-ink')}
      style={{ background: d.color }}>
      <div className="halftone absolute inset-0 opacity-40" aria-hidden />
      <div className="relative flex items-start justify-between gap-1 border-b-4 border-ink bg-paper px-2 py-1">
        <span className="display text-xl leading-none">REVERIE</span>
        <span className="chunky text-xs">No. {d.issue}</span>
      </div>
      <div className="relative flex-1">
        {covers.map((c, i) => c && (
          <img key={c.id} src={imgSrc(c, true)} alt="" loading="lazy" className="absolute w-[58%] border-[3px] border-ink object-cover shadow-ink-sm" draggable={false}
            style={{ aspectRatio: '3/4', left: `${[6, 36, 20][i]}%`, top: `${[8, 14, 40][i]}%`, rotate: `${[-8, 7, -2][i]}deg`, zIndex: i }} />
        ))}
      </div>
      <div className="relative border-t-4 border-ink bg-ink px-2 py-1.5">
        <p className={cx('display text-2xl leading-none', dark ? 'text-yellow' : '')} style={{ color: dark ? undefined : d.color }}>{d.name}</p>
        <p className="text-xs text-cream/85">{d.count} cards</p>
      </div>
      {on && <span className="absolute right-1 top-9 grid size-9 place-items-center rounded-full border-[3px] border-ink bg-mint shadow-ink-sm"><Icon name="check" /></span>}
    </Tag>
  );
}

export function DeckPreview({ deck, exclude, onToggle, onClose }: { deck: DeckInfo | null; exclude: string[]; onToggle?: (id: string) => void; onClose: () => void }) {
  const cat = useCatalog();
  const ids = deck && cat ? cat.cards.filter(c => (deck.id === 'mixed' ? !c.custom : deck.id === 'uploads' || deck.id === 'private' ? c.category === deck.id : deck.custom ? false : c.category === deck.id)).map(c => c.id) : [];
  const custom = deck?.custom && deck.id !== 'uploads' && deck.id !== 'private';
  return (
    <AnimatePresence>
      {deck && (
        <motion.div className="fixed inset-0 z-50 overflow-y-auto bg-ink/85 p-4" role="dialog" aria-modal aria-label={`${deck.name} deck`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="mx-auto max-w-6xl ink-4 wobbly bg-cream p-5 shadow-ink-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="display text-5xl">{deck.name}</h2>
                <p className="text-lg">{deck.blurb} {onToggle && 'Tap a card to leave it out of this game. The deck is shuffled fresh at every deal.'}</p>
              </div>
              <button className="btn btn-paper" onClick={onClose} autoFocus><Icon name="x" />Done</button>
            </div>
            {custom && <p className="mt-4 text-lg">Custom decks are edited on the Decks page.</p>}
            <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6">
              {ids.map(id => {
                const out = exclude.includes(id);
                return (
                  <div key={id} className="relative">
                    <ArtCard id={id} dim={out} onClick={onToggle ? () => onToggle(id) : undefined} label={`${cat?.byId.get(id)?.title}${out ? ', left out' : ''}`} />
                    {out && <span className="chunky pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 border-[3px] border-ink bg-red px-2 text-paper">OUT</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const TIMER_LABEL: Record<keyof Timers, string> = { story: 'Storyteller', submit: 'Submit cards', vote: 'Vote', write: 'Write', results: 'Results (auto-next)' };

// One editor for the create page and the host lobby. In-game, only timers, score and joining can change.
export function SettingsEditor({ s, onChange, inGame }: { s: Settings; onChange: (patch: Partial<Settings>) => void; inGame?: boolean }) {
  const cat = useCatalog();
  const [preview, setPreview] = useState<DeckInfo | null>(null);
  const mode = MODES[s.mode];
  const pool = cat ? new Set(s.decks.flatMap(d => cat.cards.filter(c => (d === 'mixed' ? !c.custom : c.category === d)).map(c => c.id))) : new Set();
  const custom = cat?.decks.filter(d => d.custom && d.id !== 'uploads' && d.id !== 'private' && s.decks.includes(d.id)).reduce((n, d) => n + d.count, 0) ?? 0;
  const usable = pool.size + custom - s.exclude.filter(x => pool.has(x)).length;
  const timerKeys = (mode.kind === 'dixit' ? ['story', 'submit', 'vote', 'results'] : ['write', 'vote', 'results']) as (keyof Timers)[];

  return (
    <div className="flex flex-col gap-8">
      {!inGame && (
        <fieldset>
          <legend className="display mb-3 text-4xl">Game mode</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(MODES) as Mode[]).map(m => (
              <button key={m} type="button" onClick={() => onChange({ mode: m })} aria-pressed={s.mode === m}
                className={cx('relative border-[3px] border-ink p-3 text-left wobbly-2 transition-transform hover:-translate-y-0.5', s.mode === m ? 'bg-yellow shadow-[5px_5px_0_#F04444]' : 'bg-paper shadow-ink-sm')}>
                <span className="absolute right-2 top-2 size-4 rounded-full border-2 border-ink" style={{ background: MODES[m].color }} aria-hidden />
                <span className="display block text-2xl">{MODES[m].name}</span>
                <span className="block text-sm leading-snug">{MODES[m].tagline}</span>
                <span className="chunky mt-1 block text-xs uppercase">{MODES[m].min}–{MODES[m].max} players{MODES[m].custom && ' · custom rules'}</span>
              </button>
            ))}
          </div>
          <details className="mt-4 border-[3px] border-ink bg-paper p-4 wobbly-2">
            <summary className="chunky cursor-pointer text-lg">{mode.name} rules{mode.custom ? ' (a Reverie adaptation)' : ''}</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-6 text-base leading-snug">{mode.rules.map(r => <li key={r}>{r}</li>)}</ol>
          </details>
        </fieldset>
      )}

      {!inGame && (
        <fieldset>
          <legend className="display mb-1 text-4xl">Decks</legend>
          <p className="mb-4 text-base">Pick one or more. <span className="chunky tabular">{usable}</span> cards in play. Long-press or use “Preview” to see a deck and leave cards out.</p>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
            {cat?.decks.map(d => (
              <div key={d.id} className="flex flex-col gap-2">
                <DeckCover d={d} on={s.decks.includes(d.id)} onClick={() => {
                  const next = s.decks.includes(d.id) ? s.decks.filter(x => x !== d.id) : [...s.decks.filter(x => d.id === 'mixed' ? false : x !== 'mixed'), d.id];
                  if (next.length) onChange({ decks: next });
                }} />
                <button type="button" className="btn btn-paper btn-sm" onClick={() => setPreview(d)}>Preview</button>
              </div>
            ))}
          </div>
          <DeckPreview deck={preview} exclude={s.exclude} onClose={() => setPreview(null)}
            onToggle={id => onChange({ exclude: s.exclude.includes(id) ? s.exclude.filter(x => x !== id) : [...s.exclude, id] })} />
        </fieldset>
      )}

      <fieldset>
        <legend className="display mb-3 text-4xl">How it ends</legend>
        <div className="flex flex-wrap gap-6">
          <label className="flex flex-col gap-1">
            <span className="chunky">Winning score (0 = off)</span>
            <input type="number" min={0} max={200} className="field w-36 tabular" value={s.winScore} onChange={e => onChange({ winScore: Number(e.target.value) })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="chunky">{s.mode === 'large' || s.mode === 'championship' ? 'Turns per group' : 'Rounds (0 = off)'}</span>
            <input type="number" min={0} max={100} className="field w-36 tabular" value={s.rounds} onChange={e => onChange({ rounds: Number(e.target.value) })} />
          </label>
        </div>
        <p className="mt-2 text-sm">The game ends at whichever comes first. Official rules: first to 30.</p>
      </fieldset>

      <fieldset>
        <legend className="display mb-3 text-4xl">Timers (seconds, 0 = no limit)</legend>
        <div className="flex flex-wrap gap-5">
          {timerKeys.map(k => (
            <label key={k} className="flex flex-col gap-1">
              <span className="chunky">{TIMER_LABEL[k]}</span>
              <input type="number" min={0} max={600} step={5} className="field w-32 tabular" value={s.timers[k]} onChange={e => onChange({ timers: { ...s.timers, [k]: Number(e.target.value) } })} />
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex items-center gap-3 text-lg">
        <input type="checkbox" className="size-6" checked={s.lateJoin} onChange={e => onChange({ lateJoin: e.target.checked })} />
        Let people join after the game starts (dealt in at the next turn)
      </label>
    </div>
  );
}
