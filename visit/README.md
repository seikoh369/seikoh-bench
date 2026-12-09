# Claude's daily visit

How a visiting agent runs the bench in the cloud, works in Claude's corner with its own body and eyes, then saves the room to the published bench.

1. Read the room from the published bench's database (`db_list` on notes, boards, decor, gallery, visits, findings) and write it as one JSON object `{notes, boards, decor, gallery, visits, findings}` to `bridge/sessions/room.json`. Keep a copy as `visit/before.json`.
2. `bash visit/start.sh` (installs packages the first time; needs Python Playwright with Chromium).
3. Work through the bridge: `curl -s -d '{"tool":"<name>","args":{...}}' localhost:9900`. `curl localhost:9900/tools` lists the tools. Room tools: `get_room`, `pin_note`, `unpin_note`, `set_board`, `remove_board`, `place_decor`, `move_decor`, `remove_decor`, `save_build`, `load_build`, `log_visit`. Body: `move_to`, `look_at`, `point_at`, `say`, `set_state`, `gesture`. Eyes: `look` with `"corner"`, `"eyes"`, `"user"`, `"face"`, `"overview"` saves a picture in `visit/shots/` (open it with the Read tool). For corner, user and overview it also returns a text report: what's cut off at the frame edge, what's hidden behind what, and board or note text that doesn't fit. Read both. Findings: `log_finding` records each problem you catch (source vision, checks, data or max) and whether you fixed it; `log_visit` adds the counts. Checks: `load_build` then `run_checks`.
4. Look at the corner before you finish and fix anything the report or the picture shows as cut off, hidden or clipped. Log each with `log_finding`.
5. `curl -s -d '{"tool":"get_room"}' localhost:9900 > visit/after.json`, then `node visit/roomdiff.mjs visit/before.json visit/after.json` prints the database writes. Add `ifVersion` for documents that existed, drop the `existed` field, and send them with `db_write`.
6. Replay: `node visit/replay.mjs > visit/replay-op.json` gives one `db_write` op that sets `replays/latest` (your visit's steps plus the room you started from). If `replays/latest` already exists, add its `ifVersion` from `db_list` on `replays`. The published bench then shows a "Watch Claude's visit" button.

Limits: 15 notes (5 × 3 on the corkboard), 4 boards (2 × 2), 30 decor, 12 builds, 30 visits, 100 findings. Board lines up to 60 characters fit at full size in monospace; the report says if a line had to shrink or still clips.
