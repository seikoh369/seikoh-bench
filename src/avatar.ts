// An AI's body in the bench. Built from the AI's own avatar spec (JSON). Every AI shares the same
// humanoid skeleton — head, torso, two arms with hands — so it can look, point, hold, gesture and
// show its state in a way people can read. Expressions are a table of numbers in the spec (see
// AVATAR_SPEC.md), so the same face can drive blendshapes in a bigger engine later.
import * as THREE from 'three';
import type { Avatar as AvatarState, AgentState } from './state';

export type Mouth = 'smile' | 'grin' | 'flat' | 'frown' | 'o' | 'wavy';
export type Expression = { eye: [number, number]; lid: number; browInner: number; browRaise: number; browAsym?: number; mouth: Mouth; tilt: number; eyeColor: string; pods?: boolean };
export type AvatarSpec = {
  name: string; scale?: number;
  palette: { body: string; trim?: string; joints: string; face: string; glow: string };
  expressions?: Partial<Record<AgentState, Expression>>;
};
type V3 = THREE.Vector3;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = v(0, 1, 0);
const L1 = 1.1, L2 = 1.1;                 // upper arm, forearm
const SHOULDER_Y = 2.45, SHOULDER_X = 0.44;

const DEFAULT_EXPR: Record<AgentState, Expression> = {
  idle: { eye: [1, 1], lid: 0.15, browInner: 0, browRaise: 0, mouth: 'smile', tilt: 0, eyeColor: 'glow' },
  listening: { eye: [1.1, 1.1], lid: 0, browInner: 0.12, browRaise: 0.03, mouth: 'flat', tilt: 0.08, eyeColor: 'glow', pods: true },
  thinking: { eye: [1, 0.7], lid: 0.4, browInner: -0.1, browRaise: 0, browAsym: 0.25, mouth: 'flat', tilt: 0.18, eyeColor: 'glow', pods: true },
  working: { eye: [1, 0.85], lid: 0.3, browInner: -0.18, browRaise: -0.01, mouth: 'flat', tilt: 0, eyeColor: 'glow' },
  explaining: { eye: [1.1, 1], lid: 0.1, browInner: 0.08, browRaise: 0.03, mouth: 'smile', tilt: 0, eyeColor: 'glow' },
  unsure: { eye: [0.9, 0.85], lid: 0.3, browInner: 0.38, browRaise: 0.02, mouth: 'wavy', tilt: -0.22, eyeColor: '#8b93ad' },
  warning: { eye: [1.3, 1.3], lid: 0, browInner: -0.45, browRaise: -0.02, mouth: 'o', tilt: 0, eyeColor: '#ff3b5c' },
  done: { eye: [1.1, 0.35], lid: 0, browInner: 0.1, browRaise: 0.04, mouth: 'grin', tilt: 0.06, eyeColor: 'glow' },
};

export class AvatarBody {
  root = new THREE.Group();
  /** limbs and tools live in world space (solved by IK each frame), outside the moving root */
  limbs = new THREE.Group();
  /** things I need to see myself, even through my own eyes: speech, pointer label, probe beam */
  overlay = new THREE.Group();
  private body = new THREE.Group(); private torso = new THREE.Group(); private head = new THREE.Group();
  private eyes: THREE.Mesh[] = []; private glints: THREE.Mesh[] = []; private brows: THREE.Mesh[] = [];
  private mouths = new Map<Mouth, THREE.Mesh>(); private mouthGroup = new THREE.Group();
  private chest: THREE.Mesh; private chestRing: THREE.Mesh; private pods: THREE.Mesh[] = [];
  private arms: { upper: THREE.Mesh; fore: THREE.Mesh; shoulder: THREE.Mesh; elbow: THREE.Mesh; wrist: THREE.Mesh; hand: THREE.Group; fingers: THREE.Mesh[]; side: 1 | -1; tip: V3; cur: V3 }[] = [];
  private legs: THREE.Group[] = [];
  private beam: THREE.Mesh; private notebook: THREE.Group;
  private ring: THREE.Mesh; private speech: THREE.Sprite; private speechText = ''; private tag: THREE.Sprite; private tagText = '';
  private mats: Record<'body' | 'trim' | 'joint' | 'eye' | 'face' | 'chest' | 'glint' | 'pod', THREE.MeshStandardMaterial>;
  private expr: Record<AgentState, Expression>;
  private yaw = 0; private lean = 0; private t = 0; private lastSay = ''; private sayAt = -99;
  private glance = v(); private nextGlance = 0;
  private holdingVisual: string | null = null; private grabUntil = 0;
  readonly name: string;

  constructor(private spec: AvatarSpec) {
    this.name = spec.name;
    const P = { trim: '#a8553a', ...spec.palette };
    this.expr = { ...DEFAULT_EXPR, ...(spec.expressions as Record<AgentState, Expression>) };
    this.mats = {
      body: new THREE.MeshPhysicalMaterial({ color: P.body, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45 }),
      trim: new THREE.MeshStandardMaterial({ color: P.trim, roughness: 0.5 }),
      joint: new THREE.MeshStandardMaterial({ color: P.joints, roughness: 0.35 }),
      eye: new THREE.MeshStandardMaterial({ color: P.glow, emissive: P.glow, emissiveIntensity: 1.5, toneMapped: false }),
      face: new THREE.MeshPhysicalMaterial({ color: P.face, roughness: 0.12, clearcoat: 1, emissive: P.glow, emissiveIntensity: 0 }),
      chest: new THREE.MeshStandardMaterial({ color: P.glow, emissive: P.glow, emissiveIntensity: 1 }),
      glint: new THREE.MeshBasicMaterial({ color: '#ffffff' }) as any,
      pod: new THREE.MeshStandardMaterial({ color: P.glow, emissive: P.glow, emissiveIntensity: 0.4 }),
    };
    const m = this.mats;
    const mesh = (g: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };

    // ---- torso: smooth lathe from hips to shoulders, chest plate, core light, shoulder pads, belt
    const prof = [[0, 0], [0.24, 0.02], [0.27, 0.18], [0.23, 0.42], [0.3, 0.72], [0.37, 1.02], [0.4, 1.18], [0.33, 1.28], [0.12, 1.34], [0, 1.35]].map(([r, y]) => new THREE.Vector2(r, y));
    const trunk = mesh(new THREE.LatheGeometry(prof, 28), m.body, this.torso); trunk.scale.z = 0.78;
    this.torso.position.y = 1.18; this.body.add(this.torso);
    const plate = mesh(new THREE.SphereGeometry(0.32, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), m.joint, this.torso, 0, 0.88, 0.16);
    plate.scale.set(0.95, 0.75, 0.42); plate.rotation.x = Math.PI / 2 - 0.15;
    this.chestRing = mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 28), m.trim, this.torso, 0, 0.92, 0.29);
    this.chest = mesh(new THREE.SphereGeometry(0.06, 16, 10), m.chest, this.torso, 0, 0.92, 0.29);
    for (const sx of [-1, 1]) { const pad = mesh(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.body, this.torso, sx * 0.4, 1.18, 0); pad.scale.set(1.05, 0.7, 1); pad.rotation.z = -sx * 0.35; }
    const belt = mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 32), m.trim, this.torso, 0, 0.3, 0); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.8;
    mesh(new THREE.BoxGeometry(0.16, 0.18, 0.07), m.trim, this.torso, 0.2, 0.26, 0.2).rotation.y = 0.5; // notebook pouch
    // ---- neck + head
    mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.24, 14), m.joint, this.body, 0, 2.62, 0);
    mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 20), m.trim, this.body, 0, 2.55, 0).rotation.x = Math.PI / 2;
    this.head.position.y = 3.02; this.body.add(this.head);
    const skull = mesh(new THREE.SphereGeometry(0.34, 32, 24), m.body, this.head); skull.scale.set(0.95, 1.04, 0.98);
    const crest = mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 32, Math.PI * 0.8), m.trim, this.head, 0, 0.0, 0); crest.rotation.set(0, Math.PI / 2, Math.PI * 0.1);
    // visor wraps the front of the head
    const visor = mesh(new THREE.SphereGeometry(0.3, 32, 20, Math.PI * 0.5 - Math.PI * 0.4, Math.PI * 0.8, Math.PI * 0.22, Math.PI * 0.5), m.face, this.head, 0, 0.0, 0.055);
    visor.scale.set(1.02, 1.05, 1.06);
    // eyes (with glints), brows, mouth — all light, sitting on the visor
    for (const x of [-0.105, 0.105]) {
      const e = mesh(new THREE.SphereGeometry(0.05, 16, 12), m.eye, this.head, x, 0.045, 0.372); e.scale.z = 0.45; this.eyes.push(e);
      const g = mesh(new THREE.SphereGeometry(0.014, 8, 6), m.glint, this.head, x + 0.018, 0.07, 0.392); this.glints.push(g);
      const b = mesh(new THREE.CapsuleGeometry(0.012, 0.085, 4, 8), m.eye, this.head, x, 0.13, 0.352); b.rotation.z = Math.PI / 2; this.brows.push(b);
    }
    this.mouthGroup.position.set(0, -0.11, 0.372); this.head.add(this.mouthGroup);
    const arc = (r: number, len: number, rotZ: number, y: number) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 6, 24, len), m.eye); o.rotation.z = rotZ; o.position.y = y; return o; };
    this.mouths.set('smile', arc(0.06, Math.PI * 0.55, Math.PI * 1.225, 0.04));
    this.mouths.set('grin', arc(0.075, Math.PI * 0.8, Math.PI * 1.1, 0.055));
    this.mouths.set('frown', arc(0.06, Math.PI * 0.55, Math.PI * 0.225, -0.05));
    const flat = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.08, 4, 8), m.eye); flat.rotation.z = Math.PI / 2; this.mouths.set('flat', flat);
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.011, 6, 20), m.eye); o.scale.y = 1.25; this.mouths.set('o', o);
    const wavyCurve = new THREE.CatmullRomCurve3([v(-0.06, 0, 0), v(-0.03, 0.012, 0), v(0, -0.004, 0), v(0.03, 0.012, 0), v(0.06, -0.008, 0)]);
    this.mouths.set('wavy', new THREE.Mesh(new THREE.TubeGeometry(wavyCurve, 24, 0.011, 6), m.eye));
    this.mouths.forEach(mm => { mm.visible = false; this.mouthGroup.add(mm); });
    // sensor pods at the sides of the head ("ears") — glow when listening
    for (const sx of [-1, 1]) {
      const pod = mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.08, 20), m.joint, this.head, sx * 0.33, 0.02, -0.02); pod.rotation.z = Math.PI / 2;
      const glow = mesh(new THREE.TorusGeometry(0.06, 0.014, 8, 20), m.pod, this.head, sx * 0.375, 0.02, -0.02); glow.rotation.y = Math.PI / 2; this.pods.push(glow);
    }
    // ---- hover legs: thigh, knee, shin, foot
    for (const x of [-0.15, 0.15]) {
      const leg = new THREE.Group(); leg.position.set(x, 1.2, 0); this.body.add(leg);
      mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.5, 14), m.body, leg, 0, -0.27, 0);
      mesh(new THREE.SphereGeometry(0.095, 14, 10), m.joint, leg, 0, -0.55, 0.01);
      mesh(new THREE.CylinderGeometry(0.085, 0.06, 0.42, 14), m.body, leg, 0, -0.8, 0);
      const foot = mesh(new THREE.CapsuleGeometry(0.06, 0.12, 4, 10), m.trim, leg, 0, -1.04, 0.05); foot.rotation.x = Math.PI / 2;
      this.legs.push(leg);
    }
    // ---- arms + hands (positioned every frame by IK, in world space)
    for (const side of [1, -1] as const) {
      const upper = mesh(new THREE.CylinderGeometry(0.085, 0.075, 1, 14), m.body, this.limbs);
      const fore = mesh(new THREE.CylinderGeometry(0.075, 0.058, 1, 14), m.body, this.limbs);
      const shoulder = mesh(new THREE.SphereGeometry(0.1, 14, 10), m.joint, this.limbs);
      const elbow = mesh(new THREE.SphereGeometry(0.088, 14, 10), m.joint, this.limbs);
      const wrist = mesh(new THREE.SphereGeometry(0.065, 12, 8), m.trim, this.limbs);
      const hand = new THREE.Group(); this.limbs.add(hand);
      const palm = mesh(new THREE.BoxGeometry(0.17, 0.19, 0.075), m.joint, hand, 0, 0.1, 0);
      palm.geometry.translate(0, 0, 0);
      const fingers: THREE.Mesh[] = [];
      [-0.06, -0.02, 0.02, 0.06].forEach(fx => fingers.push(mesh(new THREE.CapsuleGeometry(0.018, 1, 3, 6), m.joint, hand, fx, 0.2, 0)));
      const thumb = mesh(new THREE.CapsuleGeometry(0.02, 0.09, 3, 6), m.joint, hand, -0.1 * side, 0.1, 0.03); thumb.rotation.z = 0.8 * side;
      this.arms.push({ upper, fore, shoulder, elbow, wrist, hand, fingers, side, tip: v(), cur: v(side * 0.5, 1.4, 0.15) });
    }
    // ---- probe beam + notebook
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1, 6), new THREE.MeshBasicMaterial({ color: P.glow, transparent: true, opacity: 0.85 }));
    this.beam.visible = false; this.overlay.add(this.beam);
    this.notebook = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.26), new THREE.MeshStandardMaterial({ color: '#14081c' }));
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.24), new THREE.MeshStandardMaterial({ color: '#f2e6dc' })); pages.position.y = 0.02;
    this.notebook.add(cover, pages); this.notebook.visible = false; this.limbs.add(this.notebook);
    this.root.add(this.body);
    // state ring on the mat — readable from any angle, even from behind
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 48), new THREE.MeshBasicMaterial({ color: P.glow, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.root.add(this.ring);
    // speech bubble and pointer label live in the 3D world, so every view (including the AI's own) sees them
    this.speech = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false })); this.speech.renderOrder = 10; this.speech.visible = false; this.overlay.add(this.speech);
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false })); this.tag.renderOrder = 10; this.tag.visible = false; this.overlay.add(this.tag);
    const s = spec.scale ?? 1; this.body.scale.setScalar(s);
    for (const g of [this.root, this.limbs]) g.traverse(o2 => { o2.userData.id = '@' + spec.name; });
  }

  /** world position of the right index fingertip (for beams and carried parts) */
  handPos(side: 1 | -1 = 1) { return this.arms[side === 1 ? 0 : 1].tip.clone(); }
  headPos() { return this.head.getWorldPosition(v()); }
  eyeCamera(cam: THREE.PerspectiveCamera, look: V3) {
    const h = this.headPos(); const fwd = look.clone().sub(h).normalize();
    cam.position.copy(h).addScaledVector(fwd, 0.4); cam.lookAt(look);
  }
  /** is the part visually in hand yet (after the reach-and-grab moment)? */
  holds(id: string) { return this.holdingVisual === id && performance.now() > this.grabUntil; }

  update(dt: number, s: AvatarState, resolve: (t: AvatarState['lookAt']) => V3 | null) {
    this.t += dt; const now = performance.now();
    // --- movement: glide to the standing spot, hover and sway
    const goal = v(s.pos[0], 0, s.pos[1]); const cur = this.root.position;
    const dist = Math.hypot(goal.x - cur.x, goal.z - cur.z); const moving = dist > 0.05;
    if (moving) { const step = Math.min(dist, dt * 2.6); cur.x += (goal.x - cur.x) / dist * step; cur.z += (goal.z - cur.z) / dist * step; }
    this.body.position.y = 0.14 + Math.sin(this.t * 1.6) * 0.04;
    // --- what it's attending to
    const pointW = s.pointAt ? resolve(s.pointAt) : null;
    if (s.say !== this.lastSay) { this.lastSay = s.say; this.sayAt = this.t; }
    const talkingToUser = !!s.say && !pointW && (this.t - this.sayAt < 3.5 || s.state === 'warning' || s.state === 'unsure' || s.state === 'explaining' || s.state === 'done');
    const lookW = talkingToUser ? resolve('user') : (s.lookAt ? resolve(s.lookAt) : null) ?? pointW ?? (s.holding ? resolve(s.holding) : null);
    const faceTo = moving ? goal : lookW ?? v(0, 0, 0);
    const wantYaw = Math.atan2(faceTo.x - cur.x, faceTo.z - cur.z);
    let dy = wantYaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * Math.min(1, dt * 5);
    this.body.rotation.y = this.yaw;
    const busy = s.state === 'working' || !!pointW || (s.holding && now < this.grabUntil);
    this.lean += ((moving ? 0.18 : busy ? 0.3 : s.state === 'thinking' ? 0.05 : 0) - this.lean) * Math.min(1, dt * 4);
    this.torso.rotation.x = this.lean * 0.5; this.body.rotation.x = this.lean * 0.35;
    this.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(this.t * 7 + i * Math.PI) * 0.28 : 0.1 + Math.sin(this.t * 1.6 + i) * 0.03; });
    this.root.updateMatrixWorld(true);
    // --- head: look at the target (limited neck turn), tilt for state
    const ex = this.expr[s.state] ?? DEFAULT_EXPR[s.state];
    if (lookW) {
      const local = this.body.worldToLocal(lookW.clone()); const hp = this.head.position;
      const yawH = THREE.MathUtils.clamp(Math.atan2(local.x - hp.x, local.z - hp.z), -1.1, 1.1);
      const pitch = THREE.MathUtils.clamp(-Math.atan2(local.y - hp.y, Math.hypot(local.x - hp.x, local.z - hp.z)), -0.3, 0.9);
      this.head.rotation.y += (yawH - this.head.rotation.y) * Math.min(1, dt * 6);
      this.head.rotation.x += (pitch - this.head.rotation.x) * Math.min(1, dt * 6);
    } else { this.head.rotation.y *= 0.9; this.head.rotation.x += (Math.sin(this.t * 0.7) * 0.06 - this.head.rotation.x) * dt * 3; }
    this.head.rotation.z += (ex.tilt - this.head.rotation.z) * Math.min(1, dt * 5);
    this.face(ex, s, dt);
    this.mats.chest.emissiveIntensity = s.state === 'thinking' ? 1.6 + Math.sin(this.t * 5) * 1.3 : s.state === 'warning' ? 2.6 : 0.9;
    this.mats.chest.emissive.set(s.state === 'warning' ? '#ff3b5c' : this.spec.palette.glow);
    this.chestRing.rotation.z += dt * (s.state === 'thinking' ? 3 : 0.4);
    // --- holding: reach to grab first, then carry
    if (s.holding !== this.holdingVisual) { this.holdingVisual = s.holding; if (s.holding) this.grabUntil = now + 900; }
    // --- hand targets (body-local unless a world point)
    const B = (x: number, y: number, z: number) => this.body.localToWorld(v(x, y, z));
    const wave = Math.sin(this.t * 8) * 0.18;
    let R: V3 = B(0.52, 1.45, 0.12), Lh: V3 = B(-0.52, 1.45, 0.12);
    let rPose: Pose = 'open', lPose: Pose = 'open';
    switch (s.gesture) {
      case 'explain': R = B(0.45, 2.0 + Math.sin(this.t * 3) * 0.05, 0.75); Lh = B(-0.45, 2.0 - Math.sin(this.t * 3) * 0.05, 0.75); break;
      case 'shrug': R = B(0.8, 2.5, 0.35); Lh = B(-0.8, 2.5, 0.35); break;
      case 'stop': R = B(0.3, 2.65, 0.85); break;
      case 'think': R = B(0.1, 2.78, 0.4); rPose = 'grip'; Lh = B(-0.15, 2.0, 0.4); lPose = 'grip'; break;
      case 'wave': R = B(0.75 + wave, 3.05, 0.25); break;
      case 'count': R = B(0.3, 2.25, 0.75); rPose = 'count'; break;
    }
    if (s.writing) { Lh = B(-0.2, 1.95, 0.6); lPose = 'grip'; R = B(-0.08 + Math.sin(this.t * 9) * 0.04, 2.02, 0.62); rPose = 'grip'; }
    if (s.holding) {
      const p = resolve(s.holding);
      if (now < this.grabUntil && p) { R = p.clone().setY(0.45); rPose = 'grip'; }
      else { R = B(0.22, 1.85, 0.8); rPose = 'grip'; }
    }
    if (pointW) { R = pointW.clone().add(v(0, 0.35, 0)); rPose = 'point'; }
    this.countN = s.count;
    this.solveArm(this.arms[0], R, rPose, dt, B);
    this.solveArm(this.arms[1], Lh, lPose, dt, B);
    // --- probe beam from the fingertip to what it's pointing at
    this.beam.visible = !!pointW;
    if (pointW) { const a = this.arms[0].tip; this.place(this.beam, a, pointW); (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.t * 10) * 0.3; }
    // --- notebook in the left hand while writing checks
    this.notebook.visible = s.writing;
    if (s.writing) { this.notebook.position.copy(this.arms[1].tip).add(v(0, 0.02, 0)); this.notebook.rotation.set(-0.5, this.yaw, 0); }
    // --- speech bubble sprite above the head
    if (s.say !== this.speechText) { this.speechText = s.say; if (s.say) this.drawLabel(this.speech, s.say, s.state === 'warning' ? '#ffd0d8' : '#f2e6dc', '#2b1d18', 26, 520); }
    this.speech.visible = !!s.say; if (s.say) this.speech.position.copy(this.headPos()).add(v(0, 0.95, 0));
    // --- pointer label at the target (names the pin/part I'm pointing at)
    const tagWanted = s.pointAt && typeof s.pointAt === 'string' ? s.pointAt : '';
    if (tagWanted !== this.tagText) { this.tagText = tagWanted; if (tagWanted) this.drawLabel(this.tag, tagWanted, '#14081c', '#ffd8a8', 30, 260); }
    this.tag.visible = !!tagWanted && !!pointW; if (this.tag.visible) this.tag.position.copy(pointW!).add(v(0, 0.55, 0));
    // --- state ring colour
    const RC: Record<AgentState, string> = { idle: this.spec.palette.glow, listening: '#8ad0ff', thinking: this.spec.palette.glow, working: '#ffb02e', explaining: '#f2e6dc', unsure: '#8b93ad', warning: '#ff3b5c', done: '#3ddc97' };
    const rm = this.ring.material as THREE.MeshBasicMaterial; rm.color.set(RC[s.state]); rm.opacity = s.state === 'thinking' || s.state === 'warning' ? 0.45 + Math.abs(Math.sin(this.t * 4)) * 0.5 : 0.7;
  }

  /** the face: eyes (size, lids, blink, glance), brows, mouth, sensor pods — all from the expression table */
  private face(ex: Expression, s: AvatarState, dt: number) {
    const k = Math.min(1, dt * 10);
    const col = ex.eyeColor === 'glow' ? this.spec.palette.glow : ex.eyeColor;
    this.mats.eye.color.lerp(new THREE.Color(col), k); this.mats.eye.emissive.lerp(new THREE.Color(col), k);
    // tiny eye glances: the eyes move a little, every few seconds
    if (this.t > this.nextGlance) { this.glance.set((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.015, 0); this.nextGlance = this.t + 1.5 + Math.random() * 2.5; }
    const blink = (this.t % 4.2) < 0.12 ? 0.08 : 1;
    const open = (1 - ex.lid * 0.7) * blink;
    this.eyes.forEach((e, i) => {
      const x = i === 0 ? -0.105 : 0.105;
      e.scale.x += (ex.eye[0] - e.scale.x) * k; e.scale.y += (ex.eye[1] * open - e.scale.y) * Math.min(1, dt * 18);
      e.position.x = x + this.glance.x; e.position.y = 0.045 - ex.lid * 0.012 + this.glance.y;
      const g = this.glints[i]; g.position.set(e.position.x + 0.018, e.position.y + 0.025 * e.scale.y, 0.392); g.visible = e.scale.y > 0.45 && s.state !== 'warning';
      // brows: inner end up (+) = worried; down (-) = focused/angry. Asymmetry raises one brow (thinking)
      const b = this.brows[i]; const side = x < 0 ? 1 : -1; // right brow (x<0): positive z-rotation raises the inner end
      const asym = (ex.browAsym ?? 0) * (i === 1 ? 1 : 0);
      b.rotation.z += (Math.PI / 2 + side * ex.browInner - b.rotation.z) * k;
      b.position.y += (0.13 + ex.browRaise + asym * 0.06 + (1 - open) * -0.01 - b.position.y) * k;
    });
    // mouth: shape from the table; opens and closes while talking
    const speaking = s.say && this.t - this.sayAt < 2.2;
    this.mouths.forEach((mm, name) => { mm.visible = name === (speaking && ex.mouth !== 'o' ? (ex.mouth === 'grin' ? 'grin' : 'o') : ex.mouth); });
    if (speaking) { const o = 0.6 + Math.abs(Math.sin(this.t * 11)) * 0.7; this.mouthGroup.scale.set(1, o, 1); } else this.mouthGroup.scale.set(1, 1, 1);
    this.mats.face.emissiveIntensity = speaking ? 0.05 + Math.abs(Math.sin(this.t * 11)) * 0.08 : 0.02;
    // sensor pods glow when listening or thinking
    const podOn = ex.pods ? 1.4 + Math.sin(this.t * 4) * 0.8 : 0.35;
    this.mats.pod.emissiveIntensity += (podOn - this.mats.pod.emissiveIntensity) * k;
  }

  private solveArm(arm: AvatarBody['arms'][number], target: V3, pose: Pose, dt: number, B: (x: number, y: number, z: number) => V3) {
    arm.cur.lerp(target, Math.min(1, dt * 7));
    const S = B(arm.side * SHOULDER_X, SHOULDER_Y + (this.lean * -0.25), this.lean * 0.45);
    const d = arm.cur.clone().sub(S); const len = Math.min(Math.max(d.length(), 0.35), L1 + L2 - 0.02); const dir = d.normalize();
    const T = S.clone().addScaledVector(dir, len);
    const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const pole = B(arm.side * 1.2, SHOULDER_Y - 1.2, -0.6).sub(S);
    const n = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const E = S.clone().addScaledVector(dir, a).addScaledVector(n, h);
    this.place(arm.upper, S, E); this.place(arm.fore, E, T);
    arm.shoulder.position.copy(S); arm.elbow.position.copy(E); arm.wrist.position.copy(T);
    arm.hand.position.copy(T);
    arm.hand.quaternion.setFromUnitVectors(UP, T.clone().sub(E).normalize());
    const lens = pose === 'point' ? [0.05, 0.05, 0.05, 0.2] : pose === 'grip' ? [0.06, 0.06, 0.06, 0.06] : pose === 'count' ? [0.05, 0.05, 0.05, 0.05] : [0.14, 0.16, 0.17, 0.15];
    const order = arm.side === 1 ? [3, 2, 1, 0] : [0, 1, 2, 3];
    if (pose === 'count') order.forEach((fi, k) => { if (k < Math.max(1, Math.min(4, this.countN))) lens[fi] = 0.18; });
    arm.fingers.forEach((f, i) => { const L = arm.side === 1 ? lens[i] : lens[3 - i]; f.scale.y += (L - f.scale.y) * 0.3; f.position.y = 0.2 + f.scale.y / 2; });
    const fi = arm.side === 1 ? 3 : 0; const f = arm.fingers[fi];
    arm.tip.copy(arm.hand.localToWorld(v(f.position.x, f.position.y + f.scale.y / 2, 0)));
  }
  countN = 0;

  private drawLabel(sp: THREE.Sprite, text: string, bg: string, fg: string, px: number, maxW: number) {
    const c = document.createElement('canvas'); const g = c.getContext('2d')!; const font = `600 ${px}px Inter Tight, system-ui, sans-serif`;
    g.font = font; const words = text.split(' '); const lines: string[] = []; let line = '';
    for (const w of words) { const t2 = line ? line + ' ' + w : w; if (g.measureText(t2).width > maxW && line) { lines.push(line); line = w; } else line = t2; }
    lines.push(line); const W = Math.min(maxW, Math.max(...lines.map(l => g.measureText(l).width))) + px * 1.2, H = lines.length * px * 1.3 + px * 0.8;
    c.width = Math.ceil(W); c.height = Math.ceil(H + px * 0.5); g.font = font;
    g.fillStyle = bg; g.beginPath(); (g as any).roundRect(0, 0, W, H, px * 0.5); g.fill();
    g.beginPath(); g.moveTo(W / 2 - px * 0.4, H); g.lineTo(W / 2, H + px * 0.45); g.lineTo(W / 2 + px * 0.4, H); g.fill();
    g.fillStyle = fg; g.textBaseline = 'top'; lines.forEach((l, i) => g.fillText(l, px * 0.6, px * 0.4 + i * px * 1.3));
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = sp.material as THREE.SpriteMaterial; m.map?.dispose(); m.map = tex; m.needsUpdate = true;
    const k = 0.0058; sp.scale.set(c.width * k, c.height * k, 1); sp.center.set(0.5, 0);
  }
  /** a camera aimed at my own body, so I can check my pose */
  selfCamera(cam: THREE.PerspectiveCamera, close = false) {
    const b = this.root.position; const f = v(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const side = v(f.z, 0, -f.x);
    if (close) { cam.position.copy(b).addScaledVector(f, 1.6).addScaledVector(side, 0.35).setY(3.25); cam.lookAt(b.x, 3.1, b.z); return; }
    cam.position.copy(b).addScaledVector(f, 4.8).addScaledVector(side, 1.8).setY(3.6); cam.lookAt(b.x, 2.7, b.z);
  }

  private place(m: THREE.Mesh, a: V3, b: V3) {
    const d = b.clone().sub(a); const L = d.length() || 0.001;
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.divideScalar(L)); m.scale.set(1, L, 1);
  }
}
type Pose = 'open' | 'point' | 'grip' | 'count';
