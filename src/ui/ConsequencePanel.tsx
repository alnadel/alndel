// Consequences panel: Cracks, Scars, Case File, tactics — only current,
// relevant state; no generic "campaign status" blocks (design §17.2).

import type { CampaignState } from '../engine/campaignState';
import type { OperationRun } from '../engine/operation';
import { getFrontByKind } from '../engine/operation';
import { SCARS } from '../engine/scars';
import type { TacticId } from '../engine/tactics';

export interface ConsequencePanelProps {
  campaign: CampaignState;
  run: OperationRun;
  canPlayTactic: boolean;
  onPlayTactic: (id: TacticId) => void;
}

export function ConsequencePanel({ campaign, run, canPlayTactic, onPlayTactic }: ConsequencePanelProps) {
  const door = getFrontByKind(run, 'door');
  const scarredCrew = campaign.crew.filter((c) => c.scars.length > 0 || !c.available);
  return (
    <div className="panel">
      <h3>Cracks in Nico</h3>
      <div className="conseq-list">
        {campaign.cracks.length === 0 && <span className="slot-hint">None yet. Get the Dirt.</span>}
        {campaign.cracks.map((crack) => (
          <div key={crack.id} className={`crack-item ${crack.spent ? 'spent' : ''}`}>
            <div>{crack.name}{crack.spent ? ' (spent)' : ''}</div>
            <div className="crack-type">{crack.type} — {crack.operationEffect}</div>
          </div>
        ))}
      </div>

      <h3 style={{ marginTop: 12 }}>Crew Scars</h3>
      <div className="conseq-list">
        {scarredCrew.length === 0 && <span className="slot-hint">Everyone is clean and walking.</span>}
        {scarredCrew.map((c) => (
          <div key={c.id}>
            {c.name}: {c.scars.map((s) => SCARS[s].name).join(', ') || '—'}
            {!c.available && <span className="warn"> (out)</span>}
          </div>
        ))}
      </div>

      <h3 style={{ marginTop: 12 }}>Case File</h3>
      <div className="conseq-list">
        {campaign.caseFile.map((slot) => (
          <div key={slot.slot}>
            <span className="crack-type">{slot.slot}: </span>
            {slot.card ? <span className="warn">{slot.card.label}</span> : 'no evidence'}
          </div>
        ))}
        {door.state !== 'secured' && (
          <div className="warn">If the Door is missed: {door.risk.description}</div>
        )}
      </div>

      <h3 style={{ marginTop: 12 }}>Tactics</h3>
      <div className="conseq-list">
        {campaign.tactics.length === 0 && <span className="slot-hint">No cards left.</span>}
        {campaign.tactics
          .filter((t) => !run.tacticsPlayed.includes(t.id))
          .map((t) => (
            <div key={t.id} className="tactic-card">
              <strong>{t.name}</strong>
              <span>{t.effect}</span>
              <button
                className="btn btn-small"
                disabled={!canPlayTactic || run.tacticPlayedThisRound !== undefined}
                onClick={() => onPlayTactic(t.id)}
              >
                Play
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}
