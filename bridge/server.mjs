#!/usr/bin/env node
// SEIKOH Bench agent bridge — a local MCP server.
// An AI (Claude desktop, or any MCP client) calls these tools; they are forwarded over a
// websocket to the SEIKOH Bench page (npm run dev), which runs them with the AI's own body.
// stdout is the MCP channel: log only to stderr.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer } from 'ws';
import { z } from 'zod';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.SEIKOH_BRIDGE_PORT ?? 8765);
const AGENT = process.env.SEIKOH_AGENT ?? 'Claude';
const here = dirname(fileURLToPath(import.meta.url));
const log = (...a) => console.error('[SEIKOH bridge]', ...a);
console.error(`[SEIKOH bridge] the imp opens the gate on ws://localhost:${PORT} for ${AGENT}. NO GODS, ONLY PINS.`);

// ---- websocket to the bench page ----
let page = null, seq = 0; const pending = new Map();
const session = { agent: AGENT, started: new Date().toISOString(), calls: [] };
const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT });
wss.on('connection', ws => {
  page = ws; log('bench connected');
  ws.send(JSON.stringify({ agent: AGENT }));
  const roomFile = join(here, 'sessions', 'room.json');
  try { if (existsSync(roomFile)) ws.send(JSON.stringify({ room: JSON.parse(readFileSync(roomFile, 'utf8')) })); } catch (e) { log('room.json unreadable', e.message); }
  ws.on('message', d => { const m = JSON.parse(String(d));
    if (m.roomSave) { try { mkdirSync(join(here, 'sessions'), { recursive: true }); writeFileSync(join(here, 'sessions', 'room.json'), JSON.stringify(m.roomSave, null, 1)); } catch (e) { log('room save failed', e.message); } return; }
    const p = pending.get(m.id); if (p) { pending.delete(m.id); p(m); } });
  ws.on('close', () => { if (page === ws) page = null; log('bench disconnected'); });
});

function call(tool, args = {}, timeoutMs = 20000) {
  if (!page) return Promise.resolve({ ok: false, text: 'SEIKOH Bench is not open. Start it with `npm run dev` in the seikoh-bench folder and open http://localhost:5173 — the bench connects here by itself.' });
  const id = ++seq; const t = Date.now();
  return new Promise(res => {
    const timer = setTimeout(() => { pending.delete(id); res({ ok: false, text: 'The bench did not answer in time.' }); }, timeoutMs);
    pending.set(id, m => {
      clearTimeout(timer); res(m);
      if (tool !== 'look' && tool !== 'get_scene' && tool !== 'run_checks') session.calls.push({ t, tool, args, ok: m.ok });
      else session.calls.push({ t, tool, args });
      try { mkdirSync(join(here, 'sessions'), { recursive: true }); writeFileSync(join(here, 'sessions', 'last-session.json'), JSON.stringify(session, null, 1)); } catch {}
    });
    page.send(JSON.stringify({ id, tool, args }));
  });
}
const reply = m => {
  const content = [{ type: 'text', text: m.text ?? '' }];
  if (m.image) content.push({ type: 'image', data: m.image.split(',')[1], mimeType: 'image/jpeg' });
  return { content, isError: !m.ok };
};

// ---- MCP tools ----
const server = new McpServer({ name: 'seikoh-bench', version: '0.2.0' });
const T = (name, description, inputSchema, fn) => server.registerTool(name, { description, inputSchema }, async args => reply(await (fn ? fn(args) : call(name, args, name === 'wait_for_max' ? 70000 : 20000))));
const target = z.union([z.string(), z.tuple([z.number(), z.number(), z.number()])]).nullable()
  .describe('What to aim at: a part id (e.g. "led1"), an ESP32 pin (e.g. "D18", "VIN", "GND"), a wire id ("w2"), "board", "user", a point [x,y,z], or null to stop');

// seeing
T('get_scene', 'Read the whole bench as JSON: parts, wires, your avatar, the tool wall (Max\'s real gear), what Max is pointing at, and the layout. Start here.', {});
T('wait_for_max', 'Wait (up to N seconds) until Max points at something or asks a question in the bench, then tell you what and where. Use this to respond to him like someone in the room.', { seconds: z.number().optional() });
T('look', 'See the bench as an image, with a report of anything cut off, hidden behind something, or with text that does not fit. "eyes" = from your own head, at whatever you are looking/pointing at. "user" = exactly what the user sees. "me" = a camera on your own body, to check your pose. "face" = a close-up of your own face, to check your expression. "corner" = Claude\'s corner (notes, boards, decor). "overview" = top-down.', { view: z.enum(['eyes', 'user', 'me', 'face', 'corner', 'overview']).optional(), report: z.boolean().optional().describe('add a text report of what is cut off, hidden or clipped (default on for corner, user and overview)') });
T('show_user', "Move the user's camera to something you want them to see (a part, pin or wire id), or null to reset their view.", { target: z.string().nullable() });
T('run_checks', 'Run the pre-flight checks (power budget, voltage levels, per-pin current, pin use, battery, polarity). Your avatar writes them in its notebook.', {});
// building
T('place_part', 'Place a new part on the mat. Types: led, sensor5v (HC-SR04), ledstrip (WS2812 x10), mpu6050.', { type: z.enum(['led', 'sensor5v', 'ledstrip', 'mpu6050']), x: z.number(), z: z.number(), id: z.string().optional(), name: z.string().optional() });
T('move_part', 'Move a part to a new spot on the mat.', { id: z.string(), x: z.number(), z: z.number() });
T('remove_part', 'Remove a part (and its wires).', { id: z.string() });
T('connect', 'Run a wire from an ESP32 pin (e.g. D25, VIN, 3V3, GND, GND2) to a part pin written "part.PIN" (e.g. sens1.ECHO, led1.A, strip1.GND). get_scene lists every part pin and what it is wired to.', { from: z.string(), to: z.string(), color: z.string().optional() });
T('pin_code', 'Get the Arduino pin numbers generated from the current wiring.', {});
T('disconnect', 'Remove a wire by id.', { wire: z.string() });
T('add_resistor', 'Put a resistor in series on a wire.', { wire: z.string(), ohms: z.number() });
T('add_divider', 'Put a 1k/2k voltage divider on a wire (5 V signal down to 3.3 V).', { wire: z.string() });
T('external_power', "Power a part from its own 5 V supply instead of the board's VIN.", { part: z.string() });
T('take_from_wall', 'Take a bench-ready item from the tool wall and put it on the mat (e.g. item "wall:ledstrip").', { item: z.string(), x: z.number(), z: z.number() });
T('clear', 'Empty the bench (keeps you).', {});
T('name_project', 'Give the current build a name (shown in the generated pin code).', { name: z.string() });
T('load_sample', 'Load the sample parking-sensor project (wired with mistakes on purpose).', {});
T('undo', 'Undo the last change.', {});
// Claude's corner (the room). Decor goes off the cutting mat; the corner is around x 8.5–11, z −8…3.
T('get_room', 'Read the whole room: notes, boards, decor, the gallery of saved builds and the visit log.', {});
T('pin_note', 'Pin a note on the corkboard in Claude\'s corner (max 15). Give an id to replace an existing note.', { title: z.string(), text: z.string(), color: z.enum(['peach', 'yellow', 'blue', 'green', 'pink']).optional(), id: z.string().optional() });
T('unpin_note', 'Take a note off the corkboard.', { id: z.string() });
T('set_board', 'Put up or replace a board on the corner wall (max 4, 2 × 2 beside the corkboard): dashboard (glowing screen), checklist (lines starting "[ ]" or "[x]"), whiteboard. Up to 8 lines of 60 characters.', { title: z.string(), kind: z.enum(['dashboard', 'checklist', 'whiteboard']), lines: z.array(z.string()), id: z.string().optional() });
T('remove_board', 'Take a board down.', { id: z.string() });
T('place_decor', 'Place decor off the cutting mat: plant, mug, crate, books, lamp, poster, frame, banner (text), sigil (spinning SEIKOH sigil; text = CYD, CODE, E-PAPER, APPS, WEB or LCD), imp (voxel statue).', { kind: z.enum(['plant', 'mug', 'crate', 'poster', 'banner', 'sigil', 'imp', 'lamp', 'frame', 'books']), x: z.number(), z: z.number(), rot: z.number().optional(), scale: z.number().optional(), color: z.string().optional(), text: z.string().optional() });
T('move_decor', 'Move a piece of decor.', { id: z.string(), x: z.number(), z: z.number(), rot: z.number().optional() });
T('remove_decor', 'Remove a piece of decor.', { id: z.string() });
T('save_build', 'Save the current bench build to the gallery so Max can load it with one tap.', { name: z.string() });
T('load_build', 'Load a saved build from the gallery onto the bench.', { id: z.string() });
T('log_finding', 'Record a problem you found: where you caught it (vision = you saw it in a look, checks = run_checks, data = the JSON, max = Max told you), what it was, and whether you fixed it. log_visit adds the counts.', {
  source: z.enum(['vision', 'checks', 'data', 'max']),
  kind: z.enum(['clipped', 'hidden', 'overlap', 'wiring', 'power', 'pin', 'other']),
  target: z.string().describe('e.g. "room:b3", "led1", "w5"'),
  what: z.string().describe('one line, up to 140 characters'),
  fixed: z.boolean(),
});
T('log_visit', 'Write the visit log entry: what you did, why, and what you left for Max. Do this at the end of every visit.', { summary: z.string() });
// the body
T('move_to', 'Walk (hover) to a spot. Give x and z, or near = a part/pin/wire id to stand within arm\'s reach of it.', { x: z.number().optional(), z: z.number().optional(), near: z.string().optional() });
T('look_at', 'Turn your head (and eyes) to something.', { target });
T('point_at', 'Point at something with your right hand and probe beam. null to lower the hand.', { target });
T('pick_up', 'Reach for a part and carry it in your right hand. Move near it first.', { part: z.string() });
T('put_down', 'Put the carried part down at a spot on the mat.', { x: z.number(), z: z.number() });
T('gesture', 'Body language: explain (open palms), shrug, stop (raised hand), think (hand to chin), wave, count (hold up n fingers), none.', { name: z.enum(['none', 'explain', 'shrug', 'stop', 'think', 'wave', 'count']), count: z.number().int().min(1).max(4).optional() });
T('say', 'Say something — shown in a speech bubble at your head. Empty string to stop talking.', { text: z.string() });
T('set_state', 'Show your state on your face and posture. Use "unsure" whenever you are not certain and "warning" for anything that could damage parts or hurt someone.', { state: z.enum(['idle', 'listening', 'thinking', 'working', 'explaining', 'unsure', 'warning', 'done']) });

await server.connect(new StdioServerTransport());
log('MCP tools ready');
