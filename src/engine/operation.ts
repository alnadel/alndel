// Operation — core model and state machine for the Dirty Three (design §5–§7, §18).
//
// Every operation is a compact two-round job with exactly three fronts:
// the Score, the Dirt, and the Door. Each round the player assigns the
// three crewmen to Face / Hand / Cover, Nico answers with one visible
// asset, and everything resolves deterministically from visible state.

import type { CaseSlot } from './caseFile';
import type { CrackId } from './cracks';
import type { ScarId } from './scars';
import type { TacticId } from './tactics';
import type { Rng } from './rng';

// ---------------------------------------------------------------------------
// Core vocabulary (design §4, §18.3)
// ---------------------------------------------------------------------------

export type FrontKind = 'score' | 'dirt' | 'door';
export type FrontState = 'guarded' | 'open' | 'threatened' | 'secured' | 'locked';
export type Role = 'face' | 'hand' | 'cover';
export type DieFace = 'muscle' | 'bribe' | 'bootleg' | 'wild';
export type DieValue = 1 | 2 | 3;
export type ActionFace = Exclude<DieFace, 'wild'>;

export type RiskType = 'injury' | 'case' | 'contact' | 'pursuit' | 'lost_dirt';

/** When a front risk actually fires (design §8). */
export type RiskTrigger =
  /** The front was worked while a Nico asset held or reinforced it. */
  | 'contested'
  /** Nico's response committed an asset to this front. */
  | 'asset_response'
  /** The operation ended without the Door secured. */
  | 'door_missed';

export interface Risk {
  id: string;
  description: string;
  type: RiskType;
  severity: 1 | 2 | 3;
  trigger: RiskTrigger;
  /** Which Case File slot this evidence would fill, for case-type risks. */
  caseSlot?: CaseSlot;
}

export interface Reward {
  description: string;
  cash?: number;
  weapons?: number;
}

export interface Front {
  id: string;
  kind: FrontKind;
  name: string;
  location: string;
  objective: string;
  defense: number;
  state: FrontState;
  faceEffect: string;
  risk: Risk;
  reward?: Reward;
  crack?: CrackId;
  assetIds: string[];
  /** Concrete descriptors ('warehouse', 'vehicle', 'public'…) that Cracks and Scars key off. */
  tags: string[];
}

export interface Crewman {
  id: string;
  name: string;
  nickname: string;
  archetype: string;
  specialty: SpecialtyId;
  specialtyLabel: string;
  die: {
    face: DieFace;
    value: DieValue;
  };
  scars: ScarId[];
  lastRole?: Role;
  available: boolean;
}

export type SpecialtyId = 'smuggling' | 'payoffs' | 'intimidation';

// Small die modifiers (design §9.3). Each is available once per operation.
export type ModifierId = 'force1' | 'force2' | 'force_x2' | 'lasting' | 'pierce';

export const MODIFIER_LABELS: Record<ModifierId, string> = {
  force1: 'Force +1',
  force2: 'Force +2',
  force_x2: 'Force ×2',
  lasting: 'Lasting',
  pierce: 'Pierce',
};

export interface Assignment {
  role: Role;
  crewmanId: string;
  frontId?: string;
  /** The one declared risk this Cover protects (design §6.3). */
  coveredRiskId?: string;
  /** Second risk covered at reduced strength via Extra Pair of Hands. */
  secondCoveredRiskId?: string;
  modifiers: ModifierId[];
  /** When the die shows Wild, which action type it improvises as (value 1). */
  wildAs?: ActionFace;
}

export type NicoAssetType = 'guard' | 'police' | 'clerk' | 'courier' | 'lieutenant' | 'lock';

export interface NicoAsset {
  id: string;
  name: string;
  type: NicoAssetType;
  location?: string;
  reachableFrontIds: string[];
  responseEffect: string;
  committed: boolean;
}

export interface EscalationStep {
  round: number;
  description: string;
  effect:
    | { kind: 'front_defense'; frontId: string; delta: number }
    | { kind: 'lock_front'; frontId: string }
    | { kind: 'none' };
}

/** Nico's visible operation priority (design §10.3). */
export interface NicoPriority {
  id: string;
  label: string;
  /** Front kinds Nico protects first, in order. */
  protects: FrontKind[];
  /** 'Make an Example' style priorities target the Face crewman instead. */
  targetsFaceCrewman?: boolean;
}

/** What Nico believes about a crewman (design §10.4). */
export interface NicoRead {
  crewmanId: string;
  label: string;
  /** Front kinds Nico overprotects when this crewman is the Face. */
  protects: FrontKind[];
  /** Nico prefers answering this crewman's threat directly (feared enforcers). */
  answersDirectly?: boolean;
}

export type PrepId =
  | 'inside_tip'
  | 'clean_papers'
  | 'false_lead'
  | 'extra_muscle'
  | 'emergency_cash'
  | 'borrowed_truck';

export interface PrepOption {
  id: PrepId;
  name: string;
  effect: string;
}

export interface Operation {
  id: string;
  title: string;
  borough: string;
  briefing: string;
  twist?: string;
  round: 1 | 2 | 3;
  maxRounds: 2 | 3;
  fronts: Front[];
  nicoPriority: NicoPriority;
  nicoAssets: NicoAsset[];
  nicoReads: NicoRead[];
  escalation: EscalationStep[];
  prepOptions: PrepOption[];
}

// ---------------------------------------------------------------------------
// Round-by-round runtime state (design §7, §18.4)
// ---------------------------------------------------------------------------

export type Phase =
  | 'briefing'
  | 'prep'
  | 'roll'
  | 'assign'
  | 'face_resolve'
  | 'nico_response'
  | 'hand_resolve'
  | 'cover_resolve'
  | 'nico_escalation'
  | 'next_round'
  | 'operation_outcome'
  | 'aftermath';

export interface FaceResult {
  crewmanId: string;
  frontId: string;
  strength: number;
  success: boolean;
  effectText: string;
}

export interface StrengthBreakdown {
  dieValue: number;
  specialty: number;
  modifiers: number;
  prep: number;
  crack: number;
  tactic: number;
  scars: number;
  directPenalty: number;
  defense: number;
  nicoResponse: number;
  total: number;
}

export interface HandResult {
  crewmanId: string;
  frontId: string;
  secured: boolean;
  breakdown: StrengthBreakdown;
}

export type CoverOutcome = 'prevented' | 'reduced' | 'failed' | 'invalid_method' | 'no_risk';

export interface CoverResult {
  crewmanId: string;
  riskId?: string;
  strength: number;
  outcome: CoverOutcome;
  secondRiskId?: string;
  secondOutcome?: CoverOutcome;
}

export interface NicoResponse {
  assetId: string;
  assetName: string;
  frontId?: string;
  crewmanId?: string;
  description: string;
}

/** A front risk that actually fired, with any Cover applied to it. */
export interface TriggeredRisk {
  riskId: string;
  frontId: string;
  /** Crewman the consequence lands on, when it lands on a person. */
  crewmanId?: string;
  cover?: 'prevented' | 'reduced';
  round: number;
  /** Set once the consequence has been applied to campaign state. */
  resolvedNote?: boolean;
}

export type ResultPattern =
  | 'Perfect Job'
  | 'Clean Heist'
  | 'Clean Sabotage'
  | 'Dirty Win'
  | 'Looted but Trapped'
  | 'A Mark Left Behind'
  | 'Live to Fight'
  | 'Blown Job';

export interface OperationOutcome {
  pattern: ResultPattern;
  securedKinds: FrontKind[];
  rewards: string[];
  cracksGained: CrackId[];
  scarsGained: { crewmanId: string; scar: ScarId }[];
  caseCards: string[];
  nicoAdvantage?: string;
  summary: string;
}

export interface OperationRun {
  operation: Operation;
  phase: Phase;
  round: number;
  prep?: PrepId;
  /** Extra Muscle prep: one guarded front loses 1 Defense, once. */
  prepChargeUsed: boolean;
  assignments: Assignment[];
  usedModifiers: ModifierId[];
  tacticPlayedThisRound?: TacticId;
  tacticsPlayed: TacticId[];
  faceResult?: FaceResult;
  nicoResponse?: NicoResponse | null;
  handResult?: HandResult;
  coverResult?: CoverResult;
  triggeredRisks: TriggeredRisk[];
  /** Crewman ids that improvised on a Wild face (design §9.2). */
  wildUsedBy: string[];
  /** Wild's price: Nico's next response lands harder. */
  nicoResponseBonus: number;
  /** 'Lasting' modifier kept a Face opening alive across rounds. */
  lastingOpenFrontIds: string[];
  log: { phase: Phase; round: number; text: string }[];
  outcome?: OperationOutcome;
}

// ---------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------

export function createOperationRun(operation: Operation): OperationRun {
  return {
    operation,
    phase: 'briefing',
    round: 1,
    prepChargeUsed: false,
    assignments: [],
    usedModifiers: [],
    tacticsPlayed: [],
    triggeredRisks: [],
    wildUsedBy: [],
    nicoResponseBonus: 0,
    lastingOpenFrontIds: [],
    log: [],
  };
}

export function logEntry(run: OperationRun, phase: Phase, text: string): void {
  run.log.push({ phase, round: run.round, text });
}

export function getFront(run: OperationRun, frontId: string): Front {
  const front = run.operation.fronts.find((f) => f.id === frontId);
  if (!front) throw new Error(`Unknown front: ${frontId}`);
  return front;
}

export function getFrontByKind(run: OperationRun, kind: FrontKind): Front {
  const front = run.operation.fronts.find((f) => f.kind === kind);
  if (!front) throw new Error(`Operation has no ${kind} front`);
  return front;
}

export function getAsset(run: OperationRun, assetId: string): NicoAsset {
  const asset = run.operation.nicoAssets.find((a) => a.id === assetId);
  if (!asset) throw new Error(`Unknown Nico asset: ${assetId}`);
  return asset;
}

export function getAssignment(run: OperationRun, role: Role): Assignment | undefined {
  return run.assignments.find((a) => a.role === role);
}

export function frontSecured(run: OperationRun, kind: FrontKind): boolean {
  return getFrontByKind(run, kind).state === 'secured';
}

function expectPhase(run: OperationRun, ...phases: Phase[]): void {
  if (!phases.includes(run.phase)) {
    throw new Error(`Expected phase ${phases.join('/')}, but run is in ${run.phase}`);
  }
}

/** Phase 1 → 2: the briefing has been shown; move to Prep. */
export function beginPrep(run: OperationRun): void {
  expectPhase(run, 'briefing');
  run.phase = 'prep';
}

/** Phase 2: choose one Prep option, or none (design §7 Phase 2). */
export function choosePrep(run: OperationRun, prep?: PrepId): void {
  expectPhase(run, 'prep');
  if (prep) {
    if (!run.operation.prepOptions.some((p) => p.id === prep)) {
      throw new Error(`Prep ${prep} is not offered by ${run.operation.title}`);
    }
    run.prep = prep;
    if (prep === 'borrowed_truck') {
      const door = getFrontByKind(run, 'door');
      if (door.tags.includes('vehicle') && door.state === 'guarded') {
        door.state = 'open';
        logEntry(run, 'prep', `Borrowed Truck: ${door.name} starts partially open.`);
      }
    }
    logEntry(run, 'prep', `Prep selected: ${run.operation.prepOptions.find((p) => p.id === prep)!.name}.`);
  } else {
    logEntry(run, 'prep', 'No prep. Straight to work.');
  }
  run.phase = 'roll';
}

/** Clear the previous round's results once new dice hit the table. */
function clearRoundResults(run: OperationRun): void {
  run.assignments = [];
  run.faceResult = undefined;
  run.nicoResponse = undefined;
  run.handResult = undefined;
  run.coverResult = undefined;
  run.tacticPlayedThisRound = undefined;
}

/** Phase 3: each active made man rolls one large die (design §7 Phase 3). */
export function rollCrewDice(run: OperationRun, crew: Crewman[], rng: Rng): void {
  expectPhase(run, 'roll');
  clearRoundResults(run);
  const faces: DieFace[] = ['muscle', 'bribe', 'bootleg', 'wild'];
  for (const crewman of crew) {
    if (!crewman.available) continue;
    crewman.die = {
      face: faces[Math.floor(rng() * faces.length)],
      value: (Math.floor(rng() * 3) + 1) as DieValue,
    };
    logEntry(run, 'roll', `${crewman.nickname} rolls ${crewman.die.face} ${crewman.die.value}.`);
  }
  run.phase = 'assign';
}

/** Force specific dice — used by tests and scripted tutorials. */
export function setCrewDice(
  run: OperationRun,
  crew: Crewman[],
  dice: Record<string, { face: DieFace; value: DieValue }>,
): void {
  expectPhase(run, 'roll');
  clearRoundResults(run);
  for (const crewman of crew) {
    const die = dice[crewman.id];
    if (die) crewman.die = { ...die };
  }
  run.phase = 'assign';
}

/**
 * Play one tactic card during the assign phase (design §14: up to one per
 * round). Immediate-effect tactics apply here; conditional ones are read
 * by the resolver via `tacticPlayedThisRound`.
 */
export function playTactic(
  run: OperationRun,
  hand: { id: TacticId }[],
  tacticId: TacticId,
): void {
  expectPhase(run, 'assign');
  if (run.tacticPlayedThisRound) {
    throw new Error('Only one tactic may be played per round.');
  }
  if (!hand.some((t) => t.id === tacticId)) {
    throw new Error(`Tactic ${tacticId} is not in hand.`);
  }
  run.tacticPlayedThisRound = tacticId;
  run.tacticsPlayed.push(tacticId);

  if (tacticId === 'stolen_key') {
    const door = getFrontByKind(run, 'door');
    if (door.state === 'guarded') {
      door.state = 'open';
      logEntry(run, 'assign', `Stolen Key: ${door.name} begins Open.`);
      return;
    }
  }
  if (tacticId === 'black_book') {
    const step = run.operation.escalation.find((s) => s.round === run.round);
    logEntry(
      run,
      'assign',
      `Black Book: this round Nico will escalate — ${step?.description ?? 'nothing left to escalate'}.`,
    );
    return;
  }
  logEntry(run, 'assign', `Tactic played: ${tacticId.replace(/_/g, ' ')}.`);
}

export interface AssignmentError {
  code:
    | 'missing_role'
    | 'duplicate_crewman'
    | 'unavailable_crewman'
    | 'repeat_role'
    | 'missing_target'
    | 'bad_target'
    | 'missing_wild_choice'
    | 'modifier_spent';
  message: string;
}

/**
 * Validate a full round assignment (design §6):
 * all three roles filled by distinct available crewmen, nobody repeats
 * last round's role, Face and Hand target real fronts.
 */
export function validateAssignments(
  run: OperationRun,
  crew: Crewman[],
  assignments: Assignment[],
): AssignmentError[] {
  const errors: AssignmentError[] = [];
  const roles: Role[] = ['face', 'hand', 'cover'];

  for (const role of roles) {
    if (!assignments.some((a) => a.role === role)) {
      errors.push({ code: 'missing_role', message: `No crewman assigned as ${role}.` });
    }
  }

  const seen = new Set<string>();
  for (const a of assignments) {
    if (seen.has(a.crewmanId)) {
      errors.push({ code: 'duplicate_crewman', message: `One crewman cannot hold two roles.` });
    }
    seen.add(a.crewmanId);

    const crewman = crew.find((c) => c.id === a.crewmanId);
    if (!crewman) {
      errors.push({ code: 'unavailable_crewman', message: `Unknown crewman ${a.crewmanId}.` });
      continue;
    }
    if (!crewman.available) {
      errors.push({
        code: 'unavailable_crewman',
        message: `${crewman.nickname} is not available for this job.`,
      });
    }
    if (crewman.lastRole === a.role) {
      errors.push({
        code: 'repeat_role',
        message: `${crewman.nickname} was ${a.role} last round; the crew has to adapt.`,
      });
    }
    if (crewman.die.face === 'wild' && !a.wildAs) {
      errors.push({
        code: 'missing_wild_choice',
        message: `${crewman.nickname} rolled Wild and must improvise as Muscle, Bribe, or Bootleg.`,
      });
    }
    if (a.role === 'face' || a.role === 'hand') {
      if (!a.frontId) {
        errors.push({ code: 'missing_target', message: `${a.role} must target a front.` });
      } else {
        const front = run.operation.fronts.find((f) => f.id === a.frontId);
        if (!front) {
          errors.push({ code: 'bad_target', message: `Unknown front ${a.frontId}.` });
        } else if (front.state === 'secured') {
          errors.push({
            code: 'bad_target',
            message: `${front.name} is already secured.`,
          });
        }
      }
    }
    for (const mod of a.modifiers) {
      if (run.usedModifiers.includes(mod)) {
        errors.push({
          code: 'modifier_spent',
          message: `${MODIFIER_LABELS[mod]} was already used this operation.`,
        });
      }
    }
  }

  // A small die modifier backs one action per operation (design §9.3),
  // so it cannot be attached to two assignments in the same round either.
  const modifierUse = new Map<ModifierId, number>();
  for (const a of assignments) {
    for (const mod of a.modifiers) modifierUse.set(mod, (modifierUse.get(mod) ?? 0) + 1);
  }
  for (const [mod, count] of modifierUse) {
    if (count > 1) {
      errors.push({
        code: 'modifier_spent',
        message: `${MODIFIER_LABELS[mod]} cannot back two actions in the same round.`,
      });
    }
  }
  return errors;
}

/** Phase 4: lock in Face / Hand / Cover and hand control to the resolver. */
export function commitAssignments(
  run: OperationRun,
  crew: Crewman[],
  assignments: Assignment[],
): void {
  expectPhase(run, 'assign');
  const errors = validateAssignments(run, crew, assignments);
  if (errors.length > 0) {
    throw new Error(`Invalid assignments: ${errors.map((e) => e.message).join(' ')}`);
  }
  run.assignments = assignments.map((a) => ({ ...a, modifiers: [...a.modifiers] }));
  for (const a of assignments) {
    for (const mod of a.modifiers) run.usedModifiers.push(mod);
    const crewman = crew.find((c) => c.id === a.crewmanId)!;
    if (crewman.die.face === 'wild') run.wildUsedBy.push(crewman.id);
  }
  run.phase = 'face_resolve';
  const face = getAssignment(run, 'face')!;
  const hand = getAssignment(run, 'hand')!;
  logEntry(
    run,
    'assign',
    `The con is committed: Face on ${getFront(run, face.frontId!).name}, ` +
      `Hand on ${getFront(run, hand.frontId!).name}.`,
  );
}
