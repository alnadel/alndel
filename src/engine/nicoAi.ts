// Nico Fabbri's response logic (design §10, §19).
//
// Nico is deterministic and readable in the MVP. He gets exactly one
// response per round, uses a visible asset, and cannot defend everything.
// Priority order (§19):
//   1. Protect the operation-specific Nico Priority
//   2. Prevent Dirt if it creates a Public Crack
//   3. Prevent Score if it is high-value
//   4. Close Door if the player has secured Score + Dirt
//   5. Target known crew Scar / reputation
// Ties break on Nico Read.

import { hasCrack, spendCrack, CRACKS } from './cracks';
import type { CampaignState } from './campaignState';
import {
  frontSecured,
  getAssignment,
  type Front,
  type NicoAsset,
  type NicoResponse,
  type OperationRun,
} from './operation';

export interface ResponseOption {
  asset: NicoAsset;
  front: Front;
  score: number;
  rationale: string[];
}

function assetDisabled(run: OperationRun, campaign: CampaignState, asset: NicoAsset): boolean {
  // Dirty Badge: Harlow cannot respond in the first round of one operation (§11.2).
  if (asset.type === 'police' && run.round === 1 && hasCrack(campaign.cracks, 'dirty_badge')) {
    return true;
  }
  // Borrowed Badge tactic: Harlow is neutral this round (§14).
  if (asset.type === 'police' && run.tacticPlayedThisRound === 'borrowed_badge') {
    return true;
  }
  // Fractured Crew: Nico's Guard begins one operation absent (§11.2).
  if (asset.type === 'guard' && hasCrack(campaign.cracks, 'fractured_crew')) {
    return true;
  }
  return asset.committed;
}

/**
 * Enumerate every response Nico could make this round, scored by his
 * visible priorities. Exposed so the UI can show what Nico can reach
 * (§17.2 Nico panel) and so False Alarm / Inside Tip can reveal options.
 */
export function nicoResponseOptions(
  run: OperationRun,
  campaign: CampaignState,
): ResponseOption[] {
  const options: ResponseOption[] = [];
  const face = getAssignment(run, 'face');
  const faceFront = run.faceResult?.success ? run.faceResult.frontId : undefined;
  const read = face
    ? run.operation.nicoReads.find((r) => r.crewmanId === face.crewmanId)
    : undefined;

  for (const asset of run.operation.nicoAssets) {
    if (assetDisabled(run, campaign, asset)) continue;
    for (const frontId of asset.reachableFrontIds) {
      const front = run.operation.fronts.find((f) => f.id === frontId);
      if (!front || front.state === 'secured' || front.state === 'locked') continue;

      let score = 0;
      const rationale: string[] = [];

      // A credible Face threat cannot safely be ignored (§6.1).
      if (faceFront === front.id) {
        score += 3;
        rationale.push('the Face is a live threat here');
      }
      // 1. Operation priority: protect listed kinds in order.
      const priorityIndex = run.operation.nicoPriority.protects.indexOf(front.kind);
      if (priorityIndex === 0) {
        score += 2;
        rationale.push(`priority: ${run.operation.nicoPriority.label}`);
      } else if (priorityIndex > 0) {
        score += 1;
        rationale.push('secondary priority');
      }
      // 2. Prevent Dirt that would hand the player a Public Crack.
      if (front.kind === 'dirt' && front.crack && CRACKS[front.crack].type === 'public') {
        score += 2;
        rationale.push('this Dirt would go public');
      }
      // 3. Prevent a high-value Score.
      if (front.kind === 'score' && ((front.reward?.weapons ?? 0) >= 2 || (front.reward?.cash ?? 0) >= 3)) {
        score += 1;
        rationale.push('the Score is too valuable to lose');
      }
      // 4. Close the Door once the player already holds Score + Dirt.
      if (front.kind === 'door' && frontSecured(run, 'score') && frontSecured(run, 'dirt')) {
        score += 4;
        rationale.push('the crew has everything — make them pay at the exit');
      }
      // 5. Nico Read: reputation decides what he believes (§10.4).
      if (read) {
        if (read.protects.includes(front.kind)) {
          score += 1;
          rationale.push(`read: ${read.label}`);
        }
        if (read.answersDirectly && faceFront === front.id) {
          score += 1;
          rationale.push(`read: ${read.label}`);
        }
      }
      // Prefer the asset already stationed at the front (tiny, readable tiebreak).
      if (front.assetIds.includes(asset.id)) score += 0.5;

      options.push({ asset, front, score, rationale });
    }
  }
  options.sort((a, b) => b.score - a.score);
  return options;
}

/** Deterministically pick Nico's one response for this round (§7 Phase 6). */
export function chooseNicoResponse(
  run: OperationRun,
  campaign: CampaignState,
): NicoResponse | null {
  const options = nicoResponseOptions(run, campaign);
  const best = options[0];
  if (!best || best.score <= 0) return null;
  return {
    assetId: best.asset.id,
    assetName: best.asset.name,
    frontId: best.front.id,
    description: `${best.asset.name} moves on ${best.front.name} — ${best.rationale[0] ?? 'holding the line'}.`,
  };
}

/**
 * Consume Crack effects that suppressed Nico this round, so one-shot
 * weaknesses (Dirty Badge, Fractured Crew) are spent when they matter.
 */
export function consumeNicoSuppressions(run: OperationRun, campaign: CampaignState): string[] {
  const notes: string[] = [];
  const hasPolice = run.operation.nicoAssets.some((a) => a.type === 'police');
  if (hasPolice && run.round === 1 && spendCrack(campaign.cracks, 'dirty_badge')) {
    notes.push('Dirty Badge: Harlow sits the first round out.');
  }
  const hasGuard = run.operation.nicoAssets.some((a) => a.type === 'guard');
  if (hasGuard && run.round === 1 && spendCrack(campaign.cracks, 'fractured_crew')) {
    notes.push("Fractured Crew: Nico's Guard is absent when the job starts.");
  }
  return notes;
}
