// Crew card: portrait, die face and value, specialty, Scars, role (design §17.2).

import type { Crewman, Role } from '../engine/operation';
import { SCARS } from '../engine/scars';

const PIPS: Record<number, string> = { 1: '●', 2: '●●', 3: '●●●' };

export interface CrewCardProps {
  crewman: Crewman;
  role?: Role;
  selected: boolean;
  showDie: boolean;
  onSelect: () => void;
}

export function CrewCard({ crewman, role, selected, showDie, onSelect }: CrewCardProps) {
  const initials = crewman.name.slice(0, 1).toUpperCase();
  return (
    <div
      className={[
        'crew-card',
        selected ? 'selected' : '',
        crewman.available ? '' : 'unavailable',
      ].join(' ')}
      draggable={crewman.available}
      onDragStart={(e) => e.dataTransfer.setData('text/crewman', crewman.id)}
      onClick={crewman.available ? onSelect : undefined}
    >
      <div className="crew-top">
        <div className="portrait">{initials}</div>
        <div>
          <div className="crew-name">{crewman.nickname}</div>
          <div className="crew-arch">{crewman.archetype}</div>
        </div>
      </div>
      {showDie && (
        <span className={`die face-${crewman.die.face}`}>
          {crewman.die.face}
          <span className="pips">{crewman.die.face === 'wild' ? '?' : PIPS[crewman.die.value]}</span>
        </span>
      )}
      {role && <span className={`role-chip ${role}`} style={{ marginLeft: 6 }}>{role}</span>}
      <div className="crew-specialty">{crewman.specialtyLabel}</div>
      <div className="scar-tags">
        {crewman.scars.map((s) => (
          <span key={s} className="scar-tag" title={SCARS[s].effect}>
            {SCARS[s].name}
          </span>
        ))}
        {!crewman.available && <span className="scar-tag">Out of action</span>}
      </div>
    </div>
  );
}
