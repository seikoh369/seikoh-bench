// The look of the world around the bench: room, lighting, wall art, props, printed board labels.
// Kept apart from the bench logic so a bigger engine can rebuild the same room from SCENE_LOOK.
import * as THREE from 'three';
import { drawImp, drawText, drawSigil, SIGILS, textW } from './seikoh';
import { PINS_TOP, PINS_BOT, WALL, WALL_Z, type WallItem } from './state';

/** Engine-neutral description of the room (see AVATAR_SPEC.md → "Scene look") */
export const SCENE_LOOK = {
  palette: { night: '#0b0f1a', desk: '#2a1d17', wall: '#121829', pegboard: '#1b2340', ember: '#ff5a36', glow: '#ffd8a8', cool: '#6f8cff' },
  lights: [
    { kind: 'hemisphere', sky: '#dfe6ff', ground: '#1a0c1d', intensity: 0.55 },
    { kind: 'key', color: '#fff1e0', intensity: 2.2, from: [5, 12, 7], shadows: true },
    { kind: 'lamp', color: '#ffb36b', intensity: 28, from: [-6.2, 4.4, -2.0], at: [0, 0, 0.5] },
    { kind: 'rim', color: '#6f8cff', intensity: 1.2, from: [-4, 6, -10] },
    { kind: 'ember', color: '#ff5a36', intensity: 4, from: [0.6, 8.6, -7.4] },
  ],
  props: ['pegboard tool wall holding the owner\'s real gear (src/inventory.json), each item labelled and pickable', 'SEIKOH neon and sigils', 'desk lamp', 'cutting mat', 'ESP32 with printed pin labels'],
};

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tex = (c: HTMLCanvasElement, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const shadowAll = (o: THREE.Object3D, cast = true, receive = true) => o.traverse(x => { if ((x as THREE.Mesh).isMesh) { x.castShadow = cast; x.receiveShadow = receive; } });

export function buildWorkshop(scene: THREE.Scene, high: boolean) {
  const L = SCENE_LOOK.palette;
  scene.background = new THREE.Color(L.night);
  scene.fog = new THREE.Fog(L.night, 22, 46);

  // ---- lights
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a0c1d, 0.55));
  const key = new THREE.DirectionalLight(0xfff1e0, 1.8); key.position.set(5, 12, 7);
  if (high) { key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const c = key.shadow.camera; c.left = -9; c.right = 9; c.top = 9; c.bottom = -9; c.near = 1; c.far = 30; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; key.shadow.radius = 4; }
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x6f8cff, 1.2); rim.position.set(-4, 6, -10); scene.add(rim);
  const ember = new THREE.PointLight(0xff5a36, 4, 14, 1.6); ember.position.set(0.6, 8.6, -7.4); scene.add(ember);

  // ---- desk surface (beyond the mat): dark wood
  const [wc, wg] = canvas(1024, 1024);
  wg.fillStyle = L.desk; wg.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) { wg.strokeStyle = `rgba(${60 + Math.random() * 30},${38 + Math.random() * 20},${28},${0.25 + Math.random() * 0.3})`; wg.lineWidth = 1 + Math.random() * 3; const y = Math.random() * 1024; wg.beginPath(); wg.moveTo(0, y); for (let x = 0; x <= 1024; x += 64) wg.lineTo(x, y + Math.sin(x / 90 + i) * 6); wg.stroke(); }
  const wood = tex(wc); wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(3, 3);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(30, 0.6, 22), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.7 }));
  desk.position.set(0, -0.4, -1); desk.receiveShadow = true; scene.add(desk);

  // ---- pegboard back wall with SEIKOH neon + sigils
  const [pc, pg] = canvas(2048, 1024);
  pg.fillStyle = L.pegboard; pg.fillRect(0, 0, 2048, 1024); pg.fillStyle = '#0d1226';
  for (let y = 24; y < 1024; y += 48) for (let x = 24; x < 2048; x += 48) { pg.beginPath(); pg.arc(x, y, 6, 0, Math.PI * 2); pg.fill(); }
  const wallMat = new THREE.MeshStandardMaterial({ map: tex(pc), roughness: 0.9 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 15), wallMat); wall.position.set(0, 6.6, -9); wall.receiveShadow = true; scene.add(wall);
  // neon sign: SEIKOH in the pixel font + the imp, glowing (bloom picks it up)
  const [nc, ng] = canvas(640, 160); const s = 4;
  ng.clearRect(0, 0, 640, 160); drawImp(ng, 2, 2, s, 3, false, false);
  ng.save(); ng.scale(2, 2); drawText(ng, 'SEIKOH', Math.round(46 * s / 2 / 2), 8, s, '#ffe7c2', false); ng.restore();
  const neonTex = tex(nc); neonTex.magFilter = THREE.NearestFilter;
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: neonTex, transparent: true, toneMapped: false }));
  neon.position.set(0.6, 7.2, -8.95); scene.add(neon);
  // sigils in ember along the wall
  Object.keys(SIGILS).forEach((name, i) => {
    const [sc, sg] = canvas(64, 64); drawSigil(sg, name, 0, 0, 4, '#ff5a36');
    const t = tex(sc); t.magFilter = THREE.NearestFilter;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, opacity: 0.85 }));
    p.position.set(i < 3 ? -7.6 + i * 1.3 : 6.2 + (i - 3) * 1.3, 7.2, -8.95); scene.add(p);
  });
  void textW;

  buildToolWall(scene);

  // ---- desk lamp (warm pool of light on the mat)
  const lamp = new THREE.Group(); lamp.position.set(-8.6, 0, -3.2); lamp.rotation.y = Math.PI * 0.15;
  const metal = new THREE.MeshStandardMaterial({ color: '#2a3150', metalness: 0.6, roughness: 0.35 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.2, 24), metal); base.position.y = 0.1; lamp.add(base);
  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 10), metal); arm1.position.set(0.3, 1.7, 0.2); arm1.rotation.z = -0.25; lamp.add(arm1);
  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 10), metal); arm2.position.set(1.4, 3.6, 0.6); arm2.rotation.set(0.4, 0, -1.0); lamp.add(arm2);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.8, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#ff5a36', roughness: 0.4, side: THREE.DoubleSide }));
  shade.position.set(2.3, 4.5, 1.0); shade.rotation.set(0.5, 0, -0.6); lamp.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff1c2', toneMapped: false })); bulb.position.set(2.2, 4.3, 0.95); lamp.add(bulb);
  shadowAll(lamp); scene.add(lamp);
  const spot = new THREE.SpotLight(0xffb36b, 28, 18, 0.6, 0.7, 1.4); spot.position.set(-6.2, 4.4, -2.0); spot.target.position.set(0, 0, 0.5);
  if (high) { spot.castShadow = true; spot.shadow.mapSize.set(512, 512); spot.shadow.bias = -0.001; }
  scene.add(spot, spot.target);
  return { key };
}

/** printed pin labels + markings for the ESP32's top face (a canvas texture for BoxGeometry's +y face) */
export function boardSilkscreen() {
  const W = 1040, H = 560; const [c, g] = canvas(W, H);
  g.fillStyle = '#1b2a55'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#2f4580'; g.lineWidth = 3; g.strokeRect(10, 10, W - 20, H - 20);
  g.fillStyle = '#e9eefc'; g.textAlign = 'center'; g.font = 'bold 19px Inter Tight, system-ui';
  const u = (x: number) => (x + 2.6) / 5.2 * W, vz = (z: number) => (z + 1.4) / 2.8 * H;
  PINS_TOP.forEach((n, i) => { const x = -2.1 + i * 0.3; g.fillText(n, u(x), vz(-1.2) + 46); });
  PINS_BOT.forEach((n, i) => { const x = -2.1 + i * 0.3; g.fillText(n.startsWith('GND') ? 'GND' : n, u(x), vz(1.2) - 34); });
  g.font = 'bold 30px Inter Tight, system-ui'; g.fillStyle = '#c7d2f5'; g.textAlign = 'left'; g.fillText('ESP32 DEVKIT V1', 60, H / 2 + 10);
  const [ic, ig] = canvas(40, 34); drawImp(ig, 1, 1, 1, 0, false, false); g.imageSmoothingEnabled = false; g.globalAlpha = 0.8; g.drawImage(ic, 60, H / 2 + 26, 80, 68); g.globalAlpha = 1;
  g.font = 'bold 18px Inter Tight, system-ui'; g.fillStyle = '#8b93ad'; g.fillText('SEIKOH BENCH', 150, H / 2 + 72);
  return tex(c);
}
export function chipLabel() {
  const [c, g] = canvas(512, 420);
  g.fillStyle = '#b9bdc9'; g.fillRect(0, 0, 512, 420); g.strokeStyle = '#8f94a3'; g.lineWidth = 6; g.strokeRect(16, 16, 480, 388);
  g.fillStyle = '#3a3f52'; g.font = 'bold 54px Inter Tight, system-ui'; g.textAlign = 'center'; g.fillText('ESP32-WROOM-32', 256, 190);
  g.font = '30px Inter Tight, system-ui'; g.fillText('Wi-Fi + BT  ·  240 MHz', 256, 250);
  return tex(c);
}
export { shadowAll };

/** Max's gear hung on the pegboard. Every item is pickable (userData.id = "wall:<id>"). */
export const wallPos = new Map<string, THREE.Vector3>();
function buildToolWall(scene: THREE.Scene) {
  const g = new THREE.Group(); g.name = 'toolwall';
  const COL: Record<string, string> = { uno: '#1f7a8c', dfrduino: '#2456a6', mega: '#1f7a8c', cyd: '#d9b43a', esp32b: '#1b2a55', epaper: '#2b2b2b', lcdkeypad: '#1e5fa8', motorshield: '#245e2f', mpu6050: '#5b3a8a', hcsr04: '#1e5fa8', levelshift: '#2456a6' };
  const std = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
  for (const it of WALL) {
    const key = it.id.slice(5); const [x, y] = it.slot; const z = WALL_Z + 0.12;
    const item = new THREE.Group(); item.position.set(x, y, z);
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8), std('#8b93ad', { metalness: 0.7 })); peg.rotation.x = Math.PI / 2; peg.position.set(0, 0.62, 0); item.add(peg);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px = 0, py = 0, pz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); item.add(m); return m; };
    switch (it.kind) {
      case 'board': case 'shield': {
        const w = key === 'mega' ? 2.2 : key === 'epaper' ? 0.9 : key === 'cyd' ? 1.7 : 1.5, h = key === 'epaper' ? 0.9 : 1.05;
        add(new THREE.BoxGeometry(w, h, 0.07), std(COL[key] ?? '#245e2f'));
        if (key === 'cyd') add(new THREE.PlaneGeometry(1.3, 0.85), std('#05070d', { roughness: 0.15, emissive: '#16203f', emissiveIntensity: 0.6 }), 0, 0, 0.04);
        else if (key === 'epaper') add(new THREE.PlaneGeometry(0.6, 0.6), std('#e9e4d8', { roughness: 0.9 }), 0, 0, 0.04);
        else if (key === 'lcdkeypad') { add(new THREE.PlaneGeometry(1.1, 0.35), std('#7fbf3f', { emissive: '#3d7a10', emissiveIntensity: 0.5 }), 0, 0.2, 0.04); for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10), std('#c3c6d4'), -0.4 + i * 0.2, -0.28, 0.05).rotation.x = Math.PI / 2; }
        else { add(new THREE.BoxGeometry(0.35, 0.35, 0.06), std('#1a1a1f'), 0.15, 0, 0.06); for (let i = 0; i < Math.round(w / 0.16); i++) add(new THREE.BoxGeometry(0.06, 0.1, 0.08), std('#14081c'), -w / 2 + 0.1 + i * 0.16, h / 2 - 0.08, 0.06); }
        if (key === 'uno' || key === 'mega' || key === 'dfrduino') add(new THREE.BoxGeometry(0.3, 0.25, 0.2), std('#c3c6d4', { metalness: 0.8 }), -w / 2 + 0.15, 0.25, 0.1);
        break;
      }
      case 'sensor': case 'module': {
        add(new THREE.BoxGeometry(key === 'hcsr04' ? 1.3 : 0.7, 0.5, 0.06), std(COL[key] ?? '#2456a6'));
        if (key === 'hcsr04') for (const dx of [-0.35, 0.35]) add(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 20), std('#c3c6d4', { metalness: 0.8, roughness: 0.3 }), dx, 0, 0.18).rotation.x = Math.PI / 2;
        else add(new THREE.BoxGeometry(0.2, 0.2, 0.05), std('#1a1a1f'), 0, 0, 0.05);
        break;
      }
      case 'strip': { const reel = add(new THREE.TorusGeometry(0.4, 0.12, 12, 32), std('#f2f4fb')); void reel; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(i / 8, 1, 0.6), toneMapped: false }), Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.12); } break; }
      case 'passive': {
        add(new THREE.BoxGeometry(1.0, 0.6, 0.45), new THREE.MeshPhysicalMaterial({ color: '#cfe3ff', transparent: true, opacity: 0.25, roughness: 0.05 }), 0, 0, 0.18);
        const c = key === 'led' ? '#ff3b5c' : key === 'capacitor' ? '#2456a6' : '#e8c79a';
        for (let i = 0; i < 7; i++) add(key === 'capacitor' ? new THREE.CylinderGeometry(0.08, 0.08, 0.22, 12) : new THREE.CylinderGeometry(0.04, 0.04, 0.22, 8), key === 'led' ? new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.4 }) : std(c), -0.36 + i * 0.12, -0.15, 0.2).rotation.z = 0.3 * (i % 2 ? 1 : -1);
        break;
      }
      case 'power': { add(new THREE.CylinderGeometry(0.1, 0.1, 0.45, 14), std('#14081c')); add(new THREE.TorusGeometry(0.3, 0.04, 8, 24, Math.PI * 1.4), std('#14081c'), 0, -0.4, 0); break; }
      case 'wire': ['#ff3b5c', '#ffe08a', '#4fd1c5', '#8a6496'].forEach((c, i) => add(new THREE.TorusGeometry(0.28 + i * 0.05, 0.025, 6, 28), std(c), 0, -0.05, 0.02 + i * 0.03)); break;
      default: { add(new THREE.BoxGeometry(1.1, 0.8, 0.6), std('#b08a5a', { roughness: 0.9 }), 0, 0, 0.25); }
    }
    // name tag under the item
    const [lc, lg] = canvas(320, 64); lg.fillStyle = '#f2e6dc'; (lg as any).roundRect(0, 0, 320, 64, 12); lg.fill();
    lg.fillStyle = '#14081c'; const label = it.name.replace(/\s*\(.*\)/, ''); let fs = 30; lg.font = `bold ${fs}px Inter Tight, system-ui`; while (lg.measureText(label).width > 296 && fs > 16) { fs -= 2; lg.font = `bold ${fs}px Inter Tight, system-ui`; }
    lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.fillText(label, 160, 33);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.3), new THREE.MeshStandardMaterial({ map: tex(lc), roughness: 0.8 })); tag.position.set(0, -0.72, 0.02); item.add(tag);
    item.traverse(o => { o.userData.id = it.id; if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
    g.add(item); wallPos.set(it.id, new THREE.Vector3(x, y, z + 0.2));
  }
  scene.add(g);
}
export type { WallItem };
