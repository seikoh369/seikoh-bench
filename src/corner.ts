// Claude's corner: the right-hand wall and the floor around it. Notes on a corkboard, boards
// (dashboard / checklist / whiteboard), and decor — all drawn from room data, never hand-placed code,
// so a daily visit can change the room without touching the bench.
import * as THREE from 'three';
import type { Room, Decor, Note, Board } from './state';
import { drawImp, drawSigil, SIGILS } from './seikoh';

export const CORNER = { wallX: 11.3, view: { pos: [2.6, 4.3, -1.7] as const, at: [11.3, 3.6, -1.7] as const },
  /** where the user's walk ends when they press "Go to Claude's corner" */
  walkTo: { pos: [0.4, 4.6, -1.7] as const, at: [11.3, 3.5, -1.7] as const } };
const NOTE_BG: Record<string, string> = { peach: '#ffd8a8', yellow: '#fff1a8', blue: '#bfe0ff', green: '#c9f2c9', pink: '#ffc9dc' };
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function wrap(g: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = []; for (const para of text.split('\n')) { let line = ''; for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } out.push(line); } return out;
}

/** the fixed parts of the corner: side wall, corkboard, sign */
export function buildCorner(scene: THREE.Scene) {
  const X = CORNER.wallX;
  const [wc, wg] = canvas(1024, 1024); wg.fillStyle = '#1d1512'; wg.fillRect(0, 0, 1024, 1024);
  for (let x = 0; x < 1024; x += 128) { wg.fillStyle = x % 256 ? '#211813' : '#1a130f'; wg.fillRect(x, 0, 126, 1024); }
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), new THREE.MeshStandardMaterial({ map: tex(wc), roughness: 0.9 }));
  wall.rotation.y = -Math.PI / 2; wall.position.set(X, 5.6, -0.2); wall.receiveShadow = true; scene.add(wall);
  // corkboard
  const [cc, cg] = canvas(512, 256); cg.fillStyle = '#b5824f'; cg.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2600; i++) { cg.fillStyle = `rgba(${90 + Math.random() * 60},${55 + Math.random() * 40},${25},${0.35})`; cg.fillRect(Math.random() * 512, Math.random() * 256, 2, 2); }
  const cork = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.3, 5.5), [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshStandardMaterial(i === 1 ? { map: tex(cc), roughness: 1 } : { color: '#3a2a22' })));
  cork.position.set(X - 0.06, 3.7, -5.95); cork.receiveShadow = true; scene.add(cork);
  // sign
  const [sc, sg] = canvas(1024, 160); sg.font = 'bold 92px Inter Tight, system-ui'; sg.textAlign = 'center'; sg.textBaseline = 'middle';
  sg.shadowColor = '#d97757'; sg.shadowBlur = 24; sg.fillStyle = '#ffd8a8'; sg.fillText("CLAUDE'S CORNER", 512, 84);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.88), new THREE.MeshBasicMaterial({ map: tex(sc), transparent: true, toneMapped: false }));
  sign.rotation.y = -Math.PI / 2; sign.position.set(X - 0.05, 5.95, -5.95); scene.add(sign);
}

export class RoomView {
  group = new THREE.Group(); pos = new Map<string, THREE.Vector3>(); private last: Room | null = null; private spin: THREE.Object3D[] = [];
  constructor(scene: THREE.Scene) { scene.add(this.group); }
  tick(t: number) { this.spin.forEach((o, i) => { o.rotation.y = t * 0.6 + i; o.position.y = (o.userData.baseY ?? 1) + Math.sin(t * 1.4 + i) * 0.08; }); }
  render(room: Room) {
    if (room === this.last) return; this.last = room;
    this.group.clear(); this.pos.clear(); this.spin = [];
    room.notes.forEach((n, i) => this.note(n, i));
    room.boards.forEach((b, i) => this.board(b, i));
    room.decor.forEach(d => this.decor(d));
  }
  private tag(o: THREE.Object3D, id: string) { o.traverse(x => { x.userData.id = 'room:' + id; if ((x as THREE.Mesh).isMesh) x.castShadow = true; }); }

  private note(n: Note, i: number) {
    if (i >= 15) return; // 5 × 3 on the corkboard
    const X = CORNER.wallX - 0.14, col = i % 5, row = Math.floor(i / 5);
    const [c, g] = canvas(256, 256); g.fillStyle = NOTE_BG[n.color] ?? NOTE_BG.peach; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#2b1d18'; g.font = 'bold 26px Inter Tight, system-ui'; const tl = wrap(g, n.title, 228); tl.slice(0, 2).forEach((l, k) => g.fillText(l, 14, 38 + k * 30));
    g.font = '19px Inter Tight, system-ui'; const xl = wrap(g, n.text, 228); xl.slice(0, 7).forEach((l, k) => g.fillText(l, 14, 104 + k * 22));
    const fit = { titleCut: tl.length > 2, textLinesDropped: Math.max(0, xl.length - 7) };
    g.font = 'italic 16px Inter Tight, system-ui'; g.fillStyle = '#6b4a3a'; g.fillText(`— ${n.by} · ${n.date}`, 14, 244);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.9, side: THREE.DoubleSide }));
    m.rotation.set(0, -Math.PI / 2, ((i * 37) % 9 - 4) * 0.012);
    const z = -8.13 + col * 1.06, y = 4.75 - row * 1.04; m.position.set(X, y, z);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: '#c21f45' })); pin.position.set(X - 0.04, y + 0.4, z);
    const g2 = new THREE.Group(); g2.add(m, pin); this.tag(g2, n.id); g2.userData.fit = fit; this.group.add(g2); this.pos.set(n.id, new THREE.Vector3(X - 0.1, y, z));
  }

  private board(b: Board, i: number) {
    // four slots, 2 × 2, right of the corkboard. 900 px canvas: 60 monospace characters fit at full size
    const X = CORNER.wallX - 0.12; const [z, y] = ([[-0.95, 4.65], [-0.95, 2.45], [3.25, 4.65], [3.25, 2.45]] as const)[i] ?? [3.25, 2.45];
    const W = 900, H = 420; const [c, g] = canvas(W, H); const dash = b.kind === 'dashboard';
    g.fillStyle = dash ? '#0b0f1a' : '#f4f1ea'; g.fillRect(0, 0, W, H);
    g.fillStyle = dash ? '#d97757' : '#2b1d18'; g.fillRect(0, 0, W, 56);
    g.fillStyle = dash ? '#0b0f1a' : '#f4f1ea'; g.font = 'bold 32px Inter Tight, system-ui'; g.fillText(b.title, 20, 40);
    const lines = b.lines.slice(0, 8), clipped: number[] = [];
    const font = (px: number) => dash ? `${px}px ui-monospace, Menlo, monospace` : `${px}px Inter Tight, system-ui`;
    const avail = (l: string) => W - 24 - (b.kind === 'checklist' && /^\[[ x]\]/i.test(l) ? 58 : 22);
    const text = (l: string) => b.kind === 'checklist' ? l.replace(/^\[[ x]\]\s*/i, '') : l;
    let px = 24; g.font = font(px); // shrink until the longest line fits (not below 16 px)
    while (px > 16 && lines.some(l => g.measureText(text(l)).width > avail(l))) { px -= 1; g.font = font(px); }
    const step = Math.max(px + 14, 40);
    lines.forEach((l, k) => {
      const yy = 96 + k * step; let x = 22;
      if (b.kind === 'checklist') { const done = /^\[x\]/i.test(l); g.strokeStyle = '#2b1d18'; g.lineWidth = 3; g.strokeRect(22, yy - 20, 22, 22); if (done) { g.beginPath(); g.moveTo(25, yy - 9); g.lineTo(32, yy - 2); g.lineTo(42, yy - 17); g.stroke(); } x = 58; }
      if (g.measureText(text(l)).width > avail(l)) clipped.push(k + 1);
      g.fillStyle = dash ? '#ffe08a' : '#2b1d18'; g.fillText(text(l), x, yy);
    });
    g.font = 'italic 17px Inter Tight, system-ui'; g.fillStyle = dash ? '#8b93ad' : '#6b4a3a'; g.fillText(`${b.by} · ${b.date}`, 20, H - 14);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 4.1), new THREE.MeshStandardMaterial({ color: dash ? '#14081c' : '#c3c6d4', metalness: 0.4 }));
    frame.position.set(X + 0.02, y, z);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.92, 1.83), dash ? new THREE.MeshBasicMaterial({ map: tex(c), toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.6 }));
    face.rotation.y = -Math.PI / 2; face.position.set(X - 0.04, y, z);
    const g2 = new THREE.Group(); g2.add(frame, face); this.tag(g2, b.id); this.group.add(g2); this.pos.set(b.id, new THREE.Vector3(X - 0.1, y, z));
    g2.userData.fit = { fontPx: px, clipped, dropped: Math.max(0, b.lines.length - 8) };
  }

  private decor(d: Decor) {
    const g = new THREE.Group(); const std = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    const col = d.color ?? '';
    switch (d.kind) {
      case 'plant': {
        add(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 18), std(col || '#c46a43'), 0, 0.25, 0);
        add(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 18), std('#3a2a22'), 0, 0.49, 0);
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const leaf = add(new THREE.SphereGeometry(0.2, 10, 8), std(i % 2 ? '#3f8f4f' : '#56a868'), Math.cos(a) * 0.18, 0.75 + (i % 3) * 0.15, Math.sin(a) * 0.18); leaf.scale.set(0.55, 1.5, 0.3); leaf.rotation.set(Math.sin(a) * 0.6, a, Math.cos(a) * 0.6); }
        break;
      }
      case 'mug': { add(new THREE.CylinderGeometry(0.17, 0.15, 0.36, 18), std(col || '#d97757'), 0, 0.18, 0); const h = add(new THREE.TorusGeometry(0.1, 0.03, 8, 16), std(col || '#d97757'), 0.19, 0.2, 0); h.rotation.y = Math.PI / 2; add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 18), std('#3a1d10'), 0, 0.34, 0); break; }
      case 'crate': { add(new THREE.BoxGeometry(0.9, 0.7, 0.9), std(col || '#a5784a', { roughness: 0.9 }), 0, 0.35, 0); break; }
      case 'books': { ['#c21f45', '#2456a6', '#d9b43a'].forEach((c, i) => { const b = add(new THREE.BoxGeometry(0.75, 0.16, 0.55), std(c), 0, 0.08 + i * 0.17, 0); b.rotation.y = (i - 1) * 0.2; }); break; }
      case 'lamp': { add(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 16), std('#2a3150', { metalness: 0.6 }), 0, 0.04, 0); add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), std('#2a3150', { metalness: 0.6 }), 0, 0.5, 0); add(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshBasicMaterial({ color: col || '#ffd8a8', toneMapped: false }), 0, 1.0, 0); break; }
      case 'poster': case 'frame': case 'banner': {
        const tall = d.kind === 'banner'; const w = tall ? 0.8 : 1.3, h = tall ? 2.0 : 1.0;
        const [c, cg] = canvas(256, tall ? 640 : 200); cg.fillStyle = col || (d.kind === 'frame' ? '#f4f1ea' : '#14081c'); cg.fillRect(0, 0, c.width, c.height);
        if (d.kind === 'poster') { const [ic, ig] = canvas(40, 34); drawImp(ig, 1, 1, 1, 0, false, false); cg.imageSmoothingEnabled = false; cg.drawImage(ic, 20, 20, 70, 60); }
        cg.fillStyle = d.kind === 'frame' ? '#2b1d18' : '#ffd8a8'; cg.font = `bold ${tall ? 40 : 30}px Inter Tight, system-ui`; cg.textAlign = 'center';
        wrap(cg, d.text ?? (tall ? 'SEIKOH' : 'NO GODS, ONLY PINS'), c.width - 30).slice(0, tall ? 9 : 3).forEach((l, k) => cg.fillText(l, c.width / 2, (tall ? 90 : 110) + k * (tall ? 52 : 36)));
        if (tall) add(new THREE.CylinderGeometry(0.03, 0.03, 2.9, 8), std('#2a3150', { metalness: 0.6 }), 0, 1.45, -0.03);
        add(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.05), std('#2b1d18'), 0, tall ? 1.65 : 0.75, 0);
        const face = add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.7 }), 0, tall ? 1.65 : 0.75, 0.03); void face;
        if (!tall) { const leg = add(new THREE.BoxGeometry(0.06, 0.9, 0.06), std('#2b1d18'), 0, 0.45, -0.25); leg.rotation.x = -0.35; }
        break;
      }
      case 'sigil': {
        const names = Object.keys(SIGILS); const nm = names.find(n => n.toLowerCase() === (d.text ?? '').toLowerCase()) ?? names[[...d.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % names.length];
        const [c, cg] = canvas(64, 64); drawSigil(cg, nm, 0, 0, 4, col || '#ff5a36'); const t = tex(c); t.magFilter = THREE.NearestFilter;
        const p = add(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, side: THREE.DoubleSide }), 0, 1.2, 0);
        p.userData.baseY = 1.2; this.spin.push(p);
        add(new THREE.CylinderGeometry(0.25, 0.3, 0.12, 16), std('#14081c'), 0, 0.06, 0);
        break;
      }
      case 'imp': { // a little voxel statue of the SEIKOH imp, built from its pixel art
        const [c, cg] = canvas(38, 32); drawImp(cg, 0, 0, 1, 0, false, false); const px = cg.getImageData(0, 0, 38, 32).data;
        const cells: [number, number, string][] = []; for (let y = 0; y < 32; y++) for (let x = 0; x < 38; x++) { const k = (y * 38 + x) * 4; if (px[k + 3] > 0) cells.push([x, y, `rgb(${px[k]},${px[k + 1]},${px[k + 2]})`]); }
        const s = 0.03; const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(s, s, s * 3), new THREE.MeshStandardMaterial({ roughness: 0.5 }), cells.length);
        const m4 = new THREE.Matrix4(); cells.forEach(([x, y, cl], i) => { m4.makeTranslation((x - 16) * s, (32 - y) * s + 0.2, 0); inst.setMatrixAt(i, m4); inst.setColorAt(i, new THREE.Color(cl)); });
        g.add(inst); add(new THREE.CylinderGeometry(0.4, 0.45, 0.2, 20), std('#14081c'), 0, 0.1, 0);
        break;
      }
    }
    g.position.set(d.x, 0, d.z); g.rotation.y = d.rot; g.scale.setScalar(d.scale);
    this.tag(g, d.id); this.group.add(g); this.pos.set(d.id, new THREE.Vector3(d.x, 0.6 * d.scale, d.z));
  }
}
