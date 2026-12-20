// Per-project AI team: which AIs are present on this PC and which ones this project may use.
//   node team.mjs status [projectDir]          JSON board
//   node team.mjs lead codex [projectDir]       which AI leads this project (claude, codex, agy)
//   node team.mjs set codex,agy [projectDir]   save the team ("none" = the lead works alone)
//   node team.mjs away agy [minutes]           out of quota: absent in every project (default 60)
//   node team.mjs back agy                     present again
//   node team.mjs key                          test the DeepSeek key and show the balance
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const AIS = ['claude', 'codex', 'agy', 'deepseek', 'fast-scout'];
export const LEADS = ['claude', 'codex', 'agy'];
export const BASE_URL = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const HOME = os.homedir();
const AWAY = path.join(HOME, 'Tools', 'orchestrator-ai', 'away.json');
const MIN_BALANCE = { USD: 0.5, CNY: 3.5 }; // below this DeepSeek gets no more work
const FULL = 95; // percent of a Codex limit that counts as used up
const NEXUS = path.join(HOME, 'Tools', 'Ui_Nexus_Agent', 'scripts', 'nexus-core.mjs');
const APPS = {
  claude: { name: 'Claude Code', exe: 'claude.exe', dir: path.join(HOME, '.claude') },
  codex: { name: 'Codex', exe: 'codex.exe', dir: path.join(HOME, '.codex') },
  agy: { name: 'Antigravity', exe: 'antigravity.exe', dir: path.join(HOME, '.gemini', 'antigravity') },
};

export const teamFile = dir => path.join(dir, '.claude', 'team.json');

// No file = nothing chosen yet (the lead works alone). A broken file is an error, never an open door.
export function readTeam(dir) {
  const file = teamFile(dir);
  if (!fs.existsSync(file)) return { chosen: false, lead: null, ai: [] };
  const t = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(t.ai)) throw new Error(`${file}: "ai" must be a list`);
  return { chosen: true, lead: LEADS.includes(t.lead) ? t.lead : null, ai: t.ai.filter(x => AIS.includes(x) && x !== t.lead) };
}

function saveTeam(dir, t) {
  const file = teamFile(dir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(t, null, 2) + '\n');
}

export function writeTeam(dir, list) {
  const ai = list === 'none' ? [] : list.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const bad = ai.filter(x => !AIS.includes(x));
  if (bad.length || (!ai.length && list !== 'none')) throw new Error(`Unknown AI "${bad.join(', ') || list}". Use: ${AIS.join(', ')} or none`);
  const { lead } = readTeam(dir);
  saveTeam(dir, { ...(lead && { lead }), ai: [...new Set(ai)].filter(x => x !== lead) });
}

export function writeLead(dir, lead) {
  if (!LEADS.includes(lead)) throw new Error(`Unknown lead "${lead}". Use: ${LEADS.join(', ')}`);
  saveTeam(dir, { lead, ai: readTeam(dir).ai.filter(x => x !== lead) });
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

const samePath = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

// The folder a chat was opened in, or '' when the app does not say.
export function chatDir(c, home = HOME) {
  if (c.cwd !== undefined) return c.cwd; // Claude: from Ui_Nexus
  try {
    if (c.app === 'codex') { // first line of the chat's log (session_meta) holds its cwd
      const dir = path.join(home, '.codex', 'sessions'), f = fs.readdirSync(dir, { recursive: true }).find(n => n.endsWith(`${c.id}.jsonl`));
      const fd = fs.openSync(path.join(dir, f), 'r'), buf = Buffer.alloc(65536), n = fs.readSync(fd, buf, 0, buf.length, 0);
      fs.closeSync(fd);
      return JSON.parse(`"${buf.toString('utf8', 0, n).match(/"cwd":"((?:\\.|[^"\\])*)"/)[1]}"`);
    }
    if (c.app === 'agy') { // shortcut: Antigravity's summary index is protobuf; the first file:/// after the chat id is its workspace
      const raw = fs.readFileSync(path.join(home, '.gemini', 'antigravity', 'agyhub_summaries_proto.pb')).toString('latin1');
      const at = raw.indexOf(c.id), uri = at < 0 ? null : raw.slice(at, at + 1500).match(/file:\/\/\/([^\x00-\x20"]+)/);
      return uri ? fileURLToPath(`file:///${decodeURIComponent(Buffer.from(uri[1], 'latin1').toString('utf8'))}`) : '';
    }
  } catch { /* log or index missing: folder unknown */ }
  return '';
}

// A worker chat's title starts with "team-<ai>", any case, anything after it. A chat opened in another
// folder is never used. Best: "team-codex <project folder>", then a bare "team-codex", then any other "team-codex ...".
export function pickChat(chats, app, projectDir, norm, dirOf = chatDir) {
  const tag = norm(`team-${app}`), project = norm(path.basename(projectDir));
  const rank = c => {
    const n = norm(c.title), rest = n.slice(tag.length).trim();
    if (n !== tag && !n.startsWith(`${tag} `)) return -1;
    const dir = dirOf(c);
    return dir && !samePath(dir, projectDir) ? -1 : rest === project ? 0 : rest ? 2 : 1;
  };
  const open = chats.filter(c => c.app === app && !c.archived).map(c => ({ c, r: rank(c) })).filter(x => x.r >= 0);
  const hit = open.filter(x => x.r === Math.min(...open.map(y => y.r))).map(x => x.c);
  return hit.length ? { title: hit[0].title, to: `${app}:${hit[0].id}`, duplicates: hit.length - 1 } : null;
}

// null when a sandbox (Codex) hides other processes: then "app not open" is not checked.
function runningExes() {
  const r = spawnSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 });
  if (r.status !== 0) return null;
  return new Set(r.stdout.split(/\r?\n/).map(l => l.match(/^"([^"]+)"/)?.[1].toLowerCase()).filter(Boolean));
}

export async function status(dir) {
  const team = readTeam(dir), running = runningExes();
  const nexus = fs.existsSync(NEXUS) ? await import(pathToFileURL(NEXUS).href) : null;
  const chats = nexus ? await nexus.directory({ fresh: true }) : [];
  const ais = {}, away = readAway();
  const fullUntil = id => Math.max(away[id] > Date.now() ? away[id] : 0, id === 'codex' ? codexFullUntil() : 0);
  for (const [id, a] of Object.entries(APPS)) {
    const chat = nexus && pickChat(chats, id, dir, nexus.norm);
    const note = id === team.lead ? 'điều phối'
      : !fs.existsSync(a.dir) ? 'chưa cài trên máy'
      : !nexus ? 'chưa cài Ui_Nexus_Agent'
      : running && !running.has(a.exe) ? 'app chưa mở'
      : fullUntil(id) ? `tạm vắng: hết hạn mức, có lại khoảng ${when(fullUntil(id))}`
      : !chat ? `chưa có chat tên bắt đầu bằng "team-${id}" mở ở thư mục dự án này`
      : chat.duplicates ? `có ${chat.duplicates + 1} chat trùng tên, hãy đổi tên thành "team-${id} ${path.basename(dir)}"` : 'có mặt';
    ais[id] = { name: a.name, present: note === 'có mặt', note, selected: team.ai.includes(id), ...(chat ? { chat: chat.title, to: chat.to } : {}) };
  }
  const money = fullUntil('deepseek') ? { ok: false, note: `tạm vắng tới khoảng ${when(fullUntil('deepseek'))}` } : await balance();
  ais.deepseek = { name: 'DeepSeek', present: money.ok, note: money.ok ? `có mặt, ${money.note}` : money.note, selected: team.ai.includes('deepseek') };
  const scout = team.lead === 'claude' && fs.existsSync(path.join(HOME, '.claude', 'agents', 'fast-scout.md'));
  ais['fast-scout'] = { name: 'fast-scout (Haiku)', present: scout, note: scout ? 'có mặt' : team.lead === 'claude' ? 'chưa cài' : 'chỉ dùng được khi Claude điều phối', selected: team.ai.includes('fast-scout') };
  return { project: dir, lead: team.lead, chosen: team.chosen, ais };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const [cmd, a, b] = process.argv.slice(2);
    if (cmd === 'key') { const r = await balance(); console.log(`${r.ok ? '✓' : '✗'} DeepSeek: ${r.note}`); process.exitCode = r.ok ? 0 : 1; }
    else if (cmd === 'away' || cmd === 'back') { setAway(a, cmd === 'back' ? 0 : Number(b || 60)); console.log(`${a}: ${cmd}`); }
    else {
      if (cmd === 'set' && a) writeTeam(path.resolve(b || '.'), a);
      else if (cmd === 'lead' && a) writeLead(path.resolve(b || '.'), a);
      else if (cmd !== 'status') throw new Error('Usage: node team.mjs status [dir] | lead <claude|codex|agy> [dir] | set <claude,codex,agy,deepseek,fast-scout|none> [dir] | away <ai> [minutes] | back <ai> | key');
      console.log(JSON.stringify(await status(path.resolve((cmd === 'status' ? a : b) || '.')), null, 2));
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
