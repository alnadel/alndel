# Five Families — Borough MVP: The Dirty Three

Brooklyn vertical slice of the new Borough gameplay. The player does not
conquer Brooklyn by coloring streets — they dismantle Nico Fabbri's control
through compact, escalating criminal operations, choosing each job between
**the Score** (immediate reward), **the Dirt** (leverage that weakens Nico),
and **the Door** (a clean escape). The player normally secures only two of
the three.

The full design is in [`docs/borough-mvp-design.md`](docs/borough-mvp-design.md).
This repository implements the MVP greybox: the **Docks Shipment** operation,
fully playable, on top of the complete engine (fronts, the Three-Man Con,
deterministic Nico responses, Cracks, Scars, the Case File, tactics, preps,
and small die modifiers).

## Running it

```bash
npm install
npm run dev        # playable greybox at http://localhost:5173
npm test           # engine test suite (the §22 acceptance tests)
npm run build      # typecheck + production build
```

## Layout

```
src/engine/
  operation.ts            core types + operation state machine (§18.3, §18.4)
  operationResolver.ts    deterministic Face/Hand/Cover resolution (§7)
  operationContent.ts     Docks Shipment greybox + Brooklyn campaign slots (§15, §20)
  nicoAi.ts               Nico's readable, deterministic response logic (§10, §19)
  campaignState.ts        crew, resources, contacts, persistent state (§9, §13)
  scars.ts                crew scars (§9.4)
  cracks.ts               cracks in Nico's network (§11)
  caseFile.ts             the Case File — no generic Heat (§12)
  tactics.ts              tactic card pool (§14)
src/ui/
  OperationScreen.tsx     briefing → prep → roll → assign → resolve → outcome (§17)
  FrontCard.tsx           Score / Dirt / Door cards (dominant UI element)
  CrewCard.tsx            portrait, die, specialty, scars
  RoleAssignmentStrip.tsx Face / Hand / Cover slots
  NicoPanel.tsx           priority, assets, reads, committed response
  ConsequencePanel.tsx    cracks, scars, Case File, tactics
```

## Implementation decisions

The design doc leaves a few numbers unstated and contains one internal
conflict; these are the calls the greybox makes:

- **Face credibility**: a Face threat succeeds when its strength is at least
  the front's Defense − 1 — a threat only reads as real if it could plausibly
  take the front (§6.1 gives no formula).
- **Cover strength**: Cover fully prevents a risk at strength ≥ severity,
  reduces it at severity − 1, and fails below that (§6.3 "fully prevent a
  weak risk, reduce a strong risk").
- **Role rotation**: §6's rule ("the same crewman cannot hold the same role
  in consecutive rounds") is enforced strictly. Note §20's intended round-two
  line (Sal covering both rounds) violates that rule as written; the greybox
  follows §6, so round two must be a full rotation.
- **Contested Score risk**: the injury risk fires when the Hand works a
  defended front and either fails or drew Nico's response onto it. A clean
  secure with no response is a clean grab — matching §20's "Vin becomes
  Wounded **or** Tony gains a Case File card".
- **Nico's response bonus** (+1 effective Defense) lasts only the round of
  the response; an ignored Face threat leaves its front Open into the next
  round (§6.1), which is what makes the con worth staging.

## Out of scope (per §23)

Only Docks Shipment is playable. The other five Brooklyn slots appear on the
campaign screen as locked metadata. No map, no territory, no rackets, no save
system — the greybox exists to validate the Dirty Three loop first.
