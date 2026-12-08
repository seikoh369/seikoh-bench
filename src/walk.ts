// Walk mode: move around the bench like Minecraft creative.
// Keys: W A S D (or arrows) to walk, Space up, Shift down, drag to look, click/tap to pick.
// Touch: thumb stick to walk, drag the scene to look, ▲ ▼ to fly.
import * as THREE from 'three';

const BOUNDS = { x: [-14, 10.5], y: [0.6, 16], z: [-8.1, 15] } as const;
export const START = { pos: new THREE.Vector3(0.4, 5.0, 10.2), at: new THREE.Vector3(0.2, 0.6, -0.8) };
const SPEED = 6.5, LIFT = 5.5, TURN = 1.9;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angle = (from: number, to: number) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export class Walker {
  pos = START.pos.clone(); yaw = 0; pitch = 0; lastInput = -1e9;
  private vel = new THREE.Vector3(); private keys = new Set<string>();
  private stick = { x: 0, y: 0 }; private vert = 0;
  private goal: { pos: THREE.Vector3; yaw: number; pitch: number } | null = null;
  private drag: { id: number; x: number; y: number; sx: number; sy: number; moved: boolean; touch: boolean } | null = null;

  constructor(private cam: THREE.PerspectiveCamera, private el: HTMLElement, private onTap: (e: PointerEvent) => void) {
    cam.rotation.order = 'YXZ'; this.face(START.at, 1); this.apply();
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e, true));
    el.addEventListener('pointercancel', e => this.up(e, false));
    el.addEventListener('wheel', e => { e.preventDefault(); this.input(); const f = this.forward(); this.pos.addScaledVector(f, clamp(-e.deltaY, -120, 120) * 0.012); this.bound(); }, { passive: false });
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.keys.clear());
  }

  /** thumb stick value, x right / y down, each −1…1 */
  setStick(x: number, y: number) { this.stick = { x, y }; if (x || y) this.input(); }
  /** touch fly buttons: 1 up, −1 down, 0 stop */
  setLift(v: number) { this.vert = v; if (v) this.input(); }
  /** glide to a spot, looking at a point; any input of the user stops it */
  glide(pos: THREE.Vector3, at: THREE.Vector3) {
    const p = pos.clone(); this.boundVec(p); const d = at.clone().sub(p);
    this.goal = { pos: p, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
  }
  /** turn toward a point; rate 1 = at once */
  face(at: THREE.Vector3, rate = 1) {
    const d = at.clone().sub(this.pos);
    this.yaw += angle(this.yaw, Math.atan2(-d.x, -d.z)) * rate;
    this.pitch += (Math.atan2(d.y, Math.hypot(d.x, d.z)) - this.pitch) * rate;
  }
  idleFor(now: number) { return now - this.lastInput; }

  update(dt: number) {
    const k = (...c: string[]) => c.some(x => this.keys.has(x)) ? 1 : 0;
    const f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - this.stick.y;
    const s = k('KeyD') - k('KeyA') + this.stick.x;
    const u = k('Space', 'KeyE') - k('ShiftLeft', 'ShiftRight', 'KeyQ') + this.vert;
    const turn = k('ArrowLeft') - k('ArrowRight');
    if (f || s || u || turn) this.input();
    this.yaw += turn * TURN * dt;
    const fw = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), rt = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const want = fw.multiplyScalar(f).add(rt.multiplyScalar(s)); if (want.length() > 1) want.normalize();
    want.multiplyScalar(SPEED).setY(clamp(u, -1, 1) * LIFT);
    this.vel.lerp(want, 1 - Math.exp(-dt * 10));
    this.pos.addScaledVector(this.vel, dt);
    if (this.goal) {
      const a = 1 - Math.exp(-dt * 3.2);
      this.pos.lerp(this.goal.pos, a); this.yaw += angle(this.yaw, this.goal.yaw) * a; this.pitch += (this.goal.pitch - this.pitch) * a;
      if (this.pos.distanceTo(this.goal.pos) < 0.03 && Math.abs(angle(this.yaw, this.goal.yaw)) < 0.01) this.goal = null;
    }
    this.bound(); this.apply();
  }

  private forward() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  private input() { this.goal = null; this.lastInput = performance.now() / 1000; }
  private boundVec(p: THREE.Vector3) { p.set(clamp(p.x, BOUNDS.x[0], BOUNDS.x[1]), clamp(p.y, BOUNDS.y[0], BOUNDS.y[1]), clamp(p.z, BOUNDS.z[0], BOUNDS.z[1])); }
  private bound() { this.boundVec(this.pos); this.pitch = clamp(this.pitch, -1.5, 1.5); }
  private apply() { this.cam.position.copy(this.pos); this.cam.rotation.set(this.pitch, this.yaw, 0); }

  private key(e: KeyboardEvent, on: boolean) {
    const t = e.target as HTMLElement | null, tag = t?.tagName;
    if (!on) { this.keys.delete(e.code); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return;
    if ((tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'A') && (e.code === 'Space' || e.code === 'Enter')) return;
    const known = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'];
    if (!known.includes(e.code)) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    this.keys.add(e.code);
  }
  private down(e: PointerEvent) {
    if (this.drag) return;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, touch: e.pointerType !== 'mouse' };
    try { this.el.setPointerCapture(e.pointerId); } catch {}
  }
  private move(e: PointerEvent) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
    d.moved = true; this.input();
    const k = d.touch ? 0.0065 : 0.0042;
    this.yaw -= dx * k; this.pitch -= dy * k; this.bound(); this.apply();
  }
  private up(e: PointerEvent, ok: boolean) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    this.drag = null; try { this.el.releasePointerCapture(e.pointerId); } catch {}
    if (ok && !d.moved) this.onTap(e);
  }
}

/** on-screen thumb stick + fly buttons for touch screens */
export function touchPad(stage: HTMLElement, w: Walker) {
  const pad = document.createElement('div'); pad.className = 'walkpad';
  pad.innerHTML = `<div class="stick" aria-label="Walk"><span class="knob"></span></div>
    <div class="lift"><button type="button" class="up" aria-label="Fly up">▲</button><button type="button" class="dn" aria-label="Fly down">▼</button></div>`;
  stage.appendChild(pad);
  const stick = pad.querySelector('.stick') as HTMLElement, knob = pad.querySelector('.knob') as HTMLElement;
  let id: number | null = null; const R = 42;
  const set = (e: PointerEvent) => {
    const r = stick.getBoundingClientRect(); let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    const m = Math.hypot(x, y); if (m > R) { x *= R / m; y *= R / m; }
    knob.style.transform = `translate(${x}px, ${y}px)`; w.setStick(x / R, y / R);
  };
  stick.addEventListener('pointerdown', e => { id = e.pointerId; stick.setPointerCapture(id); set(e); e.preventDefault(); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
  const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; w.setStick(0, 0); };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  for (const [sel, v] of [['.up', 1], ['.dn', -1]] as const) {
    const b = pad.querySelector(sel) as HTMLElement;
    b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); w.setLift(v); e.preventDefault(); });
    const stop = () => w.setLift(0);
    b.addEventListener('pointerup', stop); b.addEventListener('pointercancel', stop); b.addEventListener('lostpointercapture', stop);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  const touchy = () => document.body.classList.add('touch');
  if (matchMedia('(pointer: coarse)').matches) touchy();
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchy(); }, { capture: true });
}
