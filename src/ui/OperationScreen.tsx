// The operation screen — briefing, prep, roll, assign, resolve, outcome
// (design §7, §17). The three fronts dominate; the main action is a single
// COMMIT THE CON button with a visible preview.

import { useMemo, useState } from 'react';
import type { CampaignState } from '../engine/campaignState';
import {
  beginPrep,
  choosePrep,
  commitAssignments,
  getFrontByKind,
  playTactic,
  rollCrewDice,
  validateAssignments,
  type ActionFace,
  type Assignment,
  type ModifierId,
  type OperationRun,
  type PrepId,
  type Role,
} from '../engine/operation';
import {
  listCoverableRisks,
  previewRound,
  resolveOutcome,
  resolveRound,
} from '../engine/operationResolver';
import { caseFileCount } from '../engine/caseFile';
import { createRng, randomSeed } from '../engine/rng';
import type { TacticId } from '../engine/tactics';
import { ConsequencePanel } from './ConsequencePanel';
import { CrewCard } from './CrewCard';
import { FrontCard } from './FrontCard';
import { NicoPanel } from './NicoPanel';
import { RoleAssignmentStrip, type Draft } from './RoleAssignmentStrip';

const EMPTY_DRAFT: Draft = {
  face: { modifiers: [] },
  hand: { modifiers: [] },
  cover: { modifiers: [] },
};

export interface OperationScreenProps {
  campaign: CampaignState;
  run: OperationRun;
  update: (mutate: () => void) => void;
  onExit: () => void;
}

export function OperationScreen({ campaign, run, update, onExit }: OperationScreenProps) {
  const [draft, setDraft] = useState<Draft>(structuredClone(EMPTY_DRAFT));
  const [activeRole, setActiveRole] = useState<Role | null>('face');
  const [selectedCrewId, setSelectedCrewId] = useState<string | null>(null);
  const [roundReport, setRoundReport] = useState<string[] | null>(null);

  const assignments: Assignment[] = useMemo(() => {
    const roles: Role[] = ['face', 'hand', 'cover'];
    return roles
      .filter((role) => draft[role].crewmanId)
      .map((role) => ({
        role,
        crewmanId: draft[role].crewmanId!,
        frontId: draft[role].frontId,
        coveredRiskId: draft[role].coveredRiskId,
        modifiers: draft[role].modifiers,
        wildAs: draft[role].wildAs,
      }));
  }, [draft]);

  const complete = assignments.length === 3;
  const errors = useMemo(
    () => (run.phase === 'assign' ? validateAssignments(run, campaign.crew, assignments) : []),
    [run, campaign, assignments],
  );
  const preview = useMemo(
    () =>
      run.phase === 'assign' && complete && errors.length === 0
        ? previewRound(run, campaign, assignments)
        : null,
    [run, campaign, assignments, complete, errors],
  );
  const revealResponse =
    (run.prep === 'inside_tip' && run.round === 1) || run.tacticPlayedThisRound === 'false_alarm';

  function assignCrew(role: Role, crewmanId: string) {
    setDraft((prev) => {
      const next = structuredClone(prev);
      for (const r of ['face', 'hand', 'cover'] as Role[]) {
        if (next[r].crewmanId === crewmanId) next[r] = { modifiers: [] };
      }
      next[role] = { ...next[role], crewmanId };
      return next;
    });
    setActiveRole(role);
    setSelectedCrewId(null);
  }

  function handleCrewClick(crewmanId: string) {
    if (run.phase !== 'assign') return;
    if (activeRole) assignCrew(activeRole, crewmanId);
    else setSelectedCrewId(crewmanId);
  }

  function handleSlotClick(role: Role) {
    setActiveRole(role);
    if (selectedCrewId) assignCrew(role, selectedCrewId);
  }

  function handleFrontClick(frontId: string) {
    if (run.phase !== 'assign' || !activeRole || activeRole === 'cover') return;
    const front = run.operation.fronts.find((f) => f.id === frontId);
    if (!front || front.state === 'secured') return;
    setDraft((prev) => ({ ...prev, [activeRole]: { ...prev[activeRole], frontId } }));
  }

  function toggleModifier(role: Role, modifier: ModifierId) {
    setDraft((prev) => {
      const mods = prev[role].modifiers;
      return {
        ...prev,
        [role]: {
          ...prev[role],
          modifiers: mods.includes(modifier)
            ? mods.filter((m) => m !== modifier)
            : [...mods, modifier],
        },
      };
    });
  }

  function commitTheCon() {
    const logStart = run.log.length;
    update(() => {
      commitAssignments(run, campaign.crew, assignments);
      resolveRound(run, campaign);
    });
    setDraft(structuredClone(EMPTY_DRAFT));
    setActiveRole('face');
    setRoundReport(run.log.slice(logStart).map((l) => `${l.phase}|${l.text}`));
  }

  function continueAfterReport() {
    setRoundReport(null);
    if (run.phase === 'operation_outcome') {
      update(() => {
        resolveOutcome(run, campaign);
      });
    }
  }

  const fronts = run.operation.fronts;
  const rolesAt = (frontId: string) =>
    (['face', 'hand'] as Role[])
      .filter((role) => draft[role].frontId === frontId && draft[role].crewmanId)
      .map((role) => ({
        role,
        crewName: campaign.crew.find((c) => c.id === draft[role].crewmanId)?.name ?? '?',
      }));

  return (
    <div className="app">
      <header className="op-header">
        <h1>
          {run.operation.borough}: {run.operation.title}
        </h1>
        <span className="round">
          Round {Math.min(run.round, run.operation.maxRounds)} of {run.operation.maxRounds}
        </span>
        <span className="round">Secure the Score, the Dirt, and the Door.</span>
        <span className="priority">Nico Priority: {run.operation.nicoPriority.label}</span>
        <span className="case-pips" title={`Case File: ${caseFileCount(campaign.caseFile)}/3`}>
          {campaign.caseFile.map((slot) => (
            <span key={slot.slot} className={`case-pip ${slot.card ? 'filled' : ''}`} />
          ))}
        </span>
      </header>

      <div className="op-grid">
        <NicoPanel
          operation={run.operation}
          response={run.nicoResponse}
          faceCrewmanId={draft.face.crewmanId}
        />

        <div>
          <div className="fronts">
            {fronts.map((front) => (
              <FrontCard
                key={front.id}
                front={front}
                assets={run.operation.nicoAssets}
                assignedRoles={rolesAt(front.id)}
                targetable={
                  run.phase === 'assign' &&
                  activeRole !== null &&
                  activeRole !== 'cover' &&
                  front.state !== 'secured'
                }
                onClick={() => handleFrontClick(front.id)}
              />
            ))}
          </div>

          <div className="crew-strip">
            <div className="panel">
              <h3>The Crew</h3>
              <div className="crew-cards">
                {campaign.crew.map((crewman) => {
                  const role = (['face', 'hand', 'cover'] as Role[]).find(
                    (r) => draft[r].crewmanId === crewman.id,
                  );
                  return (
                    <CrewCard
                      key={crewman.id}
                      crewman={crewman}
                      role={role}
                      selected={selectedCrewId === crewman.id}
                      showDie={run.phase === 'assign'}
                      onSelect={() => handleCrewClick(crewman.id)}
                    />
                  );
                })}
              </div>
            </div>

            <div className="panel">
              <h3>The Three-Man Con</h3>
              <RoleAssignmentStrip
                draft={draft}
                crew={campaign.crew}
                fronts={fronts}
                coverableRisks={listCoverableRisks(run)}
                usedModifiers={run.usedModifiers}
                activeRole={activeRole}
                onActivate={handleSlotClick}
                onAssignCrew={assignCrew}
                onToggleModifier={toggleModifier}
                onCoverRisk={(riskId) =>
                  setDraft((prev) => ({
                    ...prev,
                    cover: { ...prev.cover, coveredRiskId: riskId || undefined },
                  }))
                }
                onWildAs={(role, face: ActionFace) =>
                  setDraft((prev) => ({ ...prev, [role]: { ...prev[role], wildAs: face } }))
                }
              />

              {errors.length > 0 && complete && (
                <div className="errors" style={{ marginTop: 8 }}>
                  {errors.map((e, i) => (
                    <div key={i}>{e.message}</div>
                  ))}
                </div>
              )}

              {preview && (
                <div className="preview-box" style={{ marginTop: 8 }}>
                  <div>
                    The Face {preview.faceSuccess ? 'reads as a real threat' : 'will not be believed'}{' '}
                    (strength {preview.faceStrength}).
                  </div>
                  <div>
                    Nico can answer with:{' '}
                    {[...new Set(preview.responseOptions.map((o) => `${o.assetName} → ${o.frontName}`))]
                      .slice(0, 4)
                      .join('; ') || 'nothing'}
                    .
                  </div>
                  {revealResponse && preview.predictedResponse && (
                    <div className="warn">Inside word: {preview.predictedResponse}</div>
                  )}
                  <div>
                    The Hand {preview.handSecured ? 'can secure its front' : 'will likely fall short'}{' '}
                    (margin {preview.handTotal}).
                  </div>
                  <div>Cover outlook: {preview.coverOutcome.replace(/_/g, ' ')}.</div>
                </div>
              )}

              <div className="commit-row">
                <button
                  className="btn-commit"
                  disabled={run.phase !== 'assign' || !complete || errors.length > 0}
                  onClick={commitTheCon}
                >
                  Commit the Con
                </button>
              </div>
            </div>
          </div>
        </div>

        <ConsequencePanel
          campaign={campaign}
          run={run}
          canPlayTactic={run.phase === 'assign'}
          onPlayTactic={(id: TacticId) => update(() => playTactic(run, campaign.tactics, id))}
        />
      </div>

      {run.phase === 'briefing' && (
        <BriefingOverlay run={run} onContinue={() => update(() => beginPrep(run))} />
      )}
      {run.phase === 'prep' && (
        <PrepOverlay run={run} onChoose={(prep) => update(() => choosePrep(run, prep))} />
      )}
      {run.phase === 'roll' && !roundReport && (
        <RollOverlay
          run={run}
          onRoll={() => update(() => rollCrewDice(run, campaign.crew, createRng(randomSeed())))}
        />
      )}
      {roundReport && <RoundReportOverlay report={roundReport} onContinue={continueAfterReport} />}
      {run.phase === 'aftermath' && !roundReport && (
        <AftermathOverlay run={run} campaign={campaign} onExit={onExit} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

function BriefingOverlay({ run, onContinue }: { run: OperationRun; onContinue: () => void }) {
  return (
    <div className="overlay">
      <div className="overlay-card">
        <h2>
          {run.operation.borough}: {run.operation.title}
        </h2>
        <p className="lede">{run.operation.briefing}</p>
        {run.operation.twist && (
          <p className="lede">
            <em>Twist: {run.operation.twist}</em>
          </p>
        )}
        <p className="lede">
          <em>Nico Priority: {run.operation.nicoPriority.label}</em>
        </p>
        <button className="btn-commit" onClick={onContinue}>
          Plan the Job
        </button>
      </div>
    </div>
  );
}

function PrepOverlay({ run, onChoose }: { run: OperationRun; onChoose: (prep?: PrepId) => void }) {
  return (
    <div className="overlay">
      <div className="overlay-card">
        <h2>Prep — choose one</h2>
        <div className="prep-options">
          {run.operation.prepOptions.map((prep) => (
            <button key={prep.id} className="prep-option" onClick={() => onChoose(prep.id)}>
              <div className="prep-name">{prep.name}</div>
              <div className="prep-effect">{prep.effect}</div>
            </button>
          ))}
        </div>
        <button className="btn" onClick={() => onChoose(undefined)}>
          Skip prep — go in cold
        </button>
      </div>
    </div>
  );
}

function RollOverlay({ run, onRoll }: { run: OperationRun; onRoll: () => void }) {
  return (
    <div className="overlay">
      <div className="overlay-card">
        <h2>
          Round {run.round} of {run.operation.maxRounds}
        </h2>
        <p className="lede">Each made man rolls one large die: Muscle, Bribe, Bootleg — or Wild.</p>
        <button className="btn-commit" onClick={onRoll}>
          Roll the Dice
        </button>
      </div>
    </div>
  );
}

function RoundReportOverlay({ report, onContinue }: { report: string[]; onContinue: () => void }) {
  return (
    <div className="overlay">
      <div className="overlay-card">
        <h2>How it played out</h2>
        <div className="report-log">
          {report.map((line, i) => {
            const [phase, text] = line.split('|', 2);
            return (
              <div key={i}>
                <span className="log-phase">{phase.replace(/_/g, ' ')} — </span>
                {text}
              </div>
            );
          })}
        </div>
        <button className="btn-commit" onClick={onContinue}>
          Continue
        </button>
      </div>
    </div>
  );
}

function AftermathOverlay({
  run,
  campaign,
  onExit,
}: {
  run: OperationRun;
  campaign: CampaignState;
  onExit: () => void;
}) {
  const outcome = run.outcome!;
  const door = getFrontByKind(run, 'door');
  return (
    <div className="overlay">
      <div className="overlay-card">
        <div className="outcome-pattern">{outcome.pattern}</div>
        <p className="lede">{outcome.summary}</p>
        <dl className="outcome-grid">
          <dt>Secured</dt>
          <dd>{outcome.securedKinds.join(', ') || 'nothing'}</dd>
          <dt>Rewards</dt>
          <dd>{outcome.rewards.join('; ') || '—'}</dd>
          <dt>Cracks</dt>
          <dd>
            {outcome.cracksGained.length > 0
              ? outcome.cracksGained.join(', ').replace(/_/g, ' ')
              : '—'}
          </dd>
          <dt>Scars</dt>
          <dd>
            {outcome.scarsGained.length > 0
              ? outcome.scarsGained
                  .map(
                    (s) => `${campaign.crew.find((c) => c.id === s.crewmanId)?.name}: ${s.scar}`,
                  )
                  .join('; ')
              : '—'}
          </dd>
          <dt>Case File</dt>
          <dd>{outcome.caseCards.join('; ') || '—'}</dd>
          <dt>The Door</dt>
          <dd>{door.state === 'secured' ? 'held' : 'missed'}</dd>
          {outcome.nicoAdvantage && (
            <>
              <dt>Nico</dt>
              <dd>{outcome.nicoAdvantage}</dd>
            </>
          )}
        </dl>
        {campaign.friendlyRaidForced && (
          <p className="lede warn">The Case File is full. Nico launches Friendly Raid.</p>
        )}
        <button className="btn-commit" onClick={onExit}>
          Return to the Borough
        </button>
      </div>
    </div>
  );
}
