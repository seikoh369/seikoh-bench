// The engine layer: three.js draws whatever the scene state says.
import * as THREE from 'three';
import { Walker, START, touchPad } from './walk';
import { PINS_TOP, PINS_BOT, PARTS, splitEnd, type SceneState, type Part, type Target } from './state';
import { AvatarBody, type AvatarSpec } from './avatar';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildWorkshop, boardSilkscreen, chipLabel, shadowAll, wallPos } from './workshop';
import { buildCorner, RoomView, CORNER } from './corner';

const RED = 0xff3b5c;

export class Bench {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera; walker: Walker;
  dynamic = new THREE.Group(); pins = new Map<string, THREE.Vector3>(); pinMeshes = new Map<string, THREE.Mesh>();
  partObjs = new Map<string, THREE.Object3D>(); partPins = new Map<string, THREE.Vector3>(); rings: THREE.Mesh[] = []; private lastFocus: string | null = null;
  onPick: (id: string | null) => void = () => {};
  onFrame: () => void = () => {};
  follow = false; avatar: AvatarBody; state: SceneState | null = null; private clock = new THREE.Clock();
  private eyeCam = new THREE.PerspectiveCamera(55, 16 / 10, 0.05, 100);
  private composer: EffectComposer | null = null;
  roomView!: RoomView;

  constructor(private host: HTMLElement, spec: AvatarSpec, readonly high = true) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 2 : 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.95;
    if (high) { this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
    host.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    this.walker = new Walker(this.camera, this.renderer.domElement, e => this.pick(e)); touchPad(host, this.walker);
    buildWorkshop(this.scene, high); buildCorner(this.scene); this.roomView = new RoomView(this.scene);
    this.buildMat(); this.buildBoard(); this.scene.add(this.dynamic);
    if (high) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.5, 0.45, 0.92));
      this.composer.addPass(new OutputPass());
    }
    this.avatar = new AvatarBody(spec); this.scene.add(this.avatar.root, this.avatar.limbs, this.avatar.overlay);
    this.avatar.root.position.set(-4.8, 0, -1.6); shadowAll(this.avatar.root, true, false); shadowAll(this.avatar.limbs, true, false);
    new ResizeObserver(() => this.resize()).observe(host); this.resize();
    const tick = () => { this.frame(); requestAnimationFrame(tick); }; tick();
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h); this.composer?.setSize(w, h); this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 70 : 58; this.camera.updateProjectionMatrix();
  }

  private buildMat() { // SEIKOH dot-grid cutting mat with a burned-in mark
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!;
    g.fillStyle = '#10162a'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#1f2a4a';
    for (let y = 12; y < 1024; y += 24) for (let x = 12; x < 1024; x += 24) g.fillRect(x - 2, y - 2, 4, 4);
    g.strokeStyle = '#2a3150'; g.lineWidth = 2; for (let i = 0; i <= 1024; i += 120) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
    g.fillStyle = '#2a3150'; g.font = 'bold 44px monospace'; g.fillText('SEIKOH', 760, 990);
    g.strokeStyle = '#ff5a36'; g.globalAlpha = 0.35; g.lineWidth = 6; g.strokeRect(6, 6, 1012, 1012); g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, 16), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    mat.position.y = -0.05; mat.receiveShadow = true; this.scene.add(mat);
  }

  private buildBoard() {
    const b = new THREE.Group();
    const side = new THREE.MeshStandardMaterial({ color: 0x1b2a55, roughness: 0.6 });
    const top = new THREE.MeshStandardMaterial({ map: boardSilkscreen(), roughness: 0.55 });
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 2.8), [side, side, top, side, side, side]);
    pcb.position.y = 0.26; b.add(pcb);
    const canSide = new THREE.MeshStandardMaterial({ color: 0xc3c6d4, metalness: 0.8, roughness: 0.3 });
    const can = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 1.3), [canSide, canSide, new THREE.MeshStandardMaterial({ map: chipLabel(), metalness: 0.5, roughness: 0.4 }), canSide, canSide, canSide]);
    can.position.set(1.3, 0.41, 0); b.add(can);
    const ant = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 1.3), new THREE.MeshStandardMaterial({ color: 0xffe08a, metalness: .6 }));
    ant.position.set(2.4, 0.33, 0); b.add(ant);
    const usb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.7), new THREE.MeshStandardMaterial({ color: 0x8b93ad, metalness: 0.7 }));
    usb.position.set(-2.55, 0.42, 0); b.add(usb);
    const pinGeo = new THREE.BoxGeometry(0.14, 0.32, 0.14), hdrGeo = new THREE.BoxGeometry(0.28, 0.22, 0.28);
    const hdrMat = new THREE.MeshStandardMaterial({ color: 0x14081c });
    const rows: [string[], number][] = [[PINS_TOP, -1.2], [PINS_BOT, 1.2]];
    for (const [names, z] of rows) names.forEach((n, i) => {
      const x = -2.1 + i * 0.3;
      const h = new THREE.Mesh(hdrGeo, hdrMat); h.position.set(x, 0.12, z); b.add(h);
      const p = new THREE.Mesh(pinGeo, new THREE.MeshStandardMaterial({ color: 0xffe08a, metalness: 0.9, roughness: 0.25, emissive: 0 }));
      p.position.set(x, 0.42, z); p.userData.id = n; b.add(p);
      this.pins.set(n, new THREE.Vector3(x, 0.58, z)); this.pinMeshes.set(n, p);
    });
    shadowAll(b); this.scene.add(b);
  }

  private makePart(p: Part): THREE.Object3D {
    const g = new THREE.Group();
    if (p.type === 'led') {
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 24), new THREE.MeshPhysicalMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.9, emissive: 0xff2a4a, emissiveIntensity: 1.1, roughness: 0.15, clearcoat: 1 }));
      dome.position.y = 0.55; g.add(dome);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), dome.material); cap.position.y = 0.8; g.add(cap);
      for (const sx of [-1, 1]) { const legMat = new THREE.MeshStandardMaterial({ color: 0xc3c6d4, metalness: 1 }); const up = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3), legMat); up.position.set(sx * 0.1, 0.18, 0); g.add(up); const out = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36), legMat); out.rotation.z = Math.PI / 2; out.position.set(sx * 0.28, 0.06, 0); g.add(out); }
    } else if (p.type === 'sensor5v') {
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.9), new THREE.MeshStandardMaterial({ color: 0x1e5fa8 })); pcb.position.y = 0.2; g.add(pcb);
      for (const dx of [-0.6, 0.6]) { const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.55, 28), new THREE.MeshStandardMaterial({ color: 0xc3c6d4, metalness: 0.8, roughness: 0.35 })); eye.position.set(dx, 0.52, 0); g.add(eye); }
    } else if (p.type === 'mpu6050') {
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.7), new THREE.MeshStandardMaterial({ color: 0x5b3a8a })); pcb.position.y = 0.18; g.add(pcb);
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a1a1f })); chip.position.y = 0.25; g.add(chip);
    } else {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.45), new THREE.MeshStandardMaterial({ color: 0xf2f4fb })); strip.position.y = 0.05; g.add(strip);
      for (let i = 0; i < 10; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.2), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color().setHSL(i / 10, 1, 0.5), emissiveIntensity: 1.4 })); l.position.set(-1.5 + i * 0.333, 0.12, 0); g.add(l); }
    }
    g.position.set(p.pos[0], 0, p.pos[1]);
    shadowAll(g); g.traverse(o => { o.userData.id = p.id; });
    // the part's own pins: gold header + label; each pickable as "part.PIN"
    const side = p.pos[1] < 0 ? 1 : -1; // pins face the board
    const spots = this.pinSpots(p, side);
    PARTS[p.type].pins.forEach((pin, i) => {
      const [x, y, z] = spots[i];
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.11), new THREE.MeshStandardMaterial({ color: 0xffe08a, metalness: 0.9, roughness: 0.25 }));
      h.position.set(x, y, z); h.userData.id = `${p.id}.${pin.id}`; h.castShadow = true; g.add(h);
      const lab = this.pinLabel(pin.label ?? pin.id, pin.role); lab.position.set(x, y + 0.24, z); lab.userData.id = `${p.id}.${pin.id}`; g.add(lab);
      this.partPins.set(`${p.id}.${pin.id}`, new THREE.Vector3(p.pos[0] + x, y + 0.06, p.pos[1] + z));
    });
    return g;
  }
  private pinSpots(p: Part, side: number): [number, number, number][] {
    const n = PARTS[p.type].pins.length;
    switch (PARTS[p.type].draw) {
      case 'led': return [[-0.48, 0.06, 0], [0.48, 0.06, 0]];
      case 'hcsr04': return Array.from({ length: n }, (_, i) => [-0.54 + i * 0.36, 0.3, side * 0.5]);
      case 'mpu': return Array.from({ length: n }, (_, i) => [-0.36 + i * 0.24, 0.26, side * 0.38]);
      default: return Array.from({ length: n }, (_, i) => [-1.55 + i * 0.42, 0.1, side * 0.36]);
    }
  }
  private labelCache = new Map<string, THREE.SpriteMaterial>();
  private pinLabel(text: string, role: string) {
    const key = text + role; let mat = this.labelCache.get(key);
    if (!mat) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 48; const g = c.getContext('2d')!;
      g.fillStyle = role === 'power' ? '#ff3b5c' : role === 'gnd' ? '#3a4a7a' : '#14081c'; (g as any).roundRect(4, 4, 120, 40, 10); g.fill();
      g.fillStyle = '#f2f4fb'; g.font = 'bold 26px Inter Tight, system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 25);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.SpriteMaterial({ map: t, toneMapped: false }); this.labelCache.set(key, mat);
    }
    const sp = new THREE.Sprite(mat); sp.scale.set(0.42, 0.16, 1); return sp;
  }

  render(s: SceneState) {
    this.state = s; this.roomView.render(s.room);
    this.dynamic.clear(); this.partObjs.clear(); this.partPins.clear(); this.rings = [];
    const hl = new Set(s.highlight);
    for (const p of s.parts) {
      const o = this.makePart(p); this.dynamic.add(o); this.partObjs.set(p.id, o);
      if (p.supply === 'external') { // external 5 V brick
        const brick = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.7), new THREE.MeshStandardMaterial({ color: 0x14081c }));
        brick.position.set(p.pos[0] + 2.4, 0.25, p.pos[1] + 1.2); this.dynamic.add(brick);
        const pw = PARTS[p.type].pins.find(q => q.role === 'power'); const pwAt = pw && this.partPins.get(`${p.id}.${pw.id}`);
        this.dynamic.add(this.wire(new THREE.Vector3(p.pos[0] + 2.4, 0.5, p.pos[1] + 1.2), pwAt ?? new THREE.Vector3(p.pos[0] + 1.6, 0.15, p.pos[1]), '#ff3b5c', false));
      }
      if (hl.has(p.id)) this.ring(p.pos[0], p.pos[1], p.type === 'led' ? 0.6 : 1.5);
    }
    hl.forEach(id => { const q = this.partPins.get(id); if (q) this.ring(q.x, q.z, 0.22); });
    // Max's pointer: a blue ring + "Max" tag on whatever he is pointing at, so the AI (and Max) can see it
    const up = s.user.pointAt ? this.resolve(s.user.pointAt) : null;
    if (up) {
      const onWall = s.user.pointAt!.startsWith('wall:');
      const m = new THREE.Mesh(new THREE.TorusGeometry(onWall ? 0.95 : 0.7, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: 0x6fb4ff, transparent: true, toneMapped: false }));
      m.position.copy(up); if (!onWall) { m.rotation.x = -Math.PI / 2; m.position.y = 0.05; } else m.position.z += 0.1;
      this.dynamic.add(m); this.rings.push(m);
      const c = document.createElement('canvas'); c.width = 160; c.height = 56; const g = c.getContext('2d')!;
      g.fillStyle = '#6fb4ff'; (g as any).roundRect(0, 0, 160, 44, 12); g.fill(); g.beginPath(); g.moveTo(68, 44); g.lineTo(80, 56); g.lineTo(92, 44); g.fill();
      g.fillStyle = '#0b0f1a'; g.font = 'bold 26px Inter Tight, system-ui'; g.textAlign = 'center'; g.fillText('Max ☝', 80, 31);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false })); sp.scale.set(0.9, 0.315, 1); sp.center.set(0.5, 0); sp.renderOrder = 11;
      sp.position.copy(up).add(new THREE.Vector3(onWall ? -0.75 : 0, onWall ? 1.05 : 0.9, onWall ? 0.2 : 0)); this.dynamic.add(sp);
    }
    this.pinMeshes.forEach((m, n) => { (m.material as THREE.MeshStandardMaterial).emissive.setHex(hl.has(n) ? RED : 0); });
    const shown = s.walkStep === null ? s.wires : s.wires.slice(0, s.walkStep + 1);
    shown.forEach((w, i) => {
      const a = this.pins.get(w.from), p = s.parts.find(x => x.id === splitEnd(w.to).part); if (!a || !p) return;
      const b = this.partPins.get(w.to)?.clone() ?? new THREE.Vector3(p.pos[0], 0.25, p.pos[1]);
      const active = s.walkStep !== null && i === s.walkStep;
      this.dynamic.add(this.wire(a, b, hl.has(w.id) || active ? (active ? '#ff5a36' : '#ff3b5c') : w.color, hl.has(w.id) || active));
      const mid = a.clone().lerp(b, 0.5); mid.y = 1.1 + a.distanceTo(b) * 0.12;
      if (w.resistor) this.dynamic.add(this.resistor(a.clone().lerp(mid, 0.6)));
      if (w.divider) { this.dynamic.add(this.resistor(a.clone().lerp(mid, 0.45))); this.dynamic.add(this.resistor(a.clone().lerp(mid, 0.75))); }
    });
    if (s.focus !== this.lastFocus) { // glide over to a newly focused part or pin, once
      this.lastFocus = s.focus;
      const target = s.focus ? this.resolve(s.focus) : null;
      if (target) { const at = target.clone().setY(Math.min(target.y, 0.6)); this.walker.glide(at.clone().add(new THREE.Vector3(0, 3.6, 4.6)), at); }
    }
  }

  private wire(a: THREE.Vector3, b: THREE.Vector3, color: string, glow: boolean) {
    const mid = a.clone().lerp(b, 0.5); mid.y = 1.1 + a.distanceTo(b) * 0.12;
    const curve = new THREE.CatmullRomCurve3([a, a.clone().setY(a.y + 0.5), mid, b.clone().setY(b.y + 0.6), b]);
    const g = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.045, 8), new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6, emissive: glow ? color : 0x000000, emissiveIntensity: glow ? 0.6 : 0 }));
    tube.castShadow = true; g.add(tube);
    for (const [p, q] of [[a, curve.getPoint(0.06)], [b, curve.getPoint(0.94)]] as const) { // dupont plug housings
      const plug = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.11), new THREE.MeshStandardMaterial({ color: '#14081c', roughness: 0.5 }));
      plug.position.copy(p).lerp(q, 0.5); plug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()); plug.castShadow = true; g.add(plug);
    }
    return g;
  }
  private resistor(at: THREE.Vector3) {
    const g = new THREE.Group(); g.position.copy(at);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 16), new THREE.MeshStandardMaterial({ color: 0xe8c79a })));
    [-0.12, -0.04, 0.04].forEach((y, i) => { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 16), new THREE.MeshStandardMaterial({ color: [0xb8241a, 0xb8241a, 0x8a5528][i] })); band.position.y = y; g.add(band); });
    g.rotation.z = Math.PI / 2; return g;
  }
  private ring(x: number, z: number, r: number) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: RED, transparent: true }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); this.dynamic.add(m); this.rings.push(m);
  }

  private frame() {
    const t = performance.now() / 1000; const dt = Math.min(0.05, this.clock.getDelta());
    if (this.state) {
      this.avatar.update(dt, this.state.avatar, x => this.resolve(x));
      const h = this.state.avatar.holding;
      this.partObjs.forEach((o, id) => {
        const p = this.state!.parts.find(q => q.id === id); if (!p) return;
        if (h === id && this.avatar.holds(id)) o.position.copy(this.avatar.handPos()).add(new THREE.Vector3(0, -0.35, 0.1));
        else o.position.set(p.pos[0], 0, p.pos[1]);
      });
    }
    this.onFrame();
    this.rings.forEach(r => { (r.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 5) * 0.35; r.scale.setScalar(1 + Math.sin(t * 5) * 0.06); });
    this.roomView.tick(t);
    if (this.follow && this.walker.idleFor(t) > 2.5) { const a = this.avatar.root.position; this.walker.face(new THREE.Vector3(a.x * 0.55, 1.2, a.z * 0.55), 1 - Math.exp(-dt * 1.5)); }
    this.walker.update(dt); if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  /** turn a target (part id, pin, wire id, point) into a world position */
  resolve(t: Target): THREE.Vector3 | null {
    if (!t || !this.state) return null;
    if (Array.isArray(t)) return new THREE.Vector3(t[0], t[1], t[2]);
    const p = this.state.parts.find(q => q.id === t); if (p) return new THREE.Vector3(p.pos[0], 0.4, p.pos[1]);
    const pin = this.pins.get(t); if (pin) return pin.clone();
    const wp = wallPos.get(t); if (wp) return wp.clone();
    const rp = this.roomView.pos.get(t.replace(/^room:/, '')); if (rp) return rp.clone();
    const w = this.state.wires.find(q => q.id === t);
    const pp = this.partPins.get(t); if (pp) return pp.clone();
    if (w) { const a = this.pins.get(w.from), q = this.state.parts.find(x => x.id === splitEnd(w.to).part); if (a && q) { const b = this.partPins.get(w.to)?.clone() ?? new THREE.Vector3(q.pos[0], 0.3, q.pos[1]); const m = a.clone().lerp(b, 0.5); m.y = 1.1 + a.distanceTo(b) * 0.12; return m; } }
    if (t === 'board') return new THREE.Vector3(0, 0.4, 0);
    if (t === 'user' || t === 'camera') return this.camera.position.clone();
    return null;
  }

  /** render what a viewer sees: 'eyes' = from the avatar's head, 'user' = the user's camera, 'overview' = top-down */
  lastReport = '';
  /** What the look camera can and can't see: cut off at the frame edge, hidden behind something, text that doesn't fit.
   *  Objects are grouped by userData.id: parts, room items (room:<id>), wall gear (wall:<id>) and avatars (@Name). */
  private visibility(cam: THREE.PerspectiveCamera): string {
    const partIds = new Set((this.state?.parts ?? []).map(p => p.id));
    const keep = (id: string) => id.startsWith('room:') || id.startsWith('wall:') || id.startsWith('@') || partIds.has(id);
    const groups = new Map<string, THREE.Object3D[]>();
    this.scene.traverseVisible(o => { const id = o.userData.id; if (!id || !(o as THREE.Mesh).isMesh || !keep(id)) return; (groups.get(id) ?? groups.set(id, []).get(id)!).push(o); });
    const ray = new THREE.Raycaster(); ray.camera = cam; const lines: string[] = []; let clean = 0, edge = 0; const blocking = new Map<string, string[]>();
    const idOf = (o: THREE.Object3D | null): string | null => { while (o) { if (o.userData.id) return o.userData.id; o = o.parent; } return null; };
    const fitOf = (id: string) => { let f: any = null; this.roomView.group.children.forEach(c => { if (c.userData.id === id && c.userData.fit) f = c.userData.fit; }); return f; };
    for (const [id, objs] of groups) {
      const box = new THREE.Box3(); objs.forEach(o => box.expandByObject(o)); if (box.isEmpty()) continue;
      // how much of the box is inside the frame
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
      const ndc = corners.map(v => v.clone().project(cam)); if (ndc.every(v => v.z > 1 || v.z < -1)) continue;
      const xs = ndc.map(v => v.x), ys = ndc.map(v => v.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const area = (x1 - x0) * (y1 - y0); const ix = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), iy = Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
      const inFrame = area > 0 ? (ix * iy) / area : 0; if (inFrame < 0.02) continue;
      if (inFrame < 0.25) { edge++; continue; } // barely in shot: counted, not listed
      // hidden behind something: rays to 9 points of the box
      const c0 = box.getCenter(new THREE.Vector3()); const pts = [c0, ...corners.map(v => v.clone().lerp(c0, 0.3))];
      let seen = 0, tried = 0; const by = new Map<string, number>();
      for (const pt of pts) {
        const nd = pt.clone().project(cam); if (Math.abs(nd.x) > 1 || Math.abs(nd.y) > 1 || nd.z > 1) continue; tried++;
        const dir = pt.clone().sub(cam.position); const dist = dir.length(); ray.set(cam.position, dir.normalize()); ray.far = dist + 0.05;
        const hit = ray.intersectObjects(this.scene.children, true).find(h => { if ((h.object as any).isSprite) return false; let o: THREE.Object3D | null = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return true; });
        const hid = hit ? idOf(hit.object) : null;
        if (!hit || hid === id || hit.distance >= dist - 0.08) { seen++; continue; }
        const who = hid ?? 'scenery'; by.set(who, (by.get(who) ?? 0) + 1);
      }
      const notes: string[] = [];
      if (inFrame < 0.97) notes.push(`${Math.round(inFrame * 100)}% in frame, cut off at the edge`);
      if (tried && tried - seen >= 2) {
        const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0][0];
        notes.push(`about ${Math.round((seen / tried) * 100)}% visible, blocked by ${top}`);
        if (top !== 'scenery') (blocking.get(top) ?? blocking.set(top, []).get(top)!).push(id);
      }
      const fit = fitOf(id);
      if (fit?.clipped?.length) notes.push(`text clipped on line${fit.clipped.length > 1 ? 's' : ''} ${fit.clipped.join(', ')}`);
      if (fit?.dropped) notes.push(`${fit.dropped} line${fit.dropped > 1 ? 's' : ''} not shown (8 max)`);
      if (fit?.fontPx && fit.fontPx < 24 && !fit.clipped?.length) notes.push(`text shrunk to ${fit.fontPx}px to fit`);
      if (fit?.titleCut) notes.push('title cut after 2 lines');
      if (fit?.textLinesDropped) notes.push(`text cut: ${fit.textLinesDropped} line${fit.textLinesDropped > 1 ? 's' : ''} not shown`);
      if (notes.length) lines.push(`${id}: ${notes.join('; ')}`); else clean++;
    }
    for (const [who, ids] of blocking) if (who.startsWith('@')) lines.push(`${who}: in frame, blocking ${ids.join(', ')}`);
    lines.push(`${clean} other object${clean === 1 ? '' : 's'} fully visible${edge ? `, ${edge} more only at the edge of the frame` : ''}`);
    return lines.join('\n');
  }

  look(view: 'eyes' | 'user' | 'overview' | 'me' | 'face' | 'corner' = 'eyes', w = 768, h = 480, report = false): string {
    const cam = this.eyeCam; cam.aspect = w / h; cam.updateProjectionMatrix();
    if (view === 'user') { cam.position.copy(this.camera.position); cam.quaternion.copy(this.camera.quaternion); cam.fov = this.camera.fov; }
    else if (view === 'me') { cam.fov = 50; this.avatar.selfCamera(cam); }
    else if (view === 'corner') { cam.fov = 55; cam.position.set(...CORNER.view.pos); cam.lookAt(...CORNER.view.at); }
    else if (view === 'face') { cam.fov = 40; this.avatar.selfCamera(cam, true); }
    else if (view === 'overview') { cam.fov = 50; cam.position.set(0, 15, 6); cam.lookAt(0, 0, 0); }
    else { cam.fov = 55; const s = this.state?.avatar; const tgt = (s && (this.resolve(s.pointAt) ?? this.resolve(s.lookAt) ?? (s.holding ? this.resolve(s.holding) : null))) ?? new THREE.Vector3(0, 0.3, 0); this.avatar.eyeCamera(cam, tgt); }
    cam.updateProjectionMatrix();
    const hideSelf = view === 'eyes' || view === 'corner' || view === 'overview'; if (hideSelf) this.avatar.root.visible = this.avatar.limbs.visible = false;
    this.scene.updateMatrixWorld(true); cam.updateMatrixWorld(true); this.lastReport = report ? this.visibility(cam) : '';
    const rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace } as any);
    this.renderer.setRenderTarget(rt); this.renderer.render(this.scene, cam); this.renderer.setRenderTarget(null);
    this.avatar.root.visible = this.avatar.limbs.visible = true;
    const px = new Uint8Array(w * h * 4); this.renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(img, 0, 0); return c.toDataURL('image/jpeg', 0.82);
  }
  /** screen position of a world point (for speech bubbles) */
  toScreen(p: THREE.Vector3) { const q = p.clone().project(this.camera); const r = this.renderer.domElement; return { x: (q.x + 1) / 2 * r.clientWidth, y: (1 - q.y) / 2 * r.clientHeight, behind: q.z > 1 }; }

  /** glide the user's camera to Claude's corner */
  showCorner() { this.walker.glide(new THREE.Vector3(...CORNER.walkTo.pos), new THREE.Vector3(...CORNER.walkTo.at)); }

  resetView() { this.lastFocus = null; this.walker.glide(START.pos, START.at); }

  private pick(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(v, this.camera);
    const hit = ray.intersectObjects(this.scene.children, true).find(h => h.object.userData.id);
    this.onPick(hit ? hit.object.userData.id : null);
  }
}
