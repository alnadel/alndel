// Face / Hand / Cover slots the player fills every round (design §6, §17.2).

import type {
  ActionFace,
  Crewman,
  Front,
  ModifierId,
  Role,
} from '../engine/operation';
import { MODIFIER_LABELS } from '../engine/operation';
import type { CoverableRisk } from '../engine/operationResolver';

export interface DraftAssignment {
  crewmanId?: string;
  frontId?: string;
  coveredRiskId?: string;
  modifiers: ModifierId[];
  wildAs?: ActionFace;
}

export type Draft = Record<Role, DraftAssignment>;

const ROLE_HINTS: Record<Role, string> = {
  face: 'Creates a threat Nico cannot safely ignore — pick a crewman, then a front.',
  hand: 'Secures a front after Nico reacts — pick a crewman, then a front.',
  cover: 'Protects one declared risk — pick a crewman, then declare the risk.',
};

const AVAILABLE_MODIFIERS: ModifierId[] = ['force1', 'force2', 'force_x2', 'lasting', 'pierce'];

export interface RoleAssignmentStripProps {
  draft: Draft;
  crew: Crewman[];
  fronts: Front[];
  coverableRisks: CoverableRisk[];
  usedModifiers: ModifierId[];
  activeRole: Role | null;
  onActivate: (role: Role) => void;
  onAssignCrew: (role: Role, crewmanId: string) => void;
  onToggleModifier: (role: Role, modifier: ModifierId) => void;
  onCoverRisk: (riskId: string) => void;
  onWildAs: (role: Role, face: ActionFace) => void;
}

export function RoleAssignmentStrip(props: RoleAssignmentStripProps) {
  const {
    draft, crew, fronts, coverableRisks, usedModifiers, activeRole,
    onActivate, onAssignCrew, onToggleModifier, onCoverRisk, onWildAs,
  } = props;

  const roles: Role[] = ['face', 'hand', 'cover'];

  return (
    <div className="role-slots">
      {roles.map((role) => {
        const slot = draft[role];
        const crewman = crew.find((c) => c.id === slot.crewmanId);
        const front = fronts.find((f) => f.id === slot.frontId);
        const modifiersInDraft = roles.flatMap((r) => (r === role ? [] : draft[r].modifiers));
        return (
          <div
            key={role}
            className={[
              'role-slot',
              activeRole === role ? 'active' : '',
              crewman ? 'filled' : '',
            ].join(' ')}
            onClick={() => onActivate(role)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('text/crewman');
              if (id) onAssignCrew(role, id);
            }}
          >
            <span className="slot-label">{role}</span>
            {crewman ? (
              <>
                <span className="slot-crew">{crewman.nickname}</span>
                {crewman.die.face === 'wild' && (
                  <select
                    value={slot.wildAs ?? ''}
                    onChange={(e) => onWildAs(role, e.target.value as ActionFace)}
                  >
                    <option value="" disabled>Wild improvises as…</option>
                    <option value="muscle">Muscle (1)</option>
                    <option value="bribe">Bribe (1)</option>
                    <option value="bootleg">Bootleg (1)</option>
                  </select>
                )}
                {role !== 'cover' && (
                  <span className="slot-target">
                    {front ? `→ ${front.name}` : '→ click a front card to target it'}
                  </span>
                )}
                {role === 'cover' && (
                  <select
                    value={slot.coveredRiskId ?? ''}
                    onChange={(e) => onCoverRisk(e.target.value)}
                  >
                    <option value="">Declare the risk to cover…</option>
                    {coverableRisks.map(({ risk }) => (
                      <option key={risk.id} value={risk.id}>
                        {risk.description} (severity {risk.severity})
                      </option>
                    ))}
                  </select>
                )}
                {AVAILABLE_MODIFIERS.map((mod) => {
                  const on = slot.modifiers.includes(mod);
                  const spent = usedModifiers.includes(mod) || modifiersInDraft.includes(mod);
                  if (spent && !on) return null;
                  return (
                    <button
                      key={mod}
                      className={`mod-chip ${on ? 'on' : ''}`}
                      onClick={() => onToggleModifier(role, mod)}
                      title="Small die modifier — one use per operation"
                    >
                      {MODIFIER_LABELS[mod]}
                    </button>
                  );
                })}
              </>
            ) : (
              <span className="slot-hint">{ROLE_HINTS[role]}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
