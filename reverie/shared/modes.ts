import type { Kind } from './engine.ts';

export type Mode = 'classic' | 'quick' | 'team' | 'reverse' | 'gallery' | 'large' | 'championship';
export interface Timers { story: number; submit: number; vote: number; write: number; results: number } // seconds, 0 = no limit
export interface Settings {
  mode: Mode;
  decks: string[];
  exclude: string[];
  winScore: number; // 0 = off
  rounds: number;   // 0 = off; turns per table
  timers: Timers;
  lateJoin: boolean;
  locked: boolean;
}

export interface ModeInfo {
  name: string; kind: Kind; min: number; max: number; custom: boolean; color: string; tagline: string; rules: string[];
  defaults: Pick<Settings, 'winScore' | 'rounds' | 'timers'>;
}

const T = (story: number, submit: number, vote: number, write: number, results: number): Timers => ({ story, submit, vote, write, results });

export const MODES: Record<Mode, ModeInfo> = {
  classic: {
    name: 'Classic', kind: 'dixit', min: 3, max: 8, custom: false, color: '#FFD43B', tagline: 'The original storytelling game. First to 30 wins.',
    rules: [
      'Each player holds 6 pictures (7 with 3 players). The storyteller picks one and gives a clue: a word, a line, a sound.',
      'Everyone else secretly plays the picture from their hand that best fits the clue (2 pictures each with 3 players).',
      'The pictures are shuffled and shown. Everyone except the storyteller votes for the storyteller\'s picture. No voting for your own.',
      'If some but not all find it: storyteller and finders score 3. If all or nobody find it: storyteller 0, everyone else 2.',
      'Each player also scores 1 for every vote their decoy attracts. The storyteller passes left. The game ends when someone reaches 30.',
    ],
    defaults: { winScore: 30, rounds: 0, timers: T(150, 90, 60, 0, 0) },
  },
  quick: {
    name: 'Quick Play', kind: 'dixit', min: 3, max: 8, custom: true, color: '#64D8A0', tagline: 'Five rounds, short timers, no waiting.',
    rules: ['Classic rules and scoring.', 'Exactly 5 turns, shorter timers, and results move on by themselves.', 'Highest score after 5 turns wins.'],
    defaults: { winScore: 0, rounds: 5, timers: T(75, 45, 35, 0, 12) },
  },
  team: {
    name: 'Team Mode', kind: 'dixit', min: 6, max: 16, custom: true, color: '#3685FF', tagline: 'Pairs share a hand, a clue and a vote.',
    rules: [
      'Players are paired into teams of 2 (one team of 3 if the count is odd). Each team plays as one Classic player.',
      'Teammates see the same hand on their phones. Talk it over quietly: whoever presses first locks in the team\'s clue, card or vote.',
      'Classic scoring per team. First team to 30 wins.',
    ],
    defaults: { winScore: 30, rounds: 0, timers: T(180, 120, 90, 0, 0) },
  },
  reverse: {
    name: 'Reverse Mode', kind: 'reverse', min: 3, max: 12, custom: true, color: '#FF80B5', tagline: 'One picture. Everyone writes the clue.',
    rules: [
      'One picture appears on the big screen. Everyone writes the best clue they can for it.',
      'Clues are shown anonymously. Vote for your favourite (not your own).',
      'Score 1 per vote. The most-voted clue (ties included) earns 2 extra. 6 rounds.',
    ],
    defaults: { winScore: 0, rounds: 6, timers: T(0, 0, 45, 90, 12) },
  },
  gallery: {
    name: 'Gallery Mode', kind: 'gallery', min: 3, max: 12, custom: true, color: '#A45CFF', tagline: 'Eight pictures, one prompt, your interpretation.',
    rules: [
      'Eight pictures hang in a shared gallery with a prompt, such as "Your Monday morning".',
      'Everyone picks one picture and writes a line explaining why it fits.',
      'Interpretations are shown anonymously. Vote for your favourite. Score 1 per vote, 2 extra for the most-voted. 6 rounds.',
    ],
    defaults: { winScore: 0, rounds: 6, timers: T(0, 0, 45, 100, 12) },
  },
  large: {
    name: 'Large Group', kind: 'dixit', min: 3, max: 70, custom: true, color: '#F04444', tagline: 'Up to 70 players in simultaneous groups.',
    rules: [
      'A custom adaptation for parties and events. Players are split into balanced groups of up to 8 (never fewer than 3 in a group).',
      'Each group plays its own Classic game at the same time: its own storyteller, clue, submissions, votes and scores.',
      'Every group plays the same number of turns. The big screen shows each group\'s progress and one global leaderboard.',
      'Between turns the host can reshuffle the groups. Scores carry over. Optionally finish with a championship final.',
    ],
    defaults: { winScore: 0, rounds: 4, timers: T(120, 75, 50, 0, 15) },
  },
  championship: {
    name: 'Championship', kind: 'dixit', min: 4, max: 70, custom: true, color: '#171717', tagline: 'Group heats, then the top six play a final.',
    rules: [
      'Starts as Large Group: everyone plays heats in groups at the same time.',
      'When the heats end, the top 6 on the global leaderboard (fewer if the room is small) meet at one final table.',
      'The final starts from 0. Each finalist is storyteller once. The highest final score is the champion.',
    ],
    defaults: { winScore: 0, rounds: 3, timers: T(120, 75, 50, 0, 15) },
  },
};

export const defaultSettings = (mode: Mode = 'classic'): Settings => ({
  mode, decks: ['mixed'], exclude: [], ...structuredClone(MODES[mode].defaults), lateJoin: true, locked: false,
});

export const COLORS = ['#F04444', '#3685FF', '#FFD43B', '#64D8A0', '#A45CFF', '#FF80B5', '#FF8A3D', '#2EC4C4'];
export const MAX_NAME = 16;

// Balanced groups of at most `size`, never below 3: 9 -> 5+4, 70 -> 8x7 + 7x2.
export function groupSizes(n: number, size = 8): number[] {
  const g = Math.max(1, Math.ceil(n / size));
  return Array.from({ length: g }, (_, i) => Math.floor(n / g) + (i < n % g ? 1 : 0));
}
