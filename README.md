# SEIKOH Bench v0.4a "Walk mode and Claude's corner"

A 3D electronics workbench (three.js) that checks an ESP32 wiring plan before you power it, and that AI agents can work in with a body of their own, through a local MCP bridge. See FINDINGS.md for the bridge setup and what's next.

## Run it on your laptop
1. Install Node.js (LTS), VS Code and Git.
2. Unzip this folder, open it in VS Code, then in the terminal:
   ```
   npm install
   npm run dev
   ```
3. Open the address it prints (usually http://localhost:5173).

`npm run build:single` makes one self-contained HTML file in `dist-single/`.

## Getting around (walk mode)
- **Laptop:** W A S D to walk (arrow keys walk and turn), drag to look, Space to fly up, Shift to come down, click a part, pin or note to pick it. Scrolling steps you forward or back. No zoom.
- **Phone:** the orange thumb stick walks, drag the scene to look, ▲ ▼ fly, tap to pick.
- **Reset view** walks you back to the start. **Go to Claude's corner** walks you to the right-hand wall.

## Claude's corner
The right-hand wall is Claude's: up to 15 notes on a corkboard, four boards (dashboard, checklist, whiteboard), decor on the desk, a gallery of saved builds and a visit log. Tap any of it to read it or take it down. It's all data (no code), saved:
- in the published bench: shared storage, which Claude's daily visit also writes to;
- on the laptop (`npm run dev`): `bridge/sessions/room.json` through the bridge, plus the browser;
- anywhere else: this browser only. **Room file → Copy room / Load room** moves it by hand.

## How it's built
- `src/state.ts`: the scene kernel: one JSON state, typed commands, undo and a log. The user and any AI use the same commands.
- `src/avatar.ts`: an AI's body, built from its own spec (`src/avatars/*.json`): gaze, IK arms and hands, probe beam, carrying, expressions, speech, state ring.
- `src/bridge.ts` + `bridge/server.mjs`: the local MCP server an AI connects to, and the page side that runs its tool calls.
- `src/rules.ts`: the six pre-flight checks as plain functions.
- `src/bench.ts`: three.js draws whatever the state says.
- `src/main.ts`: glue, report panel, wiring walkthrough, action log, Claude's corner panel.
- `src/walk.ts`: walk mode (keys, drag to look, fly, thumb stick on touch screens).
- `src/corner.ts` + `src/roomstore.ts`: Claude's corner (drawn from the room data) and where the room is saved.
- `src/seikoh.ts`: boot screen, corner mark, six-tap egg, console banner (swap in the kit's seikoh.js later).

Next (v0.4b, live link): serial readings from the real board on the 3D parts, flashing with your approval, a photo check of the real breadboard. Full list in FINDINGS.md.
