// Tactics — compact card pool (design §14).
// Draw three before an operation; play up to one per round.

import type { Rng } from './rng';

export type TacticId =
  | 'false_alarm'
  | 'dead_drop'
  | 'clean_collar'
  | 'borrowed_badge'
  | 'extra_pair_of_hands'
  | 'black_book'
  | 'broken_watch'
  | 'stolen_key'
  | 'press_leak'
  | 'no_witnesses'
  | 'double_manifest'
  | 'last_call';

export interface TacticCard {
  id: TacticId;
  name: string;
  effect: string;
}

export const TACTICS: Record<TacticId, TacticCard> = {
  false_alarm: {
    id: 'false_alarm',
    name: 'False Alarm',
    effect: 'Face gains +1 pressure; Nico must reveal response options.',
  },
  dead_drop: {
    id: 'dead_drop',
    name: 'Dead Drop',
    effect: 'Hand Bootleg bypasses one lock.',
  },
  clean_collar: {
    id: 'clean_collar',
    name: 'Clean Collar',
    effect: 'Cover removes one police Case risk.',
  },
  borrowed_badge: {
    id: 'borrowed_badge',
    name: 'Borrowed Badge',
    effect: 'Bribe may treat Harlow as neutral this round.',
  },
  extra_pair_of_hands: {
    id: 'extra_pair_of_hands',
    name: 'Extra Pair of Hands',
    effect: 'Cover may protect a second weak risk at reduced strength.',
  },
  black_book: {
    id: 'black_book',
    name: 'Black Book',
    effect: 'Reveal hidden operation escalation.',
  },
  broken_watch: {
    id: 'broken_watch',
    name: 'Broken Watch',
    effect: 'Delay Nico escalation one round.',
  },
  stolen_key: {
    id: 'stolen_key',
    name: 'Stolen Key',
    effect: 'Door begins Open.',
  },
  press_leak: {
    id: 'press_leak',
    name: 'Press Leak',
    effect: 'Public Crack gains +1 at end of operation.',
  },
  no_witnesses: {
    id: 'no_witnesses',
    name: 'No Witnesses',
    effect: 'Muscle Cover prevents one public exposure but adds Scar.',
  },
  double_manifest: {
    id: 'double_manifest',
    name: 'Double Manifest',
    effect: 'Dirt may be copied into future operation.',
  },
  last_call: {
    id: 'last_call',
    name: 'Last Call',
    effect: 'Reassign one crewman after Nico responds; adds Case risk.',
  },
};

export const TACTIC_HAND_SIZE = 3;

/** Draw the pre-operation tactic hand (design §14). */
export function drawTactics(rng: Rng, count = TACTIC_HAND_SIZE): TacticCard[] {
  const deck = Object.values(TACTICS).slice();
  const hand: TacticCard[] = [];
  for (let i = 0; i < count && deck.length > 0; i++) {
    const idx = Math.floor(rng() * deck.length);
    hand.push(deck.splice(idx, 1)[0]);
  }
  return hand;
}
