import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef } from 'react';
import type { TableView } from '../shared/engine';
import { COLORS } from '../shared/modes';
import { ArtCard, Avatar, Bubble, Burst, cx, SpeedLines } from './ui';
import { play } from './sound';

export type SeatInfo = Record<string, { name: string; avatar: number; color: number; members?: string[] }>;
export interface BoardRow { seat: string; score: number; delta: number; rank: number; prev: number; table: string | null }

const tilt = (i: number) => [-2.5, 1.8, -1.2, 2.6, -2, 1.2, -1.6, 2.2][i % 8];

export function Clue({ text, size = 'text-5xl md:text-7xl', className = '', label = 'The clue' }: { text: string; size?: string; className?: string; label?: string }) {
  return (
    <div className={className}>
      <span className="sr-only">{label}: </span>
      <Bubble className="mx-auto max-w-4xl">
        <p className={cx('display break-words text-ink', size)}>“{text}”</p>
      </Bubble>
    </div>
  );
}

export function TellerIntro({ seat, info, round, compact }: { seat: string; info: SeatInfo; round: number; compact?: boolean }) {
  const p = info[seat];
  useEffect(() => { play('reveal'); }, [seat, round]);
  if (!p) return null;
  return (
    <div className={cx('relative grid place-items-center overflow-hidden', compact ? 'py-6' : 'min-h-[60vh] py-10')}>
      <SpeedLines color="rgba(164,92,255,.22)" />
      <motion.p className="display relative z-10 text-4xl md:text-6xl" initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: .35, ease: [.2, .9, .3, 1] }}>
        THE STORYTELLER IS...
      </motion.p>
      <motion.div className="relative z-10 mt-6 flex flex-col items-center gap-3" initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -2 }} transition={{ type: 'spring', stiffness: 300, damping: 15, delay: .45 }}>
        <div className="ink-4 wobbly bg-paper p-3 shadow-ink-lg">
          <Avatar avatar={p.avatar} color={p.color} name={p.name} size={compact ? 'size-28' : 'size-40 md:size-56'} />
        </div>
        <span className="display rounded-sm border-4 border-ink px-5 py-1 text-5xl text-paper shadow-ink md:text-7xl [text-shadow:3px_3px_0_#171717]" style={{ background: COLORS[p.color % COLORS.length] }}>{p.name}</span>
      </motion.div>
    </div>
  );
}

// The anonymous envelope that cards slide into while players submit.
export function Envelope({ done, total, noun = 'artists', verb = 'submitted' }: { done: number; total: number; noun?: string; verb?: string }) {
  const prev = useRef(done);
  useEffect(() => { if (done > prev.current) play('submit'); prev.current = done; }, [done]);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-44 w-64">
        <AnimatePresence>
          {Array.from({ length: done }, (_, i) => (
            <motion.div key={i} className="absolute left-1/2 top-0 h-32 w-24 -translate-x-1/2 border-[3px] border-ink bg-violet halftone shadow-ink-sm wobbly"
              style={{ marginLeft: (i - (done - 1) / 2) * 10 }}
              initial={{ y: -220, rotate: -25, opacity: 0 }} animate={{ y: 20, rotate: (i % 2 ? 1 : -1) * (3 + i), opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }} />
          ))}
        </AnimatePresence>
        <svg viewBox="0 0 260 120" className="absolute bottom-0 left-0 w-full drop-shadow-[5px_5px_0_#171717]" aria-hidden>
          <path d="M6 6 H254 V114 H6 Z" fill="#FFD43B" stroke="#171717" strokeWidth="5" strokeLinejoin="round" />
          <path d="M6 6 L130 70 L254 6" fill="none" stroke="#171717" strokeWidth="5" strokeLinejoin="round" />
          <text x="130" y="104" textAnchor="middle" fontFamily="Bangers" fontSize="22" fill="#171717">TOP SECRET</text>
        </svg>
      </div>
      <p className="display text-center text-4xl md:text-5xl" aria-live="polite"><span className="tabular">{done} / {total}</span> {noun} have {verb}!</p>
    </div>
  );
}

// Cards laid out like a comic spread. Results mode tags owners and voters.
export function Spread({ t, info, pick, onPick, big, reveal = true }: { t: TableView; info: SeatInfo; pick?: string | null; onPick?: (c: string) => void; big?: boolean; reveal?: boolean }) {
  const r = t.results;
  const n = t.order.length;
  const cols = n <= 4 ? 'grid-cols-2 md:grid-cols-4' : n <= 6 ? 'grid-cols-3' : n <= 8 ? 'grid-cols-3 md:grid-cols-4' : 'grid-cols-3 md:grid-cols-5';
  useEffect(() => { if (r) play('reveal'); }, [!!r]);
  return (
    <div className={cx('mx-auto grid w-full gap-x-5 gap-y-8 px-3', cols, big ? 'max-w-[min(100%,150vh)]' : 'max-w-5xl')}>
      {t.order.map((c, i) => {
        const owner = r?.owners[c];
        const voters = r ? Object.entries(r.votes).filter(([, v]) => v === c).map(([s]) => s) : [];
        const isStory = r && r.story === c;
        const mine = t.mine.includes(c);
        return (
          <motion.div key={c} className="relative" initial={{ opacity: 0, y: 60, rotate: tilt(i) * 4, scale: .6 }} animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }} transition={{ delay: reveal ? i * .12 : 0, type: 'spring', stiffness: 260, damping: 20 }}>
            <ArtCard id={c} number={i + 1} tilt={tilt(i)} selected={pick === c} dim={r ? !isStory && voters.length === 0 : mine && !!onPick} thumb={!big}
              onClick={onPick && !mine ? () => onPick(c) : undefined}
              badge={mine && !r ? <span className="chunky absolute bottom-3 left-1/2 -translate-x-1/2 border-[3px] border-ink bg-paper px-2 text-sm uppercase shadow-ink-sm">Yours</span> : null} />
            {r && (
              <div className="pointer-events-none absolute inset-x-0 -bottom-5 flex flex-col items-center gap-1">
                {owner && info[owner] && (
                  <span className="chunky flex items-center gap-1.5 border-[3px] border-ink px-2 py-0.5 text-sm uppercase text-paper shadow-ink-sm md:text-base [text-shadow:1px_1px_0_#171717]" style={{ background: COLORS[info[owner].color % COLORS.length] }}>
                    <Avatar avatar={info[owner].avatar} color={info[owner].color} size="size-6" ring={false} />{info[owner].name}
                  </span>
                )}
              </div>
            )}
            {r && voters.length > 0 && (
              <div className="pointer-events-none absolute -right-2 top-8 flex flex-col gap-1" aria-label={`Votes: ${voters.map(v => info[v]?.name).join(', ')}`}>
                {voters.map((v, k) => (
                  <motion.span key={v} initial={{ scale: 0, x: 20 }} animate={{ scale: 1, x: 0 }} transition={{ delay: .6 + k * .12, type: 'spring' }}>
                    <Avatar avatar={info[v]?.avatar ?? 0} color={info[v]?.color ?? 0} name={info[v]?.name} size={big ? 'size-11' : 'size-8'} />
                  </motion.span>
                ))}
              </div>
            )}
            {isStory && (
              <div className="pointer-events-none absolute -left-6 -top-10 z-10">
                <Burst text="THE ORIGINAL!" color="#FFD43B" className={big ? 'size-40' : 'size-28'} textClass={big ? 'text-2xl' : 'text-lg'} />
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

// What the results mean, in one shout.
export function verdict(t: TableView): { text: string; color: string } | null {
  const r = t.results;
  if (!r || t.kind !== 'dixit' || !r.story) return null;
  const cast = Object.values(r.votes);
  const found = cast.filter(c => c === r.story).length;
  if (!cast.length) return { text: 'NOBODY VOTED!', color: '#FFF4D6' };
  if (found === cast.length) return { text: 'TOO OBVIOUS!', color: '#F04444' };
  if (found === 0) return { text: 'PLOT TWIST!', color: '#A45CFF' };
  return { text: 'BRILLIANT!', color: '#64D8A0' };
}

export function Board({ rows, info, highlight, limit, title = 'THE RANKINGS', showMove = true }: { rows: BoardRow[]; info: SeatInfo; highlight?: string | null; limit?: number; title?: string; showMove?: boolean }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const extra = highlight && limit && !shown.some(r => r.seat === highlight) ? rows.find(r => r.seat === highlight) : null;
  useEffect(() => { if (rows.some(r => r.delta > 0)) play('score'); }, [rows.map(r => r.delta).join()]);
  const list = extra ? [...shown, extra] : shown;
  return (
    <section aria-label={title} className="w-full">
      <h2 className="display mb-3 text-4xl">{title}</h2>
      <ol className="flex flex-col gap-2.5">
        {list.map((r, i) => {
          const p = info[r.seat];
          if (!p) return null;
          const move = r.prev - r.rank;
          return (
            <motion.li key={r.seat} layout className={cx('relative flex items-center gap-3 border-[3px] border-ink px-2 py-1.5 shadow-ink-sm wobbly-2', r.seat === highlight ? 'bg-yellow' : 'bg-paper', r.rank === 1 && 'outline-4 outline-offset-2 outline-red')}
              initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * .04, type: 'spring', stiffness: 400, damping: 30 }}>
              <span className="display tabular w-10 text-center text-4xl" aria-label={`Rank ${r.rank}`}>{r.rank}</span>
              <Avatar avatar={p.avatar} color={p.color} name={p.name} size="size-11" />
              <span className="chunky min-w-0 flex-1 truncate text-xl">{p.name}</span>
              {showMove && move !== 0 && (
                <span className={cx('chunky text-sm', move > 0 ? 'text-[#13804c]' : 'text-red')} aria-label={move > 0 ? `up ${move}` : `down ${-move}`}>{move > 0 ? '▲' : '▼'}{Math.abs(move)}</span>
              )}
              <span className="display tabular min-w-12 text-right text-4xl">{r.score}</span>
              <AnimatePresence>
                {r.delta > 0 && (
                  <motion.span key={`${r.seat}-${r.score}`} className="display pointer-events-none absolute -top-3 right-2 text-3xl text-red [-webkit-text-stroke:1.5px_#171717]"
                    initial={{ y: 10, opacity: 0, scale: .5 }} animate={{ y: -18, opacity: 1, scale: 1.1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14, delay: .3 + i * .05 }}>
                    +{r.delta}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}

export function Confetti({ count = 60 }: { count?: number }) {
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => ({
    x: (i * 37) % 100, d: 2.4 + ((i * 13) % 20) / 10, delay: ((i * 7) % 30) / 20, c: ['#FFD43B', '#F04444', '#3685FF', '#A45CFF', '#FF80B5', '#64D8A0'][i % 6], r: (i * 47) % 360, s: 10 + (i % 4) * 4,
  })), [count]);
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden motion-reduce:hidden" aria-hidden>
      {bits.map((b, i) => (
        <motion.span key={i} className="absolute top-0 border-2 border-ink" style={{ left: `${b.x}%`, width: b.s, height: b.s * .6, background: b.c }}
          initial={{ y: -40, rotate: b.r }} animate={{ y: '110vh', rotate: b.r + 720 }} transition={{ duration: b.d, delay: b.delay, ease: 'easeIn', repeat: 2 }} />
      ))}
    </div>
  );
}

export function Winner({ seats, info, label = 'WINNER!' }: { seats: string[]; info: SeatInfo; label?: string }) {
  useEffect(() => { play('victory'); }, []);
  return (
    <div className="relative grid place-items-center overflow-hidden py-8">
      <SpeedLines color="rgba(255,212,59,.45)" />
      <Confetti />
      <Burst text={seats.length > 1 ? 'A TIE!' : label} className="relative size-52 md:size-64" textClass="text-4xl md:text-5xl" color="#F04444" />
      <div className="relative -mt-4 flex flex-wrap justify-center gap-6">
        {seats.map(s => info[s] && (
          <motion.div key={s} className="flex flex-col items-center gap-2" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .3, type: 'spring' }}>
            <div className="ink-4 bg-yellow p-2 shadow-ink-lg wobbly"><Avatar avatar={info[s].avatar} color={info[s].color} name={info[s].name} size="size-36 md:size-44" /></div>
            <span className="display text-5xl md:text-6xl">{info[s].name}</span>
            {info[s].members && <span className="text-lg">{info[s].members!.length} players</span>}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

export function phaseName(t: TableView) {
  return { story: 'Storytelling', submit: 'Submitting', write: 'Writing', vote: 'Voting', results: 'Results' }[t.phase];
}
export const PHASE_COLOR: Record<string, string> = { story: '#A45CFF', submit: '#3685FF', write: '#FF80B5', vote: '#F04444', results: '#64D8A0' };
