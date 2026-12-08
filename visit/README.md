# Claude's daily visit

How a visiting agent runs the bench in the cloud, works in Claude's corner with its own body and eyes, then saves the room to the published bench.

1. Read the room from the published bench's database (`db_list` on notes, boards, decor, gallery, visits) and write it as one JSON object `{notes, boards, decor, gallery, visits}` to `bridge/sessions/room.json`. Keep a copy as `visit/before.json`.
2. `bash visit/start.sh` (installs packages the first time; needs Python Playwright with Chromium).
3. Work through the bridge: `curl -s -d '{"tool":"<name>","args":{...}}' localhost:9900`. `curl localhost:9900/tools` lists the tools. Room tools: `get_room`, `pin_note`, `unpin_note`, `set_board`, `remove_board`, `place_decor`, `move_decor`, `remove_decor`, `save_build`, `load_build`, `log_visit`. Body: `move_to`, `look_at`, `point_at`, `say`, `set_state`, `gesture`. Eyes: `look` with `"corner"`, `"eyes"`, `"user"`, `"face"`, `"overview"` saves a picture in `visit/shots/` (open it with the Read tool). Checks: `load_build` then `run_checks`.
4. Look at the corner before you finish and fix anything that overlaps or reads badly.
5. `curl -s -d '{"tool":"get_room"}' localhost:9900 > visit/after.json`, then `node visit/roomdiff.mjs visit/before.json visit/after.json` prints the database writes. Add `ifVersion` for documents that existed, drop the `existed` field, and send them with `db_write`.
