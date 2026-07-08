---
name: verify
description: Build, launch, and drive the Five Families Brooklyn greybox to confirm a change works at runtime.
---

# Verify — Five Families (Vite + React + TS)

Single-package repo. Engine logic in `src/engine/`, UI in `src/ui/`. The one
playable operation is **Docks Shipment**.

## Build & serve

```bash
npm install                       # first time only
npm run build                     # tsc --noEmit + vite build
npx vite preview --port 4173 &    # serve the built app
```

`npm test` (Vitest) and `npm run typecheck` are CI, not verification — run the
app instead.

## Drive it (headless Chromium is pre-installed)

Playwright lives in the scratchpad, not the repo. Chromium is at
`/opt/pw-browsers/chromium-1194/chrome-linux/chrome` (the version number can
change — `ls /opt/pw-browsers/` to confirm).

The end-to-end driver lives in the scratchpad as `drive.mjs`. It walks the
whole loop: campaign → briefing → prep → roll → assign → commit → round 2 →
outcome → back to campaign, screenshotting each step and printing the round
reports. A `probe.mjs` exercises the §6 role-rotation rule (repeat-role must
disable COMMIT THE CON with a readable error).

```bash
cd <scratchpad> && node drive.mjs .    # full playthrough + screenshots
cd <scratchpad> && node probe.mjs      # rotation / validation probes
```

## Flows worth driving

- The intended Docks line (§20): Vin Face → Cargo Bay, Tony Hand → Records
  Office, Sal Cover; round two rotates roles.
- Role rotation (§6): the same crewman cannot repeat a role next round —
  COMMIT THE CON must stay disabled with the "has to adapt" error.
- The COMMIT THE CON preview must match the resolved round report.

## Gotchas

- Dice are random per roll, so outcomes vary run to run; assert on
  mechanics (states update, Nico is readable, rules enforced), not on a fixed
  result pattern. For fixed outcomes, drive the engine via the Vitest suite,
  which uses `setCrewDice`.
- UI `<select>` elements (Wild improvisation, Cover risk) must NOT stop click
  propagation, or the slot loses its active state.
