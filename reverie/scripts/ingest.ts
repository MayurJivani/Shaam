// Builds art/catalog.json and the bundled WebP images from museum open-access APIs.
// Only CC0 / public-domain records are kept. Re-runnable: existing cards are kept, art/rejected.json is skipped.
// Usage: npm run ingest [-- --per=26]
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { DECKS, type Card } from '../shared/cards.ts';

const ROOT = new URL('..', import.meta.url).pathname;
const ART = join(ROOT, 'art');
const PER = Number(process.argv.find(a => a.startsWith('--per='))?.slice(6) ?? 26);
const AVATARS = 16;
const UA = 'ReverieIngest/1.0 (self-hosted party game; https://github.com/MayurJivani/reverie)'; // Wikimedia asks for a contact URL
const HEADERS = { 'user-agent': UA, 'AIC-User-Agent': UA };
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';

// Search terms per deck. Each is sent to both museums.
const QUERIES: Record<string, string[]> = {
  dreamscape: ['dream', 'sleep', 'reverie', 'moonlight', 'twilight', 'mist', 'night landscape'],
  surreal: ['surrealism', 'surrealist', 'fantastic', 'metaphysical', 'Odilon Redon', 'apparition', 'vision'],
  fantasy: ['fairy', 'dragon', 'enchanted', 'knight', 'castle', 'unicorn', 'wizard'],
  cosmic: ['moon', 'stars', 'comet', 'eclipse', 'sun', 'starry night', 'astronomy'],
  nature: ['forest', 'waterfall', 'mountain', 'storm at sea', 'flowers', 'iceberg', 'tree'],
  animals: ['cat', 'owl', 'fox', 'elephant', 'monkey', 'fish', 'tiger', 'parrot'],
  mythology: ['Medusa', 'Pegasus', 'Icarus', 'Orpheus', 'centaur', 'sphinx', 'mythology', 'Prometheus'],
  emotions: ['melancholy', 'sorrow', 'lovers', 'solitude', 'despair', 'joy', 'waiting', 'embrace'],
  abstract: ['abstraction', 'Kandinsky', 'Paul Klee', 'Delaunay', 'composition', 'Kupka', 'Feininger'],
  darkfairy: ['witch', 'devil', 'skeleton', 'ghost', 'demon', 'temptation', 'death', 'Goya'],
  vintage: ['Grandville', 'Gustave Doré', 'fable', 'chromolithograph', 'Beardsley', 'Hokusai', 'Walter Crane'],
  whimsical: ['clown', 'circus', 'carnival', 'jester', 'puppet', 'James Ensor', 'balloon', 'dance'],
  objects: ['still life', 'vanitas', 'clock', 'mask', 'mirror', 'key', 'hourglass', 'shell'],
  architecture: ['Piranesi', 'tower', 'ruins', 'cathedral', 'staircase', 'bridge', 'prison', 'lighthouse'],
};

// Titles that usually mean text-heavy sheets, unsuitable or explicit images.
const BAD_TITLE = /\b(poster|advertis\w*|title page|alphabet|letter|calligraph\w*|map|plan of|manuscript|book|page|sheet music|broadside|certificate|almanac|playbill|menu|label|trade card|caricature|frame|verso|recto|fragment|photograph|study sheet|sketchbook|cover|text|inscription|nude|naked|erotic|bather|odalisque|leda|execution|massacre|lynch\w*|torture|corpse|crucifixion|slave\w*|swastika|sampler|specimen|costume|ladle|magazine|journal|exhibition|installation|portrait|gallery)\b/i;
const MIN_EDGE = 800;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
function limiter(minDelay: number) {
  let chain: Promise<unknown> = Promise.resolve(), last = 0;
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const run = async () => {
      const wait = last + minDelay - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      return fn();
    };
    const p = chain.then(run, run);
    chain = p.catch(() => {});
    return p;
  };
}
const aicQ = limiter(300), cmaQ = limiter(200);

async function json(url: string, q: typeof aicQ): Promise<any> {
  for (let i = 0; i < 3; i++) {
    const res = await q(() => fetch(url, { headers: { ...HEADERS, accept: 'application/json' } }));
    // Commons answers a burst with a 200 plain-text "too many requests"; treat it like a 429.
    if (res.ok) { const text = await res.text(); try { return JSON.parse(text); } catch { await sleep(8000 * (i + 1)); continue; } }
    await res.body?.cancel();
    if (res.status !== 429 && res.status < 500) return null;
    await sleep(1500 * (i + 1));
  }
  return null;
}

interface Candidate { id: string; title: string; artist: string; date?: string; source: string; sourceUrl: string; imageUrl: string; ow: number; oh: number; tags: string[]; q: typeof aicQ; license?: string; licenseUrl?: string }

// Wikimedia Commons: public-domain storybook and visionary illustrators (all died before 1956, so public domain
// in the EU and US). Each root category is walked two levels deep; only files Commons marks Public domain or CC0 are kept.
const COMMONS: Record<string, string[]> = {
  fantasy: ['Works by John Bauer', 'Art works by Ivan Bilibin'],
  darkfairy: ['Works by Theodor Kittelsen', 'Works by Harry Clarke'],
  dreamscape: ['Paintings by Mikalojus Konstantinas Čiurlionis', 'Works by Edmund Dulac'],
  cosmic: ['Illustrations from The Gods of Pegāna', 'Paintings by Mikalojus Konstantinas Čiurlionis'],
  nature: ['Paintings by Nicholas Roerich'],
  animals: ['Paintings by Henri Rousseau', 'Works by Warwick Goble'],
  mythology: ['Tanglewood Tales (1921)', 'Art works by Ivan Bilibin'],
  emotions: ['Arabian Nights (Sterrett, 1928)', 'Works by Edmund Dulac'],
  abstract: ['Paintings by Hilma af Klint'],
  vintage: ['Illustrations by Arthur Rackham', 'Stories from the Pentamerone (1911, Macmillan)'],
  whimsical: ['Old French Fairy Tales (Virginia Sterrett, 1920)', 'Works by Willy Pogany'],
  surreal: ['Works by Sidney Sime', 'Paintings by Henri Rousseau'],
  architecture: ['Paintings by Nicholas Roerich', 'Paintings by Mikalojus Konstantinas Čiurlionis'],
  objects: ['Works by Harry Clarke', 'Illustrations by Arthur Rackham'],
};
const wmcQ = limiter(1500);
const MIN_COLOUR = 28;
const stripHtml = (s?: string) => clean(String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'"));
const commonsCache = new Map<string, Candidate[]>();

async function commons(root: string): Promise<Candidate[]> {
  if (commonsCache.has(root)) return commonsCache.get(root)!;
  const api = 'https://commons.wikimedia.org/w/api.php?format=json&action=query';
  const cats = [root], depth = new Map([[root, 0]]);
  for (let i = 0; i < cats.length && cats.length < 25; i++) {
    if (depth.get(cats[i])! >= 2) continue;
    const j = await json(`${api}&list=categorymembers&cmtype=subcat&cmlimit=100&cmtitle=${encodeURIComponent('Category:' + cats[i])}`, wmcQ);
    for (const m of j?.query?.categorymembers ?? []) {
      const name = m.title.replace(/^Category:/, '');
      if (/portrait|photograph|grave|monument|museum|exhibition|signature|named after|catalog|statue|house|letter|text/i.test(name) || depth.has(name)) continue;
      depth.set(name, depth.get(cats[i])! + 1);
      cats.push(name);
    }
  }
  const out: Candidate[] = [];
  for (const cat of cats) {
    const j = await json(`${api}&generator=categorymembers&gcmtype=file&gcmlimit=100&gcmtitle=${encodeURIComponent('Category:' + cat)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|ObjectName|DateTimeOriginal`, wmcQ);
    for (const p of Object.values<any>(j?.query?.pages ?? {})) {
      const ii = p.imageinfo?.[0], md = ii?.extmetadata ?? {};
      const lic = String(md.LicenseShortName?.value ?? '');
      if (!ii || !/^(public domain|cc0|pd)/i.test(lic) || !/^image\/(jpeg|png)$/.test(ii.mime) || !ii.thumburl) continue;
      const title = stripHtml(md.ObjectName?.value) ?? p.title.replace(/^File:/, '').replace(/\.\w+$/, '').replace(/[_-]+/g, ' ');
      out.push({
        id: `wmc-${p.pageid}`, title: title.slice(0, 120), artist: stripHtml(md.Artist?.value)?.slice(0, 80) ?? 'Unknown artist',
        date: stripHtml(md.DateTimeOriginal?.value)?.slice(0, 40), source: 'Wikimedia Commons', sourceUrl: ii.descriptionurl,
        imageUrl: ii.thumburl, ow: ii.width, oh: ii.height, tags: [cat.toLowerCase()], q: wmcQ,
        license: /cc0/i.test(lic) ? 'CC0 1.0 (public domain)' : 'Public domain', licenseUrl: /cc0/i.test(lic) ? CC0 : 'https://creativecommons.org/publicdomain/mark/1.0/',
      });
    }
  }
  console.log(`  commons "${root}": ${cats.length} categories, ${out.length} public-domain files`);
  commonsCache.set(root, out);
  return out;
}

// Hasler & Süsstrunk colourfulness on a small copy: greyscale engravings score under ~15, sepia sketches ~20.
async function colourfulness(buf: Buffer) {
  const px = await sharp(buf).resize(64, 64, { fit: 'inside' }).removeAlpha().raw().toBuffer();
  let n = 0, mr = 0, my = 0, sr = 0, sy = 0;
  for (let i = 0; i < px.length; i += 3) {
    const rg = px[i] - px[i + 1], yb = (px[i] + px[i + 1]) / 2 - px[i + 2];
    n++; mr += rg; my += yb; sr += rg * rg; sy += yb * yb;
  }
  mr /= n; my /= n;
  return Math.sqrt(sr / n - mr * mr + sy / n - my * my) + 0.3 * Math.sqrt(mr * mr + my * my);
}
const clean = (s: unknown) => (typeof s === 'string' && s.trim() ? s.trim().replace(/\s+/g, ' ') : undefined);

async function aic(term: string, kinds = ['Painting', 'Print', 'Drawing and Watercolor']): Promise<Candidate[]> {
  const fields = 'id,title,artist_title,artist_display,date_display,image_id,thumbnail,is_public_domain,artwork_type_title,subject_titles,term_titles,style_titles';
  const j = await json(`https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(term)}&query[term][is_public_domain]=true&limit=40&fields=${fields}`, aicQ);
  return (j?.data ?? []).filter((r: any) => r.is_public_domain === true && r.image_id && kinds.includes(r.artwork_type_title) && r.thumbnail?.width)
    .map((r: any): Candidate => ({
      id: `aic-${r.id}`, title: clean(r.title) ?? 'Untitled',
      artist: clean(r.artist_title) ?? clean(String(r.artist_display ?? '').split('\n')[0]) ?? 'Unknown artist',
      date: clean(r.date_display), source: 'Art Institute of Chicago', sourceUrl: `https://www.artic.edu/artworks/${r.id}`,
      imageUrl: `https://www.artic.edu/iiif/2/${r.image_id}/full/843,/0/default.jpg`,
      ow: r.thumbnail.width, oh: r.thumbnail.height,
      tags: [...(r.subject_titles ?? []), ...(r.style_titles ?? [])].slice(0, 8), q: aicQ,
    }));
}

async function cma(term: string, kinds = ['Painting', 'Print', 'Drawing']): Promise<Candidate[]> {
  const j = await json(`https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(term)}&cc0=1&has_image=1&limit=40`, cmaQ);
  return (j?.data ?? []).filter((r: any) => r.share_license_status === 'CC0' && r.images?.web?.url && kinds.includes(r.type))
    .map((r: any): Candidate => {
      const big = r.images.print ?? r.images.web;
      return {
        id: `cma-${r.id}`, title: clean(r.title) ?? 'Untitled',
        artist: clean(r.creators?.[0]?.description)?.replace(/\s*\([^)]*\)\s*$/, '') ?? 'Unknown artist',
        date: clean(r.creation_date), source: 'The Cleveland Museum of Art', sourceUrl: r.url ?? `https://clevelandart.org/art/${r.accession_number}`,
        imageUrl: r.images.web.url, ow: Number(big.width), oh: Number(big.height),
        tags: [clean(r.type), clean(r.technique), ...(r.culture ?? [])].filter(Boolean).slice(0, 6) as string[], q: cmaQ,
      };
    });
}

// 64-bit difference hash: near-identical images (reprints, crops, colour variants) land within a few bits.
async function dhash(buf: Buffer) {
  const px = await sharp(buf).greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let h = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h = (h << 1n) | (px[y * 9 + x] > px[y * 9 + x + 1] ? 1n : 0n);
  return h;
}
const bits = (a: bigint, b: bigint) => { let x = a ^ b, n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; };

// A host whose image CDN keeps failing (Cleveland's returns 522/525 after ~45 s at times) is skipped for the rest of the run.
const hostFails = new Map<string, number>();
async function download(c: Candidate) {
  const host = new URL(c.imageUrl).hostname;
  if ((hostFails.get(host) ?? 0) >= 3) throw new Error(`${host} disabled after repeated failures`);
  try {
    const res = await c.q(() => fetch(c.imageUrl, { headers: HEADERS, signal: AbortSignal.timeout(15_000) }));
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) { await res.body?.cancel(); throw new Error(`HTTP ${res.status} ${type}`); }
    const buf = Buffer.from(await res.arrayBuffer());
    hostFails.set(host, 0);
    return buf;
  } catch (e) {
    hostFails.set(host, (hostFails.get(host) ?? 0) + 1);
    throw e;
  }
}

const old: { cards: Card[]; avatars: Card[] } = existsSync(join(ART, 'catalog.json')) ? JSON.parse(readFileSync(join(ART, 'catalog.json'), 'utf8')) : { cards: [], avatars: [] };
const rejected = new Set<string>(existsSync(join(ART, 'rejected.json')) ? JSON.parse(readFileSync(join(ART, 'rejected.json'), 'utf8')) : []);
for (const d of ['cards', 'thumbs', 'avatars']) mkdirSync(join(ART, d), { recursive: true });

// Same picture under another scan or title variant ("Plate 3", "(detail)") counts as a repeat.
const NEAR = 12;
const titleKey = (c: { title: string; artist: string }) => `${c.title.toLowerCase().replace(/\b(plate|no\.?|fig\.?|detail|version|copy|study)\b|[^a-z]+/g, '')}|${c.artist.toLowerCase()}`;
const hashes: bigint[] = [];
const seenTitles = new Set<string>();
const cards = old.cards.filter(c => {
  if (rejected.has(c.id) || !existsSync(join(ART, c.path))) return false;
  const h = BigInt('0x' + c.hash);
  if (hashes.some(x => bits(x, h) <= NEAR) || seenTitles.has(titleKey(c))) { console.warn(`  repeat dropped ${c.id}`); return false; }
  hashes.push(h);
  seenTitles.add(titleKey(c));
  return true;
});
const seen = new Set([...cards.map(c => c.id), ...rejected]);

async function accept(c: Candidate, category: string, kind: 'card' | 'avatar'): Promise<Card | null> {
  if (seen.has(c.id) || seenTitles.has(titleKey(c)) || BAD_TITLE.test(c.title)) return null;
  seen.add(c.id);
  if (Math.min(c.ow, c.oh) < MIN_EDGE) return null;
  const ratio = c.ow / c.oh;
  if (kind === 'card' ? ratio < 0.6 || ratio > 1.55 : ratio < 0.6 || ratio > 1) return null;
  let buf: Buffer;
  try { buf = await download(c); } catch (e) { console.warn(`  skip ${c.id}: ${(e as Error).message}`); return null; }
  const meta = await sharp(buf).metadata().catch(() => null);
  if (!meta?.width || !meta.height || meta.width < 600) return null;
  // Near-blank scans (empty mounts, faded sheets) carry no story.
  const { channels } = await sharp(buf).stats();
  if (channels.reduce((s, ch) => s + ch.stdev, 0) / channels.length < 22) return null;
  if (kind === 'card' && await colourfulness(buf) < MIN_COLOUR) return null;
  const h = await dhash(buf);
  if (hashes.some(x => bits(x, h) <= NEAR)) { console.warn(`  near-duplicate ${c.id}`); return null; }
  hashes.push(h);
  seenTitles.add(titleKey(c));
  const file = `${c.id}.webp`;
  let path: string, thumb: string, w: number, ht: number;
  if (kind === 'avatar') {
    path = thumb = `avatars/${file}`;
    await sharp(buf).resize(320, 320, { fit: 'cover', position: sharp.strategy.attention }).webp({ quality: 78 }).toFile(join(ART, path));
    w = ht = 320;
  } else {
    path = `cards/${file}`; thumb = `thumbs/${file}`;
    const out = await sharp(buf).resize(800, 800, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toFile(join(ART, path));
    await sharp(buf).resize(360, 360, { fit: 'inside' }).webp({ quality: 68 }).toFile(join(ART, thumb));
    w = out.width; ht = out.height;
  }
  const tags = [...new Set([category, ...c.tags.map(t => t.toLowerCase())])].slice(0, 8);
  return {
    id: c.id, title: c.title, artist: c.artist, date: c.date, source: c.source, sourceUrl: c.sourceUrl, imageUrl: c.imageUrl,
    path, thumb, license: c.license ?? 'CC0 1.0 (public domain)', licenseUrl: c.licenseUrl ?? CC0,
    attribution: `${c.title}${c.date ? ` (${c.date})` : ''} by ${c.artist}. ${c.source}, ${c.license ?? 'CC0'}.`,
    category, tags, width: w, height: ht, aspect: Math.round((w / ht) * 1000) / 1000, hash: h.toString(16).padStart(16, '0'),
  };
}

// Storybook-style cards come first, the way Dixit cards are painted: museum cards only fill what is left,
// most colourful first, so engravings and sketches drop out once the illustrated sources cover a deck.
const colour = new Map<string, number>();
for (const c of cards) colour.set(c.id, await colourfulness(readFileSync(join(ART, c.path))));
const deckCards: Card[] = [];
for (const deck of DECKS.filter(d => QUERIES[d.id])) {
  const mine = cards.filter(c => c.category === deck.id);
  const commonsCards = mine.filter(c => c.id.startsWith('wmc-'));
  const lists: Candidate[][] = [];
  if (commonsCards.length < PER) for (const cat of COMMONS[deck.id] ?? []) lists.push(await commons(cat));
  for (let i = 0; commonsCards.length < PER && lists.some(l => i < l.length); i++) {
    for (const l of lists) {
      if (commonsCards.length >= PER || !l[i]) continue;
      const card = await accept(l[i], deck.id, 'card');
      if (card) commonsCards.push(card);
    }
  }
  const museum = mine.filter(c => !c.id.startsWith('wmc-') && (colour.get(c.id) ?? 0) >= MIN_COLOUR).sort((a, b) => colour.get(b.id)! - colour.get(a.id)!);
  const out = [...commonsCards, ...museum].slice(0, PER);
  if (out.length < PER) {
    const more: Candidate[][] = [];
    for (const term of QUERIES[deck.id]) more.push(await aic(term).catch(() => []), await cma(term).catch(() => []));
    // round-robin across queries so one search term does not fill the deck
    for (let i = 0; out.length < PER && more.some(l => i < l.length); i++) {
      for (const l of more) {
        if (out.length >= PER || !l[i]) continue;
        const card = await accept(l[i], deck.id, 'card');
        if (card) out.push(card);
      }
    }
  }
  deckCards.push(...out);
  console.log(`${deck.name}: ${out.length} (${out.filter(c => c.id.startsWith('wmc-')).length} illustrated)`);
}
cards.length = 0;
cards.push(...deckCards);

const avatars = old.avatars.filter(a => !rejected.has(a.id) && existsSync(join(ART, a.path)));
for (const term of ['portrait of a woman', 'portrait of a man', 'self-portrait', 'portrait of a girl', 'portrait of a boy', 'head of a woman', 'head of a man']) {
  if (avatars.length >= AVATARS) break;
  for (const c of [...await aic(term, ['Painting']), ...await cma(term, ['Painting'])]) {
    if (avatars.length >= AVATARS) break;
    const a = await accept(c, 'avatar', 'avatar');
    if (a) avatars.push(a);
  }
}

// Every file must exist and decode, or the card is dropped: the game never deals a broken image.
const ok: Card[] = [];
for (const c of cards) {
  try { await sharp(join(ART, c.path)).metadata(); await sharp(join(ART, c.thumb)).metadata(); ok.push(c); }
  catch { console.warn(`dropping ${c.id}: unreadable file`); }
}
writeFileSync(join(ART, 'catalog.json'), JSON.stringify({ generatedAt: new Date().toISOString(), cards: ok, avatars }, null, 1) + '\n');
// Files of rejected or dropped cards are removed so the bundle only ships what the catalogue lists.
const keep = new Set([...ok, ...avatars].flatMap(c => [c.path, c.thumb]));
for (const d of ['cards', 'thumbs', 'avatars']) for (const f of readdirSync(join(ART, d))) if (!keep.has(`${d}/${f}`)) rmSync(join(ART, d, f));
console.log(`total ${ok.length} cards, ${avatars.length} avatars`);
