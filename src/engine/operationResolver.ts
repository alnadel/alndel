// Operation resolver — deterministic resolution of a Dirty Three round
// (design §7 Phases 5–10). No hidden dice: once the big dice are rolled,
// every result is computable from visible state.
//
//   Action Strength = die value + specialty + small die modifiers
//                     + prep bonus + Crack advantage
//                     - target Defense - active Nico response
//   The Hand secures its front on a result of 1 or higher.

import { addCaseCard, isCaseFileFull, type CaseSlot } from './caseFile';
import { addCrack, hasCrack, spendCrack, CRACKS, type CrackId } from './cracks';
import { addScar, strainContact, type CampaignState } from './campaignState';
import { chooseNicoResponse, consumeNicoSuppressions, nicoResponseOptions } from './nicoAi';
import { scarDefenseBonus, scarStrengthPenalty, type ScarId } from './scars';
import {
  getAssignment,
  getAsset,
  getFront,
  getFrontByKind,
  logEntry,
  type ActionFace,
  type Assignment,
  type CoverOutcome,
  type Crewman,
  type Front,
  type FrontKind,
  type OperationOutcome,
  type OperationRun,
  type ResultPattern,
  type Risk,
  type Role,
  type StrengthBreakdown,
  type TriggeredRisk,
} from './operation';

// ---------------------------------------------------------------------------
// Action strength
// ---------------------------------------------------------------------------

/** The action type a die actually performs (Wild improvises at value 1). */
export function effectiveAction(crewman: Crewman, assignment: Assignment): {
  face: ActionFace;
  value: number;
} {
  if (crewman.die.face === 'wild') {
    return { face: assignment.wildAs ?? 'muscle', value: 1 };
  }
  return { face: crewman.die.face, value: crewman.die.value };
}

/** Specialty bonuses (design §9.1). */
export function specialtyBonus(
  crewman: Crewman,
  action: ActionFace,
  role: Role,
  front?: Front,
): number {
  switch (crewman.specialty) {
    case 'smuggling':
      // +1 Bootleg on Score or Door.
      return action === 'bootleg' && front && (front.kind === 'score' || front.kind === 'door')
        ? 1
        : 0;
    case 'payoffs':
      // +1 Bribe on Dirt or Cover.
      return action === 'bribe' && (role === 'cover' || front?.kind === 'dirt') ? 1 : 0;
    case 'intimidation':
      // +1 Muscle as Face or against Guarded fronts.
      return action === 'muscle' && (role === 'face' || front?.state === 'guarded') ? 1 : 0;
    default:
      return 0;
  }
}

function crackAdvantage(
  campaign: CampaignState,
  role: Role,
  front: Front | undefined,
  spend: boolean,
): number {
  if (role !== 'hand' || !front) return 0;
  let bonus = 0;
  // Open Warehouse: once, Hand gets +1 on a warehouse Score front (§11.2).
  if (front.kind === 'score' && front.tags.includes('warehouse') && hasCrack(campaign.cracks, 'open_warehouse')) {
    bonus += 1;
    if (spend) spendCrack(campaign.cracks, 'open_warehouse');
  }
  return bonus;
}

/**
 * Compute the visible strength of an assigned action. `spend` consumes
 * one-shot Crack charges; previews pass false.
 */
export function actionStrength(
  run: OperationRun,
  campaign: CampaignState,
  crewman: Crewman,
  assignment: Assignment,
  spend = false,
): { strength: number; parts: Omit<StrengthBreakdown, 'defense' | 'nicoResponse' | 'directPenalty' | 'total'> } {
  const { face, value } = effectiveAction(crewman, assignment);
  const front = assignment.frontId ? getFront(run, assignment.frontId) : undefined;

  let base = value;
  if (assignment.modifiers.includes('force_x2')) base *= 2;

  let modifiers = 0;
  if (assignment.modifiers.includes('force1')) modifiers += 1;
  if (assignment.modifiers.includes('force2')) modifiers += 2;

  const specialty = specialtyBonus(crewman, face, assignment.role, front);

  let prep = 0;
  if (run.prep === 'false_lead' && assignment.role === 'face' && run.round === 1) prep = 1;

  let tactic = 0;
  if (run.tacticPlayedThisRound === 'false_alarm' && assignment.role === 'face') tactic = 1;

  const crack = crackAdvantage(campaign, assignment.role, front, spend);

  let scars = 0;
  for (const scar of crewman.scars) {
    scars -= scarStrengthPenalty(scar, face, assignment.role);
  }
  // Nico can answer a crewman directly ('Make an Example' priorities).
  if (run.nicoResponse?.crewmanId === crewman.id) scars -= 1;

  const strength = base + specialty + modifiers + prep + tactic + crack + scars;
  return {
    strength,
    parts: { dieValue: base, specialty, modifiers, prep, crack, tactic, scars },
  };
}

/**
 * The Defense the Hand must actually beat right now: base Defense,
 * minus the opening a Face threat created, plus Nico's active response
 * and any Scar-driven reinforcement.
 */
export function effectiveDefense(
  run: OperationRun,
  front: Front,
  actingCrewman?: Crewman,
  ignoreResponse = false,
): { defense: number; response: number } {
  let defense = front.defense;
  if (front.state === 'open' || front.state === 'threatened') defense -= 1;

  if (actingCrewman) {
    for (const scar of actingCrewman.scars) {
      defense += scarDefenseBonus(scar, front.kind, front.tags);
      // Public Enforcer: the first guard response against this crewman bites harder.
      if (
        scar === 'public_enforcer' &&
        run.nicoResponse?.frontId === front.id &&
        getAsset(run, run.nicoResponse.assetId).type === 'guard'
      ) {
        defense += 1;
      }
    }
  }

  let response = 0;
  if (!ignoreResponse && run.nicoResponse?.frontId === front.id) {
    response = 1 + run.nicoResponseBonus;
  }
  return { defense: Math.max(0, defense), response };
}

// ---------------------------------------------------------------------------
// Phase 5 — Face resolves
// ---------------------------------------------------------------------------

/** Synthetic risk used when a failed Face leaves the crewman exposed. */
export const FACE_EXPOSURE_RISK: Risk = {
  id: 'face_exposed',
  description: 'A failed Face leaves the crewman exposed to identification.',
  type: 'case',
  severity: 1,
  trigger: 'contested',
  caseSlot: 'name',
};

/** Synthetic risk created by the Pierce modifier (design §9.3). */
export const PIERCE_TRAIL_RISK: Risk = {
  id: 'pierce_trail',
  description: 'Forcing the issue leaves a traceable method behind.',
  type: 'case',
  severity: 2,
  trigger: 'contested',
  caseSlot: 'method',
};

/**
 * Phase 5: the Face attempts a credible threat. It succeeds when its
 * strength is at least the front's Defense minus 1 — a threat only works
 * if it could plausibly take the front (design §6.1).
 */
export function resolveFace(run: OperationRun, campaign: CampaignState): void {
  if (run.phase !== 'face_resolve') throw new Error(`Not in face_resolve: ${run.phase}`);
  const assignment = getAssignment(run, 'face')!;
  const crewman = campaign.crew.find((c) => c.id === assignment.crewmanId)!;
  const front = getFront(run, assignment.frontId!);
  const { strength } = actionStrength(run, campaign, crewman, assignment, true);
  const success = strength >= front.defense - 1;

  if (success) {
    if (front.state === 'guarded') front.state = 'threatened';
    if (assignment.modifiers.includes('lasting')) {
      run.lastingOpenFrontIds.push(front.id);
    }
    run.faceResult = {
      crewmanId: crewman.id,
      frontId: front.id,
      strength,
      success: true,
      effectText: front.faceEffect,
    };
    logEntry(
      run,
      'face_resolve',
      `${crewman.nickname} makes a real threat at ${front.name}: ${front.faceEffect}`,
    );
  } else {
    run.faceResult = {
      crewmanId: crewman.id,
      frontId: front.id,
      strength,
      success: false,
      effectText: 'The threat is not credible.',
    };
    run.triggeredRisks.push({
      riskId: FACE_EXPOSURE_RISK.id,
      frontId: front.id,
      crewmanId: crewman.id,
      round: run.round,
    });
    logEntry(
      run,
      'face_resolve',
      `${crewman.nickname} cannot make ${front.name} believe the threat — and is seen trying.`,
    );
  }
  run.phase = 'nico_response';
}

// ---------------------------------------------------------------------------
// Phase 6 — Nico responds
// ---------------------------------------------------------------------------

export function resolveNicoResponse(run: OperationRun, campaign: CampaignState): void {
  if (run.phase !== 'nico_response') throw new Error(`Not in nico_response: ${run.phase}`);

  // Choose while suppression Cracks still apply, then mark them spent.
  const response = chooseNicoResponse(run, campaign);
  for (const note of consumeNicoSuppressions(run, campaign)) {
    logEntry(run, 'nico_response', note);
  }
  run.nicoResponse = response;

  if (response) {
    const asset = getAsset(run, response.assetId);
    asset.committed = true;
    if (response.frontId) {
      const front = getFront(run, response.frontId);
      asset.location = front.name;
      // Answering a live threat neutralizes the opening.
      if (front.state === 'threatened') front.state = 'guarded';
    }
    logEntry(run, 'nico_response', response.description);
  } else {
    logEntry(run, 'nico_response', 'Nico holds — no asset moves this round.');
  }
  run.phase = 'hand_resolve';
}

// ---------------------------------------------------------------------------
// Phase 7 — Hand resolves
// ---------------------------------------------------------------------------

export function resolveHand(run: OperationRun, campaign: CampaignState): void {
  if (run.phase !== 'hand_resolve') throw new Error(`Not in hand_resolve: ${run.phase}`);
  const assignment = getAssignment(run, 'hand')!;
  const crewman = campaign.crew.find((c) => c.id === assignment.crewmanId)!;
  const front = getFront(run, assignment.frontId!);
  const faceAssignment = getAssignment(run, 'face')!;
  const action = effectiveAction(crewman, assignment);

  // Locked fronts need a bypass: Dead Drop tactic or the Broken Route Crack.
  if (front.state === 'locked') {
    let bypass = false;
    if (action.face === 'bootleg' && run.tacticPlayedThisRound === 'dead_drop') {
      bypass = true;
      logEntry(run, 'hand_resolve', 'Dead Drop: the lock never mattered.');
    } else if (
      action.face === 'bootleg' &&
      front.kind === 'door' &&
      hasCrack(campaign.cracks, 'broken_route')
    ) {
      spendCrack(campaign.cracks, 'broken_route');
      bypass = true;
      logEntry(run, 'hand_resolve', "Broken Route: Nico's sealed route has a hole in it.");
    }
    if (!bypass) {
      run.handResult = {
        crewmanId: crewman.id,
        frontId: front.id,
        secured: false,
        breakdown: {
          dieValue: action.value,
          specialty: 0,
          modifiers: 0,
          prep: 0,
          crack: 0,
          tactic: 0,
          scars: 0,
          directPenalty: 0,
          defense: front.defense,
          nicoResponse: 0,
          total: -front.defense,
        },
      };
      logEntry(run, 'hand_resolve', `${front.name} is locked tight. ${crewman.nickname} gets nothing.`);
      run.phase = 'cover_resolve';
      return;
    }
    front.state = 'guarded';
  }

  const { strength, parts } = actionStrength(run, campaign, crewman, assignment, true);

  // Extra Muscle prep: one guarded front loses 1 Defense, once (design §7 Phase 2).
  if (run.prep === 'extra_muscle' && !run.prepChargeUsed && front.defense > 0) {
    front.defense -= 1;
    run.prepChargeUsed = true;
    logEntry(run, 'hand_resolve', `Extra Muscle: ${front.name} loses 1 Defense.`);
  }

  const pierce = assignment.modifiers.includes('pierce');
  const { defense, response } = effectiveDefense(run, front, crewman, pierce);
  if (pierce) {
    run.triggeredRisks.push({
      riskId: PIERCE_TRAIL_RISK.id,
      frontId: front.id,
      crewmanId: crewman.id,
      round: run.round,
    });
    logEntry(run, 'hand_resolve', 'Pierce: the response is ignored, but the method leaves a trail.');
  }

  // Direct operation penalty: Face and Hand on the same front is louder (design §6.2).
  const directPenalty = faceAssignment.frontId === front.id ? 1 : 0;
  if (directPenalty) {
    logEntry(run, 'hand_resolve', 'Face and Hand hit the same front — loud and risky (-1).');
  }

  const total = strength - defense - response - directPenalty;
  const secured = total >= 1;
  run.handResult = {
    crewmanId: crewman.id,
    frontId: front.id,
    secured,
    breakdown: { ...parts, directPenalty, defense, nicoResponse: response, total },
  };

  if (secured) {
    front.state = 'secured';
    logEntry(run, 'hand_resolve', `${crewman.nickname} secures ${front.name}: ${front.objective}`);
  } else {
    logEntry(
      run,
      'hand_resolve',
      `${crewman.nickname} cannot break ${front.name} (needed 1, got ${total}).`,
    );
  }
  run.phase = 'cover_resolve';
}

// ---------------------------------------------------------------------------
// Phase 8 — Cover resolves
// ---------------------------------------------------------------------------

/** What each action type can plausibly cover (design §6.3). */
export const COVER_METHODS: Record<ActionFace, Risk['type'][]> = {
  muscle: ['injury', 'pursuit'],
  bribe: ['case', 'contact', 'lost_dirt'],
  bootleg: ['pursuit', 'lost_dirt', 'injury'],
};

export interface CoverableRisk {
  risk: Risk;
  frontId: string;
}

/** Every risk the player can declare Cover against this round. */
export function listCoverableRisks(run: OperationRun): CoverableRisk[] {
  const risks: CoverableRisk[] = run.operation.fronts
    .filter((f) => f.state !== 'secured')
    .map((f) => ({ risk: f.risk, frontId: f.id }));
  risks.push({ risk: FACE_EXPOSURE_RISK, frontId: run.operation.fronts[0].id });
  return risks;
}

function findRisk(run: OperationRun, riskId: string): Risk | undefined {
  if (riskId === FACE_EXPOSURE_RISK.id) return FACE_EXPOSURE_RISK;
  if (riskId === PIERCE_TRAIL_RISK.id) return PIERCE_TRAIL_RISK;
  return run.operation.fronts.find((f) => f.risk.id === riskId)?.risk;
}

function coverOneRisk(
  run: OperationRun,
  crewman: Crewman,
  action: ActionFace,
  riskId: string,
  strength: number,
): CoverOutcome {
  const risk = findRisk(run, riskId);
  if (!risk) return 'no_risk';

  // Clean Collar: Cover removes one police Case risk outright (design §14).
  if (run.tacticPlayedThisRound === 'clean_collar' && risk.type === 'case') {
    return 'prevented';
  }
  // No Witnesses: Muscle Cover stops a public exposure, at a price (design §14).
  if (
    run.tacticPlayedThisRound === 'no_witnesses' &&
    action === 'muscle' &&
    risk.type === 'case'
  ) {
    crewman.scars.length < 2 && !crewman.scars.includes('bruised') && crewman.scars.push('bruised');
    return 'prevented';
  }

  // Cover must have a valid method: a Bribe cannot stop a gunfight (design §6.3).
  const isWild = run.wildUsedBy.includes(crewman.id);
  if (!isWild && !COVER_METHODS[action].includes(risk.type)) {
    return 'invalid_method';
  }

  if (strength >= risk.severity) return 'prevented';
  if (strength === risk.severity - 1) return 'reduced';
  return 'failed';
}

export function resolveCover(run: OperationRun, campaign: CampaignState): void {
  if (run.phase !== 'cover_resolve') throw new Error(`Not in cover_resolve: ${run.phase}`);
  const assignment = getAssignment(run, 'cover')!;
  const crewman = campaign.crew.find((c) => c.id === assignment.crewmanId)!;
  const action = effectiveAction(crewman, assignment);
  const { strength } = actionStrength(run, campaign, crewman, assignment, true);

  if (!assignment.coveredRiskId) {
    run.coverResult = { crewmanId: crewman.id, strength, outcome: 'no_risk' };
    logEntry(run, 'cover_resolve', `${crewman.nickname} stands Cover with nothing declared.`);
    run.phase = 'nico_escalation';
    return;
  }

  const outcome = coverOneRisk(run, crewman, action.face, assignment.coveredRiskId, strength);
  run.coverResult = {
    crewmanId: crewman.id,
    riskId: assignment.coveredRiskId,
    strength,
    outcome,
  };

  // Extra Pair of Hands: a second weak risk at reduced strength (design §14).
  if (assignment.secondCoveredRiskId && run.tacticPlayedThisRound === 'extra_pair_of_hands') {
    run.coverResult.secondRiskId = assignment.secondCoveredRiskId;
    run.coverResult.secondOutcome = coverOneRisk(
      run,
      crewman,
      action.face,
      assignment.secondCoveredRiskId,
      strength - 1,
    );
  }

  const risk = findRisk(run, assignment.coveredRiskId);
  const outcomeText: Record<CoverOutcome, string> = {
    prevented: 'has it handled',
    reduced: 'takes the edge off it',
    failed: 'cannot hold it back',
    invalid_method: `has no way to stop it with ${action.face}`,
    no_risk: 'watches a risk that never comes',
  };
  logEntry(
    run,
    'cover_resolve',
    `${crewman.nickname} covers "${risk?.description ?? assignment.coveredRiskId}" and ${outcomeText[outcome]}.`,
  );
  run.phase = 'nico_escalation';
}

/** Coverage the Cover crewman achieved for a given risk, if any. */
function coverageFor(run: OperationRun, riskId: string): 'prevented' | 'reduced' | undefined {
  const result = run.coverResult;
  if (!result) return undefined;
  const pick = (outcome?: CoverOutcome) =>
    outcome === 'prevented' || outcome === 'reduced' ? outcome : undefined;
  if (result.riskId === riskId) return pick(result.outcome);
  if (result.secondRiskId === riskId) return pick(result.secondOutcome);
  return undefined;
}

// ---------------------------------------------------------------------------
// Risk consequences
// ---------------------------------------------------------------------------

function caseCardLabel(slot: CaseSlot, crewmanName: string | undefined, front: Front): string {
  switch (slot) {
    case 'name':
      return `Name: ${crewmanName ?? 'A crewman'} Identified`;
    case 'method':
      return `Method: ${front.name} job traced to a repeated method`;
    case 'place':
      return `Place: ${front.location} tied to the crew`;
  }
}

function applyRiskConsequence(
  run: OperationRun,
  campaign: CampaignState,
  outcome: OperationOutcome | undefined,
  triggered: TriggeredRisk,
): void {
  const risk = findRisk(run, triggered.riskId);
  if (!risk) return;
  const front = getFront(run, triggered.frontId);
  const crewman = triggered.crewmanId
    ? campaign.crew.find((c) => c.id === triggered.crewmanId)
    : undefined;
  const cover = triggered.cover;

  if (cover === 'prevented') {
    logEntry(run, run.phase, `Covered: "${risk.description}" never lands.`);
    return;
  }

  switch (risk.type) {
    case 'injury': {
      if (!crewman) return;
      const scar: ScarId = cover === 'reduced' ? 'bruised' : 'wounded';
      addScar(campaign, crewman.id, scar);
      outcome?.scarsGained.push({ crewmanId: crewman.id, scar });
      logEntry(
        run,
        run.phase,
        cover === 'reduced'
          ? `${crewman.nickname} gets clipped — Bruised, but walking.`
          : `${crewman.nickname} takes a real hit — Wounded.`,
      );
      break;
    }
    case 'case':
    case 'pursuit': {
      if (cover === 'reduced' && crewman) {
        addScar(campaign, crewman.id, 'watched');
        outcome?.scarsGained.push({ crewmanId: crewman.id, scar: 'watched' });
        logEntry(run, run.phase, `${crewman.nickname} is only half-made — Watched, not filed.`);
      } else {
        const slot = risk.caseSlot ?? 'place';
        const label = caseCardLabel(slot, crewman?.name, front);
        if (addCaseCard(campaign.caseFile, { slot, label }).added) {
          outcome?.caseCards.push(label);
          logEntry(run, run.phase, `The Case File grows: ${label}.`);
        } else {
          logEntry(run, run.phase, `The police already have that piece — nothing new for the Case File.`);
        }
      }
      break;
    }
    case 'lost_dirt': {
      if (cover === 'reduced') {
        front.defense += 1;
        logEntry(run, run.phase, `One copy of the Dirt survives, but it is buried deeper (+1 Defense).`);
      } else {
        front.state = 'locked';
        logEntry(run, run.phase, `${front.objective} — destroyed. The Dirt is gone.`);
      }
      break;
    }
    case 'contact': {
      const contact = campaign.contacts.find((c) => !c.burned);
      if (contact) {
        strainContact(campaign, contact.id);
        logEntry(run, run.phase, `${contact.name} takes strain for the crew.`);
      }
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Phase 9 — Nico escalates; end of round
// ---------------------------------------------------------------------------

/** Which crewman a triggered front risk lands on. */
function riskBearer(run: OperationRun, frontId: string): string | undefined {
  const hand = getAssignment(run, 'hand');
  if (hand?.frontId === frontId) return hand.crewmanId;
  const face = getAssignment(run, 'face');
  if (face?.frontId === frontId) return face.crewmanId;
  return hand?.crewmanId;
}

/**
 * Evaluate the round's conditional risks (design §8):
 * - 'contested' risks fire when the Hand worked a defended front and
 *   either failed, or drew Nico's response onto it;
 * - 'asset_response' risks fire when Nico's response committed an asset
 *   to that front and the front was not secured first.
 */
function evaluateRoundRisks(run: OperationRun, campaign: CampaignState): void {
  const hand = getAssignment(run, 'hand');
  for (const front of run.operation.fronts) {
    const risk = front.risk;
    if (risk.trigger === 'contested' && hand?.frontId === front.id) {
      const respondedHere = run.nicoResponse?.frontId === front.id;
      const stationedOpposition = front.assetIds.length > 0;
      const contested = respondedHere || (stationedOpposition && front.state !== 'secured');
      if (contested) {
        run.triggeredRisks.push({
          riskId: risk.id,
          frontId: front.id,
          crewmanId: hand.crewmanId,
          round: run.round,
        });
      }
    }
    if (
      risk.trigger === 'asset_response' &&
      run.nicoResponse?.frontId === front.id &&
      front.state !== 'secured'
    ) {
      run.triggeredRisks.push({
        riskId: risk.id,
        frontId: front.id,
        crewmanId: riskBearer(run, front.id),
        round: run.round,
      });
    }
  }

  // Apply this round's triggered risks now — consequences are immediate (§3.1).
  for (const triggered of run.triggeredRisks) {
    if (triggered.round !== run.round || triggered.resolvedNote) continue;
    triggered.cover = coverageFor(run, triggered.riskId);
    applyRiskConsequence(run, campaign, undefined, triggered);
    triggered.resolvedNote = true;
  }
}

/**
 * Phase 9: the operation's printed escalation advances, then the round
 * closes — or the operation resolves (design §7 Phases 9–10).
 */
export function resolveEscalation(run: OperationRun, campaign: CampaignState): void {
  if (run.phase !== 'nico_escalation') throw new Error(`Not in nico_escalation: ${run.phase}`);

  evaluateRoundRisks(run, campaign);

  const step = run.operation.escalation.find((s) => s.round === run.round);
  if (step) {
    if (run.tacticPlayedThisRound === 'broken_watch') {
      logEntry(run, 'nico_escalation', `Broken Watch: "${step.description}" is delayed a round.`);
    } else {
      const effect = step.effect;
      if (effect.kind === 'front_defense') {
        const front = getFront(run, effect.frontId);
        if (front.state !== 'secured') front.defense += effect.delta;
      } else if (effect.kind === 'lock_front') {
        const front = getFront(run, effect.frontId);
        if (front.state !== 'secured') front.state = 'locked';
      }
      logEntry(run, 'nico_escalation', `Nico escalates: ${step.description}`);
    }
  }

  if (run.round < run.operation.maxRounds) {
    startNextRound(run, campaign);
  } else {
    run.phase = 'operation_outcome';
  }
}

function startNextRound(run: OperationRun, campaign: CampaignState): void {
  // Roles rotate: the same crewman cannot repeat a role (design §6).
  for (const a of run.assignments) {
    const crewman = campaign.crew.find((c) => c.id === a.crewmanId);
    if (crewman) crewman.lastRole = a.role;
  }
  // An ignored Face threat stays open into the next round (design §6.1);
  // a Lasting modifier keeps the opening even if Nico answered it.
  for (const front of run.operation.fronts) {
    if (front.state === 'threatened') front.state = 'open';
    if (run.lastingOpenFrontIds.includes(front.id) && front.state === 'guarded') {
      front.state = 'open';
    }
  }
  // Wild's price: Nico's next response lands harder (design §9.2).
  const wildThisRound = run.assignments.some((a) => run.wildUsedBy.includes(a.crewmanId));
  run.nicoResponseBonus = wildThisRound ? 1 : 0;

  for (const asset of run.operation.nicoAssets) asset.committed = false;

  run.round += 1;
  run.operation.round = run.round as 1 | 2 | 3;
  // Last round's results stay readable until the next dice hit the table;
  // rollCrewDice / setCrewDice clear them (design §3.1 — visible consequence).
  run.phase = 'roll';
  logEntry(run, 'next_round', `Round ${run.round} of ${run.operation.maxRounds}.`);
}

// ---------------------------------------------------------------------------
// Phase 10 — Operation outcome (design §5.1, §7 Phase 10)
// ---------------------------------------------------------------------------

export function resultPattern(secured: FrontKind[]): ResultPattern {
  const s = secured.includes('score');
  const d = secured.includes('dirt');
  const o = secured.includes('door');
  if (s && d && o) return 'Perfect Job';
  if (s && o) return 'Clean Heist';
  if (d && o) return 'Clean Sabotage';
  if (s && d) return 'Dirty Win';
  if (s) return 'Looted but Trapped';
  if (d) return 'A Mark Left Behind';
  if (o) return 'Live to Fight';
  return 'Blown Job';
}

const PATTERN_SUMMARIES: Record<ResultPattern, string> = {
  'Perfect Job': 'Score, Dirt, and Door. Nobody in Brooklyn believes it yet.',
  'Clean Heist': 'The reward is home and the crew is clean — but Nico is still standing square.',
  'Clean Sabotage': 'Nico is weaker and nobody knows the crew was there. There is just nothing in the bag.',
  'Dirty Win': 'A major payoff and a Crack in Nico — paid for on the way out.',
  'Looted but Trapped': 'The take is real. So is what followed the crew home.',
  'A Mark Left Behind': 'A weak Crack in Nico, and he is already moving elsewhere.',
  'Live to Fight': 'The crew walks away whole. Nico pockets the ground they left.',
  'Blown Job': 'Nothing gained. Nico turns the job into an advantage.',
};

export interface OutcomeOptions {
  /** Which existing Crack Nico repairs if this outcome adds a fourth. */
  repairCrack?: CrackId;
}

export function resolveOutcome(
  run: OperationRun,
  campaign: CampaignState,
  options: OutcomeOptions = {},
): OperationOutcome {
  if (run.phase !== 'operation_outcome') throw new Error(`Not in operation_outcome: ${run.phase}`);

  const securedKinds = run.operation.fronts
    .filter((f) => f.state === 'secured')
    .map((f) => f.kind);
  const outcome: OperationOutcome = {
    pattern: resultPattern(securedKinds),
    securedKinds,
    rewards: [],
    cracksGained: [],
    scarsGained: [],
    caseCards: [],
    summary: '',
  };

  // Score: immediate tangible gain (design §8.1).
  const score = getFrontByKind(run, 'score');
  if (score.state === 'secured' && score.reward) {
    campaign.resources.cash += score.reward.cash ?? 0;
    campaign.resources.weapons += score.reward.weapons ?? 0;
    outcome.rewards.push(score.reward.description);
  }

  // Dirt: a named Crack in Nico's network (design §8.2).
  const dirt = getFrontByKind(run, 'dirt');
  if (dirt.state === 'secured' && dirt.crack) {
    const result = addCrack(campaign.cracks, dirt.crack, options.repairCrack);
    campaign.cracks = result.cracks;
    if (result.added) {
      outcome.cracksGained.push(dirt.crack);
      logEntry(run, 'operation_outcome', `New Crack in Nico's network: ${CRACKS[dirt.crack].name}.`);
      if (result.repaired) {
        logEntry(run, 'operation_outcome', `Nico repairs ${CRACKS[result.repaired].name}.`);
      }
      if (run.tacticsPlayed.includes('press_leak') && CRACKS[dirt.crack].type === 'public') {
        logEntry(run, 'operation_outcome', 'Press Leak: the story runs bigger than the facts.');
      }
      if (run.tacticsPlayed.includes('double_manifest')) {
        logEntry(run, 'operation_outcome', 'Double Manifest: a copy of the Dirt is banked for a future job.');
      }
    }
  }

  // Door: the listed escape consequence is avoided — or it is not (design §8.3).
  const door = getFrontByKind(run, 'door');
  if (door.state === 'secured') {
    if (door.reward) outcome.rewards.push(door.reward.description);
    logEntry(run, 'operation_outcome', 'The Door held. The crew walks out clean.');
  } else {
    let policeConsequenceShielded = run.prep === 'clean_papers';
    for (const front of run.operation.fronts) {
      if (front.risk.trigger !== 'door_missed') continue;
      if (policeConsequenceShielded && front.risk.type === 'case') {
        policeConsequenceShielded = false;
        logEntry(run, 'operation_outcome', 'Clean Papers: the police consequence dissolves in paperwork.');
        continue;
      }
      const triggered: TriggeredRisk = {
        riskId: front.risk.id,
        frontId: front.id,
        crewmanId: riskBearer(run, front.id),
        cover: coverageFor(run, front.risk.id),
        round: run.round,
      };
      run.triggeredRisks.push(triggered);
      applyRiskConsequence(run, campaign, outcome, triggered);
    }
    // Wild's second price: a missed Door adds a Case lead (design §9.2).
    if (run.wildUsedBy.length > 0) {
      const label = 'Method: An improvised job, traced';
      if (addCaseCard(campaign.caseFile, { slot: 'method', label }).added) {
        outcome.caseCards.push(label);
        logEntry(run, 'operation_outcome', `Improvisation leaves a trail. ${label}.`);
      }
    }
  }

  // Collect scars and case cards already applied during rounds.
  for (const triggered of run.triggeredRisks) {
    const risk = findRisk(run, triggered.riskId);
    if (!risk || !triggered.resolvedNote) continue;
    if (risk.type === 'injury' && triggered.crewmanId && triggered.cover !== 'prevented') {
      outcome.scarsGained.push({
        crewmanId: triggered.crewmanId,
        scar: triggered.cover === 'reduced' ? 'bruised' : 'wounded',
      });
    }
  }

  // A job with nothing secured hands Nico a concrete advantage (design §5.1).
  if (outcome.pattern === 'Blown Job' || outcome.pattern === 'A Mark Left Behind' || outcome.pattern === 'Live to Fight') {
    outcome.nicoAdvantage = `Nico consolidates after ${run.operation.title}: ${run.operation.nicoPriority.label.toLowerCase()} holds.`;
    campaign.nicoAdvantages.push(outcome.nicoAdvantage);
  }

  // Campaign bookkeeping.
  const opId = run.operation.id as (typeof campaign.completedOperations)[number];
  campaign.completedOperations.push(opId);
  campaign.availableOperations = campaign.availableOperations.filter((id) => id !== opId);
  campaign.tactics = [];
  for (const crewman of campaign.crew) crewman.lastRole = undefined;

  // A full Case File makes Friendly Raid mandatory (design §12).
  if (isCaseFileFull(campaign.caseFile) && !campaign.completedOperations.includes('friendly_raid')) {
    campaign.friendlyRaidForced = true;
    campaign.availableOperations = ['friendly_raid'];
    logEntry(run, 'operation_outcome', 'The Case File is full. Nico launches Friendly Raid.');
  }

  outcome.summary = PATTERN_SUMMARIES[outcome.pattern];
  run.outcome = outcome;
  run.phase = 'aftermath';
  logEntry(run, 'aftermath', `${outcome.pattern}: ${outcome.summary}`);
  return outcome;
}

// ---------------------------------------------------------------------------
// Whole-round driver and preview
// ---------------------------------------------------------------------------

/** Resolve Phases 5–9 in order after assignments are committed. */
export function resolveRound(run: OperationRun, campaign: CampaignState): void {
  resolveFace(run, campaign);
  resolveNicoResponse(run, campaign);
  resolveHand(run, campaign);
  resolveCover(run, campaign);
  resolveEscalation(run, campaign);
}

export interface RoundPreview {
  faceSuccess: boolean;
  faceStrength: number;
  /** Nico's actual answer — only shown to the player with Inside Tip / False Alarm. */
  predictedResponse: string | null;
  /** Everything Nico could do, always visible (design §17.2). */
  responseOptions: { assetName: string; frontName: string }[];
  handSecured: boolean;
  handTotal: number;
  coverOutcome: CoverOutcome;
  logTail: string[];
}

/**
 * Deterministic what-if for the COMMIT THE CON preview (design §17.2).
 * Runs the round on a deep copy; the real state is untouched.
 */
export function previewRound(
  run: OperationRun,
  campaign: CampaignState,
  assignments: Assignment[],
): RoundPreview | null {
  const runCopy: OperationRun = structuredClone(run);
  const campaignCopy: CampaignState = structuredClone(campaign);
  try {
    runCopy.assignments = assignments.map((a) => ({ ...a, modifiers: [...a.modifiers] }));
    for (const a of assignments) {
      const crewman = campaignCopy.crew.find((c) => c.id === a.crewmanId);
      if (crewman?.die.face === 'wild') runCopy.wildUsedBy.push(crewman.id);
    }
    runCopy.phase = 'face_resolve';
    const logStart = runCopy.log.length;
    resolveFace(runCopy, campaignCopy);
    const optionsBefore = nicoResponseOptions(runCopy, campaignCopy).map((o) => ({
      assetName: o.asset.name,
      frontName: o.front.name,
    }));
    resolveNicoResponse(runCopy, campaignCopy);
    resolveHand(runCopy, campaignCopy);
    resolveCover(runCopy, campaignCopy);
    return {
      faceSuccess: runCopy.faceResult?.success ?? false,
      faceStrength: runCopy.faceResult?.strength ?? 0,
      predictedResponse: runCopy.nicoResponse?.description ?? null,
      responseOptions: optionsBefore,
      handSecured: runCopy.handResult?.secured ?? false,
      handTotal: runCopy.handResult?.breakdown.total ?? 0,
      coverOutcome: runCopy.coverResult?.outcome ?? 'no_risk',
      logTail: runCopy.log.slice(logStart).map((l) => l.text),
    };
  } catch {
    return null;
  }
}
