// Nico status panel: portrait, priority, assets and their reach (design §17.2).

import type { NicoResponse, Operation } from '../engine/operation';

export interface NicoPanelProps {
  operation: Operation;
  response?: NicoResponse | null;
  faceCrewmanId?: string;
}

export function NicoPanel({ operation, response, faceCrewmanId }: NicoPanelProps) {
  const read = faceCrewmanId
    ? operation.nicoReads.find((r) => r.crewmanId === faceCrewmanId)
    : undefined;
  return (
    <div className="panel">
      <h3>Nico Fabbri</h3>
      <div className="nico-portrait">N</div>
      <div className="nico-priority">Priority: {operation.nicoPriority.label}</div>
      {operation.nicoAssets.map((asset) => (
        <div key={asset.id} className={`asset ${asset.committed ? 'committed' : ''}`}>
          <div className="asset-name">
            {asset.name}
            {asset.committed ? ' — committed' : ''}
          </div>
          {asset.location && <div className="asset-loc">at {asset.location}</div>}
          <div className="asset-loc">
            reaches:{' '}
            {asset.reachableFrontIds
              .map((id) => operation.fronts.find((f) => f.id === id)?.name)
              .filter(Boolean)
              .join(', ')}
          </div>
        </div>
      ))}
      {read && <div className="nico-response-line">Nico's read: {read.label}</div>}
      {response !== undefined && (
        <div className="nico-response-line">
          {response ? response.description : 'Nico holds — no asset moves.'}
        </div>
      )}
    </div>
  );
}
