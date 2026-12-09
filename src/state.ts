import inventory from './inventory.json';
import LIB from './parts.json';

// SCENE KERNEL — one JSON state, changed only by typed commands.
// The user's clicks and any AI agent go through the same `run()`; every command is logged and undoable.

export type PartType = 'led' | 'sensor5v' | 'ledstrip' | 'mpu6050';
export type PinRole = 'power' | 'gnd' | 'in' | 'out' | 'sda' | 'scl';
export type PinSpec = { id: string; label?: string; role: PinRole; required?: boolean; v?: number[]; best?: number; outV?: number; needsResistor?: boolean };
export type PartSpec = { name: string; mA: number; draw: string; dataNeedsHigh?: boolean; pins: PinSpec[] };
export const PARTS = LIB.parts as unknown as Record<PartType, PartSpec>;
export const BOARD_LIB = LIB.board as { id: string; name: string; logicV: number; pinmA: number; power: Record<string, number>; ground: string[]; inputOnly: string[]; strapping: string[]; avoid: string[]; gpio: Record<string, number> };
/** a wire's part end: "led1.A" → { part: 'led1', pin: 'A' } */
export const splitEnd = (to: string) => { const i = to.indexOf('.'); return i < 0 ? { part: to, pin: '' } : { part: to.slice(0, i), pin: to.slice(i + 1) }; };
export const pinSpec = (type: PartType, pin: string) => PARTS[type]?.pins.find(p => p.id === pin);
/** older saves wired to a whole part; pick the pin they meant from the board pin's role */
export function defaultPin(type: PartType, from: string): string {
  const pins = PARTS[type].pins;
  if (BOARD_LIB.ground.includes(from)) return pins.find(p => p.role === 'gnd')!.id;
  if (from in BOARD_LIB.power) return pins.find(p => p.role === 'power')?.id ?? pins[0].id;
  return (pins.find(p => p.role === 'out') ?? pins.find(p => p.role === 'in') ?? pins[0]).id;
}
export type Part = { id: string; type: PartType; name: string; pos: [number, number]; mA: number; outV?: number; supply?: 'board' | 'external' };
export type Wire = { id: string; from: string; to: string; color: string; resistor?: number; divider?: boolean };
export type Target = string | [number, number, number] | null; // part id, pin name, wire id, or a point
export type AgentState = 'idle' | 'listening' | 'thinking' | 'working' | 'explaining' | 'unsure' | 'warning' | 'done';
export type Gesture = 'none' | 'explain' | 'shrug' | 'stop' | 'think' | 'wave' | 'count';
export type Avatar = {
  pos: [number, number]; lookAt: Target; pointAt: Target; holding: string | null;
  state: AgentState; gesture: Gesture; count: number; say: string; writing: boolean;
};
// ---------- Tool wall: Max's real gear, hung on the pegboard ----------
export type WallItem = { id: string; name: string; kind: string; from: string; status: string; specs: string; bench?: PartType; slot: [number, number] };
export const WALL_Z = -8.8;
export const WALL: WallItem[] = (inventory.items as Omit<WallItem, 'slot'>[]).map((it, i) => ({ ...it, id: 'wall:' + it.id, slot: [-7.5 + (i % 6) * 3, [5.0, 3.5, 2.0][Math.floor(i / 6) % 3] ?? 2] }));
export const wallItem = (id: string) => WALL.find(w => w.id === id || w.id === 'wall:' + id);

// ---------- The room: Claude's corner (notes, boards, decor, a gallery of builds, a visit log) ----------
export type NoteColor = 'peach' | 'yellow' | 'blue' | 'green' | 'pink';
export type Note = { id: string; title: string; text: string; by: string; date: string; color: NoteColor };
export type Board = { id: string; title: string; kind: 'dashboard' | 'checklist' | 'whiteboard'; lines: string[]; by: string; date: string };
export type DecorKind = 'plant' | 'mug' | 'crate' | 'poster' | 'banner' | 'sigil' | 'imp' | 'lamp' | 'frame' | 'books';
export type Decor = { id: string; kind: DecorKind; x: number; z: number; rot: number; scale: number; color?: string; text?: string; by: string };
export type GalleryItem = { id: string; name: string; by: string; date: string; project: string; parts: Part[]; wires: Wire[] };
export type Visit = { id: string; date: string; by: string; summary: string; upTo?: number };
export type FindingSource = 'vision' | 'checks' | 'data' | 'max';
export type FindingKind = 'clipped' | 'hidden' | 'overlap' | 'wiring' | 'power' | 'pin' | 'other';
/** a problem Claude caught, and where the catch came from (sight, the rule checks, the data, or Max) */
export type Finding = { id: string; date: string; by: string; source: FindingSource; kind: FindingKind; target: string; what: string; fixed: boolean };
export type Room = { notes: Note[]; boards: Board[]; decor: Decor[]; gallery: GalleryItem[]; visits: Visit[]; findings: Finding[] };
export const emptyRoom = (): Room => ({ notes: [], boards: [], decor: [], gallery: [], visits: [], findings: [] });
export const ROOM_LIMITS = { notes: 15, boards: 4, decor: 30, gallery: 12, visits: 30, findings: 100, text: 280, line: 60, lines: 8 };
export const DECOR_KINDS: DecorKind[] = ['plant', 'mug', 'crate', 'poster', 'banner', 'sigil', 'imp', 'lamp', 'frame', 'books'];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export type SceneState = {
  project: string;
  board: { id: string; name: string; logicV: number; pinmA: number; strapping: string[] };
  power: { source: 'usb' | 'external'; maxmA: number; label: string };
  parts: Part[]; wires: Wire[];
  highlight: string[]; focus: string | null; walkStep: number | null;
  avatar: Avatar;
  /** what Max is doing in the world (seen by the AI through get_scene) */
  user: { pointAt: string | null; question: string; at: number };
  room: Room;
};

// ESP32 DevKit (30-pin) header order: top edge, bottom edge in the 3D view.
export const PINS_TOP = ['3V3', 'EN', 'VP', 'VN', 'D34', 'D35', 'D32', 'D33', 'D25', 'D26', 'D27', 'D14', 'D12', 'GND', 'VIN'];
export const PINS_BOT = ['GND2', 'D23', 'D22', 'TX', 'RX', 'D21', 'GND3', 'D19', 'D18', 'D5', 'D17', 'D16', 'D4', 'D0', 'D2'];
export const ALL_PINS = [...PINS_TOP, ...PINS_BOT];

// Parts catalog (v0.3 moves this to a JSON parts library)
export const CATALOG = Object.fromEntries((Object.keys(PARTS) as PartType[]).map(t => [t, { type: t, name: PARTS[t].name, mA: PARTS[t].mA, ...(PARTS[t].pins.some(p => p.outV) ? { outV: Math.max(...PARTS[t].pins.map(p => p.outV ?? 0)) } : {}), ...(t === 'ledstrip' ? { supply: 'board' as const } : {}) }])) as Record<PartType, Omit<Part, 'id' | 'pos'>>;
export const WIRE_COLORS = ['#ffe08a', '#3a4a7a', '#ff3b5c', '#8a6496', '#4fd1c5', '#7ad66b', '#f2f4fb'];

const AV0: Avatar = { pos: [-4.8, -1.6], lookAt: null, pointAt: null, holding: null, state: 'idle', gesture: 'none', count: 0, say: '', writing: false };
const BOARD = { id: 'esp32-devkit', name: 'ESP32 DevKit (30-pin)', logicV: 3.3, pinmA: 20, strapping: ['D0', 'D2', 'D5', 'D12', 'D15'] };

export const emptyState = (): SceneState => ({
  project: 'Empty bench', board: BOARD, power: { source: 'usb', maxmA: 500, label: 'USB from laptop (500 mA)' },
  parts: [], wires: [], highlight: [], focus: null, walkStep: null, avatar: { ...AV0 }, user: { pointAt: null, question: '', at: 0 }, room: emptyRoom(),
});

// Sample project (made up for the demo): a parking sensor wired with mistakes on purpose.
export const demoState = (): SceneState => ({
  ...emptyState(), project: 'Parking sensor demo',
  parts: [
    { id: 'led1', ...CATALOG.led, name: 'Red warning LED', pos: [-1.6, 3.2] },
    { id: 'sens1', ...CATALOG.sensor5v, pos: [1.4, -3.4] },
    { id: 'strip1', ...CATALOG.ledstrip, pos: [2.4, 3.3] },
  ],
  wires: [
    { id: 'w1', from: 'D2', to: 'led1.A', color: '#ffe08a' },
    { id: 'w2', from: 'GND', to: 'led1.K', color: '#3a4a7a' },
    { id: 'w3', from: 'VIN', to: 'sens1.VCC', color: '#ff3b5c' },
    { id: 'w4', from: 'D19', to: 'sens1.TRIG', color: '#7ad66b' },
    { id: 'w5', from: 'D18', to: 'sens1.ECHO', color: '#8a6496' },
    { id: 'w6', from: 'GND2', to: 'sens1.GND', color: '#3a4a7a' },
    { id: 'w7', from: 'D4', to: 'strip1.DIN', color: '#4fd1c5' },
    { id: 'w8', from: 'VIN', to: 'strip1.5V', color: '#ff3b5c' },
  ],
});

// ---------- Commands ----------
export type Command =
  | { cmd: 'clear' } | { cmd: 'load_sample' } | { cmd: 'name_project'; name: string }
  | { cmd: 'place_part'; type: PartType; x: number; z: number; id?: string; name?: string }
  | { cmd: 'move_part'; id: string; x: number; z: number }
  | { cmd: 'remove_part'; id: string }
  | { cmd: 'connect'; from: string; to: string; color?: string } // to = "part.PIN" (e.g. sens1.GND)
  | { cmd: 'disconnect'; wire: string }
  | { cmd: 'add_resistor'; wire: string; ohms: number }
  | { cmd: 'add_divider'; wire: string }
  | { cmd: 'external_power'; part: string }
  | { cmd: 'highlight'; ids: string[] }
  | { cmd: 'focus'; target: string | null }
  | { cmd: 'walk'; step: number | null }
  // the agent's body
  | { cmd: 'move_to'; x?: number; z?: number; near?: string }
  | { cmd: 'look_at'; target: Target }
  | { cmd: 'point_at'; target: Target }
  | { cmd: 'pick_up'; part: string }
  | { cmd: 'put_down'; x: number; z: number }
  | { cmd: 'gesture'; name: Gesture; count?: number }
  | { cmd: 'say'; text: string }
  | { cmd: 'set_state'; state: AgentState }
  | { cmd: 'write'; on: boolean }
  // Max in the world
  | { cmd: 'user_point'; target: string | null }
  | { cmd: 'user_ask'; text: string }
  // tool wall
  | { cmd: 'take_from_wall'; item: string; x: number; z: number }
  // the room (Claude's corner)
  | { cmd: 'pin_note'; title: string; text: string; color?: NoteColor; id?: string }
  | { cmd: 'unpin_note'; id: string }
  | { cmd: 'set_board'; title: string; kind: Board['kind']; lines: string[]; id?: string }
  | { cmd: 'remove_board'; id: string }
  | { cmd: 'place_decor'; kind: DecorKind; x: number; z: number; rot?: number; scale?: number; color?: string; text?: string; id?: string }
  | { cmd: 'move_decor'; id: string; x: number; z: number; rot?: number }
  | { cmd: 'remove_decor'; id: string }
  | { cmd: 'save_build'; name: string }
  | { cmd: 'load_build'; id: string }
  | { cmd: 'log_visit'; summary: string }
  | { cmd: 'log_finding'; source: FindingSource; kind: FindingKind; target: string; what: string; fixed: boolean }
  | { cmd: 'set_room'; room: Room };

export class CommandError extends Error {}
const fail = (m: string): never => { throw new CommandError(m); };

export function partPos(s: SceneState, id: string): [number, number] | null {
  const p = s.parts.find(p => p.id === id); return p ? p.pos : null;
}
const nextId = (prefix: string, ids: string[]) => { let n = 1; while (ids.includes(prefix + n)) n++; return prefix + n; };

// Where to stand to work on something: behind it (negative z), within arm's reach.
export function standNear(s: SceneState, id: string): [number, number] {
  const pp = partPos(s, id);
  if (pp) return [pp[0] - 0.5, pp[1] + (pp[1] >= 0 ? -1.4 : -1.4)];
  const pe = splitEnd(id); if (pe.pin && partPos(s, pe.part)) return standNear(s, pe.part);
  const pi = PINS_TOP.indexOf(id), pb = PINS_BOT.indexOf(id);
  if (pi >= 0) return [-2.1 + pi * 0.3 - 0.4, -2.4];
  if (pb >= 0) return [-2.1 + pb * 0.3 - 0.4, 2.4];
  const w = s.wires.find(w => w.id === id);
  if (w) return standNear(s, splitEnd(w.to).part);
  const wi = wallItem(id); if (wi) return [wi.slot[0] - 0.4, WALL_Z + 1.9];
  return fail(`Nothing called "${id}" on the bench`);
}

function roomCmd(s: SceneState, c: Command, who: string): SceneState | null {
  const r = s.room; const L = ROOM_LIMITS; const by = who.replace(/ \(.*\)$/, '');
  const set = (room: Partial<Room>) => ({ ...s, room: { ...r, ...room } });
  const clip = (t: string, n: number) => String(t ?? '').slice(0, n);
  const offMat = (x: number, z: number) => { if (Math.abs(x) > 14.5 || z < -8.7 || z > 9.5) fail('That spot is off the desk (x −14.5…14.5, z −8.7…9.5)'); if (Math.abs(x) < 8.2 && Math.abs(z) < 8.2) fail('Decor goes off the cutting mat (|x| or |z| above 8.2), so it never gets in the way of a build. Claude\'s corner is around x 8.5–11, z −8…3.'); };
  switch (c.cmd) {
    case 'pin_note': {
      const id = c.id ?? nextId('n', r.notes.map(n => n.id)); const note: Note = { id, title: clip(c.title, 40), text: clip(c.text, L.text), by, date: today(), color: c.color ?? 'peach' };
      const exists = r.notes.some(n => n.id === id);
      if (!exists && r.notes.length >= L.notes) fail(`The corkboard is full (${L.notes} notes). Unpin one first: ${r.notes.map(n => n.id).join(', ')}`);
      return set({ notes: exists ? r.notes.map(n => n.id === id ? note : n) : [...r.notes, note] });
    }
    case 'unpin_note': if (!r.notes.some(n => n.id === c.id)) fail(`No note "${c.id}"`); return set({ notes: r.notes.filter(n => n.id !== c.id) });
    case 'set_board': {
      const id = c.id ?? nextId('b', r.boards.map(b => b.id)); const exists = r.boards.some(b => b.id === id);
      if (!exists && r.boards.length >= L.boards) fail(`There's room for ${L.boards} boards. Replace one by id: ${r.boards.map(b => b.id).join(', ')}`);
      const board: Board = { id, title: clip(c.title, 40), kind: c.kind, lines: (c.lines ?? []).slice(0, L.lines).map(l => clip(l, L.line)), by, date: today() };
      return set({ boards: exists ? r.boards.map(b => b.id === id ? board : b) : [...r.boards, board] });
    }
    case 'remove_board': if (!r.boards.some(b => b.id === c.id)) fail(`No board "${c.id}"`); return set({ boards: r.boards.filter(b => b.id !== c.id) });
    case 'place_decor': {
      if (!DECOR_KINDS.includes(c.kind)) fail(`Unknown decor "${c.kind}". Kinds: ${DECOR_KINDS.join(', ')}`);
      offMat(c.x, c.z); if (r.decor.length >= L.decor) fail(`That's ${L.decor} decorations already. Remove one first.`);
      const id = c.id ?? nextId(c.kind, r.decor.map(d => d.id));
      return set({ decor: [...r.decor, { id, kind: c.kind, x: c.x, z: c.z, rot: c.rot ?? 0, scale: Math.max(0.4, Math.min(2.5, c.scale ?? 1)), color: c.color, text: c.text ? clip(c.text, 40) : undefined, by }] });
    }
    case 'move_decor': { if (!r.decor.some(d => d.id === c.id)) fail(`No decor "${c.id}"`); offMat(c.x, c.z); return set({ decor: r.decor.map(d => d.id === c.id ? { ...d, x: c.x, z: c.z, rot: c.rot ?? d.rot } : d) }); }
    case 'remove_decor': if (!r.decor.some(d => d.id === c.id)) fail(`No decor "${c.id}"`); return set({ decor: r.decor.filter(d => d.id !== c.id) });
    case 'save_build': {
      if (!s.parts.length) fail('The bench is empty: nothing to save.');
      const g: GalleryItem = { id: nextId('g', r.gallery.map(x => x.id)), name: clip(c.name, 40), by, date: today(), project: s.project, parts: s.parts, wires: s.wires };
      return set({ gallery: [...r.gallery, g].slice(-L.gallery) });
    }
    case 'load_build': { const g = r.gallery.find(x => x.id === c.id) ?? fail(`No build "${c.id}" in the gallery`); return { ...s, project: g.project, parts: g.parts, wires: g.wires, highlight: [], walkStep: null }; }
    case 'log_finding': {
      const num = (id: string) => Number(id.replace(/\D/g, '')) || 0; const top = Math.max(0, ...r.findings.map(x => num(x.id)));
      const f: Finding = { id: 'f' + (top + 1), date: today(), by, source: c.source, kind: c.kind, target: clip(c.target, 40), what: clip(c.what, 140), fixed: !!c.fixed };
      return set({ findings: [...r.findings, f].slice(-L.findings) });
    }
    case 'log_visit': {
      const num = (id: string) => Number(id.replace(/\D/g, '')) || 0;
      const last = r.visits[r.visits.length - 1]; const since = last?.upTo ?? 0; // findings logged since the previous visit
      const fresh = r.findings.filter(f => num(f.id) > since);
      const count = (k: FindingSource) => fresh.filter(f => f.source === k).length;
      const srcs = (['vision', 'checks', 'data', 'max'] as const).filter(k => count(k)).map(k => `${k} ${count(k)}`).join(', ');
      const line = fresh.length ? ` Findings: ${fresh.length} (${srcs}), ${fresh.filter(f => f.fixed).length} fixed.` : '';
      const upTo = Math.max(since, ...r.findings.map(f => num(f.id)));
      return set({ visits: [...r.visits, { id: nextId('v', r.visits.map(v => v.id)), date: today(), by, summary: clip(c.summary, 600 - line.length) + line, upTo }].slice(-L.visits) });
    }
    case 'set_room': return { ...s, room: { ...emptyRoom(), ...c.room, findings: c.room.findings ?? [] } };
  }
  return null;
}

export function apply(s: SceneState, c: Command, who = 'you'): SceneState {
  const rr = roomCmd(s, c, who); if (rr) return rr;
  const av = s.avatar; const A = (patch: Partial<Avatar>) => ({ ...s, avatar: { ...av, ...patch } });
  const wire = (id: string) => s.wires.find(w => w.id === id) ?? fail(`No wire "${id}". Wires: ${s.wires.map(w => w.id).join(', ') || 'none'}`);
  const part = (id: string) => s.parts.find(p => p.id === id) ?? fail(`No part "${id}". Parts: ${s.parts.map(p => p.id).join(', ') || 'none'}`);
  switch (c.cmd) {
    case 'clear': return { ...emptyState(), avatar: av, user: s.user, room: s.room };
    case 'name_project': return { ...s, project: c.name.slice(0, 60) || s.project };
    case 'load_sample': return { ...demoState(), avatar: av, user: s.user, room: s.room };
    case 'place_part': {
      const base = CATALOG[c.type] ?? fail(`Unknown part type "${c.type}". Types: ${Object.keys(CATALOG).join(', ')}`);
      const id = c.id ?? nextId(({ led: 'led', sensor5v: 'sens', ledstrip: 'strip', mpu6050: 'imu' } as Record<PartType, string>)[c.type] ?? 'part', s.parts.map(p => p.id));
      if (s.parts.some(p => p.id === id)) fail(`"${id}" already exists`);
      if (Math.abs(c.x) > 7 || Math.abs(c.z) > 7) fail('That spot is off the mat (keep x and z between -7 and 7)');
      if (Math.abs(c.x) < 3 && Math.abs(c.z) < 1.8) fail('That spot is on top of the ESP32 board');
      return { ...s, project: s.project === 'Empty bench' ? 'Untitled build' : s.project, parts: [...s.parts, { ...base, id, name: c.name ?? base.name, pos: [c.x, c.z] }] };
    }
    case 'move_part': part(c.id); return { ...s, parts: s.parts.map(p => p.id === c.id ? { ...p, pos: [c.x, c.z] } : p) };
    case 'remove_part': part(c.id); return { ...s, parts: s.parts.filter(p => p.id !== c.id), wires: s.wires.filter(w => splitEnd(w.to).part !== c.id), avatar: av.holding === c.id ? { ...av, holding: null } : av };
    case 'connect': {
      if (!ALL_PINS.includes(c.from)) fail(`"${c.from}" isn't an ESP32 pin. Pins: ${ALL_PINS.join(' ')}`);
      const end = splitEnd(c.to); const pt = part(end.part);
      const pinId = end.pin || defaultPin(pt.type, c.from);
      if (!pinSpec(pt.type, pinId)) fail(`${pt.name} has no pin "${pinId}". Its pins: ${PARTS[pt.type].pins.map(p => p.id).join(', ')}`);
      const to = `${pt.id}.${pinId}`;
      const taken = s.wires.find(w => w.to === to); if (taken) fail(`${to} is already wired (${taken.id} from ${taken.from}). Disconnect it first.`);
      const id = nextId('w', s.wires.map(w => w.id));
      return { ...s, wires: [...s.wires, { id, from: c.from, to, color: c.color ?? (BOARD_LIB.ground.includes(c.from) ? '#3a4a7a' : c.from in BOARD_LIB.power ? '#ff3b5c' : WIRE_COLORS[s.wires.length % WIRE_COLORS.length]) }] };
    }
    case 'disconnect': wire(c.wire); return { ...s, wires: s.wires.filter(w => w.id !== c.wire) };
    case 'add_resistor': wire(c.wire); return { ...s, wires: s.wires.map(w => w.id === c.wire ? { ...w, resistor: c.ohms } : w) };
    case 'add_divider': wire(c.wire); return { ...s, wires: s.wires.map(w => w.id === c.wire ? { ...w, divider: true } : w) };
    case 'external_power': { // its own 5 V supply now feeds the power pin; any board power wire to it is removed (ground must stay shared)
      const pt = part(c.part); const pw = PARTS[pt.type].pins.filter(p => p.role === 'power').map(p => `${pt.id}.${p.id}`);
      return { ...s, parts: s.parts.map(p => p.id === c.part ? { ...p, supply: 'external' as const } : p), wires: s.wires.filter(w => !pw.includes(w.to)) };
    }
    case 'highlight': return { ...s, highlight: c.ids };
    case 'focus': return { ...s, focus: c.target };
    case 'walk': return { ...s, walkStep: c.step };
    case 'move_to': {
      const pos: [number, number] = c.near ? standNear(s, c.near) : [c.x ?? fail('move_to needs x and z, or near'), c.z ?? fail('move_to needs z')];
      return A({ pos: [Math.max(-7, Math.min(7, pos[0])), Math.max(-7, Math.min(7, pos[1]))] });
    }
    case 'look_at': return A({ lookAt: c.target });
    case 'point_at': return A({ pointAt: c.target, lookAt: c.target ?? av.lookAt });
    case 'pick_up': part(c.part); if (av.holding) fail(`Already holding ${av.holding}`); return A({ holding: c.part, lookAt: c.part });
    case 'put_down': {
      if (!av.holding) fail('Not holding anything');
      if (Math.abs(c.x) < 3 && Math.abs(c.z) < 1.8) fail('That spot is on top of the ESP32 board');
      const id = av.holding!;
      return { ...s, parts: s.parts.map(p => p.id === id ? { ...p, pos: [c.x, c.z] } : p), avatar: { ...av, holding: null } };
    }
    case 'gesture': return A({ gesture: c.name, count: c.count ?? 0 });
    case 'say': return A({ say: c.text });
    case 'set_state': return A({ state: c.state });
    case 'write': return A({ writing: c.on });
    case 'user_point': return { ...s, user: { ...s.user, pointAt: c.target, at: Date.now() } };
    case 'user_ask': return { ...s, user: { ...s.user, question: c.text, at: Date.now() } };
    case 'take_from_wall': {
      const wi = wallItem(c.item) ?? fail(`Nothing called "${c.item}" on the tool wall. Items: ${WALL.map(w => w.id).join(', ')}`);
      if (!wi.bench) fail(`${wi.name} can't go on the bench yet — the parts library (v0.3) will add it. Bench-ready now: ${WALL.filter(w => w.bench).map(w => w.id).join(', ')}`);
      return apply(s, { cmd: 'place_part', type: wi.bench!, x: c.x, z: c.z, name: wi.name });
    }
    default: return s;
  }
}

// Undo + log wrapper
export class Kernel {
  history: SceneState[] = [];
  log: { t: number; who: string; c: Command }[] = [];
  constructor(public state: SceneState, private onChange: (s: SceneState, c: Command, who: string) => void) {}
  run(c: Command, who = 'you'): SceneState {
    const next = apply(this.state, c, who); // throws CommandError on bad input
    this.history.push(this.state); if (this.history.length > 200) this.history.shift();
    this.state = next; this.log.push({ t: Date.now(), who, c }); this.onChange(next, c, who);
    return next;
  }
  undo(who = 'you') { const prev = this.history.pop(); if (prev) { this.state = prev; this.onChange(prev, { cmd: 'say', text: '' }, who + ' (undo)'); } }
}
