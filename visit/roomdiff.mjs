// Prints the db_write ops that turn the room you started with into the room you ended with.
//   node visit/roomdiff.mjs <before.json> <after.json>
// Add each existing document's ifVersion (from db_list) before sending.
import { readFileSync } from 'node:fs';
const [a, b] = process.argv.slice(2).map(f => JSON.parse(readFileSync(f, 'utf8')));
const ops = [];
for (const c of ['notes', 'boards', 'decor', 'gallery', 'visits', 'findings']) {
  const before = new Map((a[c] ?? []).map(x => [x.id, JSON.stringify(x)])), after = new Map((b[c] ?? []).map(x => [x.id, JSON.stringify(x)]));
  after.forEach((j, id) => { if (before.get(id) !== j) ops.push({ op: 'set', path: `${c}/${id}`, data: JSON.parse(j), existed: before.has(id) }); });
  before.forEach((_, id) => { if (!after.has(id)) ops.push({ op: 'delete', path: `${c}/${id}`, existed: true }); });
}
console.log(JSON.stringify(ops, null, 1));
