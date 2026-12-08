// SEIKOH brand layer for the web: boot screen, corner mark, easter egg, console banner.
// Regenerated from the SEIKOH brand data (the kit's seikoh.js can replace this file later).

const PAL: Record<string, string> = {
  a: '#120714', b: '#14081c', c: '#1a0c1d', d: '#3a0716', e: '#3a0f2a', f: '#3a2442', g: '#8a1238',
  h: '#8a5528', i: '#8a6496', j: '#b8241a', k: '#b8763a', l: '#c21f45', m: '#c3c6d4', n: '#e8a35a',
  o: '#f2f2f6', p: '#ff3b5c', q: '#ff5a36', r: '#ff8a2e', s: '#ff8a7a', t: '#ffb08a', u: '#ffe08a',
  v: '#ffe14d', w: '#fff7c2', x: '#ffffff',
};
const IMP = `....btb..................btb..........
...btqb..................btqb.........
..btqqb..................btqqb........
.bifcb....................bifcb.......
.biaaab..................biaaab.......
.biffcb..................biffcb.......
.bifffcb................bifffcb.......
..biaaaabb..bbbbbbbb..bbiaaaab........
..bifffffcbbppppppppbbifffffcb........
...biffffcppppppppppppiffffcb.........
....biaaapppsssppppppppiaaab..........
.....bbipppsppppppppppplibb...........
......bddpsppppppppppppddb............
.....bppdddppppppppppdddlgb...........
.....bppppdddppppppdddppllb...........
....bpppvwvpdddppdddpdddplgb..........
....bpppvvvbvvppppvvbvvvplgb..........
....bppppvvbvppppppvbvvpplbb..........
...bpppppllllppppppllllplblgb.........
...bppppppppppppppppppppbllgb.........
...bppppppppppppppppppxxbgggb.........
....bpppbpppppppppxxxxenhnoobbbbb.....
....bpppbxxxxxxxxxeexxekkkmmoooqu.....
....bppppbxxeeeeeeeexebllggbmmmjr.....
.....bppppbxeeeeeeeeeblllgb.bbbbb.....
.....bpppppbbeeeeeebblllggb...........
......bppppppbbbbbbllllggb............
.......blpppppppplllllggb.............
........bllllllllllllggb..............
.........bgllllllllgggb...............
..........bbggggggggbb................
............bbbbbbbb..................`.split('\n');
const IMP1 = `....#.#..................#.#..........
...#..#..................#..#.........
..#...#..................#...#.....#..
.#####....................#####...#.#.
.######..................######....#..
.######..................######.......
.#######................#######.......
..########..########..########....#...
..##########........##########........
...#######............#######......#..
....#####..............#####......##..
.....###................###......#....
......###..............###............
.....#..###..........###.##...........
.....#....###......###....#.....#.....
....#...#.#.###..###.###...#....##....
....#...###.##....##.###..##.....#....
....#....##.#......#.##...##......#...
...#.....................#..#.....#...
...#..................###..##....#....
...#..............####..#.#.#....#....
....#...##########....####..#####.....
....#...#.........##..####.....#......
....#....#..########.##..#.#...#......
.....#....#.##########....#.#####.....
.....#.....##########....##...........
......#......######.....##............
.......#...............##.............
........#.............##..............
.........#.........#.##...............
..........###.#.#.#.##................
............########..................`;
const SMOKE = '32,21,0 33,20,0 33,19,0 34,19,1 34,18,0 34,17,0 33,16,0 33,15,1 32,15,0 32,14,0 32,13,1 33,12,1 33,11,1 34,10,1 35,10,2 35,9,1 35,8,1 34,7,2 34,6,2 33,5,2 35,2,2 34,3,2 36,3,2 35,4,2'
  .split(' ').map(t => t.split(',').map(Number));
const SMOKE_C = ['#d6dbe6', '#9aa2b8', '#5e667e'];
const EMBER: [number, number, string, string][] = [[31, 22, '#ff5a36', '#ff7a3a'], [31, 23, '#b8241a', '#d83a1c'], [32, 22, '#ffe08a', '#fff4c2'], [32, 23, '#ff8a2e', '#ffb04a']];
const WINK: [number, number, string][] = [[18, 16, '#ff3b5c'], [18, 17, '#3a0716'], [19, 16, '#3a0716'], [19, 17, '#ff3b5c'], [20, 16, '#3a0716'], [20, 17, '#ff3b5c'], [21, 16, '#3a0716'], [21, 17, '#ff3b5c'], [22, 16, '#c21f45'], [22, 17, '#3a0716'], [23, 16, '#c21f45']];
export const SIGILS: Record<string, string> = {
  CYD: '0000 7FFE 4002 43C2 4C32 518A 63C6 518A 4C32 43C2 4002 7FFE 0240 0FF0 1008 0000',
  CODE: '0000 0180 0180 0180 1188 2184 4182 8181 4182 27E4 1188 0180 0240 0180 0000 0000',
  'E-PAPER': '0000 07E0 1818 2004 2004 2FF4 2424 2244 2184 2004 2AA4 2554 2AA4 2004 3FFC 0000',
  APPS: '0000 5A1C 5A30 3C60 1860 1830 181C 0000 0000 3C42 4224 5A18 5A18 4224 3C42 0000',
  WEB: '8382 4D64 3118 3398 4D64 4D64 9392 FFFE 9392 4D64 4D64 3398 3118 4D64 8382 0000',
  LCD: '0000 0000 FFFF 8001 ABA5 9139 A925 8001 BAB1 A395 B931 8001 FFFF 2004 700E 0000',
};
// 5x7 pixel font, one hex row per line (bit 4 = left pixel)
const FONT: Record<string, string> = {
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F',
  F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C',
  K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11111915131111', O: '0E11111111110E',
  P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404',
  U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '11110A04040404',
  Z: '1F01020408101F', '0': '0E11131519110E', '1': '040C040404040E', '2': '0E11010204081F',
  '3': '1F02040201110E', '4': '02060A121F0202', '5': '1F101E0101110E', '6': '0608101E11110E',
  '7': '1F010204080808', '8': '0E11110E11110E', '9': '0E11110F01020C', ' ': '00000000000000',
  '.': '00000000000C0C', ',': '000000000C0408', '-': '0000001F000000', '!': '04040404040004',
  '/': '01010204081010', ':': '000C0C000C0C00', '%': '18190204081303', '?': '0E110102040004', "'": '04040800000000',
};
const OMENS = ['THE IMP WAS HERE', 'SMOKE AND SIGILS', 'NO GODS, ONLY PINS', 'IT COMPILES. DO NOT ASK WHY', 'SIX TAPS, ONE IMP', 'BUILT AFTER MIDNIGHT', 'THE EMBER NEVER DIES', 'HAIL THE SOLDER'];
const C = { bg: '#0b0f1a', dot: '#161e35', ember: '#ff5a36', hi: '#ffe08a', ink: '#f2f4fb', mute: '#8b93ad', unlit: '#2a3150', bone: '#ffe7c2', red: '#c21f45' };
export const omen = () => OMENS[Math.floor(Math.random() * OMENS.length)];

type Ctx = CanvasRenderingContext2D;
const px = (g: Ctx, x: number, y: number, s: number, c: string) => { g.fillStyle = c; g.fillRect(x * s, y * s, s, s); };

export function drawImp(g: Ctx, ox: number, oy: number, s: number, frame = 0, wink = false, smoke = true) {
  IMP.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') px(g, ox + x, oy + y, s, PAL[ch]); }));
  EMBER.forEach(([x, y, a, b]) => px(g, ox + x, oy + y, s, frame % 6 < 3 ? a : b));
  if (smoke) SMOKE.forEach(([x, y, sh], k) => { if (k % 5 !== frame % 5) px(g, ox + x, oy + y, s, SMOKE_C[sh]); });
  if (wink) WINK.forEach(([x, y, c]) => px(g, ox + x, oy + y, s, c));
}
export function textW(t: string) { return t.length * 6 - 1; }
export function drawText(g: Ctx, t: string, x: number, y: number, s: number, c: string, shadow = false) {
  if (shadow) drawText(g, t, x + 1, y + 1, s, C.red);
  [...t.toUpperCase()].forEach((ch, i) => {
    const hex = FONT[ch] ?? FONT['?'];
    for (let r = 0; r < 7; r++) {
      const bits = parseInt(hex.substr(r * 2, 2), 16);
      for (let col = 0; col < 5; col++) if (bits & (16 >> col)) px(g, x + i * 6 + col, y + r, s, c);
    }
  });
}
export function drawSigil(g: Ctx, name: string, x: number, y: number, s: number, c: string) {
  SIGILS[name].split(' ').forEach((h, r) => { const v = parseInt(h, 16); for (let i = 0; i < 16; i++) if (v & (0x8000 >> i)) px(g, x + i, y + r, s, c); });
}
function dotGrid(g: Ctx, w: number, h: number) {
  g.fillStyle = C.bg; g.fillRect(0, 0, w, h); g.fillStyle = C.dot;
  for (let y = 6; y < h; y += 12) for (let x = 6; x < w; x += 12) g.fillRect(x, y, 2, 2);
}

// ---------- Boot screen ----------
export type Boot = { progress(pct: number, status?: string): void; finish(): Promise<void> };
export function boot(project: string, minMs = 1800): Boot {
  const cv = document.createElement('canvas');
  cv.id = 'seikoh-boot';
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:50;image-rendering:pixelated;cursor:pointer';
  document.body.appendChild(cv);
  const g = cv.getContext('2d')!;
  const t0 = performance.now();
  let pct = 0, status = 'WARMING THE EMBER', frame = 0, done = false, wink = false, title = '';
  let skip = false; cv.addEventListener('click', () => { skip = true; });
  const VW = 170, VH = 150;
  const draw = () => {
    const w = cv.width = innerWidth * devicePixelRatio, h = cv.height = innerHeight * devicePixelRatio;
    const s = Math.max(1, Math.floor(Math.min(w / VW, h / VH)));
    dotGrid(g, w, h);
    g.save(); g.translate(Math.floor((w - VW * s) / 2), Math.floor((h - VH * s) / 2));
    drawImp(g, 66, 4, s, frame, wink);
    const wm = 'SEIKOH'; // wordmark at 2x
    g.save(); g.scale(2, 2); drawText(g, wm, Math.floor((VW / 2 - textW(wm)) / 2), 20, s, C.ink, true); g.restore();
    const names = Object.keys(SIGILS); const lit = Math.floor(pct / 100 * 6 + 0.001);
    names.forEach((n, i) => drawSigil(g, n, 22 + i * 22, 62, s, i < lit ? C.ember : C.unlit));
    // progress bar
    g.fillStyle = C.unlit; g.fillRect(22 * s, 86 * s, 126 * s, 4 * s);
    g.fillStyle = C.ember; g.fillRect(22 * s, 86 * s, Math.round(126 * pct / 100) * s, 4 * s);
    g.fillStyle = C.hi; if (pct > 0) g.fillRect((22 + Math.round(126 * pct / 100) - 1) * s, 86 * s, s, 4 * s);
    const line = title || status;
    drawText(g, line, Math.floor((VW - textW(line)) / 2), 96, s, title ? C.hi : C.mute);
    if (!title) drawText(g, project, Math.floor((VW - textW(project)) / 2), 108, s, C.unlit);
    g.restore();
  };
  const loop = () => { if (done) return; frame++; draw(); setTimeout(() => requestAnimationFrame(loop), 80); };
  loop();
  return {
    progress(p, st) { pct = Math.min(100, p); if (st) status = st; },
    async finish() {
      pct = 100;
      while (!skip && performance.now() - t0 < minMs) await new Promise(r => setTimeout(r, 60));
      title = project + ' READY'; await new Promise(r => setTimeout(r, skip ? 150 : 650));
      wink = true; await new Promise(r => setTimeout(r, skip ? 100 : 380));
      done = true; cv.style.transition = 'opacity .35s'; cv.style.opacity = '0';
      setTimeout(() => cv.remove(), 380);
    },
  };
}

// ---------- Corner mark + six-tap egg ----------
let eggOpen = false;
export function egg(onClose?: () => void) {
  if (eggOpen) return; eggOpen = true;
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:60;image-rendering:pixelated';
  document.body.appendChild(cv);
  const g = cv.getContext('2d')!; const msg = omen(); let f = 0;
  const tick = () => {
    const w = cv.width = innerWidth * devicePixelRatio, h = cv.height = innerHeight * devicePixelRatio;
    const VW = 170, VH = 120, s = Math.max(1, Math.floor(Math.min(w / VW, h / VH)));
    dotGrid(g, w, h); g.save(); g.translate(Math.floor((w - VW * s) / 2), Math.floor((h - VH * s) / 2));
    drawImp(g, 66, 30, s, f, f > 26);
    for (const [k, r0] of [[0, 2], [1, 3]]) { // two smoke rings rising from the tip
      const t = f - k * 6; if (t < 0) continue;
      const cx = 100 + t * 0.6, cy = 50 - t * 1.6, r = r0 + t * 0.25;
      for (let a = 0; a < 24; a++) px(g, Math.round(cx + Math.cos(a / 24 * 6.283) * r), Math.round(cy + Math.sin(a / 24 * 6.283) * r * 0.7), s, SMOKE_C[t > 14 ? 2 : t > 7 ? 1 : 0]);
    }
    drawText(g, 'SEIKOH WAS HERE', Math.floor((VW - textW('SEIKOH WAS HERE')) / 2), 70, s, C.ink, true);
    drawText(g, msg, Math.floor((VW - textW(msg)) / 2), 84, s, C.ember);
    g.restore();
    if (++f < 40) setTimeout(() => requestAnimationFrame(tick), 80);
    else { cv.remove(); eggOpen = false; onClose?.(); }
  };
  tick();
}
export function mark(onEgg?: () => void) {
  const cv = document.createElement('canvas');
  cv.width = 38 * 2; cv.height = 32 * 2; cv.title = 'SEIKOH';
  cv.style.cssText = 'position:fixed;left:12px;bottom:12px;width:38px;height:32px;opacity:.45;z-index:20;image-rendering:pixelated;cursor:pointer';
  document.body.appendChild(cv);
  drawImp(cv.getContext('2d')!, 0, 0, 2, 0, false, false);
  let taps: number[] = [];
  cv.addEventListener('click', () => {
    const now = Date.now(); taps = [...taps.filter(t => now - t < 2000), now];
    if (taps.length >= 6) { taps = []; egg(onEgg); }
  });
  // typing "seikoh" or the Konami code also summons it
  const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let typed = '', ki = 0;
  addEventListener('keydown', e => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    typed = (typed + e.key.toLowerCase()).slice(-6); if (typed === 'seikoh') egg(onEgg);
    ki = e.key === seq[ki] ? ki + 1 : (e.key === seq[0] ? 1 : 0); if (ki === seq.length) { ki = 0; egg(onEgg); }
  });
}

// ---------- Console banner (hidden signature) ----------
export function banner(project: string, ver: string) {
  const imp = IMP1.replace(/\./g, ' ');
  const big = ['███ ███ ███ █ █ ███ █ █', '█   █    █  ██  █ █ █ █', '███ ██   █  █   █ █ ███', '  █ █    █  ██  █ █ █ █', '███ ███ ███ █ █ ███ █ █'].join('\n');
  console.log(`%c${imp}\n%c${big}\n%c${project} ${ver} · ${omen()}`, 'color:#ff3b5c;font-family:monospace', 'color:#f2f4fb;font-family:monospace;text-shadow:1px 1px #c21f45', 'color:#ff5a36;font-family:monospace');
  (window as any).SEIKOH_SIGN = project;
}
