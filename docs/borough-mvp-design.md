# Five Families — Borough MVP Design Document

**Core System: The Dirty Three — Brooklyn Vertical Slice**

## 1. Purpose

This document defines the new Borough gameplay for Five Families. It replaces
the borough model based on moving a crew token across a zone grid, claim
values, Grip reduction, map rackets, majority control, and
"move → fight → claim block" progression.

The new Borough is a campaign of compact, escalating criminal operations.
The player does not conquer Brooklyn by coloring streets. The player
dismantles Nico Fabbri's control by repeatedly choosing what matters most in
each job:

- **The Score** — immediate reward
- **The Dirt** — leverage that weakens Nico
- **The Door** — clean escape and crew safety

The player normally secures only two of the three.

## 2. Product Vision

> Run a crew through dangerous Mafia operations. Stage a credible threat, hit
> a second target, control the fallout, and leave Nico with a weakness he
> cannot hide.

The player should feel like a criminal strategist, not a city-planning
manager. Each job creates a meaningful dilemma: *"We can take the money and
get out clean, or take the money and expose Nico — but then somebody may pay
for it."*

## 3. Design Pillars

1. **Immediate tactical consequence.** Every player action changes the
   operation immediately. No delayed scoring formula decides whether a move
   was good.
2. **Nico must sacrifice something.** Nico cannot defend every front. His
   response must be visible and readable — send Harlow, reinforce a guard,
   lock a door, move the courier, protect a clerk, call in a lieutenant. No
   invisible AI calculation.
3. **Crewmen are people, not action points.** Tony, Sal, and Vin create
   different tactical opportunities and carry lasting consequences: injuries,
   police attention, reputation, strained contacts, grudges, specialist
   access.
4. **Operations create the borough campaign.** The Borough evolves because
   operations leave behind Cracks in Nico's network, Scars on the crew,
   changed contacts, altered police pressure, new opportunities.
5. **No generic progress systems.** No Grip bars, territory percentages,
   Heat countdowns, influence meters, relationship ladders, or "collect two
   hooks" checklists. Persistent state is concrete: "Open Warehouse",
   "Dirty Badge", "Disloyal Courier", "Angry Union", "Tony Is Watched",
   "Vin Is Wounded", "Harlow Has a File on Sal".

## 4. Core Vocabulary

| Term | Meaning |
|---|---|
| Operation | A two-round criminal job with three fronts |
| Front | One of the three important targets in an operation |
| Score | Immediate reward: cash, guns, asset, hostage, file, cargo |
| Dirt | Proof or leverage that creates a Crack in Nico's network |
| Door | A clean escape, safe cover, protected crew, or erased trail |
| Face | Crew role that creates a credible visible threat |
| Hand | Crew role that executes the actual operation target |
| Cover | Crew role that protects one declared consequence |
| Crack | Persistent weakness in Nico's organization |
| Scar | Persistent consequence affecting the player crew |
| Prep | One choice before the operation that changes the opening state |
| Tactic | Limited card played during the operation |
| Nico Asset | Named defender, authority, guard, route, or lieutenant |
| Nico Read | What Nico expects from a specific crewman based on reputation |
| Perfect Job | Securing Score, Dirt, and Door; rare |

## 5. The Dirty Three

Every operation has exactly three fronts. The player should almost always be
able to secure two. Securing all three is intentionally rare.

### 5.1 Result patterns

| Result | Name | Campaign effect |
|---|---|---|
| Score + Door | Clean Heist | Gain reward; Nico remains structurally strong |
| Dirt + Door | Clean Sabotage | Gain Crack safely; little immediate reward |
| Score + Dirt | Dirty Win | Major payoff; player suffers one Scar or Case lead |
| Score only | Looted but Trapped | Gain reward; serious escape consequence |
| Dirt only | A Mark Left Behind | Gain weak Crack; Nico advances elsewhere |
| Door only | Live to Fight | Preserve crew; Nico gains local advantage |
| All three | Perfect Job | Major victory, rare reward, strong final advantage |
| None | Blown Job | Nico gains concrete operation advantage |

## 6. The Three-Man Con

Every round, each active crewman is assigned one role. The same crewman
cannot hold the same role in consecutive rounds — this forces adaptation.

| Role | Function | Requirement |
|---|---|---|
| Face | Creates a threat Nico cannot safely ignore | Must threaten a real front |
| Hand | Attempts to secure a front | Resolves the main gain |
| Cover | Protects one declared risk | Cannot prevent every consequence |

### 6.1 Face rule

The Face is never a false decoy. If Nico ignores the Face, it creates a
meaningful result: the front becomes open, Dirt becomes exposed, the Door
becomes available, a guard is displaced, or Nico's operation is delayed. Nico
may respond, but doing so commits an asset away from other fronts.

### 6.2 Hand rule

The Hand is the only role that normally secures a front (Score, Dirt, or
Door). The Hand resolves after Nico reacts to the Face: *make Nico defend the
wrong thing, then let the Hand take the real prize.*

**Direct operation penalty**: when Face and Hand target the same front, the
Hand takes −1 action strength — louder and riskier. This prevents "all crew
on the best front" from being the default.

### 6.3 Cover rule

Before resolution, the player declares one risk for Cover to manage. Cover
may fully prevent a weak risk, reduce a strong risk, shift it, or turn it
into a smaller Scar. Cover cannot protect more than one risk per round, and
must have a valid method: a Bribe Cover cannot stop a gunfight unless it buys
someone involved; a Muscle Cover cannot erase paperwork.

## 7. Operation Round Structure

Normal operations last two rounds; finales may use three.

1. **Briefing** — title, the three fronts, defenses, Nico Assets, Nico
   Priority, current Cracks and Scars, one operation-specific twist.
2. **Prep** — choose one Prep option (Inside Tip, Clean Papers, False Lead,
   Extra Muscle, Emergency Cash, Borrowed Truck).
3. **Roll** — each made man rolls one large die: Muscle / Bribe / Bootleg /
   Wild, value 1–3. Small die modifiers may attach.
4. **Assign** — drag crew into Face / Hand / Cover with targets; the UI
   previews what each role attempts and what Nico can answer with.
5. **Face resolves** — success applies the front's listed Face Effect and
   threatens the front. Failure may expose the crewman; it does not end the
   operation.
6. **Nico responds** — exactly one response per round, using a visible
   asset, against one front or one crewman. He cannot defend everything.
7. **Hand resolves** — Action Strength = die value + specialty + modifiers +
   prep bonus + Crack advantage − target Defense − active Nico response.
   Secures on 1 or higher. Deterministic from visible values.
8. **Cover resolves** — checks the declared risk; prevent / reduce / fail.
9. **Nico escalates** — one printed, operation-specific escalation step.
10. **Next round or outcome** — after the final round, Score/Dirt/Door lock
    and rewards, Cracks, Scars, Case leads, and contact changes apply.

## 8. Front Design Rules

Every front shows five fields: Name, Objective, Defense, Face Effect,
Failure/Risk.

- **Score** always provides an immediate tangible gain (cash, weapons, key,
  hostage, cargo). Never "+2 Influence".
- **Dirt** always creates a named Crack (manifest → "Open Warehouse", corrupt
  report → "Dirty Badge", stolen payroll → "Angry Union", real evidence →
  "Hungry Press", skimming courier → "Disloyal Courier", charity books →
  "False Legitimacy").
- **Door** always protects from a concrete outcome (no Case lead, no vehicle
  Scar, crewman cannot be trapped, no contact burn, no public exposure).

## 9. Crew System

### 9.1 Starting crew

| | Tony "The Wiseguy" | Sal "The Fixer" | Vin "The Scrapper" |
|---|---|---|---|
| Archetype | Smuggler | Operator | Enforcer |
| Identity | Bootleg / Score / Door | Bribe / Dirt / Cover | Muscle / Face / direct Score |
| Specialty | Smuggling: +1 Bootleg on Score or Door | Payoffs: +1 Bribe on Dirt or Cover | Intimidation: +1 Muscle as Face or against Guarded fronts |
| Signature Scar | Known Driver | Dirty Fixer | Public Enforcer |

### 9.2 Wild face

Acts as any one action type at value 1; may copy a small modifier; solves an
emergency role gap. Costs: creates a temporary Signature, adds one Case lead
if the Door is missed, and Nico's next response lands harder. Wild should
save bad rolls, not become the preferred result.

### 9.3 Small die modifiers

| Modifier | Effect |
|---|---|
| Force +1 / +2 | Add strength to one action |
| Force ×2 | Double base die value before Defense |
| Range | Affect a second linked asset or front |
| Lasting | Keep an opening, contact, or route into the next round/operation |
| Pierce | Ignore one Defense, but create a Case lead or Scar risk |

### 9.4 Scars

Maximum two active Scars per crewman. Scars alter decisions, not merely
numbers: Wounded (−1 Muscle/Face), Watched, Known Driver (vehicle Doors +1
Defense), Dirty Fixer, Public Enforcer, Indebted, Burned Contact.

## 10. Nico Fabbri

A borough ruler trying to appear stable, legitimate, and untouchable. His
power: cargo, police protection, labor control, public reputation, loyal
lieutenants. The player wins by proving he cannot protect all of them.

- **Assets** (three visible per operation): Guard, Sgt. Harlow, Clerk, Eddie
  the Courier, Mara the Bookkeeper, Rocco the Enforcer, Police Car, Warehouse
  Lock, Press Contact. Only one asset responds each round.
- **Priority** (always displayed): e.g. "Keep the Warehouse Clean" (protect
  Dirt before Score), "Deliver at Any Cost", "Make an Example", "Preserve
  Legitimacy", "Protect Harlow". Keeps Nico predictable enough to exploit.
- **Reads**: Nico learns crew reputations. Tony is a known smuggler → Nico
  overprotects exits and cargo when Tony is Face. Sal is tied to police →
  clerks and documents. Vin is feared → guards go straight at Vin. The player
  uses this to stage credible Faces.

## 11. Cracks

Active weaknesses in Nico's organization. Maximum three; gaining a fourth
means letting Nico repair one.

| Crack | Type | Effect |
|---|---|---|
| Open Warehouse | Access | Once, Hand gets +1 on a warehouse Score front |
| Dirty Badge | Weakness | Harlow cannot respond in round 1 of one operation |
| Disloyal Courier | Weakness | Reveal Eddie's target or lower his Score Defense by 1 |
| Angry Union | Public | Union crowd may act as a free Cover once |
| Hungry Press | Public | First public Dirt this operation gains +1 strength |
| False Legitimacy | Public | Charity Gala begins with its Dirt front Open |
| Lost Books | Weakness | Mara cannot lock a Dirt front once |
| Broken Route | Access | Bootleg may ignore one locked Door front |
| Fractured Crew | Weakness | Nico's Guard begins one operation absent |
| Owed Favor | Access | One Prep may be selected without cost |

## 12. Case File (replaces generic Heat)

Three concrete evidence slots: **Name** (police identify a crewman),
**Method** (a repeated criminal method), **Place** (a front, safehouse, or
route). Missing the Door usually adds one Case card. When all three slots
fill, Nico launches **Friendly Raid** as the next mandatory operation. If
Friendly Raid fails, Brooklyn is lost.

## 13. Contacts

Limited, named, practical. Each has one favor, one strain limit, one burn
condition: Tommy Vescari (dock foreman), Ada Coyle (precinct clerk), Alma
Russo (union organizer), Frank Lasky (Gazette editor), Dr. Ruth Beck
(coroner), the Bookmaker. A contact never becomes passive income.

## 14. Tactics

Draw three before an operation; play up to one per round: False Alarm, Dead
Drop, Clean Collar, Borrowed Badge, Extra Pair of Hands, Black Book, Broken
Watch, Stolen Key, Press Leak, No Witnesses, Double Manifest, Last Call.

## 15. Brooklyn MVP Campaign

Six operation slots; the player usually chooses between two available
operations.

| Act | Content |
|---|---|
| Opening | Docks Shipment / Union Payroll |
| Middle I | Precinct Bluebook / Funeral Cover-Up |
| Middle II | Friendly Raid or a retaliation operation |
| Finale | Charity Gala |

## 16. Final Victory and Defeat

**Victory**: Brooklyn falls when the player completes Charity Gala and
secures Dirt + Door, or Score + Dirt while holding "False Legitimacy" or two
Public Cracks. A Perfect Job at the Gala is the strongest borough victory.

**Defeat**: Friendly Raid fails after a full Case File; all made men are
unavailable; Charity Gala ends with only Score or only Door; or Nico secures
his own final public operation uncontested. Defeat shows *how* Nico kept
Brooklyn.

## 17. UI Specification

The Score / Dirt / Door front cards take 60–70% of the screen. Crew role
assignment 15–20%; Nico status 10–15%; Cracks/Scars/tactics 10–15%.

- **Header**: operation title, round "1 of 2", objective, Nico Priority,
  Case File icons.
- **Center**: three front cards (type icon, title, location, objective,
  Defense, stationed asset, Face Effect, visible risk, state).
- **Bottom**: crew cards (portrait, die, specialty, Scars, role) dragged into
  Face / Hand / Cover.
- **Left**: Nico panel — portrait, priority, assets and their reach,
  committed response. Responses should read as movement, not only text.
- **Right**: consequences — active Cracks, Scars, Case File, the consequence
  if the Door is missed, tactic cards.
- **Main action**: COMMIT THE CON, with a concise preview of the likely
  round.

## 18. Technical Architecture

Engine modules: `operation.ts`, `operationResolver.ts`, `operationContent.ts`,
`nicoAi.ts`, `campaignState.ts`, `scars.ts`, `cracks.ts`, `caseFile.ts`,
`tactics.ts` (+ tests). UI: `OperationScreen.tsx`, `FrontCard.tsx`,
`CrewCard.tsx`, `RoleAssignmentStrip.tsx`, `NicoPanel.tsx`,
`ConsequencePanel.tsx`.

Retired from Borough gameplay: map movement, claim values, Grip, majority
control, map rackets, zone-grid victory, move-triggered encounters. Kept and
adapted: made men, Muscle/Bribe/Bootleg/Wild, small dice modifiers, injuries,
encounter combat, family identity, tactic cards, Nico progression.

State machine: BRIEFING → PREP → ROLL → ASSIGN → FACE_RESOLVE →
NICO_RESPONSE → HAND_RESOLVE → COVER_RESOLVE → NICO_ESCALATION →
NEXT_ROUND → OPERATION_OUTCOME → AFTERMATH.

## 19. Nico Response Logic

Deterministic and readable in the MVP. Priority order:

1. Protect the operation-specific Nico Priority
2. Prevent Dirt if it creates a Public Crack
3. Prevent Score if it is high-value
4. Close Door if the player has secured Score + Dirt
5. Target known crew Scar / reputation

Ties break on Nico Read. No hidden random behavior; randomness can arrive
later through named lieutenant personalities.

## 20. Docks Shipment — MVP Greybox

| Front | Score: Cargo Bay | Dirt: Records Office | Door: Truck Lane |
|---|---|---|---|
| Objective | Secure marked weapons crate | Secure Nico's signed manifest | Escape before Harlow closes it |
| Defense | 3 | 2 | 2 |
| Asset | Warehouse Guard | Records Clerk | Sgt. Harlow |
| Face Effect | Cargo Bay becomes Open; Guard must respond or cargo route breaks | Clerk must secure documents or records become exposed | Police attention shifts; truck lane temporarily open |
| Risk | Hand may be injured if contested | Manifest destroyed if not covered after Nico responds | Case File card if Door is missed |
| Reward | +2 Weapons | Crack: Open Warehouse | No escape Scar |

Escalation: round 1 — the courier moves cargo closer to the warehouse
(Cargo Bay +1 Defense); round 2 — the warehouse seals.

Intended shape: round one, a Muscle Face at Cargo Bay draws the Guard while
the Hand lifts the manifest. Round two, the Face works the Door while the
Hand goes for the guns; Nico must choose between Truck Lane, the manifest,
and the cargo. Likely result: Score + Dirt with the Door missed — weapons and
"Open Warehouse", paid for with a Wound or a Case File card.

## 21. Balance Targets

Normal operation 5–8 min (2 rounds); major 8–12 min. Three fronts, three
Nico assets, three crew actions and at most one tactic per round. Max three
active Cracks, two Scars per crewman. Campaign 35–55 min. Perfect Job in
10–20% of successful runs.

Non-dominance: every action type viable in every role; Face valuable even
ignored; Hand not always on Score; Door attractive; Dirt worth sacrificing
Score for sometimes; Score + Dirt tempting but painful; Nico unable to always
defend the same front; no crewman the obvious default Face.

## 22. MVP Acceptance Tests

**Gameplay**: players understand the Dirty Three without tutorial text, can
explain Nico's move, predict two outcomes before committing, debate
Score + Door vs Score + Dirt; missing the Door hurts without ending the run;
Dirt feels valuable without cash; the Face feels useful; all three crewmen
matter in both rounds.

**Technical**: deterministic resolution from visible state; front states
update correctly; Nico response readable; Scars persist into a second
operation; Cracks alter a second operation; Case File cards trigger
correctly; combat can launch from a guarded front and return a front result.

## 23. Out of Scope for MVP

No borough map, territory control, rackets, open-world movement, long-term
deckbuilding, more than three active contacts, more than six operations,
dialogue trees, procedural city, second rival Capo, multiplayer, save system,
voice acting, or second borough — until the Docks greybox works.

## 24. Final Design Statement

Five Families is not about owning Brooklyn street by street. It is about
forcing Nico to defend the wrong thing. Every operation asks: *Do you take
the Score? Do you get the Dirt? Or do you make sure your people reach the
Door?* The player normally gets two. The third is what makes the next
operation harder, richer, and more personal.
