// Campaign state — what persists between operations (design §3.4, §9, §13, §15).
// Operations leave behind Cracks in Nico's network, Scars on the crew,
// changed contacts, and Case File evidence. No generic meters.

import type { ActiveCrack } from './cracks';
import { createCaseFile, type CaseFileSlot } from './caseFile';
import { MAX_SCARS_PER_CREWMAN, type ScarId } from './scars';
import type { Crewman } from './operation';
import type { TacticCard } from './tactics';

export interface Resources {
  cash: number;
  weapons: number;
}

export type OperationId =
  | 'docks_shipment'
  | 'union_payroll'
  | 'precinct_bluebook'
  | 'funeral_cover_up'
  | 'friendly_raid'
  | 'charity_gala';

export interface Contact {
  id: string;
  name: string;
  title: string;
  favor: string;
  burnCondition: string;
  strain: number;
  strainLimit: number;
  burned: boolean;
}

export interface CampaignState {
  crew: Crewman[];
  cracks: ActiveCrack[];
  caseFile: CaseFileSlot[];
  /** Current tactic hand, drawn fresh before each operation. */
  tactics: TacticCard[];
  resources: Resources;
  availableOperations: OperationId[];
  completedOperations: OperationId[];
  /** Full Case File makes Friendly Raid the next mandatory operation (design §12). */
  friendlyRaidForced: boolean;
  /** Concrete advantages Nico gained from blown jobs and ignored fronts. */
  nicoAdvantages: string[];
  contacts: Contact[];
}

/** The starting crew: Tony, Sal, and Vin (design §9.1). */
export function createStartingCrew(): Crewman[] {
  return [
    {
      id: 'tony',
      name: 'Tony',
      nickname: 'Tony "The Wiseguy"',
      archetype: 'Smuggler',
      specialty: 'smuggling',
      specialtyLabel: 'Smuggling: +1 Bootleg on Score or Door',
      die: { face: 'bootleg', value: 1 },
      scars: [],
      available: true,
    },
    {
      id: 'sal',
      name: 'Sal',
      nickname: 'Sal "The Fixer"',
      archetype: 'Operator',
      specialty: 'payoffs',
      specialtyLabel: 'Payoffs: +1 Bribe on Dirt or Cover',
      die: { face: 'bribe', value: 1 },
      scars: [],
      available: true,
    },
    {
      id: 'vin',
      name: 'Vin',
      nickname: 'Vin "The Scrapper"',
      archetype: 'Enforcer',
      specialty: 'intimidation',
      specialtyLabel: 'Intimidation: +1 Muscle as Face or against Guarded fronts',
      die: { face: 'muscle', value: 1 },
      scars: [],
      available: true,
    },
  ];
}

/** Brooklyn contacts (design §13): one favor, one strain limit, one burn condition. */
export function createBrooklynContacts(): Contact[] {
  return [
    {
      id: 'tommy_vescari',
      name: 'Tommy Vescari',
      title: 'Dock Foreman',
      favor: 'Open a cargo gate or lower Score Defense.',
      burnCondition: 'Used twice while public.',
      strain: 0,
      strainLimit: 2,
      burned: false,
    },
    {
      id: 'ada_coyle',
      name: 'Ada Coyle',
      title: 'Precinct Clerk',
      favor: 'Preserve or duplicate Dirt.',
      burnCondition: 'Exposed by Harlow.',
      strain: 0,
      strainLimit: 2,
      burned: false,
    },
    {
      id: 'alma_russo',
      name: 'Alma Russo',
      title: 'Union Organizer',
      favor: 'Crowd Cover or worker delay.',
      burnCondition: 'Player harms workers.',
      strain: 0,
      strainLimit: 2,
      burned: false,
    },
    {
      id: 'frank_lasky',
      name: 'Frank Lasky',
      title: 'Gazette Editor',
      favor: 'Publicize Dirt.',
      burnCondition: 'Publishes two false stories.',
      strain: 0,
      strainLimit: 2,
      burned: false,
    },
    {
      id: 'ruth_beck',
      name: 'Dr. Ruth Beck',
      title: 'Coroner',
      favor: 'Reframe violent evidence.',
      burnCondition: 'Player publicly silences a witness.',
      strain: 0,
      strainLimit: 2,
      burned: false,
    },
    {
      id: 'bookmaker',
      name: 'The Bookmaker',
      title: 'Money on the street',
      favor: 'Emergency Cash or delayed Debt.',
      burnCondition: 'Fails to collect twice.',
      strain: 0,
      strainLimit: 2,
      burned: false,
    },
  ];
}

export function createInitialCampaign(): CampaignState {
  return {
    crew: createStartingCrew(),
    cracks: [],
    caseFile: createCaseFile(),
    tactics: [],
    resources: { cash: 4, weapons: 0 },
    availableOperations: ['docks_shipment', 'union_payroll'],
    completedOperations: [],
    friendlyRaidForced: false,
    nicoAdvantages: [],
    contacts: createBrooklynContacts(),
  };
}

export function getCrewman(campaign: CampaignState, id: string): Crewman {
  const crewman = campaign.crew.find((c) => c.id === id);
  if (!crewman) throw new Error(`Unknown crewman: ${id}`);
  return crewman;
}

/**
 * Attach a Scar, respecting the two-Scar cap (design §9.4). A crewman at
 * the cap who takes a Wounded scar becomes unavailable instead — the
 * consequence escalates rather than vanishing.
 */
export function addScar(campaign: CampaignState, crewmanId: string, scar: ScarId): void {
  const crewman = getCrewman(campaign, crewmanId);
  if (crewman.scars.includes(scar)) return;
  if (crewman.scars.length >= MAX_SCARS_PER_CREWMAN) {
    if (scar === 'wounded') crewman.available = false;
    return;
  }
  crewman.scars.push(scar);
}

export function strainContact(campaign: CampaignState, contactId: string): void {
  const contact = campaign.contacts.find((c) => c.id === contactId);
  if (!contact || contact.burned) return;
  contact.strain += 1;
  if (contact.strain >= contact.strainLimit) contact.burned = true;
}

/** Campaign is lost when every made man is out (design §16). */
export function crewCollapsed(campaign: CampaignState): boolean {
  return campaign.crew.every((c) => !c.available);
}
