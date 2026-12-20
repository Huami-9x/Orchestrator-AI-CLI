// Per-project AI team: which AIs are present on this PC and which ones this project may use.
//   node team.mjs status [projectDir]          JSON board
//   node team.mjs set codex,agy [projectDir]   save the choice ("none" = Claude only)
//   node team.mjs away agy [minutes]           out of quota: absent in every project (default 60)
//   node team.mjs back agy                     present again
//   node team.mjs key                          test the DeepSeek key and show the balance
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const AIS = ['codex', 'agy', 'deepseek', 'fast-scout'];
export const BASE_URL = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const HOME = os.homedir();
const AWAY = path.join(HOME, 'Tools', 'orchestrator-ai', 'away.json');
const MIN_BALANCE = { USD: 0.5, CNY: 3.5 }; // below this DeepSeek gets no more work
const FULL = 95; // percent of a Codex limit that counts as used up
const NEXUS = path.join(HOME, 'Tools', 'Ui_Nexus_Agent', 'scripts', 'nexus-core.mjs');
const APPS = {
  codex: { name: 'Codex', exe: 'codex.exe', dir: path.join(HOME, '.codex') },
  agy: { name: 'Antigravity', exe: 'antigravity.exe', dir: path.join(HOME, '.gemini', 'antigravity') },
};

export const teamFile = dir => path.join(dir, '.claude', 'team.json');

// No file = nothing chosen yet (Claude only). A broken file is an error, never an open door.
export function readTeam(dir) {
  const file = teamFile(dir);
  if (!fs.existsSync(file)) return { chosen: false, ai: [] };
  const ai = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')).ai;
  if (!Array.isArray(ai)) throw new Error(`${file}: "ai" must be a list`);
  return { chosen: true, ai: ai.filter(x => AIS.includes(x)) };
}

export function writeTeam(dir, list) {
  const ai = list === 'none' ? [] : list.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const bad = ai.filter(x => !AIS.includes(x));
  if (bad.length || (!ai.length && list !== 'none')) throw new Error(`Unknown AI "${bad.join(', ') || list}". Use: ${AIS.join(', ')} or none`);
  const file = teamFile(dir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ai: [...new Set(ai)] }, null, 2) + '\n');
}

export function getApiKey() {
  const env = process.env.DEEPSEEK_API_KEY?.trim();
  if (env) return env;
  try { return fs.readFileSync(path.join(HOME, '.claude', '.deepseek_key'), 'utf8').replace(/^\uFEFF/, '').trim(); } catch { return ''; }
}

const readAway = () => { try { return JSON.parse(fs.readFileSync(AWAY, 'utf8')); } catch { return {}; } };
function setAway(ai, minutes) { // minutes 0 = back
  if (!AIS.includes(ai) || !(minutes >= 0)) throw new Error(`Use: away <${AIS.join('|')}> [minutes]`);
  const all = readAway();
  if (minutes) all[ai] = Date.now() + minutes * 60e3; else delete all[ai];
  fs.writeFileSync(AWAY, JSON.stringify(all));
}

export async function balance() {
  const key = getApiKey();
  if (!key) return { ok: false, note: 'chưa có API key' };
  try {
    const res = await fetch(`${BASE_URL}/user/balance`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
    if (res.status === 401) return { ok: false, note: 'API key sai hoặc đã bị xóa' };
    if (!res.ok) return { ok: false, note: `không kiểm tra được số dư (HTTP ${res.status})` };
    const b = await res.json(), infos = b.balance_infos || [];
    const text = infos.map(i => `${i.total_balance} ${i.currency}`).join(', ') || '0';
    const enough = b.is_available === true && infos.some(i => Number(i.total_balance) >= (MIN_BALANCE[i.currency] ?? Infinity));
    return { ok: enough, note: enough ? `còn ${text}` : `sắp hết hoặc hết tiền (còn ${text}), nạp tại https://platform.deepseek.com/top_up` };
  } catch { return { ok: false, note: 'không gọi được máy chủ DeepSeek' }; }
}

// Codex writes its plan limits into every session log. Returns when a used-up limit resets (ms), or 0.
export function codexFullUntil(dir = path.join(HOME, '.codex', 'sessions')) {
  let logs = [];
  try { logs = fs.readdirSync(dir, { recursive: true }).filter(f => /\.jsonl(\.zst)?$/.test(f)).map(f => path.join(dir, f)).map(f => ({ f, at: fs.statSync(f).mtimeMs })); } catch { return 0; }
  for (const { f } of logs.sort((a, b) => b.at - a.at).slice(0, 3)) {
    try {
      const raw = fs.readFileSync(f), text = (f.endsWith('.zst') ? zstdDecompressSync(raw) : raw).toString('utf8');
      for (const line of text.split('\n').reverse()) {
        if (!line.includes('"rate_limits"')) continue;
        const r = JSON.parse(line).payload?.rate_limits;
        if (!r || (r.limit_id && r.limit_id !== 'codex')) continue;
        return Math.max(0, ...[r.primary, r.secondary].filter(w => w?.used_percent >= FULL && w.resets_at * 1000 > Date.now()).map(w => w.resets_at * 1000));
      }
    } catch { /* half-written log: try the next one */ }
  }
  return 0;
}
const when = ms => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

// "worker-codex <project folder>" wins over the shared "worker-codex", so two projects never mix.
export function pickChat(chats, app, project, norm) {
  const open = chats.filter(c => c.app === app && !c.archived);
  for (const title of [`worker-${app} ${project}`, `worker-${app}`]) {
    const hit = open.filter(c => norm(c.title) === norm(title));
    if (hit.length) return { title: hit[0].title, to: `${app}:${hit[0].id}`, duplicates: hit.length - 1 };
  }
  return null;
}

function runningExes() {
  const r = spawnSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`tasklist failed: ${r.error?.message || r.stderr}`);
  return new Set(r.stdout.split(/\r?\n/).map(l => l.match(/^"([^"]+)"/)?.[1].toLowerCase()).filter(Boolean));
}

export async function status(dir) {
  const team = readTeam(dir), project = path.basename(dir), running = runningExes();
  const nexus = fs.existsSync(NEXUS) ? await import(pathToFileURL(NEXUS).href) : null;
  const chats = nexus ? await nexus.directory({ fresh: true }) : [];
  const ais = {}, away = readAway();
  const fullUntil = id => Math.max(away[id] > Date.now() ? away[id] : 0, id === 'codex' ? codexFullUntil() : 0);
  for (const [id, a] of Object.entries(APPS)) {
    const chat = nexus && pickChat(chats, id, project, nexus.norm);
    const note = !fs.existsSync(a.dir) ? 'chưa cài trên máy'
      : !nexus ? 'chưa cài Ui_Nexus_Agent'
      : !running.has(a.exe) ? 'app chưa mở'
      : fullUntil(id) ? `tạm vắng: hết hạn mức, có lại khoảng ${when(fullUntil(id))}`
      : !chat ? `chưa có chat "worker-${id} ${project}"`
      : chat.duplicates ? `có ${chat.duplicates + 1} chat trùng tên, hãy đổi tên thành "worker-${id} ${project}"` : 'có mặt';
    ais[id] = { name: a.name, present: note === 'có mặt', note, selected: team.ai.includes(id), ...(chat ? { chat: chat.title, to: chat.to } : {}) };
  }
  const money = fullUntil('deepseek') ? { ok: false, note: `tạm vắng tới khoảng ${when(fullUntil('deepseek'))}` } : await balance();
  ais.deepseek = { name: 'DeepSeek', present: money.ok, note: money.ok ? `có mặt, ${money.note}` : money.note, selected: team.ai.includes('deepseek') };
  const scout = fs.existsSync(path.join(HOME, '.claude', 'agents', 'fast-scout.md'));
  ais['fast-scout'] = { name: 'fast-scout (Haiku)', present: scout, note: scout ? 'có mặt' : 'chưa cài', selected: team.ai.includes('fast-scout') };
  return { project: dir, chosen: team.chosen, ais };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const [cmd, a, b] = process.argv.slice(2);
    if (cmd === 'key') { const r = await balance(); console.log(`${r.ok ? '✓' : '✗'} DeepSeek: ${r.note}`); process.exitCode = r.ok ? 0 : 1; }
    else if (cmd === 'away' || cmd === 'back') { setAway(a, cmd === 'back' ? 0 : Number(b || 60)); console.log(`${a}: ${cmd}`); }
    else {
      if (cmd === 'set' && a) writeTeam(path.resolve(b || '.'), a);
      else if (cmd !== 'status') throw new Error('Usage: node team.mjs status [dir] | set <codex,agy,deepseek,fast-scout|none> [dir] | away <ai> [minutes] | back <ai> | key');
      console.log(JSON.stringify(await status(path.resolve((cmd === 'set' ? b : a) || '.')), null, 2));
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
