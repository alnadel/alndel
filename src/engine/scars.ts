// Scars — persistent consequences carried by the player crew (design §9.4).
// A crewman may carry at most two active Scars.

export type ScarId =
  | 'wounded'
  | 'bruised'
  | 'watched'
  | 'known_driver'
  | 'dirty_fixer'
  | 'public_enforcer'
  | 'indebted'
  | 'burned_contact';

export interface Scar {
  id: ScarId;
  name: string;
  description: string;
  effect: string;
}

export const SCARS: Record<ScarId, Scar> = {
  wounded: {
    id: 'wounded',
    name: 'Wounded',
    description: 'Took a real hit on the job.',
    effect: '-1 action strength on Muscle or Face until treated.',
  },
  bruised: {
    id: 'bruised',
    name: 'Bruised',
    description: 'Roughed up, but walking. Heals after the next operation.',
    effect: 'No mechanical penalty; a warning shot.',
  },
  watched: {
    id: 'watched',
    name: 'Watched',
    description: 'The police know the face, not yet the name.',
    effect: 'Nico may move Harlow toward this crewman once per operation.',
  },
  known_driver: {
    id: 'known_driver',
    name: 'Known Driver',
    description: 'Every checkpoint has his plates.',
    effect: 'Door fronts involving vehicles gain +1 Defense.',
  },
  dirty_fixer: {
    id: 'dirty_fixer',
    name: 'Dirty Fixer',
    description: 'Word is out that he buys people.',
    effect: 'First contact-based Cover each operation adds strain.',
  },
  public_enforcer: {
    id: 'public_enforcer',
    name: 'Public Enforcer',
    description: 'They see him coming.',
    effect: 'First guard response against this crewman gains +1 Defense.',
  },
  indebted: {
    id: 'indebted',
    name: 'Indebted',
    description: 'The bookmaker wants his cut.',
    effect: 'Must spend Money or accept a weak Prep.',
  },
  burned_contact: {
    id: 'burned_contact',
    name: 'Burned Contact',
    description: 'Somebody paid for the last job.',
    effect: 'One named contact unavailable until a recovery job.',
  },
};

export const MAX_SCARS_PER_CREWMAN = 2;

/** Numeric penalty a scar applies to an action (design §9.4). */
export function scarStrengthPenalty(
  scarId: ScarId,
  dieFace: string,
  role: 'face' | 'hand' | 'cover',
): number {
  if (scarId === 'wounded' && (dieFace === 'muscle' || role === 'face')) {
    return 1;
  }
  return 0;
}

/** Extra Defense a scar adds to a front the scarred crewman is working (design §9.4). */
export function scarDefenseBonus(
  scarId: ScarId,
  frontKind: string,
  frontTags: string[],
): number {
  if (scarId === 'known_driver' && frontKind === 'door' && frontTags.includes('vehicle')) {
    return 1;
  }
  return 0;
}
