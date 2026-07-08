// State machine and campaign-rule tests (design §6, §7, §11, §12, §22).

import { describe, expect, it } from 'vitest';
import {
  beginPrep,
  choosePrep,
  commitAssignments,
  createOperationRun,
  getFrontByKind,
  playTactic,
  rollCrewDice,
  setCrewDice,
  validateAssignments,
  type Assignment,
} from './operation';
import { createDocksShipment } from './operationContent';
import { addScar, createInitialCampaign, type CampaignState } from './campaignState';
import { addCaseCard, createCaseFile, isCaseFileFull } from './caseFile';
import { activateCrack, addCrack, MAX_ACTIVE_CRACKS } from './cracks';
import { createRng } from './rng';

function freshRun() {
  const campaign = createInitialCampaign();
  const run = createOperationRun(createDocksShipment());
  return { campaign, run };
}

function toRollPhase(run: ReturnType<typeof createOperationRun>) {
  beginPrep(run);
  choosePrep(run);
}

const intendedRoundOne: Assignment[] = [
  { role: 'face', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: [] },
  { role: 'hand', crewmanId: 'tony', frontId: 'records_office', modifiers: [] },
  { role: 'cover', crewmanId: 'sal', coveredRiskId: 'manifest_destroyed', modifiers: [] },
];

describe('operation state machine (design §7, §18.4)', () => {
  it('starts in briefing and walks BRIEFING → PREP → ROLL → ASSIGN', () => {
    const { campaign, run } = freshRun();
    expect(run.phase).toBe('briefing');
    beginPrep(run);
    expect(run.phase).toBe('prep');
    choosePrep(run);
    expect(run.phase).toBe('roll');
    rollCrewDice(run, campaign.crew, createRng(1));
    expect(run.phase).toBe('assign');
  });

  it('rejects phase-inappropriate transitions', () => {
    const { run } = freshRun();
    expect(() => choosePrep(run)).toThrow(/Expected phase/);
    beginPrep(run);
    expect(() => beginPrep(run)).toThrow(/Expected phase/);
  });

  it('rolls only die faces and values that exist (design §7 Phase 3)', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    rollCrewDice(run, campaign.crew, createRng(42));
    for (const crewman of campaign.crew) {
      expect(['muscle', 'bribe', 'bootleg', 'wild']).toContain(crewman.die.face);
      expect([1, 2, 3]).toContain(crewman.die.value);
    }
  });

  it('rolls deterministically from a seed', () => {
    const a = freshRun();
    toRollPhase(a.run);
    rollCrewDice(a.run, a.campaign.crew, createRng(7));
    const b = freshRun();
    toRollPhase(b.run);
    rollCrewDice(b.run, b.campaign.crew, createRng(7));
    expect(a.campaign.crew.map((c) => c.die)).toEqual(b.campaign.crew.map((c) => c.die));
  });
});

describe('prep (design §7 Phase 2)', () => {
  it('only accepts preps the operation offers', () => {
    const { run } = freshRun();
    beginPrep(run);
    expect(() => choosePrep(run, 'inside_tip')).not.toThrow();
    expect(run.prep).toBe('inside_tip');
  });

  it('Borrowed Truck opens a vehicle Door before the job starts', () => {
    const { run } = freshRun();
    beginPrep(run);
    choosePrep(run, 'borrowed_truck');
    expect(getFrontByKind(run, 'door').state).toBe('open');
  });
});

describe('assignment validation (design §6)', () => {
  it('accepts the intended Docks round-one line (§20)', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {
      vin: { face: 'muscle', value: 3 },
      tony: { face: 'bootleg', value: 3 },
      sal: { face: 'bribe', value: 2 },
    });
    expect(validateAssignments(run, campaign.crew, intendedRoundOne)).toEqual([]);
  });

  it('requires all three roles', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {});
    const errors = validateAssignments(run, campaign.crew, intendedRoundOne.slice(0, 2));
    expect(errors.some((e) => e.code === 'missing_role')).toBe(true);
  });

  it('rejects one crewman in two roles', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {});
    const errors = validateAssignments(run, campaign.crew, [
      { role: 'face', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: [] },
      { role: 'hand', crewmanId: 'vin', frontId: 'records_office', modifiers: [] },
      { role: 'cover', crewmanId: 'sal', modifiers: [] },
    ]);
    expect(errors.some((e) => e.code === 'duplicate_crewman')).toBe(true);
  });

  it('forbids the same role in consecutive rounds — the crew must adapt (§6)', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {});
    campaign.crew.find((c) => c.id === 'sal')!.lastRole = 'cover';
    const errors = validateAssignments(run, campaign.crew, intendedRoundOne);
    expect(errors.some((e) => e.code === 'repeat_role')).toBe(true);
  });

  it('Face and Hand must target real, unsecured fronts', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {});
    getFrontByKind(run, 'dirt').state = 'secured';
    const errors = validateAssignments(run, campaign.crew, [
      { role: 'face', crewmanId: 'vin', modifiers: [] },
      { role: 'hand', crewmanId: 'tony', frontId: 'records_office', modifiers: [] },
      { role: 'cover', crewmanId: 'sal', modifiers: [] },
    ]);
    expect(errors.some((e) => e.code === 'missing_target')).toBe(true);
    expect(errors.some((e) => e.code === 'bad_target')).toBe(true);
  });

  it('a Wild die must declare what it improvises as (§9.2)', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, { vin: { face: 'wild', value: 2 } });
    const errors = validateAssignments(run, campaign.crew, intendedRoundOne);
    expect(errors.some((e) => e.code === 'missing_wild_choice')).toBe(true);
  });

  it('each small die modifier is available once per operation (§9.3)', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {});
    run.usedModifiers.push('force1');
    const errors = validateAssignments(run, campaign.crew, [
      { role: 'face', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: ['force1'] },
      { role: 'hand', crewmanId: 'tony', frontId: 'records_office', modifiers: [] },
      { role: 'cover', crewmanId: 'sal', modifiers: [] },
    ]);
    expect(errors.some((e) => e.code === 'modifier_spent')).toBe(true);
  });

  it('one modifier cannot back two actions in the same round (§9.3)', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {});
    const errors = validateAssignments(run, campaign.crew, [
      { role: 'face', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: ['force1'] },
      { role: 'hand', crewmanId: 'tony', frontId: 'records_office', modifiers: ['force1'] },
      { role: 'cover', crewmanId: 'sal', modifiers: [] },
    ]);
    expect(errors.some((e) => e.code === 'modifier_spent')).toBe(true);
  });

  it('commit records modifiers as spent and moves to face_resolve', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {
      vin: { face: 'muscle', value: 3 },
      tony: { face: 'bootleg', value: 3 },
      sal: { face: 'bribe', value: 2 },
    });
    commitAssignments(run, campaign.crew, [
      { role: 'face', crewmanId: 'vin', frontId: 'cargo_bay', modifiers: ['force1'] },
      { role: 'hand', crewmanId: 'tony', frontId: 'records_office', modifiers: [] },
      { role: 'cover', crewmanId: 'sal', modifiers: [] },
    ]);
    expect(run.phase).toBe('face_resolve');
    expect(run.usedModifiers).toContain('force1');
  });
});

describe('tactics (design §14)', () => {
  it('allows at most one tactic per round, from hand only', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {});
    expect(() => playTactic(run, [{ id: 'broken_watch' }], 'stolen_key')).toThrow(/not in hand/);
    playTactic(run, [{ id: 'broken_watch' }], 'broken_watch');
    expect(() => playTactic(run, [{ id: 'stolen_key' }], 'stolen_key')).toThrow(/one tactic/);
  });

  it('Stolen Key: the Door begins Open', () => {
    const { campaign, run } = freshRun();
    toRollPhase(run);
    setCrewDice(run, campaign.crew, {});
    playTactic(run, [{ id: 'stolen_key' }], 'stolen_key');
    expect(getFrontByKind(run, 'door').state).toBe('open');
  });
});

describe('case file (design §12)', () => {
  it('holds one card per slot and reports fullness', () => {
    const file = createCaseFile();
    expect(isCaseFileFull(file)).toBe(false);
    expect(addCaseCard(file, { slot: 'name', label: 'Name: Tony Identified' }).added).toBe(true);
    expect(addCaseCard(file, { slot: 'name', label: 'Name: Again' }).added).toBe(false);
    addCaseCard(file, { slot: 'method', label: 'Method: Paperwork Fraud' });
    const last = addCaseCard(file, { slot: 'place', label: 'Place: Docks Tied to Crew' });
    expect(last.filed).toBe(true);
    expect(isCaseFileFull(file)).toBe(true);
  });
});

describe('cracks (design §11)', () => {
  it('caps active Cracks at three; a fourth lets Nico repair one', () => {
    let cracks = [
      activateCrack('open_warehouse'),
      activateCrack('dirty_badge'),
      activateCrack('angry_union'),
    ];
    expect(cracks).toHaveLength(MAX_ACTIVE_CRACKS);
    const result = addCrack(cracks, 'hungry_press', 'dirty_badge');
    cracks = result.cracks;
    expect(result.repaired).toBe('dirty_badge');
    expect(cracks.map((c) => c.id)).toEqual(['open_warehouse', 'angry_union', 'hungry_press']);
  });

  it('never duplicates a named Crack', () => {
    const cracks = [activateCrack('open_warehouse')];
    expect(addCrack(cracks, 'open_warehouse').added).toBe(false);
  });
});

describe('scars (design §9.4)', () => {
  it('caps scars at two; a third Wounded takes the crewman off the board', () => {
    const campaign: CampaignState = createInitialCampaign();
    addScar(campaign, 'vin', 'watched');
    addScar(campaign, 'vin', 'public_enforcer');
    addScar(campaign, 'vin', 'wounded');
    const vin = campaign.crew.find((c) => c.id === 'vin')!;
    expect(vin.scars).toHaveLength(2);
    expect(vin.available).toBe(false);
  });
});
