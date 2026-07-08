// Case File — replaces generic Heat (design §12).
// Three concrete evidence slots. When all three fill, Nico launches
// Friendly Raid as the next mandatory operation.

export type CaseSlot = 'name' | 'method' | 'place';

export interface CaseCard {
  slot: CaseSlot;
  label: string;
}

export interface CaseFileSlot {
  slot: CaseSlot;
  card?: CaseCard;
}

export function createCaseFile(): CaseFileSlot[] {
  return [{ slot: 'name' }, { slot: 'method' }, { slot: 'place' }];
}

export interface AddCaseCardResult {
  added: boolean;
  /** True when this card filled the last open slot. */
  filed: boolean;
}

/**
 * File a Case card into its slot. A slot holds one card; a second card of
 * the same slot type is already-known evidence and changes nothing.
 */
export function addCaseCard(caseFile: CaseFileSlot[], card: CaseCard): AddCaseCardResult {
  const slot = caseFile.find((s) => s.slot === card.slot);
  if (!slot || slot.card) {
    return { added: false, filed: isCaseFileFull(caseFile) };
  }
  slot.card = card;
  return { added: true, filed: isCaseFileFull(caseFile) };
}

export function isCaseFileFull(caseFile: CaseFileSlot[]): boolean {
  return caseFile.every((s) => s.card !== undefined);
}

export function caseFileCount(caseFile: CaseFileSlot[]): number {
  return caseFile.filter((s) => s.card !== undefined).length;
}
