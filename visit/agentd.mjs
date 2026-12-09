// Holds one MCP client session to the SEIKOH bridge so a visiting agent can send tool calls with curl:
//   curl -s -d '{"tool":"look","args":{"view":"corner"}}' localhost:9900
// Pictures are saved in visit/shots/.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import http from 'node:http'; import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), shots = join(here, 'shots'); mkdirSync(shots, { recursive: true });
const client = new Client({ name: 'claude-visit', version: '1' });
await client.connect(new StdioClientTransport({ command: 'node', args: [join(here, '..', 'bridge', 'server.mjs')], stderr: 'inherit' }));
let n = 0;
http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  if (req.url === '/tools') { const t = await client.listTools(); res.end(t.tools.map(x => x.name).join(' ')); return; }
  try {
    const { tool, args } = JSON.parse(body || '{}');
    const r = await client.callTool({ name: tool, arguments: args ?? {} });
    let out = (r.isError ? 'ERROR: ' : '') + r.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
    const view = String(args?.view ?? 'eyes').replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'eyes'; // keep saved pictures inside shots/
    for (const c of r.content.filter(c => c.type === 'image')) { const f = join(shots, `${String(++n).padStart(2, '0')}-${view}.jpg`); writeFileSync(f, Buffer.from(c.data, 'base64')); out += `\n[image saved: ${f}]`; }
    res.end(out);
  } catch (e) { res.end('ERROR: ' + e.message); }
}).listen(9900, '127.0.0.1', () => console.error('agentd on 127.0.0.1:9900 (this laptop only)'));
