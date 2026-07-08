// Five Families — Brooklyn vertical slice. Campaign screen and the
// active operation (design §15). Only Docks Shipment is playable in the
// greybox; the other slots show the campaign shape (§23).

import { useRef, useState } from 'react';
import { createInitialCampaign, type CampaignState } from './engine/campaignState';
import { createOperationRun, type OperationRun } from './engine/operation';
import { BROOKLYN_OPERATIONS, createDocksShipment } from './engine/operationContent';
import { drawTactics } from './engine/tactics';
import { createRng, randomSeed } from './engine/rng';
import { crewCollapsed } from './engine/campaignState';
import { OperationScreen } from './ui/OperationScreen';

export function App() {
  const campaignRef = useRef<CampaignState>(createInitialCampaign());
  const [run, setRun] = useState<OperationRun | null>(null);
  const [, setVersion] = useState(0);

  const campaign = campaignRef.current;
  const update = (mutate: () => void) => {
    mutate();
    setVersion((v) => v + 1);
  };

  function startDocks() {
    campaign.tactics = drawTactics(createRng(randomSeed()));
    setRun(createOperationRun(createDocksShipment()));
  }

  function restartCampaign() {
    campaignRef.current = createInitialCampaign();
    setRun(null);
    setVersion((v) => v + 1);
  }

  if (run) {
    return (
      <OperationScreen campaign={campaign} run={run} update={update} onExit={() => setRun(null)} />
    );
  }

  const docksDone = campaign.completedOperations.includes('docks_shipment');
  const collapsed = crewCollapsed(campaign);

  return (
    <div className="app campaign">
      <h1>Five Families — Brooklyn</h1>
      <p className="lede">
        Nico Fabbri runs this borough on cargo, cops, labor, and reputation. You do not take
        Brooklyn street by street — you make Nico defend the wrong thing, job after job, until
        the weakness shows.
      </p>

      <div className="resources-bar">
        <span>Cash: ${campaign.resources.cash}k</span>
        <span>Weapons: {campaign.resources.weapons}</span>
        <span>
          Cracks: {campaign.cracks.map((c) => c.name).join(', ') || 'none'}
        </span>
        <span>
          Case File: {campaign.caseFile.filter((s) => s.card).length}/3
          {campaign.friendlyRaidForced ? ' — FRIENDLY RAID INCOMING' : ''}
        </span>
      </div>

      {collapsed && (
        <p className="lede warn">
          Every made man is out of action. Brooklyn stays Nico's — through crew collapse.
        </p>
      )}

      <div className="op-list">
        {BROOKLYN_OPERATIONS.map((op) => {
          const completed = campaign.completedOperations.includes(op.id);
          const startable =
            op.playable &&
            !collapsed &&
            (campaign.availableOperations.includes(op.id) || (op.id === 'docks_shipment' && docksDone));
          return (
            <div key={op.id} className={`op-slot ${op.playable ? '' : 'locked'}`}>
              <div className="act">{op.act}</div>
              <h2>
                {op.title}
                {completed ? ' ✓' : ''}
              </h2>
              <ul>
                <li>Score: {op.score}</li>
                <li>Dirt: {op.dirt}</li>
                <li>Door: {op.door}</li>
                <li>
                  <em>Twist: {op.twist}</em>
                </li>
              </ul>
              {op.playable ? (
                <button className="btn" disabled={!startable} onClick={startDocks}>
                  {completed ? 'Run it again (greybox)' : 'Run the job'}
                </button>
              ) : (
                <span className="slot-hint">Outside the MVP greybox (design §23)</span>
              )}
            </div>
          );
        })}
      </div>

      <div>
        <button className="btn" onClick={restartCampaign}>
          Restart campaign
        </button>
      </div>
    </div>
  );
}
