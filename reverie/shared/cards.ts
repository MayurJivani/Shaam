// Artwork card metadata (art/catalog.json) and the built-in decks.
export interface Card {
  id: string;
  title: string;
  artist: string;
  date?: string;
  source: string;       // institution
  sourceUrl: string;    // public object page
  imageUrl: string;     // original remote image
  path: string;         // bundled card image, relative to art/ (or uploads/ for custom cards)
  thumb: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  category: string;
  tags: string[];
  width: number;
  height: number;
  aspect: number;
  hash: string;
  custom?: boolean;
}

export interface Deck { id: string; name: string; blurb: string; color: string; issue: number }

export const DECKS: Deck[] = [
  { id: 'dreamscape', name: 'Dreamscape', blurb: 'Half-asleep places and moonlit roads.', color: '#A45CFF', issue: 1 },
  { id: 'surreal', name: 'Surreal Worlds', blurb: 'Visions that refuse to explain themselves.', color: '#FF80B5', issue: 2 },
  { id: 'fantasy', name: 'Fantasy', blurb: 'Knights, dragons, enchanted castles.', color: '#3685FF', issue: 3 },
  { id: 'cosmic', name: 'Cosmic', blurb: 'Moons, comets and stubborn stars.', color: '#171717', issue: 4 },
  { id: 'nature', name: 'Nature', blurb: 'Storms, forests, waterfalls, weather.', color: '#64D8A0', issue: 5 },
  { id: 'animals', name: 'Animals', blurb: 'Creatures with something to say.', color: '#FFD43B', issue: 6 },
  { id: 'mythology', name: 'Mythology', blurb: 'Gods, monsters and bad decisions.', color: '#F04444', issue: 7 },
  { id: 'emotions', name: 'Human Emotions', blurb: 'Longing, joy, waiting, regret.', color: '#FF80B5', issue: 8 },
  { id: 'abstract', name: 'Abstract', blurb: 'Shapes that feel like something.', color: '#3685FF', issue: 9 },
  { id: 'darkfairy', name: 'Dark Fairytale', blurb: 'Witches, ghosts and midnight bargains.', color: '#A45CFF', issue: 10 },
  { id: 'vintage', name: 'Vintage Illustration', blurb: 'Woodblocks, engravings and fables.', color: '#F04444', issue: 11 },
  { id: 'whimsical', name: 'Whimsical', blurb: 'Clowns, carnivals and silly dances.', color: '#FFD43B', issue: 12 },
  { id: 'objects', name: 'Strange Objects', blurb: 'Clocks, masks, mirrors and keys.', color: '#64D8A0', issue: 13 },
  { id: 'architecture', name: 'Architecture', blurb: 'Towers, ruins and endless stairs.', color: '#171717', issue: 14 },
  { id: 'mixed', name: 'Mixed Deck', blurb: 'Everything in the library, shuffled.', color: '#F04444', issue: 15 },
];
