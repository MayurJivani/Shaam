import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { COLORS } from '../shared/modes';
import { avatarSrc, cardById, imgSrc, type PublicCard } from './catalog';
import { toggleSound, useSound } from './sound';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
const spring = { type: 'spring', stiffness: 520, damping: 26 } as const;

export function Logo({ size = 'text-7xl', className = '' }: { size?: string; className?: string }) {
  // Two stacked copies: a red offset "misprint" plate under the yellow, ink-outlined title.
  return (
    <span className={cx('display relative inline-block select-none', size, className)} aria-label="Reverie">
      <span aria-hidden className="absolute left-[.06em] top-[.06em] text-red [-webkit-text-stroke:.07em_var(--color-ink)]">REVERIE</span>
      <span aria-hidden className="relative text-yellow [-webkit-text-stroke:.07em_var(--color-ink)] [paint-order:stroke_fill]">REVERIE</span>
    </span>
  );
}

export function Icon({ name, className = 'size-5' }: { name: 'sound' | 'mute' | 'pause' | 'play' | 'skip' | 'plus' | 'x' | 'lock' | 'unlock' | 'users' | 'gear' | 'expand' | 'check' | 'arrow' | 'shuffle' | 'trophy' | 'clock'; className?: string }) {
  const p: Record<string, ReactNode> = {
    sound: <><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /></>,
    mute: <><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="m16 9 5 6m0-6-5 6" /></>,
    pause: <><path d="M7 5h3v14H7zM14 5h3v14h-3z" /></>,
    play: <path d="M7 4.5v15l12-7.5z" />,
    skip: <><path d="M5 5v14l9-7z" /><path d="M17 5v14" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    x: <path d="m6 6 12 12M18 6 6 18" />,
    lock: <><rect x="5" y="11" width="14" height="9" rx="1" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
    unlock: <><rect x="5" y="11" width="14" height="9" rx="1" /><path d="M8 11V8a4 4 0 0 1 7.5-2" /></>,
    users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2 .7 3.3 2.7 3.5 6" /></>,
    gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>,
    expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
    check: <path d="m4.5 12.5 5 5L20 6.5" />,
    arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
    shuffle: <path d="M3 7h4c4 0 6 10 10 10h4m0 0-3-3m3 3-3 3M3 17h4c1.6 0 2.8-1.6 4-3.5M21 7h-4c-1.6 0-2.8 1.6-4 3.5M21 7l-3-3m3 3-3 3" />,
    trophy: <><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H3.5c0 3 1.5 4.5 3.7 4.8M17 6h3.5c0 3-1.5 4.5-3.7 4.8M12 14v4m-4 2h8" /></>,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
  };
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{p[name]}</svg>;
}

// Jagged starburst with a shout inside: BAM!, AHA!, PLOT TWIST!
export function Burst({ text, color = '#FFD43B', className = 'size-56', textClass = 'text-5xl', points = 14, rotate = -8 }: { text: string; color?: string; className?: string; textClass?: string; points?: number; rotate?: number }) {
  const d = Array.from({ length: points * 2 }, (_, i) => {
    const a = (Math.PI * i) / points, r = i % 2 ? 31 + ((i * 7) % 5) : 49;
    return `${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`;
  }).join(' ');
  return (
    <motion.div className={cx('relative grid place-items-center', className)} initial={{ scale: 0, rotate: rotate - 30 }} animate={{ scale: 1, rotate }} transition={spring} role="img" aria-label={text}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible drop-shadow-[5px_5px_0_var(--color-ink)]"><polygon points={d} fill={color} stroke="#171717" strokeWidth="2.6" strokeLinejoin="round" /></svg>
      <span className={cx('display relative px-4 text-center text-ink', textClass)} aria-hidden>{text}</span>
    </motion.div>
  );
}

// Big speech bubble with a pointed tail, for clues.
export function Bubble({ children, className = '', tail = 'left', color = '#FFFAEB' }: { children: ReactNode; className?: string; tail?: 'left' | 'right' | 'none'; color?: string }) {
  return (
    <motion.div className={cx('relative', className)} initial={{ scale: .2, opacity: 0, rotate: -6 }} animate={{ scale: 1, opacity: 1, rotate: -1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
      <div className="relative z-10 rounded-[50%/45%] border-4 border-ink px-[8%] py-[6%] text-center shadow-ink" style={{ background: color }}>{children}</div>
      {tail !== 'none' && (
        <svg viewBox="0 0 60 50" className={cx('absolute -bottom-9 z-20 w-16', tail === 'left' ? 'left-[18%]' : 'right-[18%] -scale-x-100')} aria-hidden>
          <path d="M4 0 C10 18 8 34 0 48 C22 38 36 22 44 0" fill={color} stroke="#171717" strokeWidth="4" strokeLinejoin="round" />
          <path d="M3 -3 H46" stroke={color} strokeWidth="6" />
        </svg>
      )}
    </motion.div>
  );
}

export function Narration({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={cx('ink inline-block bg-yellow px-3 py-1 chunky uppercase shadow-ink-sm', className)}>{children}</div>;
}

export function Panel({ children, className = '', color = 'bg-paper', tilt = 0, as: As = 'section' }: { children: ReactNode; className?: string; color?: string; tilt?: number; as?: 'section' | 'div' | 'article' }) {
  return <As className={cx('ink-4 wobbly relative shadow-ink', color, className)} style={tilt ? { rotate: `${tilt}deg` } : undefined}>{children}</As>;
}

// Radial speed lines behind a focal point, drawn once as SVG.
export function SpeedLines({ className = '', color = 'rgba(23,23,23,.13)', count = 48 }: { className?: string; color?: string; count?: number }) {
  return (
    <svg viewBox="-50 -50 100 100" preserveAspectRatio="xMidYMid slice" className={cx('pointer-events-none absolute inset-0 size-full', className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2, w = 0.018 + ((i * 37) % 7) / 400;
        return <polygon key={i} fill={color} points={`0,0 ${120 * Math.cos(a - w)},${120 * Math.sin(a - w)} ${120 * Math.cos(a + w)},${120 * Math.sin(a + w)}`} />;
      })}
      <circle r={16} fill="var(--color-cream)" opacity={0.9} />
    </svg>
  );
}

export function Stars({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 120" className={cx('pointer-events-none absolute', className)} aria-hidden fill="none" stroke="#171717" strokeWidth="2.4" strokeLinejoin="round">
      <path d="M30 20 l5 12 13 1 -10 8 4 13 -12-7 -12 7 4-13 -10-8 13-1z" fill="#FFD43B" />
      <path d="M150 60 l3 8 9 1 -7 5 3 9 -8-5 -8 5 3-9 -7-5 9-1z" fill="#FF80B5" />
      <path d="M95 95 l2 5 6 .5 -4.5 3.5 1.5 6 -5-3.5 -5 3.5 1.5-6 -4.5-3.5 6-.5z" fill="#64D8A0" />
      <path d="M180 15 c-6 8 -2 14 6 12 M10 90 c10-2 12 6 4 10" />
    </svg>
  );
}

export function Splash({ className = '', color = '#F04444' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={cx('pointer-events-none absolute', className)} aria-hidden>
      <path fill={color} stroke="#171717" strokeWidth="2.5" d="M60 14c8 0 6 18 14 18s14-12 20-6-8 14-2 20 18 2 18 10-16 6-16 14 14 14 8 20-16-6-22 0-2 18-12 18-6-16-14-18-16 10-22 4 8-14 2-20-20-2-20-10 16-6 18-14-12-14-6-20 14 6 20 0S52 14 60 14z" />
      <circle cx="102" cy="20" r="5" fill={color} stroke="#171717" strokeWidth="2.5" /><circle cx="14" cy="104" r="4" fill={color} stroke="#171717" strokeWidth="2.5" />
    </svg>
  );
}

export function Avatar({ avatar, color, size = 'size-14', name, ring = true, className = '' }: { avatar: number; color: number; size?: string; name?: string; ring?: boolean; className?: string }) {
  const src = avatarSrc(avatar);
  const [broken, setBroken] = useState(false);
  const c = COLORS[color % COLORS.length];
  return (
    <span className={cx('relative inline-grid shrink-0 place-items-center overflow-hidden border-[3px] border-ink wobbly-2', size, className)} style={{ background: c, boxShadow: ring ? `3px 3px 0 #171717` : undefined }}>
      {src && !broken
        ? <img src={src} alt={name ? `${name}'s portrait` : ''} className="size-full object-cover" onError={() => setBroken(true)} draggable={false} />
        : <span className="display text-[1.6em] text-ink" aria-hidden>{name?.[0]?.toUpperCase() ?? '?'}</span>}
      <span className="halftone pointer-events-none absolute inset-0 opacity-40 mix-blend-multiply" style={{ backgroundColor: 'transparent' }} aria-hidden />
    </span>
  );
}

// One artwork as a collectible comic card. The image never shows as broken: thumb, then full, then a captioned panel.
export function ArtCard({ id, number, tilt = 0, selected, dim, onClick, thumb = true, className = '', badge, label, children }: {
  id: string; number?: number; tilt?: number; selected?: boolean; dim?: boolean; onClick?: () => void; thumb?: boolean; className?: string;
  badge?: ReactNode; label?: string; children?: ReactNode;
}) {
  const c = cardById(id);
  const [stage, setStage] = useState(0);
  useEffect(() => setStage(0), [id]);
  const src = c && stage < 2 ? imgSrc(c, thumb && stage === 0) : null;
  const Tag = onClick ? motion.button : motion.div;
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={onClick ? !!selected : undefined}
      aria-label={label ?? (c ? `${number ? `Card ${number}: ` : ''}${c.title}` : 'Card')}
      className={cx('group relative block w-full bg-paper p-[5%] pb-[7%] text-left ink-4 wobbly', onClick && 'cursor-pointer', dim && 'opacity-45 saturate-50', className)}
      style={{ boxShadow: selected ? '8px 8px 0 #F04444' : '5px 5px 0 #171717' }}
      initial={false}
      animate={{ rotate: selected ? 0 : tilt, y: selected ? -10 : 0, scale: selected ? 1.03 : 1 }}
      whileHover={onClick ? { y: -6, rotate: tilt / 2 } : undefined}
      whileTap={onClick ? { scale: .97 } : undefined}
      transition={spring}
    >
      <div className="relative aspect-[3/4] overflow-hidden border-[3px] border-ink bg-ink">
        {src
          ? <img src={src} alt={c?.title ?? ''} className="size-full object-cover" loading="lazy" decoding="async" draggable={false} onError={() => setStage(s => s + 1)} />
          : <div className="halftone grid size-full place-items-center bg-violet p-3 text-center chunky text-lg text-paper">{c?.title ?? 'A mystery'}</div>}
        <span className="halftone-lg halftone-fade pointer-events-none absolute inset-0 opacity-25 mix-blend-multiply" aria-hidden />
      </div>
      {/* decorative corners */}
      <span className="absolute left-1.5 top-1.5 size-3 rotate-45 border-2 border-ink bg-yellow" aria-hidden />
      <span className="absolute bottom-1.5 right-1.5 size-3 rotate-45 border-2 border-ink bg-red" aria-hidden />
      {number != null && (
        <span className="display absolute -left-3 -top-4 grid size-12 place-items-center rounded-full border-[3px] border-ink bg-yellow text-3xl shadow-ink-sm">{number}</span>
      )}
      {badge}
      {selected && (
        <svg className="pointer-events-none absolute -inset-2 size-[calc(100%+1rem)] overflow-visible" aria-hidden preserveAspectRatio="none" viewBox="0 0 100 100">
          <rect x="1" y="1" width="98" height="98" fill="none" stroke="#F04444" strokeWidth="1.4" vectorEffect="non-scaling-stroke" className="march" style={{ strokeWidth: 5 }} />
        </svg>
      )}
      {children}
    </Tag>
  );
}

export function Lightbox({ id, onClose, actions }: { id: string | null; onClose: () => void; actions?: ReactNode }) {
  const c = cardById(id);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!id) return;
    close.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [id, onClose]);
  return (
    <AnimatePresence>
      {id && c && (
        <motion.div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-ink/90 p-4" role="dialog" aria-modal aria-label={c.title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.img src={imgSrc(c)} alt={c.title} className="max-h-[72dvh] max-w-full border-4 border-paper object-contain shadow-[8px_8px_0_#F04444]" initial={{ scale: .8, rotate: -3 }} animate={{ scale: 1, rotate: 0 }} transition={spring} onClick={e => e.stopPropagation()} />
          <p className="max-w-xl text-center text-sm text-cream/85">{c.title}{c.date ? ` (${c.date})` : ''}, {c.artist}. {c.source}. {c.license}.</p>
          <div className="flex flex-wrap justify-center gap-3" onClick={e => e.stopPropagation()}>
            {actions}
            <button ref={close} className="btn btn-paper" onClick={onClose}><Icon name="x" />Close</button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Confirm({ open, title, body, yes, onYes, onNo }: { open: boolean; title: string; body?: string; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-4" role="alertdialog" aria-modal aria-label={title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="ink-4 wobbly w-full max-w-md bg-paper p-6 shadow-ink-lg" initial={{ scale: .7, rotate: -4 }} animate={{ scale: 1, rotate: -1 }} transition={spring}>
            <h2 className="display text-4xl">{title}</h2>
            {body && <p className="mt-2 text-lg">{body}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button className="btn btn-paper" onClick={onNo} autoFocus>Cancel</button>
              <button className="btn btn-red" onClick={onYes}>{yes}</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SoundToggle({ className = '' }: { className?: string }) {
  const on = useSound();
  return <button className={cx('btn btn-paper btn-sm', className)} onClick={toggleSound} aria-pressed={!on} aria-label={on ? 'Mute sound effects' : 'Turn sound effects on'}><Icon name={on ? 'sound' : 'mute'} /></button>;
}

export function Countdown({ secs, className = '' }: { secs: number | null; className?: string }) {
  if (secs == null) return null;
  const urgent = secs <= 10;
  return (
    <motion.div key={urgent ? secs : 'calm'} className={cx('display tabular grid size-20 place-items-center rounded-full border-4 border-ink text-4xl shadow-ink-sm', urgent ? 'bg-red text-paper' : 'bg-paper', className)} initial={urgent ? { scale: 1.25 } : false} animate={{ scale: 1 }} role="timer" aria-label={`${secs} seconds left`}>
      {secs}
    </motion.div>
  );
}

export function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => { if (!text) return; const t = setTimeout(onDone, 3500); return () => clearTimeout(t); }, [text, onDone]);
  return (
    <AnimatePresence>
      {text && (
        <motion.div role="alert" className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md ink-4 wobbly bg-red p-3 text-center chunky text-lg text-paper shadow-ink" initial={{ y: 80, rotate: 3 }} animate={{ y: 0, rotate: -1 }} exit={{ y: 120 }}>{text}</motion.div>
      )}
    </AnimatePresence>
  );
}

export const cardTitle = (c?: PublicCard) => c?.title ?? '';
