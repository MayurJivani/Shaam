// QA: one host screen and three phones play a full Classic turn, screenshotting each phase.
// Usage: BASE=http://localhost:4461 node scripts/playthrough.mjs   (needs playwright-core and a Chromium)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:4461';
const OUT = process.env.OUT ?? 'shots';
const [TW, TH] = (process.env.TV ?? '1280x800').split('x').map(Number);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--disable-gpu', '--js-flags=--max-old-space-size=96'] });
const errors = [];
const watch = (p, who) => { p.on('pageerror', e => errors.push(`${who}: ${e.message}`)); p.on('console', m => m.type() === 'error' && errors.push(`${who}: ${m.text()}`)); };
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });
const state = p => p.evaluate(() => window.__reverie);
const until = async (p, fn, ms = 15000) => { const t = Date.now(); for (;;) { const s = await state(p); if (s && fn(s)) return s; if (Date.now() - t > ms) throw new Error('timeout'); await p.waitForTimeout(250); } };

const tv = await (await browser.newContext({ viewport: { width: TW, height: TH }, reducedMotion: 'reduce' })).newPage();
watch(tv, 'tv');
await tv.goto(BASE + '/');
await tv.waitForTimeout(1500);
await shot(tv, '01-landing');
await tv.goto(BASE + '/create');
await tv.getByRole('button', { name: /^Create .* room$/ }).click();
await tv.waitForURL(/\/host\//);
const code = tv.url().split('/').pop();
await tv.waitForTimeout(800);

const phones = [];
for (const name of ['Ada', 'Bruno', 'Cleo']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  watch(p, name);
  await p.goto(`${BASE}/join/${code}`);
  await p.getByLabel('Nickname').fill(name);
  await p.getByRole('button', { name: 'Join the game' }).click();
  await p.waitForURL(/\/play\//);
  phones.push({ name, p });
}
await phones[0].p.waitForTimeout(800);
await shot(phones[0].p, '02-phone-lobby');
await shot(tv, '03-host-lobby');
await tv.getByRole('button', { name: 'Start game' }).click();
await tv.waitForTimeout(1200);
await shot(tv, '04-host-teller');

const s0 = await until(phones[0].p, s => s.table?.phase === 'story');
const teller = phones.find(x => x.name === s0.seats[s0.table.teller].name);
const others = phones.filter(x => x !== teller);
await teller.p.waitForTimeout(500);
await teller.p.locator('[aria-label^="Card 1"]').click();
await teller.p.getByRole('button', { name: 'Choose this card' }).click();
await teller.p.getByLabel('Your clue').fill('Homesick');
await shot(teller.p, '05-phone-teller');
await teller.p.getByRole('button', { name: 'Tell the story!' }).click();

for (const o of others) {
  await until(o.p, s => s.table?.phase === 'submit');
  for (let i = 1; i <= 2; i++) { // 3 players: two decoys each
    await o.p.locator(`[aria-label^="Card ${i},"]`).click();
    await o.p.getByRole('button', { name: 'Choose this card' }).click();
  }
  if (o === others[0]) { await shot(o.p, '06-phone-submit'); await shot(tv, '07-host-submit'); }
  await o.p.getByRole('button', { name: 'Submit' }).click();
}
await until(tv, s => s.tables[0]?.phase === 'vote');
await tv.waitForTimeout(1500);
await shot(tv, '08-host-vote');
for (const o of others) {
  const s = await until(o.p, x => x.table?.phase === 'vote');
  const pick = s.table.order.findIndex(c => !s.table.mine.includes(c));
  await o.p.locator(`[aria-label^="Card ${pick + 1}:"]`).click();
  if (o === others[0]) await shot(o.p, '09-phone-vote');
  await o.p.getByRole('button', { name: /^Vote for/ }).click();
}
await until(tv, s => s.tables[0]?.phase === 'results');
await tv.waitForTimeout(2500);
await shot(tv, '10-host-results');
await others[0].p.waitForTimeout(800);
await shot(others[0].p, '11-phone-results');
await shot(teller.p, '12-phone-teller-results');
await tv.getByRole('button', { name: 'Host' }).click();
await tv.getByRole('button', { name: 'End game' }).click();
await tv.getByRole('alertdialog').getByRole('button', { name: 'End game' }).click();
await tv.waitForTimeout(1500);
await shot(tv, '13-host-over');
for (const path of ['/how-to-play', '/gallery', '/decks', '/credits']) { await tv.goto(BASE + path); await tv.waitForTimeout(1200); await shot(tv, `14${path.replace('/', '-')}`); }
console.log(JSON.stringify({ code, errors }, null, 1));
await browser.close();
