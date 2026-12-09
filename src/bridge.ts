// Browser side of the agent bridge. The local MCP server (bridge/server.mjs) forwards an AI's
// tool calls here over a websocket; we run them through the same kernel the user's clicks use.
import type { Kernel, Command } from './state';
import { CommandError, WALL, PARTS } from './state';
import type { Bench } from './bench';
import { runChecks, pinCode } from './rules';

export type BridgeStatus = 'off' | 'waiting' | 'connected';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export function describe(k: Kernel) {
  const s = k.state;
  return {
    project: s.project, board: s.board.name, power: s.power.label,
    parts: s.parts.map(p => ({ id: p.id, type: p.type, name: p.name, at: p.pos, mA: p.mA, supply: p.supply ?? 'board',
      pins: PARTS[p.type].pins.map(pin => ({ pin: `${p.id}.${pin.id}`, role: pin.role, required: !!pin.required, wiredFrom: s.wires.find(w => w.to === `${p.id}.${pin.id}`)?.from ?? null })) })),
    partTypes: Object.fromEntries(Object.entries(PARTS).map(([t, d]) => [t, d.pins.map(p => `${p.id}:${p.role}`).join(' ')])),
    wires: s.wires.map(w => ({ id: w.id, from: w.from, to: w.to, resistor: w.resistor, divider: w.divider })),
    avatar: s.avatar,
    max: { pointingAt: s.user.pointAt, lastQuestion: s.user.question || null },
    room: { notes: s.room.notes.map(n => `${n.id}: ${n.title}`), boards: s.room.boards.map(b => `${b.id}: ${b.title} (${b.kind})`), decor: s.room.decor.map(d => `${d.id} ${d.kind} at ${d.x},${d.z}`), gallery: s.room.gallery.map(g => `${g.id}: ${g.name}`), lastVisit: s.room.visits[s.room.visits.length - 1] ?? null, findings: s.room.findings.length },
    toolWall: WALL.map(w => ({ id: w.id, name: w.name, kind: w.kind, status: w.status, specs: w.specs, benchReady: !!w.bench })),
    layout: 'Tool wall (Max\'s real gear) hangs on the back wall at z=-8.8; stand near an item with move_to {near:"wall:<id>"}. Mat spans x,z -7..7. ESP32 board sits at the centre (x -2.6..2.6, z -1.4..1.4). Pin rows: top edge z=-1.2, bottom edge z=+1.2. Keep parts at least 1.8 from the board centre line.',
  };
}

export async function execute(k: Kernel, bench: Bench, tool: string, args: any, who: string): Promise<{ text: string; image?: string }> {
  const run = (c: Command) => k.run(c, who);
  switch (tool) {
    case 'get_scene': return { text: JSON.stringify(describe(k), null, 1) };
    case 'run_checks': {
      run({ cmd: 'write', on: true }); await sleep(900);
      const r = runChecks(k.state); run({ cmd: 'write', on: false });
      return { text: r.map(x => `[${x.level.toUpperCase()}] ${x.check}: ${x.title}${x.detail ? ' — ' + x.detail : ''}${x.fix ? ` (fix: ${x.fix.action} ${x.fix.target})` : ''}`).join('\n') };
    }
    case 'look': {
      const v = args.view ?? 'eyes'; const rep = args.report ?? ['corner', 'user', 'overview'].includes(v);
      const image = bench.look(v, 768, 480, rep); return { text: `View: ${v}${bench.lastReport ? '\n' + bench.lastReport : ''}`, image };
    }
    case 'undo': k.undo(who); return { text: 'Undone.' };
    case 'pin_code': return { text: pinCode(k.state) };
    case 'get_room': return { text: JSON.stringify(k.state.room, null, 1) };
    case 'wait_for_max': { // the event feed: resolves when Max points at or asks about something
      const since = k.state.user.at; const t0 = performance.now(); const limit = Math.min(60, args.seconds ?? 30) * 1000;
      while (performance.now() - t0 < limit) { if (k.state.user.at !== since) { const u = k.state.user; const w = u.pointAt ? WALL.find(x => x.id === u.pointAt) : null; return { text: `Max ${u.pointAt ? `is pointing at ${u.pointAt}${w ? ` (${w.name} — ${w.status}; ${w.specs})` : ''}` : 'stopped pointing'}${u.question ? `. He asks: "${u.question}"` : ''}` }; } await sleep(150); }
      return { text: 'Nothing from Max yet.' };
    }
    case 'show_user': run({ cmd: 'focus', target: args.target ?? null }); if (!args.target) bench.resetView(); await sleep(1200); return { text: args.target ? `The user's camera is on ${args.target}.` : "The user's view is reset." };
  }
  const roomBefore = k.state.room;
  try { run({ cmd: tool, ...args } as Command); }
  catch (e) { if (e instanceof CommandError) throw e; throw new CommandError(String(e)); }
  if (k.state.room !== roomBefore) { // room tools answer with what changed in the room
    const out: string[] = [];
    for (const c of ['notes', 'boards', 'decor', 'gallery', 'visits', 'findings'] as const) {
      const was = new Map((roomBefore[c] as { id: string }[]).map(x => [x.id, JSON.stringify(x)])), now = (k.state.room[c] as { id: string; title?: string; name?: string }[]);
      for (const x of now) { if (!was.has(x.id)) out.push(`added ${c}/${x.id}${x.title ? ` "${x.title}"` : x.name ? ` "${x.name}"` : ''}`); else if (was.get(x.id) !== JSON.stringify(x)) out.push(`updated ${c}/${x.id}`); }
      const ids = new Set(now.map(x => x.id)); for (const id of was.keys()) if (!ids.has(id)) out.push(`removed ${c}/${id}`);
    }
    const r = k.state.room;
    return { text: `OK. ${out.join(', ') || 'no change'}. Room: ${r.notes.length}/15 notes, ${r.boards.length}/4 boards, ${r.decor.length}/30 decor, ${r.gallery.length}/12 builds, ${r.findings.length} findings.` };
  }
  // let the body finish moving so a following look() shows the result
  if (tool === 'move_to') { const t0 = performance.now(); while (performance.now() - t0 < 9000) { const p = bench.avatar.root.position, g = k.state.avatar.pos; if (Math.hypot(p.x - g[0], p.z - g[1]) < 0.06) break; await sleep(80); } }
  else if (['point_at', 'look_at', 'gesture', 'put_down'].includes(tool)) await sleep(700);
  else if (tool === 'pick_up') await sleep(1100);
  return { text: 'OK. ' + summarise(k) };
}

const summarise = (k: Kernel) => `Parts: ${k.state.parts.map(p => p.id).join(', ') || 'none'}. Wires: ${k.state.wires.map(w => `${w.id} ${w.from}->${w.to}${w.resistor ? ` (${w.resistor}Ω)` : ''}${w.divider ? ' (divider)' : ''}`).join(', ') || 'none'}. Avatar at ${k.state.avatar.pos.map(n => n.toFixed(1)).join(',')}${k.state.avatar.holding ? ', holding ' + k.state.avatar.holding : ''}.`;

let liveWs: WebSocket | null = null;
export const sendRoom = (room: unknown) => { try { if (liveWs?.readyState === 1) liveWs.send(JSON.stringify({ roomSave: room })); } catch {} };

export function connectBridge(k: Kernel, bench: Bench, onStatus: (s: BridgeStatus, agent?: string) => void, onRoom?: (room: any) => void, url = 'ws://localhost:8765') {
  let agent = 'AI';
  const open = () => {
    let ws: WebSocket;
    try { ws = new WebSocket(url); } catch { onStatus('off'); return; }
    ws.onopen = () => { onStatus('waiting'); liveWs = ws; ws.send(JSON.stringify({ hello: 'seikoh-bench', version: '0.4' })); };
    ws.onclose = () => { onStatus('waiting'); setTimeout(open, 3000); };
    ws.onmessage = async ev => {
      const m = JSON.parse(String(ev.data));
      if (m.room !== undefined) { onRoom?.(m.room); return; }
      if (m.agent) { agent = m.agent; onStatus('connected', agent); return; }
      try { const r = await execute(k, bench, m.tool, m.args ?? {}, agent); ws.send(JSON.stringify({ id: m.id, ok: true, ...r })); }
      catch (e: any) { ws.send(JSON.stringify({ id: m.id, ok: false, text: e?.message ?? String(e) })); }
    };
  };
  open();
}
