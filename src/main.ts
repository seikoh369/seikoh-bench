import './style.css';
import { Bench } from './bench';
import { demoState, Kernel, CommandError, WALL, ALL_PINS, emptyRoom, type SceneState, type Command, type Room } from './state';
import { runChecks, pinCode, type Result, type Fix } from './rules';
import { connectBridge, execute, sendRoom, type BridgeStatus } from './bridge';
import { RoomStore } from './roomstore';
import * as SEIKOH from './seikoh';
import claudeSpecRaw from './avatars/claude.json';
import type { AvatarSpec } from './avatar';
const claudeSpec = claudeSpecRaw as unknown as AvatarSpec;
import replay from './demo/claude-session.json';

const VERSION = 'v0.2';
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (t: string) => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

SEIKOH.banner('SEIKOH BENCH', VERSION);
const boot = SEIKOH.boot('SEIKOH BENCH');

let bench: Bench, k: Kernel, results: Result[] = [], selected: string | null = null, replaying = false, pendingPin: string | null = null;
let store: RoomStore | null = null, lastRoom: Room | null = null;

function onChange(s: SceneState, c: Command, who: string) {
  results = runChecks(s); bench.render(s); draw();
  if (s.room !== lastRoom) { lastRoom = s.room; store?.changed(s.room); drawCorner(); }
  if (c.cmd === 'say' && !c.text) return;
  const li = document.createElement('li');
  const label = c.cmd === 'say' ? `say "${c.text}"` : c.cmd + '(' + Object.entries(c).filter(([key]) => key !== 'cmd').map(([, val]) => JSON.stringify(val)).join(', ') + ')';
  li.innerHTML = `<b>${esc(who)}</b> <code>${esc(label)}</code>`;
  $('#log').prepend(li); while ($('#log').children.length > 8) $('#log').lastElementChild!.remove();
}
const run = (c: Command, who = 'You'): boolean => { try { k.run(c, who); return true; } catch (e) { if (e instanceof CommandError) { toast(e.message); return false; } throw e; } };
function toast(msg: string) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2600); }

const dot = (l: string) => `<i class="lamp ${l}" aria-hidden="true"></i>`;
function draw() {
  const s = k.state;
  $('#sample').textContent = s.project === 'Parking sensor demo' ? 'Sample project: an ESP32 parking sensor, wired with mistakes on purpose.' : s.parts.length ? `Bench: ${s.parts.length} part${s.parts.length > 1 ? 's' : ''}, ${s.wires.length} wire${s.wires.length === 1 ? '' : 's'}.` : 'Empty bench.';
  const fails = results.filter(r => r.level === 'fail').length, warns = results.filter(r => r.level === 'warn').length;
  $('#verdict').innerHTML = !s.parts.length ? `${dot('ok')} The bench is empty` : fails ? `${dot('fail')} Don't power it yet: ${fails} problem${fails > 1 ? 's' : ''}` : warns ? `${dot('warn')} Safe to power, ${warns} thing${warns > 1 ? 's' : ''} to watch` : `${dot('ok')} Safe to power`;
  $('#verdict').className = 'verdict ' + (fails ? 'fail' : warns ? 'warn' : 'ok');
  $('#report').innerHTML = results.map((r, i) => `
    <li class="${r.level}">
      <button class="row" data-show="${i}" ${r.ids.length ? '' : 'disabled'}>${dot(r.level)}<span><small>${esc(r.check)}</small>${esc(r.title)}</span></button>
      ${r.detail ? `<p>${esc(r.detail)}</p>` : ''}
      ${r.level !== 'ok' && r.rule ? `<p class="rule">Rule: ${esc(r.rule)}</p>` : ''}
      ${r.fix ? `<button class="fix" data-fix="${i}">${esc(r.fix.label)}</button>` : ''}
    </li>`).join('');
  const sel = selected && (selected.startsWith('@') ? selected.slice(1) + ' (AI)' : selected.startsWith('wall:') ? (WALL.find(w => w.id === selected)?.name ?? selected) + ' (tool wall)' : selected.includes('.') ? `${selected} (part pin)` : s.parts.find(p => p.id === selected)?.name ?? `ESP32 pin ${selected}`);
  $('#sel').textContent = pendingPin ? `Wiring from ${pendingPin}: now tap the other end` : sel ? `Selected: ${sel}` : 'Tap a pin, then another pin, to run a wire.';
  $('#code').textContent = pinCode(s);
  const ws = s.walkStep;
  $('#walk').innerHTML = !s.wires.length ? '' : ws === null ? `<button id="walkStart">Walk me through the wiring</button>` : (() => {
    const w = s.wires[ws]; const p = s.parts.find(x => x.id === w.to);
    return `<p class="step">Wire ${ws + 1} of ${s.wires.length}: <b>${esc(w.from)}</b> → ${esc(p?.name ?? w.to)}${w.resistor ? ` (through a ${w.resistor} Ω resistor)` : ''}${w.divider ? ' (through the divider)' : ''}</p>
      <div class="btns"><button id="walkPrev" ${ws === 0 ? 'disabled' : ''}>Back</button><button id="walkNext">${ws === s.wires.length - 1 ? 'Done' : 'Next wire'}</button></div>`;
  })();
  const a = s.avatar;
  $('#agentState').textContent = `${claudeSpec.name} · ${a.state}${a.holding ? ' · holding ' + a.holding : ''}${a.gesture !== 'none' ? ' · ' + a.gesture : ''}`;
}

const FIX: Record<Fix['action'], (f: Fix) => Command> = {
  addResistor: f => ({ cmd: 'add_resistor', wire: f.target, ohms: f.arg ?? 220 }), addDivider: f => ({ cmd: 'add_divider', wire: f.target }), externalPower: f => ({ cmd: 'external_power', part: f.target }),
  connect: f => ({ cmd: 'connect', from: f.from!, to: f.target }),
};
document.addEventListener('click', e => {
  const t = (e.target as HTMLElement).closest('button'); if (!t || replaying && !t.id.startsWith('replay')) return;
  if (t.dataset.show) { const r = results[+t.dataset.show]; const focusId = r.ids.find(id => k.state.parts.some(p => p.id === id)) ?? r.ids[0];
    run({ cmd: 'highlight', ids: r.ids }); run({ cmd: 'focus', target: focusId }); }
  if (t.dataset.fix) { const f = results[+t.dataset.fix].fix!; run(FIX[f.action](f)); run({ cmd: 'highlight', ids: [] }); }
  if (t.id === 'walkStart') walkTo(0);
  if (t.id === 'walkNext') k.state.walkStep! >= k.state.wires.length - 1 ? (run({ cmd: 'walk', step: null }), run({ cmd: 'highlight', ids: [] }), run({ cmd: 'focus', target: null })) : walkTo(k.state.walkStep! + 1);
  if (t.id === 'walkPrev') walkTo(k.state.walkStep! - 1);
  if (t.id === 'reset') { selected = null; run({ cmd: 'load_sample' }); bench.resetView(); }
  if (t.id === 'empty') { selected = null; run({ cmd: 'clear' }); }
  if (t.id === 'undo') k.undo('You');
  if (t.id === 'view') { run({ cmd: 'focus', target: null }); run({ cmd: 'highlight', ids: [] }); bench.resetView(); }
  if (t.id === 'replay') playReplay();
  if (t.id === 'replayVisit' && visitReplay) playReplay(visitReplay, '#replayVisit');
  if (t.id === 'toCorner') bench.showCorner();
  if (t.dataset.load) run({ cmd: 'load_build', id: t.dataset.load }, 'Max');
  if (t.id === 'roomRemove') { const id = t.dataset.id!; const r = k.state.room; run(r.notes.some(n => n.id === id) ? { cmd: 'unpin_note', id } : r.boards.some(b => b.id === id) ? { cmd: 'remove_board', id } : { cmd: 'remove_decor', id }, 'Max'); hideWall(); }
  if (t.id === 'roomCopy') { const txt = JSON.stringify(k.state.room); try { navigator.clipboard.writeText(txt).then(() => toast('Room copied'), () => { ($('#roomText') as HTMLTextAreaElement).value = txt; toast('Copy blocked: the room is in the box, select it'); }); } catch { ($('#roomText') as HTMLTextAreaElement).value = txt; } }
  if (t.id === 'roomLoad') { try { const room = JSON.parse(($('#roomText') as HTMLTextAreaElement).value); run({ cmd: 'set_room', room: { ...emptyRoom(), ...room } }, 'Max'); toast('Room loaded'); } catch { toast("That isn't a room file"); } }
  if (t.id === 'copyCode') { try { navigator.clipboard.writeText(pinCode(k.state)).then(() => toast('Pin code copied'), () => toast('Copy blocked here — select the text instead')); } catch { toast('Copy blocked here — select the text instead'); } }
  if (t.id === 'wcClose') { hideWall(); run({ cmd: 'user_point', target: null }, 'Max'); }
  if (t.id === 'wcTake' && selected) { const [x, z] = freeSpot(); run({ cmd: 'take_from_wall', item: selected, x, z }, 'Max'); hideWall(); run({ cmd: 'user_point', target: null }, 'Max'); }
  if (t.id === 'quality') { try { localStorage.setItem('seikoh-quality', bench.high ? 'low' : 'high'); location.reload(); } catch { toast('This viewer cannot save the setting.'); } }
});
// ---------- tool wall card ----------
let bridgeLive = false;
function showWall(id: string) {
  const w = WALL.find(x => x.id === id); if (!w) return; const c = $('#wallcard');
  c.hidden = false;
  c.innerHTML = `<div class="wc-top"><small>Tool wall · ${esc(w.kind)}</small><button id="wcClose" class="x" aria-label="Close">×</button></div>
    <h3>${esc(w.name)}</h3><p class="wc-status">${esc(w.status)} · from ${esc(w.from)}</p><p>${esc(w.specs)}</p>
    ${w.bench ? `<button id="wcTake">Take it to the bench</button>` : `<p class="wc-note">Not bench-ready yet: it needs its pins in the parts library (v0.3).</p>`}
    <form id="wcAsk" class="wc-ask"><input id="wcQ" placeholder="Ask ${esc(claudeSpec.name)} about this…" autocomplete="off" /><button>Ask</button></form>
    <p class="wc-note" id="wcReply">${bridgeLive ? `${esc(claudeSpec.name)} is connected and will answer on the bench.` : `Connect ${esc(claudeSpec.name)} through the bridge to get answers (see FINDINGS.md).`}</p>`;
}
function hideWall() { $('#wallcard').hidden = true; }
document.addEventListener('submit', e => {
  if ((e.target as HTMLElement).id !== 'wcAsk') return; e.preventDefault();
  const q = ($('#wcQ') as HTMLInputElement).value.trim(); if (!q) return;
  run({ cmd: 'user_ask', text: q }, 'Max'); ($('#wcQ') as HTMLInputElement).value = '';
  $('#wcReply').textContent = bridgeLive ? `Asked. ${claudeSpec.name} is on it.` : `Saved your question. ${claudeSpec.name} will see it once connected through the bridge.`;
});
const SPOTS: [number, number][] = [[-4, 4.2], [4.4, 4.4], [-4.4, -4.2], [4.4, -4.4], [0, 5.2], [0, -5], [-6, 0.5], [6, 0.5]];
function freeSpot(): [number, number] { return SPOTS.find(([x, z]) => k.state.parts.every(p => Math.hypot(p.pos[0] - x, p.pos[1] - z) > 2.2)) ?? [6, 6]; }

// ---------- Claude's corner (panel side) ----------
function drawCorner() {
  const r = k.state.room; const v = r.visits[r.visits.length - 1];
  $('#lastVisit').textContent = v ? `${v.date} · ${v.by}: ${v.summary}` : 'No visits yet.';
  $('#cornerCount').textContent = `${r.notes.length} notes · ${r.boards.length} boards · ${r.decor.length} decor`;
  $('#galleryCount').textContent = `Gallery (${r.gallery.length})`;
  $('#gallery').innerHTML = r.gallery.length ? r.gallery.map(g => `<li><span>${esc(g.name)} <small>${esc(g.by)} · ${esc(g.date)}</small></span><button data-load="${esc(g.id)}" class="ghost">Load</button></li>`).join('') : '<li class="empty">Saved builds appear here.</li>';
}
function showRoomItem(raw: string) {
  const id = raw.replace(/^room:/, ''); const r = k.state.room; const c = $('#wallcard');
  const n = r.notes.find(x => x.id === id), b = r.boards.find(x => x.id === id), d = r.decor.find(x => x.id === id);
  if (!n && !b && !d) return;
  c.hidden = false;
  c.innerHTML = `<div class="wc-top"><small>Claude's corner · ${n ? 'note' : b ? b.kind : d!.kind}</small><button id="wcClose" class="x" aria-label="Close">×</button></div>
    ${n ? `<h3>${esc(n.title)}</h3><p class="note-text">${esc(n.text)}</p><p class="wc-status">${esc(n.by)} · ${esc(n.date)}</p>`
      : b ? `<h3>${esc(b.title)}</h3><ul class="board-lines">${b.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul><p class="wc-status">${esc(b.by)} · ${esc(b.date)}</p>`
      : `<h3>${esc(d!.kind)}${d!.text ? ': ' + esc(d!.text) : ''}</h3><p class="wc-status">placed by ${esc(d!.by)}</p>`}
    <button id="roomRemove" data-id="${esc(id)}" class="ghost">${n ? 'Take the note down' : b ? 'Take the board down' : 'Remove it'}</button>`;
}

function walkTo(i: number) { const w = k.state.wires[i]; run({ cmd: 'walk', step: i }); run({ cmd: 'highlight', ids: [w.from] }); run({ cmd: 'focus', target: w.to }); }

// Replays a recorded session through the bridge: Claude's v0.3 build (bundled), or the latest daily visit (from the shared room).
// A visit replay starts from the room as it was before the visit and puts the real room back afterwards; nothing is saved meanwhile.
let visitReplay: any = null;
const SKIP = new Set(['look', 'get_scene', 'get_room', 'run_checks', 'wait_for_max', 'pin_code', 'show_user']);
async function playReplay(rec: any = replay, btn = '#replay') {
  if (replaying) { replaying = false; return; }
  const label = $(btn).textContent; let saved: Room | null = null;
  replaying = true; bench.follow = true; $(btn).textContent = 'Stop the replay'; document.body.classList.add('replaying');
  if (rec.startRoom) { saved = k.state.room; if (store) store.paused = true; run({ cmd: 'set_room', room: rec.startRoom }, 'replay'); }
  const calls = rec.calls as { t: number; tool: string; args: any }[];
  for (let i = 0; i < calls.length && replaying; i++) {
    const c = calls[i]; if (SKIP.has(c.tool)) continue;
    try { await execute(k, bench, c.tool, c.args, 'Claude'); } catch (e) { /* a failed step in the original run: skip it */ }
    const gap = i + 1 < calls.length ? calls[i + 1].t - c.t : 0;
    await new Promise(r => setTimeout(r, Math.max(450, Math.min(1800, gap * 0.5))));
  }
  if (saved) { run({ cmd: 'set_room', room: saved }, 'replay'); if (store) store.paused = false; }
  replaying = false; bench.follow = false; $(btn).textContent = label; document.body.classList.remove('replaying');
}

// ---------- start-up: the boot screen tracks the real steps ----------
(async () => {
  const step = (p: number, s: string) => { boot.progress(p, s); return new Promise(r => setTimeout(r, 120)); };
  await step(10, 'WARMING THE EMBER');
  let q: string | null = null; try { q = localStorage.getItem('seikoh-quality'); } catch {}
  const high = q ? q === 'high' : innerWidth > 700;
  $('#quality').textContent = high ? 'Quality: high' : 'Quality: light';
  bench = new Bench($('#stage'), claudeSpec, high);
  await step(30, 'BINDING THE PINS');
  k = new Kernel(demoState(), onChange);
  await step(50, 'SUMMONING THE FAMILIAR');
  bench.render(k.state); results = runChecks(k.state); draw();
  bench.onPick = id => {
    selected = id;
    if (id?.startsWith('room:')) { showRoomItem(id); return; }
    if (id?.startsWith('wall:')) { run({ cmd: 'user_point', target: id }, 'Max'); run({ cmd: 'look_at', target: id }, `${claudeSpec.name} (reflex)`); showWall(id); return; }
    hideWall();
    // hand wiring: tap an ESP32 pin and a part pin, in either order
    const isBoardPin = !!id && ALL_PINS.includes(id), isPartPin = !!id && id.includes('.') && !id.startsWith('@');
    if (isBoardPin || isPartPin) {
      if (pendingPin && pendingPin !== id) {
        const a = ALL_PINS.includes(pendingPin) ? pendingPin : id!, b = ALL_PINS.includes(pendingPin) ? id! : pendingPin;
        pendingPin = null;
        if (ALL_PINS.includes(a) && b.includes('.')) { run({ cmd: 'connect', from: a, to: b }, 'Max'); run({ cmd: 'highlight', ids: [] }); return; }
        toast('A wire goes from an ESP32 pin to a part pin.');
      } else pendingPin = id;
    }
    if (id && !id.startsWith('@')) { run({ cmd: 'highlight', ids: [id] }); run({ cmd: 'user_point', target: id }, 'Max'); }
    else { pendingPin = null; run({ cmd: 'user_point', target: null }, 'Max'); draw(); }
  };
  await step(75, 'OPENING THE GATE');
  const setBridge = (s: BridgeStatus, agent?: string) => { bridgeLive = s === 'connected'; $('#bridge').dataset.s = s; $('#bridge').textContent = s === 'connected' ? `${agent} is connected` : s === 'waiting' ? 'Bridge running, no AI yet' : 'Bridge off'; };
  { const hint = $('#walkHint'); let armed = false; const fade = () => { if (armed) return; armed = true; setTimeout(() => hint.classList.add('gone'), 7000); };
    $('#stage').addEventListener('pointerdown', fade); addEventListener('keydown', fade); setTimeout(fade, 15000); }
  $('#noteForm').addEventListener('submit', e => {
    e.preventDefault(); const t = $('#noteTitle') as HTMLInputElement, x = $('#noteText') as HTMLTextAreaElement;
    if (!t.value.trim() || !x.value.trim()) return;
    if (run({ cmd: 'pin_note', title: t.value.trim(), text: x.value.trim(), color: 'blue' }, 'Max')) { t.value = ''; x.value = ''; toast('Pinned in Claude\'s corner'); }
  });
  store = new RoomStore(k, (_kind, note) => { $('#roomStatus').textContent = note; });
  store.onReplay = r => { if (!r?.calls?.length) return; visitReplay = r; const b = $('#replayVisit') as HTMLButtonElement; b.hidden = false; if (!replaying) b.textContent = `Watch Claude's visit (${r.date ?? 'latest'})`; };
  lastRoom = k.state.room; drawCorner();
  if (import.meta.env.DEV) { connectBridge(k, bench, setBridge, room => store!.fromBridge(room)); store.useBridge(sendRoom); }
  else { setBridge('off'); store.startShared().then(ok => { if (!ok) store!.startBrowser(); }); }
  (window as any).seikoh = { look: (v: any) => bench.look(v), run: (c: Command) => k.run(c, 'console'), summon: () => SEIKOH.egg(), bench: () => bench, replay: (r: any) => playReplay(r, '#replayVisit'), pick: (id: string | null) => bench.onPick(id), state: () => k.state, corner: () => bench.showCorner() };
  await step(100, 'LIGHTING UP');
  await boot.finish();
  SEIKOH.mark(() => draw());
  run({ cmd: 'say', text: 'Hi Max. Ready when you are.' }, claudeSpec.name);
  run({ cmd: 'gesture', name: 'wave' }, claudeSpec.name);
  setTimeout(() => { run({ cmd: 'gesture', name: 'none' }, claudeSpec.name); run({ cmd: 'say', text: '' }, claudeSpec.name); }, 2600);
})();
