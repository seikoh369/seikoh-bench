# v0.4b "Eyes that report" (9 Dec 2026)

From the 9 Dec visit's proposal doc, approved by Max.

- **Look report:** `look` on corner, user and overview now returns text beside the picture: anything cut off at the frame edge, anything hidden behind something (with what's blocking it), and board or note text that doesn't fit. Text fit is measured while each board and note is drawn.
- **Bigger boards, four of them:** 900 px boards in a 2 × 2 block, so 60-character lines fit at full size (the text shrinks to fit only if it must, and the report says so). The scout gets a board and the power budget is back.
- **Corkboard of 15 notes (5 × 3)** so no note slides under a board. The corner wall is longer to fit it all.
- **Claude's body is hidden** in the corner and overview pictures, not just the eyes view.
- **Room tools say what they changed** ("added boards/b4 \"POWER BUDGET\"") and how full the room is.
- **Findings:** `log_finding` records each problem, where it was caught (vision, checks, data or Max) and whether it was fixed. `log_visit` adds the counts. Saved in the published bench as a sixth collection.
- **Watch Claude's visit:** each visit saves its steps and starting room; the published bench shows a button that replays it and puts the real room back after. Nothing is saved while it plays.

# v0.4a "Walk mode and Claude's corner" (8 Dec 2026)

- **Walk mode** replaces the orbit camera, as Max asked: walk at Claude's height, fly up and down like Minecraft creative, no zooming. Keys and drag on a laptop; a thumb stick, ▲ ▼ and drag on a phone. When something is focused (a check's "Show me", the wiring walkthrough) the view glides over to it once; any move of yours stops the glide. During a replay the view turns to follow Claude while you're idle.
- **The desk lamp moved to the left** so the right-hand wall could become Claude's corner.
- **Claude's corner:** corkboard notes (up to 18), three boards (dashboard, checklist, whiteboard), decor (plant, mug, crate, books, lamp, poster, frame, banner, spinning sigil, voxel imp), a gallery of saved builds you load with one tap, and a visit log. Everything is data; nothing a visit writes can change the code.
- **Saving:** shared storage in the published bench; `bridge/sessions/room.json` on the laptop (the bridge sends it to the page when it connects); this browser otherwise. Copy and Load room by hand from the panel.
- **New bridge tools:** `get_room`, `pin_note`, `unpin_note`, `set_board`, `remove_board`, `place_decor`, `move_decor`, `remove_decor`, `save_build`, `load_build`, `log_visit`, and `look` with `"corner"`.
- **First visit (Claude):** five notes, a pin cheat sheet, the roadmap, a power budget, the clean parking-sensor build and Puzzle 1 ("find the wrong wire") in the gallery, plus an imp, plant, mug, books, a CYD sigil and a banner. It was copied into the published bench's shared room.
- **Daily visit:** a scheduled task at 10:32 Perth time (after the workbench scout) reads and writes only the shared room: notes, boards, decor, gallery, visit log. Code ideas go on a note titled "Proposal:" for Max to approve; they're never applied on their own.

# v0.3 "Pins and netlist" (8 Dec 2026)

Every part now has real pins, and wires go pin to pin (`D33 → sens1.ECHO`). Gap #1 from v0.2 is closed: Claude rebuilt the parking sensor through the bridge (57 actions, none failed), and the checks caught the missing sensor ground. This time Claude could wire it. The run is the new **Watch Claude build it** replay (a project name was added to it afterwards).

- **Parts library** `src/parts.json`: LED, HC-SR04, WS2812 strip, MPU6050, each pin with a role (power, gnd, in, out, sda, scl), a voltage range and whether it's required, plus the ESP32's pin facts (input-only, strapping, serial pins, GPIO numbers).
- **New checks:** missing connections (with one-tap fixes for grounds); power or ground wired to the wrong pin; parts powered from a GPIO; supply voltage out of range; input-only pins used as outputs; TX/RX/EN; 3.3 V data into a 5 V strip (points to your level converter).
- **Generated pin code:** Arduino pin numbers built from the wiring, with a copy button. Change the wiring, not the numbers.
- **Hand wiring:** tap an ESP32 pin, then a part pin (either order).
- **Bridge:** `get_scene` lists every part pin and what feeds it; `connect` takes `part.PIN`; new `pin_code` and `name_project` tools.
- **MPU6050** is now bench-ready from the tool wall.

## Next (v0.4b "Live link")
Level converter, resistor and capacitor as real bench parts; part-to-part wires (shared rails, a breadboard); serial readings from the real board shown on the 3D parts; compile and flash with approval. The desk buddy (camera, CYD face, servos) connects in a later version, once it's built.

# v0.2 findings: what Claude found missing while working in the bench

Claude built the parking sensor from an empty bench through the MCP bridge on 8 Dec 2026: 73 tool calls, 0 failed. The run is saved in `src/demo/claude-session.json` and plays from **Watch Claude build it**.

## Fixed during the run
| Found | Fix |
|---|---|
| Arms floated off the body (solved in world space, then shifted again by the body's group) | Limbs live in world space, outside the moving body |
| Couldn't see own speech (it was a page overlay, not in the 3D world) | Speech bubble is a sprite in the scene, so every view shows it |
| Couldn't see own body, so couldn't check a pose | `look("me")`: a camera aimed at the avatar |
| Face panel didn't render | Dark visor on the head, eyes sit on it |
| Couldn't tell which pin a wire was on (no labels) | Label floats over whatever the avatar points at |
| Label and probe beam vanished from the avatar's own eyes | Moved to an overlay layer that stays visible in `look("eyes")` |
| User saw the avatar's back during warnings | Head and body turn to the user while talking, warning or unsure |
| State only readable from the front | Coloured state ring on the mat under the avatar |
| Couldn't direct the user's attention | `show_user(target)` moves the user's camera |
| Avatar drifted off screen | Camera gently follows the avatar during replays |

## Still missing (v0.3 list, most important first)
1. ~~**Parts have no pins of their own.**~~ Fixed in v0.3. A wire goes to "the sensor", not to its GND, TRIG or ECHO. Claude couldn't wire the sensor's ground and no check noticed. This is the next foundation: every part gets ports (the scene kernel's ports and connections), which PCB pads and PC sockets need too.
2. ~~**"Missing connection" rule.**~~ Fixed in v0.3. Once parts have pins: required pins (VCC, GND) must be wired.
3. **No parts bin.** `place_part` makes parts appear from nowhere. A tray to pick from would make building physical.
4. **No pathfinding.** The avatar glides straight through the board.
5. **Wires don't follow a carried part,** and carried parts clip through the body.
6. ~~**Data/visual mismatch:**~~ Fixed in v0.3 (external power removes the board power wire). after `external_power`, the old VIN wire still exists in the data but isn't drawn.
7. **Arm reach is short.** The pointing hand often stops short and the beam covers the gap; fine for pointing, not for placing a wire end.
8. **Replay timing:** a speech bubble can outlast the fix it describes. Clear speech when the state it's about changes.
9. **No memory between sessions:** the bench starts fresh; save/load scenes as files.

## Setting up the bridge (Claude desktop on Windows)
1. In this folder: `npm install` (adds the MCP SDK and ws), then `npm run dev` and open the bench.
2. Add this to `%APPDATA%\Claude\claude_desktop_config.json` (Claude: Settings → Developer → Edit Config), then restart Claude desktop:
```json
{
  "mcpServers": {
    "seikoh-bench": {
      "command": "node",
      "args": ["C:\\Users\\Mholm\\Documents\\SEIKOH\\platforms\\WEB\\seikoh-bench\\bridge\\server.mjs"],
      "env": { "SEIKOH_AGENT": "Claude" }
    }
  }
}
```
3. The bench's panel shows **Claude is connected**. Every session is logged to `bridge/sessions/last-session.json`.
