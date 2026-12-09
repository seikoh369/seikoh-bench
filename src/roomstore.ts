// Where the room lives between visits:
//  • published bench → the artifact's shared database (Claude's daily visit writes here too)
//  • laptop (npm run dev) → bridge/sessions/room.json through the bridge
//  • otherwise → this browser only (localStorage)
import type { Kernel, Room } from './state';
import { emptyRoom } from './state';

type Coll = keyof Room;
const COLLS: Coll[] = ['notes', 'boards', 'decor', 'gallery', 'visits', 'findings'];
export type StoreKind = 'shared' | 'laptop' | 'browser' | 'none';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const num = (id: string) => Number(id.match(/(\d+)$/)?.[1] ?? 0);
const sortItems = <T extends { id: string }>(a: T[]) => [...a].sort((x, y) => x.id.replace(/\d+$/, '').localeCompare(y.id.replace(/\d+$/, '')) || num(x.id) - num(y.id));
const LS = 'seikoh-room-v1';

export class RoomStore {
  /** while a replay plays, room changes are shown but never saved */
  paused = false; onReplay: ((r: any) => void) | null = null;
  kind: StoreKind = 'none'; private db: any = null; private remote = {} as Record<Coll, Map<string, string>>; private ready = false;
  private queue: Promise<void> = Promise.resolve(); private sendBridge: ((room: Room) => void) | null = null;
  constructor(private k: Kernel, private onStatus: (kind: StoreKind, note: string) => void) {}

  /** published page: use the artifact database if this view offers it */
  async startShared(): Promise<boolean> {
    const w = window as any;
    for (let i = 0; i < 16 && !w.claude?.use; i++) await sleep(250);
    if (!w.claude?.use) return false;
    let db: any = null;
    try { db = await Promise.race([w.claude.use('db'), sleep(10000).then(() => null)]); } catch { db = null; }
    if (!db) return false;
    this.db = db; this.kind = 'shared'; this.onStatus('shared', 'Loading the room…');
    const loaded = new Set<Coll>();
    for (const c of COLLS) {
      this.remote[c] = new Map();
      try {
        db.collection(c).onSnapshot((snap: any) => {
          if (snap.metadata?.fromCache) return; // a cached empty answer doesn't mean the room is empty
          this.remote[c] = new Map(snap.docs.map((d: any) => [d.id, JSON.stringify(d.data())]));
          loaded.add(c); if (loaded.size === COLLS.length) { this.ready = true; this.pull(); this.onStatus('shared', 'Saved in the published bench, shared with Claude\'s visits.'); }
        }, () => this.onStatus('shared', 'The shared room could not be read.'));
      } catch { this.onStatus('shared', 'The shared room could not be read.'); return true; }
    }
    try { // the latest visit's recording, for "Watch Claude's visit"
      db.collection('replays').onSnapshot((snap: any) => { if (snap.metadata?.fromCache) return; const d = snap.docs.find((x: any) => x.id === 'latest'); if (d) this.onReplay?.(d.data()); }, () => {});
    } catch {}
    return true;
  }
  /** laptop: the bridge keeps room.json; it sends the saved room when the bench connects */
  useBridge(send: (room: Room) => void) {
    this.sendBridge = send; this.kind = 'laptop';
    try { const raw = localStorage.getItem(LS); if (raw) this.k.run({ cmd: 'set_room', room: { ...emptyRoom(), ...JSON.parse(raw) } }, 'saved room'); } catch {}
    this.ready = true; this.onStatus('laptop', 'Saved on this laptop (bridge/sessions/room.json, plus this browser).');
  }
  fromBridge(room: Room) {
    if (this.paused) return; if (JSON.stringify(room) !== JSON.stringify(this.k.state.room)) this.k.run({ cmd: 'set_room', room: { ...emptyRoom(), ...room } }, 'saved room'); }
  startBrowser() {
    this.kind = 'browser'; this.ready = true;
    try { const raw = localStorage.getItem(LS); if (raw) this.k.run({ cmd: 'set_room', room: { ...emptyRoom(), ...JSON.parse(raw) } }, 'saved room'); this.onStatus('browser', 'Saved in this browser only.'); }
    catch { this.kind = 'none'; this.onStatus('none', 'Not saved: this viewer has no storage.'); }
  }

  private pull() { // remote → kernel, only if different
    if (this.paused) return;
    const room = emptyRoom() as any;
    for (const c of COLLS) room[c] = sortItems([...this.remote[c].values()].map(j => JSON.parse(j)));
    if (JSON.stringify(room) !== JSON.stringify(this.k.state.room)) this.k.run({ cmd: 'set_room', room }, 'shared room');
  }

  /** call after every change; writes only what changed */
  changed(room: Room) {
    if (!this.ready || this.paused) return;
    if (this.kind === 'laptop') { this.sendBridge?.(room); try { localStorage.setItem(LS, JSON.stringify(room)); } catch {} return; }
    if (this.kind === 'browser') { try { localStorage.setItem(LS, JSON.stringify(room)); } catch {} return; }
    if (this.kind !== 'shared') return;
    for (const c of COLLS) {
      const local = new Map((room[c] as { id: string }[]).map(it => [it.id, JSON.stringify(it)]));
      local.forEach((json, id) => { if (this.remote[c].get(id) !== json) { this.remote[c].set(id, json); this.write(() => this.db.collection(c).doc(id).set(JSON.parse(json))); } });
      [...this.remote[c].keys()].forEach(id => { if (!local.has(id)) { this.remote[c].delete(id); this.write(() => this.db.collection(c).doc(id).delete()); } });
    }
  }
  private write(fn: () => Promise<unknown>) { this.queue = this.queue.then(fn).then(() => undefined).catch(() => this.onStatus('shared', 'A change could not be saved. Try again in a moment.')); }
}
