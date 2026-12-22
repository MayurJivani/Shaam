# Reverie

A comic-book storytelling party game for 3 to 70 players, inspired by Dixit. One screen (TV, projector or laptop) hosts; everyone plays on their phone. No accounts.

Reverie is an independent fan project. It is not affiliated with Libellud and ships none of Dixit's art, logo or branding.

## Run it

```sh
cp .env.example .env      # set POSTGRES_PASSWORD and, behind a domain, PUBLIC_URL
docker compose up -d
```

Open `http://<server>:4461`, press **Create game**, put the host screen on the projector. Players scan the QR code or open `/join` and type the four-letter code.

- `GET /health` returns `{ ok, rooms, cards }` and backs the container health check.
- Rooms, custom decks and uploads persist in Postgres (`db` volume). Uploaded images live in `./data/uploads`.
- Behind a reverse proxy, forward WebSockets for `/socket.io/` and set `PUBLIC_URL` so the QR code points at the public address.

### Private deck

Put your own card images (jpg, png or webp) in `./data/private-cards/` and restart the app. They show up as the **Private Deck** and become the default deck on the Create page. These files never enter git or the Docker image (`data/` is ignored by both), so only use images you are allowed to use for your own games.

## Develop

```sh
npm i --include=dev
npm run dev        # Vite on :5173, API on :4461, in-memory store when DATABASE_URL is unset
npm test           # engine, Postgres store (PGlite) and Socket.IO integration tests
npm run typecheck
```

`scripts/playthrough.mjs` plays a full turn with one host and three phones in headless Chromium and saves screenshots to `shots/`.

## Modes

| Mode | Players | Rules |
|---|---|---|
| Classic | 3–8 | Official Dixit rules: 6 cards (7 and two decoys each with 3 players), 3/3 or 0/2 scoring, +1 per decoy vote, first to 30 |
| Quick Play | 3–8 | Classic scoring, 5 rounds, short timers, results advance by themselves |
| Team | 6–16 | Pairs share one hand, clue and vote |
| Reverse | 3–12 | Everyone writes a clue for one picture, votes for a favourite |
| Gallery | 3–12 | Pick one of eight pictures for a prompt and explain why |
| Large Group | 3–70 | Simultaneous balanced groups of up to 8 (never under 3), global leaderboard, optional reshuffle |
| Championship | 4–70 | Large Group heats, then the top 6 play a final |

Everything except Classic is a Reverie adaptation; each mode's rules are shown when the host picks it.

## Artwork

The bundled 420 cards and 16 portraits are public-domain or CC0 works from Wikimedia Commons, the Art Institute of Chicago and the Cleveland Museum of Art. `art/catalog.json` stores title, artist, source, licence, attribution, category, tags and dimensions for every image; the in-app `/credits` page lists them. See [CREDITS.md](CREDITS.md).

`npm run ingest` rebuilds the catalogue: it queries the APIs, keeps only CC0 or public-domain records, filters by title, size, aspect, contrast and colour, removes exact and near duplicates (dHash), and writes WebP cards and thumbnails. Card ids listed in `art/rejected.json` are skipped.
