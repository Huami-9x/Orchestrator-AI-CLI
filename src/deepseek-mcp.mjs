// Zero-dependency DeepSeek MCP server (stdio, newline-delimited JSON-RPC).
// Works only for projects whose .claude/team.json lists "deepseek", and only on files inside that project.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { getApiKey, readTeam } from './team.mjs';

const BASE_URL = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const MAX_FILE = 256 * 1024;
const SECRET = /^(\.env.*|\.deepseek_key|\.npmrc|\.netrc|\.git-credentials|\.?credentials.*|auth\.json|secrets?\..*|id_(rsa|dsa|ecdsa|ed25519).*|.*\.(pem|key|pfx|p12|jks|keystore))$/i;

const project_dir = { type: 'string', description: 'Absolute project root (the folder holding .claude/team.json). Default: the folder this chat was opened in.' };
const context_files = { type: 'array', items: { type: 'string' }, description: 'Project files to attach (<=256 KB each). Their full content is sent to DeepSeek.' };
const tools = [
  { name: 'deepseek_code', description: 'Hand boilerplate, bulk tests, mock data, docs, translation or a well-scoped single-file job to DeepSeek. Only when the project team includes deepseek.',
    inputSchema: { type: 'object', required: ['task'], properties: { task: { type: 'string' }, context_files, project_dir,
      output_file: { type: 'string', description: 'Project file to write the result to.' },
      overwrite: { type: 'boolean', description: 'Allow replacing an existing output_file (default false).' } } } },
  { name: 'deepseek_reason', description: 'Ask DeepSeek (thinking mode) for a second opinion, root-cause idea or edge-case audit. Only when the project team includes deepseek.',
    inputSchema: { type: 'object', required: ['task'], properties: { task: { type: 'string' }, context_files, project_dir } } },
];

function projectRoot(dir) {
  const root = fs.realpathSync(path.resolve(dir || process.env.CLAUDE_PROJECT_DIR || process.cwd()));
  if (!readTeam(root).ai.includes('deepseek')) throw new Error(`DeepSeek is not in this project's team (${root}). The user picks the team with "điểm danh".`);
  return root;
}

// Resolves links, then refuses anything outside the project, tool folders and secret files.
export function safePath(root, file) {
  const full = path.resolve(root, String(file));
  let base = full;
  while (!fs.existsSync(base)) base = path.dirname(base);
  const real = path.join(fs.realpathSync(base), path.relative(base, full));
  const rel = path.relative(root, real);
  if (!rel || path.isAbsolute(rel) || rel.split(path.sep)[0] === '..') throw new Error(`Outside the project: ${file}`);
  const parts = rel.split(path.sep);
  if (parts.some(p => /^\.(git|claude)$/i.test(p)) || SECRET.test(parts.at(-1)) || rel.includes(':')) throw new Error(`Protected file: ${file}`);
  return real;
}

function attach(root, files = []) {
  return files.map(f => {
    const p = safePath(root, f);
    if (fs.statSync(p).size > MAX_FILE) throw new Error(`Larger than 256 KB: ${f}`);
    return `\n\n--- FILE: ${path.relative(root, p)} ---\n${fs.readFileSync(p, 'utf8')}`;
  }).join('');
}

const stripFence = t => t.trim().match(/^```[^\r\n]*\r?\n([\s\S]*)\r?\n```$/)?.[1] ?? t;

async function ask(model, thinking, system, user) {
  const key = getApiKey();
  if (!key) throw new Error('No DeepSeek API key. The user saves it in ~/.claude/.deepseek_key (see CAI-DAT-TEAM-AI.md).');
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST', signal: AbortSignal.timeout(600000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, thinking: { type: thinking }, max_tokens: 65536, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`DeepSeek HTTP ${res.status}: ${raw.slice(0, 500)}`);
  const data = JSON.parse(raw), choice = data.choices?.[0];
  if (choice?.finish_reason !== 'stop' || !choice.message?.content) throw new Error(`DeepSeek gave no complete answer (finish_reason: ${choice?.finish_reason}). Nothing was written.`);
  return { text: choice.message.content, usage: `${data.usage?.prompt_tokens} in / ${data.usage?.completion_tokens} out tokens` };
}

async function call(name, a) {
  if (!tools.some(t => t.name === name)) throw new Error(`Unknown tool: ${name}`);
  if (!a.task) throw new Error('Missing task');
  const root = projectRoot(a.project_dir);
  if (name === 'deepseek_reason') {
    const r = await ask('deepseek-v4-pro', 'enabled', 'Give a concise technical analysis with concrete conclusions.', a.task + attach(root, a.context_files));
    return `${r.text}\n\n(${r.usage})`;
  }
  const out = a.output_file && safePath(root, a.output_file);
  if (out && fs.existsSync(out) && !a.overwrite) throw new Error(`${a.output_file} already exists. Pass overwrite: true to replace it.`);
  const r = await ask('deepseek-flash', 'disabled', out ? 'Return ONLY the exact file contents requested, without explanation.' : 'Be concise and exact. Follow the existing code style.', a.task + attach(root, a.context_files));
  if (!out) return `${r.text}\n\n(${r.usage})`;
  const text = stripFence(r.text);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, text.endsWith('\n') ? text : text + '\n');
  return `Wrote ${text.split('\n').length} lines to ${out} (${r.usage}). Review it before use.`;
}

const send = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
async function handle(line) {
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (id === undefined) return;
  if (method === 'initialize') return send({ id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'deepseek_worker', version: '1.0.0' } } });
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools } });
  if (method !== 'tools/call') return send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  try { send({ id, result: { content: [{ type: 'text', text: await call(params?.name, params?.arguments || {}) }] } }); }
  catch (e) { send({ id, result: { isError: true, content: [{ type: 'text', text: e.message }] } }); }
}
// When stdin closes, Node exits by itself once the pending calls are answered.
readline.createInterface({ input: process.stdin }).on('line', handle);
