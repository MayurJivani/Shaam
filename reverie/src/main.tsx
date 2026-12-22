import { MotionConfig } from 'motion/react';
import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import Landing from './pages/Landing';
import Create from './pages/Create';
import Join from './pages/Join';
import Host from './pages/Host';
import Play from './pages/Play';
import Tutorial from './pages/Tutorial';
import Gallery from './pages/Gallery';
import Decks from './pages/Decks';
import Credits from './pages/Credits';
import { BASE } from './net';

// A tiny router: a dozen fixed paths do not need a library.
export function go(path: string) {
  history.pushState(null, '', BASE + path);
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
}
const here = () => location.pathname.slice(BASE.length) || '/';
export function Link({ to, className, children, ...rest }: { to: string; className?: string; children: ReactNode; 'aria-label'?: string }) {
  return <a href={BASE + to} className={className} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(to); }} {...rest}>{children}</a>;
}

function route(path: string): ReactNode {
  const m = (re: RegExp) => path.match(re);
  let x;
  if (path === '/') return <Landing />;
  if (path === '/create') return <Create />;
  if ((x = m(/^\/join(?:\/([A-Za-z]{4}))?\/?$/))) return <Join code={x[1]?.toUpperCase()} />;
  if ((x = m(/^\/host\/([A-Za-z]{4})\/?$/))) return <Host code={x[1].toUpperCase()} />;
  if ((x = m(/^\/play\/([A-Za-z]{4})\/?$/))) return <Play code={x[1].toUpperCase()} />;
  if (path === '/how-to-play') return <Tutorial />;
  if (path === '/gallery') return <Gallery />;
  if (path === '/decks') return <Decks />;
  if (path === '/credits') return <Credits />;
  return <Landing notFound />;
}

function App() {
  const [path, setPath] = useState(here);
  useEffect(() => {
    const on = () => setPath(here());
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  return <MotionConfig reducedMotion="user">{route(path)}</MotionConfig>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
