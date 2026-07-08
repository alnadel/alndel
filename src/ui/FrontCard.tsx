// One of the three front cards — the dominant UI element (design §17.2).

import type { Front, NicoAsset, Role } from '../engine/operation';

const KIND_LABELS: Record<Front['kind'], string> = {
  score: 'The Score',
  dirt: 'The Dirt',
  door: 'The Door',
};

export interface FrontCardProps {
  front: Front;
  assets: NicoAsset[];
  /** Roles currently aimed at this front, with the crewman's short name. */
  assignedRoles: { role: Role; crewName: string }[];
  targetable: boolean;
  onClick?: () => void;
}

export function FrontCard({ front, assets, assignedRoles, targetable, onClick }: FrontCardProps) {
  const stationed = assets.filter((a) => front.assetIds.includes(a.id));
  return (
    <div
      className={[
        'front-card',
        `kind-${front.kind}`,
        targetable ? 'targetable' : '',
        front.state === 'secured' ? 'secured' : '',
      ].join(' ')}
      onClick={onClick}
    >
      <div className="front-kind">{KIND_LABELS[front.kind]}</div>
      <h2>{front.name}</h2>
      <div className="front-loc">{front.location}</div>
      <div className="front-obj">{front.objective}</div>
      <div className="front-face-effect">Face effect: {front.faceEffect}</div>
      <div className="front-risk">Risk: {front.risk.description}</div>
      {front.reward && <div className="front-obj">Reward: {front.reward.description}</div>}
      <div className="front-meta">
        <span className="defense-badge">Defense {front.defense}</span>
        <span className={`state-badge state-${front.state}`}>{front.state}</span>
        {stationed.map((a) => (
          <span key={a.id} className="role-chip asset">
            {a.name}
          </span>
        ))}
      </div>
      <div className="front-roles">
        {assignedRoles.map((r) => (
          <span key={r.role} className={`role-chip ${r.role}`}>
            {r.role}: {r.crewName}
          </span>
        ))}
      </div>
    </div>
  );
}
