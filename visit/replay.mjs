// Turns this visit's recording (bridge/sessions/last-session.json) into the db_write op for "Watch Claude's visit":
//   node visit/replay.mjs > visit/replay-op.json
// The op sets replays/latest. If that document already exists, add its ifVersion (from db_list on "replays").
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const session = JSON.parse(readFileSync(join(here, '..', 'bridge', 'sessions', 'last-session.json'), 'utf8'));
let startRoom = null; try { startRoom = JSON.parse(readFileSync(join(here, 'before.json'), 'utf8')); } catch {}
const SKIP = new Set(['look', 'get_scene', 'get_room', 'run_checks', 'wait_for_max', 'pin_code', 'show_user']);
const calls = session.calls.filter(c => !SKIP.has(c.tool) && c.ok !== false).slice(0, 300).map(({ t, tool, args }) => ({ t, tool, args }));
const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Perth' }).format(new Date());
const op = { op: 'set', path: 'replays/latest', data: { id: 'latest', date, by: session.agent ?? 'Claude', calls, ...(startRoom ? { startRoom } : {}) } };
console.log(JSON.stringify(op));
console.error(`${calls.length} steps, ${JSON.stringify(op).length} bytes`);
