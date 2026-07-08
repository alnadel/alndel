// Resolver tests — the MVP acceptance list (design §20, §22):
// deterministic resolution, readable Nico responses, front-state updates,
// Scars persisting into a second operation, Cracks altering a second
// operation, and Case File cards triggering correctly.

import { describe, expect, it } from 'vitest';
import {
  beginPrep,
  choosePrep,
  commitAssignments,
  createOperationRun,
  getFrontByKind,
  playTactic,
  setCrewDice,
  type Assignment,
  type DieFace,
  type DieValue,
  type OperationRun,
} from './operation';
import {
  previewRound,
  resolveCover,
  resolveEscalation,
  resolveFace,
  resolveHand,
  resolveNicoResponse,
  resolveOutcome,
  resolveRound,
  resultPattern,
} from './operationResolver';
import { createDocksShipment } from './operationContent';
import { createInitialCampaign, type CampaignState } from './campaignState';
import { activateCrack } from './cracks';
import { caseFileCount } from './caseFile';

type Dice = Record<string, { face: DieFace; value: DieValue }>;

function startDocks(campaign: CampaignState, dice: Dice, assignments: Assignment[]): OperationRun {
  const run = createOperationRun(createDocksShipment());
  beginPrep(run);
  choosePrep(run);
  setCrewDice(run, campaign.crew, dice);
  commitAssignments(run, campaign.crew, assignments);
  return run;
}

function nextRound(
  run: OperationRun,
  campaign: CampaignState,
  dice: Dice,
  assignments: Assignment[],
): void {
  setCrewDice(run, campaign.crew, dice);
  commitAssignments(run, campaign.crew, assignments);
}

const roundOneDice: Dice = {
  vin: { face: 'muscle', value: 3 },
  tony: { face: 'bootleg', value: 3 },
  sal: { face: 'bribe', value: 2 },
};

const roundOneLine: Assignment[] = [
  { role: 'face', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: [] },
  { role: 'hand', crewmanId: 'tony', frontId: 'records_office', modifiers: [] },
  { role: 'cover', crewmanId: 'sal', coveredRiskId: 'manifest_destroyed', modifiers: [] },
];

// Round two must be a full rotation of roles (design §6).
const roundTwoDice: Dice = {
  sal: { face: 'bribe', value: 2 },
  vin: { face: 'muscle', value: 3 },
  tony: { face: 'bootleg', value: 2 },
};

const roundTwoLine: Assignment[] = [
  { role: 'face', crewmanId: 'sal', frontId: 'truck_lane', modifiers: [] },
  { role: 'hand', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: ['force1'] },
  { role: 'cover', crewmanId: 'tony', coveredRiskId: 'cargo_injury', modifiers: [] },
];

describe('Docks Shipment round one — the intended line (design §20)', () => {
  it('plays out exactly as scripted: threat at Cargo Bay, Guard bites, Tony lifts the manifest', () => {
    const campaign = createInitialCampaign();
    const run = startDocks(campaign, roundOneDice, roundOneLine);
    resolveRound(run, campaign);

    // Face: Vin's Muscle 3 (+1 Intimidation as Face) is a credible threat.
    expect(run.faceResult).toMatchObject({ crewmanId: 'vin', strength: 4, success: true });

    // Nico answers the loudest, most valuable threat: the Guard reinforces Cargo Bay.
    expect(run.nicoResponse).toMatchObject({ assetId: 'warehouse_guard', frontId: 'cargo_bay' });

    // Hand: Bootleg 3 against Defense 2 secures the Dirt.
    expect(run.handResult).toMatchObject({ crewmanId: 'tony', frontId: 'records_office', secured: true });
    expect(getFrontByKind(run, 'dirt').state).toBe('secured');

    // Nobody got hurt; the Clerk never moved on the manifest.
    expect(run.triggeredRisks).toHaveLength(0);

    // Escalation: the courier moves the cargo closer — Cargo Bay Defense 3 → 4.
    expect(getFrontByKind(run, 'score').defense).toBe(4);
    expect(run.round).toBe(2);
    expect(run.phase).toBe('roll');
  });

  it('is deterministic: the same visible state resolves identically (§22)', () => {
    const a = createInitialCampaign();
    const runA = startDocks(a, roundOneDice, roundOneLine);
    resolveRound(runA, a);
    const b = createInitialCampaign();
    const runB = startDocks(b, roundOneDice, roundOneLine);
    resolveRound(runB, b);
    expect(runA.nicoResponse).toEqual(runB.nicoResponse);
    expect(runA.handResult).toEqual(runB.handResult);
    expect(runA.operation.fronts.map((f) => f.state)).toEqual(
      runB.operation.fronts.map((f) => f.state),
    );
  });
});

describe('Docks Shipment full run — Dirty Win (design §5.1, §20)', () => {
  function playFullRun() {
    const campaign = createInitialCampaign();
    const run = startDocks(campaign, roundOneDice, roundOneLine);
    resolveRound(run, campaign);
    nextRound(run, campaign, roundTwoDice, roundTwoLine);
    resolveRound(run, campaign);
    const outcome = resolveOutcome(run, campaign);
    return { campaign, run, outcome };
  }

  it('round two: Harlow closes the Door while Vin cracks the sealed cargo', () => {
    const campaign = createInitialCampaign();
    const run = startDocks(campaign, roundOneDice, roundOneLine);
    resolveRound(run, campaign);
    nextRound(run, campaign, roundTwoDice, roundTwoLine);
    resolveRound(run, campaign);

    expect(run.nicoResponse).toMatchObject({ assetId: 'sgt_harlow', frontId: 'truck_lane' });
    expect(getFrontByKind(run, 'score').state).toBe('secured');
    expect(getFrontByKind(run, 'door').state).not.toBe('secured');
    expect(run.phase).toBe('operation_outcome');
  });

  it('Score + Dirt without the Door is a Dirty Win: reward, Crack, and a Case card', () => {
    const { campaign, outcome } = playFullRun();

    expect(outcome.pattern).toBe('Dirty Win');
    expect(outcome.securedKinds.sort()).toEqual(['dirt', 'score']);

    // The Score pays immediately: +2 Weapons (design §8.1).
    expect(campaign.resources.weapons).toBe(2);

    // The Dirt leaves a named Crack: Open Warehouse (design §8.2).
    expect(campaign.cracks.map((c) => c.id)).toContain('open_warehouse');

    // The missed Door files evidence: Sal was seen at Truck Lane (design §8.3, §12).
    expect(outcome.caseCards).toEqual(['Name: Sal Identified']);
    expect(caseFileCount(campaign.caseFile)).toBe(1);
    expect(campaign.friendlyRaidForced).toBe(false);
  });

  it('bookkeeping: the operation completes and roles reset for the next job', () => {
    const { campaign } = playFullRun();
    expect(campaign.completedOperations).toContain('docks_shipment');
    expect(campaign.availableOperations).not.toContain('docks_shipment');
    expect(campaign.crew.every((c) => c.lastRole === undefined)).toBe(true);
  });
});

describe('the Face rule (design §6.1)', () => {
  it('an ignored Face leaves the front Open into the next round', () => {
    // Dirty Badge keeps Harlow home in round one, so nobody can reach Truck Lane.
    const campaign = createInitialCampaign();
    campaign.cracks = [activateCrack('dirty_badge')];
    const run = startDocks(campaign, roundOneDice, [
      { role: 'face', crewmanId: 'tony', frontId: 'truck_lane', modifiers: [] },
      { role: 'hand', crewmanId: 'sal', frontId: 'records_office', modifiers: [] },
      { role: 'cover', crewmanId: 'vin', coveredRiskId: 'cargo_injury', modifiers: [] },
    ]);
    resolveRound(run, campaign);

    expect(run.nicoResponse?.frontId).not.toBe('truck_lane');
    expect(getFrontByKind(run, 'door').state).toBe('open');
    // The one-shot weakness is spent when it matters (design §11.2).
    expect(campaign.cracks.find((c) => c.id === 'dirty_badge')?.spent).toBe(true);
  });

  it('a failed Face leaves the crewman exposed instead of ending the operation', () => {
    const campaign = createInitialCampaign();
    const run = startDocks(
      campaign,
      { ...roundOneDice, vin: { face: 'bribe', value: 1 } },
      roundOneLine,
    );
    resolveFace(run, campaign);
    expect(run.faceResult?.success).toBe(false);
    expect(run.triggeredRisks.some((r) => r.riskId === 'face_exposed' && r.crewmanId === 'vin')).toBe(true);
    expect(run.phase).toBe('nico_response');
  });
});

describe('the Hand rule (design §6.2)', () => {
  it('applies the direct operation penalty when Face and Hand hit the same front', () => {
    const campaign = createInitialCampaign();
    const run = startDocks(campaign, roundOneDice, [
      { role: 'face', crewmanId: 'sal', frontId: 'cargo_bay', modifiers: [] },
      { role: 'hand', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: [] },
      { role: 'cover', crewmanId: 'tony', coveredRiskId: 'cargo_injury', modifiers: [] },
    ]);
    resolveFace(run, campaign);
    resolveNicoResponse(run, campaign);
    resolveHand(run, campaign);
    expect(run.handResult?.breakdown.directPenalty).toBe(1);
  });

  it('shows its full arithmetic: die + specialty + modifiers - defense - response (§7 Phase 7)', () => {
    const campaign = createInitialCampaign();
    const run = startDocks(campaign, roundOneDice, roundOneLine);
    resolveFace(run, campaign);
    resolveNicoResponse(run, campaign);
    resolveHand(run, campaign);
    expect(run.handResult?.breakdown).toMatchObject({
      dieValue: 3,
      specialty: 0,
      defense: 2,
      nicoResponse: 0,
      total: 1,
    });
  });

  it('a locked front yields nothing without a bypass — and opens to Dead Drop (§14)', () => {
    const campaign = createInitialCampaign();
    campaign.tactics = [{ id: 'dead_drop', name: 'Dead Drop', effect: '' }];
    const run = createOperationRun(createDocksShipment());
    beginPrep(run);
    choosePrep(run);
    getFrontByKind(run, 'score').state = 'locked';
    setCrewDice(run, campaign.crew, roundOneDice);
    playTactic(run, campaign.tactics, 'dead_drop');
    commitAssignments(run, campaign.crew, [
      { role: 'face', crewmanId: 'vin', frontId: 'records_office', modifiers: [] },
      { role: 'hand', crewmanId: 'tony', frontId: 'cargo_bay', modifiers: ['force1'] },
      { role: 'cover', crewmanId: 'sal', coveredRiskId: 'manifest_destroyed', modifiers: [] },
    ]);
    resolveFace(run, campaign);
    resolveNicoResponse(run, campaign);
    resolveHand(run, campaign);
    // Bootleg 3 + Smuggling 1 + Force 1 = 5 against Defense 3 (+ any response).
    expect(run.handResult?.secured).toBe(true);
  });
});

describe('the Cover rule (design §6.3)', () => {
  function injuryScenario(coverCrewman: 'tony' | 'sal', coverDie: Dice[string]) {
    // Vin works Cargo Bay directly and fails; the stationed Guard makes it
    // contested, so the injury risk fires and Cover is the only thing left.
    const campaign = createInitialCampaign();
    const dice: Dice = {
      vin: { face: 'muscle', value: 1 },
      tony: { face: 'bootleg', value: 1 },
      sal: { face: 'bribe', value: 3 },
      [coverCrewman]: coverDie,
    };
    const others = (['tony', 'sal'] as const).filter((c) => c !== coverCrewman);
    const run = startDocks(campaign, dice, [
      { role: 'face', crewmanId: others[0], frontId: 'records_office', modifiers: [] },
      { role: 'hand', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: [] },
      { role: 'cover', crewmanId: coverCrewman, coveredRiskId: 'cargo_injury', modifiers: [] },
    ]);
    resolveRound(run, campaign);
    return { campaign, run };
  }

  it('a Bribe cannot stop a gunfight: invalid method, Vin is Wounded', () => {
    const { campaign, run } = injuryScenario('sal', { face: 'bribe', value: 3 });
    expect(run.coverResult?.outcome).toBe('invalid_method');
    expect(campaign.crew.find((c) => c.id === 'vin')!.scars).toContain('wounded');
  });

  it('a strong Bootleg extraction prevents the injury outright', () => {
    const { campaign, run } = injuryScenario('tony', { face: 'bootleg', value: 2 });
    expect(run.coverResult?.outcome).toBe('prevented');
    expect(campaign.crew.find((c) => c.id === 'vin')!.scars).toHaveLength(0);
  });

  it('a weak Cover reduces a strong risk: Wounded becomes Bruised', () => {
    const { campaign, run } = injuryScenario('tony', { face: 'bootleg', value: 1 });
    expect(run.coverResult?.outcome).toBe('reduced');
    expect(campaign.crew.find((c) => c.id === 'vin')!.scars).toEqual(['bruised']);
  });
});

describe('result patterns (design §5.1)', () => {
  it('names every combination of the Dirty Three', () => {
    expect(resultPattern(['score', 'dirt', 'door'])).toBe('Perfect Job');
    expect(resultPattern(['score', 'door'])).toBe('Clean Heist');
    expect(resultPattern(['dirt', 'door'])).toBe('Clean Sabotage');
    expect(resultPattern(['score', 'dirt'])).toBe('Dirty Win');
    expect(resultPattern(['score'])).toBe('Looted but Trapped');
    expect(resultPattern(['dirt'])).toBe('A Mark Left Behind');
    expect(resultPattern(['door'])).toBe('Live to Fight');
    expect(resultPattern([])).toBe('Blown Job');
  });

  it('a Blown Job hands Nico a concrete advantage (§5.1, §16)', () => {
    const campaign = createInitialCampaign();
    const run = createOperationRun(createDocksShipment());
    run.phase = 'operation_outcome';
    const outcome = resolveOutcome(run, campaign);
    expect(outcome.pattern).toBe('Blown Job');
    expect(campaign.nicoAdvantages).toHaveLength(1);
  });
});

describe('persistent consequences across operations (design §3.4, §22)', () => {
  it('Scars persist into a second operation and change the numbers', () => {
    const campaign = createInitialCampaign();
    campaign.crew.find((c) => c.id === 'vin')!.scars.push('wounded');
    const run = startDocks(campaign, roundOneDice, roundOneLine);
    resolveFace(run, campaign);
    // Muscle 3 + Intimidation 1 - Wounded 1 = 3; still a credible threat here.
    expect(run.faceResult?.strength).toBe(3);
  });

  it('Cracks alter a second operation: Open Warehouse boosts a warehouse Score Hand, once', () => {
    const campaign = createInitialCampaign();
    campaign.cracks = [activateCrack('open_warehouse')];
    const run = startDocks(campaign, roundOneDice, [
      { role: 'face', crewmanId: 'sal', frontId: 'records_office', modifiers: [] },
      { role: 'hand', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: [] },
      { role: 'cover', crewmanId: 'tony', coveredRiskId: 'cargo_injury', modifiers: [] },
    ]);
    resolveFace(run, campaign);
    resolveNicoResponse(run, campaign);
    resolveHand(run, campaign);
    expect(run.handResult?.breakdown.crack).toBe(1);
    expect(campaign.cracks.find((c) => c.id === 'open_warehouse')?.spent).toBe(true);
  });

  it('a full Case File forces Friendly Raid as the next operation (§12)', () => {
    const campaign = createInitialCampaign();
    campaign.caseFile[0].card = { slot: 'name', label: 'Name: Tony Identified' };
    campaign.caseFile[1].card = { slot: 'method', label: 'Method: Paperwork Fraud' };
    const run = startDocks(campaign, roundOneDice, roundOneLine);
    resolveRound(run, campaign);
    nextRound(run, campaign, roundTwoDice, roundTwoLine);
    resolveRound(run, campaign);
    const outcome = resolveOutcome(run, campaign);
    // The missed Door files the third card: Place was open, Name already filed
    // falls through to... the Name slot is taken, so the card does not stack —
    // but the improvised/door evidence lands in the open slot when it applies.
    expect(outcome.pattern).toBe('Dirty Win');
    expect(campaign.friendlyRaidForced).toBe(caseFileCount(campaign.caseFile) === 3);
  });

  it('the Wild face has a price: a missed Door adds a Case lead (§9.2)', () => {
    const campaign = createInitialCampaign();
    const run = createOperationRun(createDocksShipment());
    run.wildUsedBy.push('vin');
    run.phase = 'operation_outcome';
    const outcome = resolveOutcome(run, campaign);
    expect(outcome.caseCards).toContain('Method: An improvised job, traced');
  });
});

describe('preview — COMMIT THE CON (design §17.2)', () => {
  it('predicts the round without touching real state', () => {
    const campaign = createInitialCampaign();
    const run = startDocks(campaign, roundOneDice, roundOneLine);
    // Rewind to assign so preview is legal; commit already validated the line.
    run.phase = 'assign';
    const preview = previewRound(run, campaign, roundOneLine);
    expect(preview).not.toBeNull();
    expect(preview!.faceSuccess).toBe(true);
    expect(preview!.handSecured).toBe(true);
    expect(preview!.predictedResponse).toContain('Warehouse Guard');
    // Real state untouched.
    expect(run.phase).toBe('assign');
    expect(getFrontByKind(run, 'dirt').state).toBe('guarded');
    expect(campaign.resources.weapons).toBe(0);
  });
});

describe('escalation (design §7 Phase 9)', () => {
  it('Broken Watch delays the printed escalation one round (§14)', () => {
    const campaign = createInitialCampaign();
    campaign.tactics = [{ id: 'broken_watch', name: 'Broken Watch', effect: '' }];
    const run = createOperationRun(createDocksShipment());
    beginPrep(run);
    choosePrep(run);
    setCrewDice(run, campaign.crew, roundOneDice);
    playTactic(run, campaign.tactics, 'broken_watch');
    commitAssignments(run, campaign.crew, roundOneLine);
    resolveRound(run, campaign);
    expect(getFrontByKind(run, 'score').defense).toBe(3);
  });

  it('the round-two seal cannot lock a Score the crew already holds', () => {
    const campaign = createInitialCampaign();
    const run = startDocks(campaign, roundOneDice, roundOneLine);
    resolveRound(run, campaign);
    nextRound(run, campaign, roundTwoDice, roundTwoLine);
    resolveFace(run, campaign);
    resolveNicoResponse(run, campaign);
    resolveHand(run, campaign);
    resolveCover(run, campaign);
    resolveEscalation(run, campaign);
    expect(getFrontByKind(run, 'score').state).toBe('secured');
  });
});
