// Cracks — persistent, named weaknesses in Nico's organization (design §11).
// Maximum three active. Gaining a fourth means letting Nico repair one.

export type CrackId =
  | 'open_warehouse'
  | 'dirty_badge'
  | 'disloyal_courier'
  | 'angry_union'
  | 'hungry_press'
  | 'false_legitimacy'
  | 'lost_books'
  | 'broken_route'
  | 'fractured_crew'
  | 'owed_favor';

export type CrackType = 'access' | 'weakness' | 'public';

export interface Crack {
  id: CrackId;
  name: string;
  type: CrackType;
  description: string;
  operationEffect: string;
}

/** A Crack held in campaign state; `spent` marks one-shot effects already used. */
export interface ActiveCrack extends Crack {
  spent: boolean;
}

export const CRACKS: Record<CrackId, Crack> = {
  open_warehouse: {
    id: 'open_warehouse',
    name: 'Open Warehouse',
    type: 'access',
    description: "Nico's signed manifest maps his own storage.",
    operationEffect: 'Once, Hand gets +1 on a warehouse Score front.',
  },
  dirty_badge: {
    id: 'dirty_badge',
    name: 'Dirty Badge',
    type: 'weakness',
    description: 'Harlow has something to hide.',
    operationEffect: 'Harlow cannot respond in the first round of one operation.',
  },
  disloyal_courier: {
    id: 'disloyal_courier',
    name: 'Disloyal Courier',
    type: 'weakness',
    description: 'Eddie skims, and he knows the crew knows.',
    operationEffect: "Reveal Eddie's target or lower his Score Defense by 1.",
  },
  angry_union: {
    id: 'angry_union',
    name: 'Angry Union',
    type: 'public',
    description: 'The workers remember the missing payroll.',
    operationEffect: 'Union crowd may act as a free Cover once.',
  },
  hungry_press: {
    id: 'hungry_press',
    name: 'Hungry Press',
    type: 'public',
    description: 'The Gazette wants the next chapter.',
    operationEffect: 'First public Dirt this operation gains +1 strength.',
  },
  false_legitimacy: {
    id: 'false_legitimacy',
    name: 'False Legitimacy',
    type: 'public',
    description: "Nico's charity is a front, and people whisper it.",
    operationEffect: 'Charity Gala begins with its Dirt front Open.',
  },
  lost_books: {
    id: 'lost_books',
    name: 'Lost Books',
    type: 'weakness',
    description: 'Mara cannot account for what she cannot find.',
    operationEffect: 'Mara cannot lock a Dirt front once.',
  },
  broken_route: {
    id: 'broken_route',
    name: 'Broken Route',
    type: 'access',
    description: 'One of Nico\'s "sealed" routes has a hole in it.',
    operationEffect: 'Bootleg may ignore one locked Door front.',
  },
  fractured_crew: {
    id: 'fractured_crew',
    name: 'Fractured Crew',
    type: 'weakness',
    description: "Nico's soldiers are choosing sides.",
    operationEffect: "Nico's Guard begins one operation absent.",
  },
  owed_favor: {
    id: 'owed_favor',
    name: 'Owed Favor',
    type: 'access',
    description: 'Somebody in the borough owes the crew.',
    operationEffect: 'One Prep may be selected without cost.',
  },
};

export const MAX_ACTIVE_CRACKS = 3;

export function activateCrack(id: CrackId): ActiveCrack {
  return { ...CRACKS[id], spent: false };
}

export interface AddCrackResult {
  cracks: ActiveCrack[];
  added: boolean;
  repaired?: CrackId;
}

/**
 * Add a Crack to the active list, enforcing the maximum of three.
 * When a fourth Crack is gained, one existing Crack must be repaired
 * (design §11). If no repair choice is provided, the oldest Crack goes.
 */
export function addCrack(
  cracks: ActiveCrack[],
  id: CrackId,
  repair?: CrackId,
): AddCrackResult {
  if (cracks.some((c) => c.id === id)) {
    return { cracks, added: false };
  }
  const next = [...cracks];
  let repaired: CrackId | undefined;
  if (next.length >= MAX_ACTIVE_CRACKS) {
    const idx = repair ? next.findIndex((c) => c.id === repair) : 0;
    repaired = next[idx === -1 ? 0 : idx].id;
    next.splice(idx === -1 ? 0 : idx, 1);
  }
  next.push(activateCrack(id));
  return { cracks: next, added: true, repaired };
}

export function hasCrack(cracks: ActiveCrack[], id: CrackId): boolean {
  return cracks.some((c) => c.id === id && !c.spent);
}

/** Consume a one-shot Crack effect. Returns true if it was available. */
export function spendCrack(cracks: ActiveCrack[], id: CrackId): boolean {
  const crack = cracks.find((c) => c.id === id && !c.spent);
  if (!crack) return false;
  crack.spent = true;
  return true;
}
