// Operation content — Brooklyn campaign data (design §15, §20).
// The Docks Shipment greybox is fully playable; the other Brooklyn slots
// are defined as campaign metadata only, per the MVP scope rules (§23).

import type { Operation } from './operation';
import type { OperationId } from './campaignState';
import type { CrackId } from './cracks';

// ---------------------------------------------------------------------------
// Docks Shipment — the MVP greybox (design §20)
// ---------------------------------------------------------------------------

export function createDocksShipment(): Operation {
  return {
    id: 'docks_shipment',
    title: 'Docks Shipment',
    borough: 'Brooklyn',
    briefing:
      'A marked weapons crate sits in the Cargo Bay, and the manifest that ' +
      "signs it over to Nico sits in the Records Office. Harlow's people are " +
      'a phone call from closing Truck Lane. Secure the Score, the Dirt, and the Door.',
    twist: 'Cargo may move between rounds.',
    round: 1,
    maxRounds: 2,
    fronts: [
      {
        id: 'cargo_bay',
        kind: 'score',
        name: 'Cargo Bay',
        location: 'Pier 9, Brooklyn docks',
        objective: 'Secure the marked weapons crate.',
        defense: 3,
        state: 'guarded',
        faceEffect: 'Cargo Bay becomes Open; the Guard must respond or the cargo route breaks.',
        risk: {
          id: 'cargo_injury',
          description: 'The crewman working Cargo Bay may be injured if the front is contested.',
          type: 'injury',
          severity: 2,
          trigger: 'contested',
        },
        reward: { description: '+2 Weapons', weapons: 2 },
        assetIds: ['warehouse_guard'],
        tags: ['warehouse'],
      },
      {
        id: 'records_office',
        kind: 'dirt',
        name: 'Records Office',
        location: 'Dock company office',
        objective: "Secure Nico's signed manifest.",
        defense: 2,
        state: 'guarded',
        faceEffect: 'The Clerk must secure documents or the records become exposed.',
        risk: {
          id: 'manifest_destroyed',
          description: 'The manifest is destroyed if the Clerk moves on it and nobody covers the copy.',
          type: 'lost_dirt',
          severity: 2,
          trigger: 'asset_response',
        },
        crack: 'open_warehouse',
        assetIds: ['records_clerk'],
        tags: ['paperwork'],
      },
      {
        id: 'truck_lane',
        kind: 'door',
        name: 'Truck Lane',
        location: 'Lane behind the pier',
        objective: 'Escape before Harlow closes it.',
        defense: 2,
        state: 'guarded',
        faceEffect: 'Police attention shifts; the truck lane becomes temporarily open.',
        risk: {
          id: 'seen_at_truck_lane',
          description: 'A crewman is identified at Truck Lane if the Door is missed.',
          type: 'case',
          severity: 2,
          trigger: 'door_missed',
          caseSlot: 'name',
        },
        reward: { description: 'No escape Scar' },
        assetIds: ['sgt_harlow'],
        tags: ['vehicle'],
      },
    ],
    nicoPriority: {
      id: 'keep_warehouse_clean',
      label: 'Keep the Warehouse Clean',
      protects: ['dirt', 'score'],
    },
    nicoAssets: [
      {
        id: 'warehouse_guard',
        name: 'Warehouse Guard',
        type: 'guard',
        location: 'Cargo Bay',
        reachableFrontIds: ['cargo_bay', 'records_office'],
        responseEffect: 'Reinforce a front (+1 Defense) or trigger a collision.',
        committed: false,
      },
      {
        id: 'records_clerk',
        name: 'Records Clerk',
        type: 'clerk',
        location: 'Records Office',
        reachableFrontIds: ['records_office'],
        responseEffect: 'Lock the Dirt and start destroying paperwork.',
        committed: false,
      },
      {
        id: 'sgt_harlow',
        name: 'Sgt. Harlow',
        type: 'police',
        location: 'Precinct car, two blocks out',
        reachableFrontIds: ['truck_lane', 'cargo_bay'],
        responseEffect: 'Close the Door, inspect a crewman, or secure official evidence.',
        committed: false,
      },
    ],
    nicoReads: [
      {
        crewmanId: 'tony',
        label: 'Known smuggler — Nico overprotects exits and cargo when Tony is the Face.',
        protects: ['door', 'score'],
      },
      {
        crewmanId: 'sal',
        label: 'Tied to police — Nico protects clerks and documents when Sal is the Face.',
        protects: ['dirt'],
      },
      {
        crewmanId: 'vin',
        label: 'Feared — Nico sends guards straight at Vin when he is the Face.',
        protects: [],
        answersDirectly: true,
      },
    ],
    escalation: [
      {
        round: 1,
        description: 'Eddie the Courier moves the cargo closer to the warehouse.',
        effect: { kind: 'front_defense', frontId: 'cargo_bay', delta: 1 },
      },
      {
        round: 2,
        description: 'The warehouse seals.',
        effect: { kind: 'lock_front', frontId: 'cargo_bay' },
      },
    ],
    prepOptions: [
      { id: 'inside_tip', name: 'Inside Tip', effect: "Reveal Nico's likely response before Round 1." },
      { id: 'clean_papers', name: 'Clean Papers', effect: 'Protect the Door from one police-related consequence.' },
      { id: 'false_lead', name: 'False Lead', effect: 'Face action begins with +1 pressure.' },
      { id: 'extra_muscle', name: 'Extra Muscle', effect: 'One guarded front loses 1 Defense, once.' },
      { id: 'emergency_cash', name: 'Emergency Cash', effect: 'A Bribe action can ignore one resource cost.' },
      { id: 'borrowed_truck', name: 'Borrowed Truck', effect: 'The Door starts partially open in vehicle operations.' },
    ],
  };
}

// ---------------------------------------------------------------------------
// Brooklyn campaign slots (design §15.1–15.2) — metadata for the run sheet.
// Only Docks Shipment is playable in the greybox.
// ---------------------------------------------------------------------------

export interface OperationSummary {
  id: OperationId;
  title: string;
  act: 'Opening' | 'Middle I' | 'Middle II' | 'Finale';
  score: string;
  dirt: string;
  door: string;
  twist: string;
  keyCracks: CrackId[];
  playable: boolean;
}

export const BROOKLYN_OPERATIONS: OperationSummary[] = [
  {
    id: 'docks_shipment',
    title: 'Docks Shipment',
    act: 'Opening',
    score: 'Marked weapons crate',
    dirt: "Nico's signed shipping manifest",
    door: 'Truck Lane before Harlow closes it',
    twist: 'Cargo may move between rounds.',
    keyCracks: ['open_warehouse', 'disloyal_courier'],
    playable: true,
  },
  {
    id: 'union_payroll',
    title: 'Union Payroll',
    act: 'Opening',
    score: 'Missing payroll cash',
    dirt: 'Proof Nico stole worker wages',
    door: 'Union crowd cover',
    twist: 'Muscle against workers locks the strongest Dirt result.',
    keyCracks: ['angry_union'],
    playable: false,
  },
  {
    id: 'precinct_bluebook',
    title: 'Bluebook Precinct File',
    act: 'Middle I',
    score: 'Player case file or police warrant',
    dirt: 'Evidence Nico controls Harlow',
    door: 'Fire escape and erased entry log',
    twist: 'Door failure adds a specific Case File card.',
    keyCracks: ['dirty_badge', 'lost_books'],
    playable: false,
  },
  {
    id: 'funeral_cover_up',
    title: 'Funeral Cover-Up',
    act: 'Middle I',
    score: 'Blackmail letter or coroner report',
    dirt: 'Actual cause-of-death record',
    door: 'Hearse route / family silence',
    twist: 'Public violence makes Dirt stronger but Door harder.',
    keyCracks: ['hungry_press'],
    playable: false,
  },
  {
    id: 'friendly_raid',
    title: 'Friendly Raid',
    act: 'Middle II',
    score: 'Seized weapons, cash, or a detained crewman',
    dirt: "Warrant signed through Nico's police network",
    door: 'Safehouse tunnel or false address',
    twist: 'Defensive operation; the player begins under pressure. Mandatory if the Case File fills.',
    keyCracks: ['broken_route', 'fractured_crew'],
    playable: false,
  },
  {
    id: 'charity_gala',
    title: 'Charity Gala',
    act: 'Finale',
    score: "Nico's donor money and private ledger",
    dirt: "Proof that Nico's legitimacy is fabricated",
    door: 'Press exit, crowd cover, or political extraction',
    twist: 'Final operation; public consequences amplified.',
    keyCracks: ['false_legitimacy'],
    playable: false,
  },
];

export function createOperation(id: OperationId): Operation {
  if (id === 'docks_shipment') return createDocksShipment();
  throw new Error(`Operation ${id} is outside the MVP greybox (design §23).`);
}
