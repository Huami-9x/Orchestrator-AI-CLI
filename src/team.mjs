// Per-project AI team: which AIs are present on this PC (their official CLIs), and which ones this project uses, with which model.
//   node team.mjs status [projectDir]          JSON board
//   node team.mjs lead codex [projectDir]       which AI leads this project (claude, codex, agy, dsh)
//   node team.mjs set codex,agy [projectDir]   save the team ("none" = the lead works alone)
//   node team.mjs away agy [minutes]           out of quota: absent in every project (default 60)
//   node team.mjs back agy                     present again
//   node team.mjs key                          test the DeepSeek key and show the balance
//   node team.mjs chon [projectDir]            open the page to tick AIs and pick each one's model
//   node team.mjs goi [them|bo "câu"]          list, add or remove a phrase that calls the team
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const AIS = ['claude', 'codex', 'agy', 'deepseek', 'fast-scout'];
const CLIS = ['claude', 'codex', 'agy']; // the AIs that also work, through their official CLI
export const LEADS = [...CLIS, 'dsh']; // DeepSeek Harness only leads
export const BASE_URL = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const HOME = os.homedir();
const AWAY = path.join(HOME, 'Tools', 'orchestrator-ai', 'away.json');
const MIN_BALANCE = { USD: 0.5, CNY: 3.5 }; // below this DeepSeek gets no more work
const FULL = 95; // percent of a Codex limit that counts as used up
export const teamFile = dir => path.join(dir, '.claude', 'team.json');

// No file = nothing chosen yet (the lead works alone). A broken file is an error, never an open door.
export function readTeam(dir) {
  const file = teamFile(dir);
  if (!fs.existsSync(file)) return { chosen: false, lead: null, ai: [], models: {} };
  const t = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(t.ai)) throw new Error(`${file}: "ai" must be a list`);
  return { chosen: true, lead: LEADS.includes(t.lead) ? t.lead : null, ai: t.ai.filter(x => AIS.includes(x) && x !== t.lead), models: t.models || {} };
}

export function saveTeam(dir, t) {
  const models = Object.fromEntries(Object.entries(t.models || {}).filter(([, v]) => v && (v.model || v.effort)));
  t = { ...(t.lead && { lead: t.lead }), ai: t.ai, ...(Object.keys(models).length && { models }) };
  const file = teamFile(dir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(t, null, 2) + '\n');
}

export function writeTeam(dir, list) {
  const ai = list === 'none' ? [] : list.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const bad = ai.filter(x => !AIS.includes(x));
  if (bad.length || (!ai.length && list !== 'none')) throw new Error(`Unknown AI "${bad.join(', ') || list}". Use: ${AIS.join(', ')} or none`);
  const { lead, models } = readTeam(dir);
  saveTeam(dir, { lead, ai: [...new Set(ai)].filter(x => x !== lead), models });
}

export function writeLead(dir, lead) {
  if (!LEADS.includes(lead)) throw new Error(`Unknown lead "${lead}". Use: ${LEADS.join(', ')}`);
  const t = readTeam(dir);
  saveTeam(dir, { lead, ai: t.ai.filter(x => x !== lead), models: t.models });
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

// Codex writes its plan limits into every session log: the newest entry, or null.
export function codexLimits(dir = path.join(HOME, '.codex', 'sessions')) {
  let logs = [];
  try { logs = fs.readdirSync(dir, { recursive: true }).filter(f => /\.jsonl(\.zst)?$/.test(f)).map(f => path.join(dir, f)).map(f => ({ f, at: fs.statSync(f).mtimeMs })); } catch { return null; }
  for (const { f } of logs.sort((a, b) => b.at - a.at).slice(0, 3)) {
    try {
      const raw = fs.readFileSync(f), text = (f.endsWith('.zst') ? zstdDecompressSync(raw) : raw).toString('utf8');
      for (const line of text.split('\n').reverse()) {
        if (!line.includes('"rate_limits"')) continue;
        const r = JSON.parse(line).payload?.rate_limits;
        if (!r || (r.limit_id && r.limit_id !== 'codex')) continue;
        return r;
      }
    } catch { /* half-written log: try the next one */ }
  }
  return null;
}
// When a used-up Codex limit resets (ms), or 0.
export function codexFullUntil(dir) {
  const r = codexLimits(dir);
  return r ? Math.max(0, ...[r.primary, r.secondary].filter(w => w?.used_percent >= FULL && w.resets_at * 1000 > Date.now()).map(w => w.resets_at * 1000)) : 0;
}
const when = ms => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

// How to start each AI's official CLI. ORCH_<AI> points at a stand-in script (tests).
const run = (cmd, args, o = {}) => new Promise(res => {
  const [exe, ...pre] = cmd, c = spawn(exe, [...pre, ...args], { cwd: o.cwd || HOME, windowsHide: true, env: process.env });
  let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
  const t = setTimeout(() => c.kill(), o.timeout || 30000);
  c.on('error', () => { clearTimeout(t); res({ code: -1, out }); });
  c.on('close', code => { clearTimeout(t); res({ code, out }); });
  c.stdin.end(o.input || '');
});
const onPath = name => (process.env.PATH || '').split(path.delimiter).map(d => path.join(d, name)).find(f => fs.existsSync(f));
export function cliCmd(id) {
  const fake = process.env[`ORCH_${id.toUpperCase()}`];
  if (fake) return [process.execPath, fake];
  if (id === 'claude') { const f = onPath('claude.exe') || path.join(HOME, '.local', 'bin', 'claude.exe'); return fs.existsSync(f) ? [f] : null; }
  if (id === 'agy') { const f = onPath('agy.exe') || path.join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe'); return fs.existsSync(f) ? [f] : null; }
  // Codex ships its CLI inside the Store app; that folder name changes with every update.
  const app = spawnSync('powershell', ['-NoProfile', '-Command', '(Get-AppxPackage OpenAI.Codex).InstallLocation'], { encoding: 'utf8', windowsHide: true }).stdout?.trim();
  const f = [app && path.join(app, 'app', 'resources', 'codex.exe'), onPath('codex.exe')].find(x => x && fs.existsSync(x));
  return f ? [f] : null;
}

const LEVELS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'], EFFORT = new RegExp(`-(${LEVELS.join('|')})$`);
export const LEVEL = { default: 'Mặc định', none: 'Không', minimal: 'Rất thấp', low: 'Thấp', medium: 'Vừa', high: 'Cao', xhigh: 'Rất cao', max: 'Tối đa' };
const left = used => `còn ${Math.max(0, Math.round(100 - used))}%`;
// What a CLI says about itself: logged in, quota left, models. Asks cost no turn.
export async function probe(id) {
  const cmd = cliCmd(id);
  if (!cmd) return { installed: false };
  if (id === 'claude') {
    const ask = (rid, subtype) => JSON.stringify({ type: 'control_request', request_id: rid, request: { subtype } });
    const r = await run(cmd, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--setting-sources', '', '--strict-mcp-config', '--tools', ''],
      { input: `${ask('i', 'initialize')}\n${ask('u', 'get_usage')}\n` });
    const got = {};
    for (const l of r.out.split('\n')) try { const m = JSON.parse(l); if (m.type === 'control_response') got[m.response.request_id] = m.response.response || {}; } catch { /* not json */ }
    const init = got.i || {}, rl = got.u?.rate_limits || {};
    const quota = [['five_hour', '5 giờ'], ['seven_day', 'tuần']].filter(([k]) => rl[k]?.utilization != null).map(([k, t]) => `${t} ${left(rl[k].utilization_precise ?? rl[k].utilization)}`);
    const models = (init.models || []).map(m => ({ id: m.value, label: m.value === 'default' ? `Mặc định (${m.description.split(' ·')[0]})` : m.displayName, efforts: m.supportedEffortLevels || [] }));
    return { installed: true, loggedIn: Boolean(init.account?.email || init.account?.apiProvider), quota, models };
  }
  if (id === 'codex') {
    const login = await run(cmd, ['login', 'status']), lim = codexLimits();
    const quota = lim ? [lim.primary, lim.secondary].filter(w => w?.used_percent != null).map(w => `${w.window_minutes >= 1440 ? `${Math.round(w.window_minutes / 1440)} ngày` : `${Math.round(w.window_minutes / 60)} giờ`} ${left(w.used_percent)}`) : [];
    let list = []; try { list = JSON.parse(fs.readFileSync(path.join(HOME, '.codex', 'models_cache.json'), 'utf8')).models || []; } catch { /* no cache yet */ }
    let own = ''; try { own = fs.readFileSync(path.join(HOME, '.codex', 'config.toml'), 'utf8'); } catch { /* no config */ }
    // no model in config.toml: Codex starts with its top listed model at that model's default level
    const top = !/^\s*model\s*=/m.test(own) && list.filter(m => m.visibility === 'list').sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))[0];
    const models = [{ id: 'default', label: top ? `Mặc định (${top.display_name || top.slug}${LEVEL[top.default_reasoning_level] ? ` ${LEVEL[top.default_reasoning_level]}` : ''})` : 'Mặc định (theo cấu hình Codex)', efforts: ['low', 'medium', 'high', 'xhigh'] },
      ...list.filter(m => m.visibility === 'list').map(m => ({ id: m.slug, label: m.display_name || m.slug, efforts: (m.supported_reasoning_levels || []).map(x => x.effort) }))];
    return { installed: true, loggedIn: login.code === 0 && /logged in/i.test(login.out), quota, models };
  }
  // agy: "agy usage" fails when signed out. Gemini models carry the effort in their id (gemini-4-neon-high).
  const [use, mod] = await Promise.all([run(cmd, ['usage']), run(cmd, ['models'])]);
  const quota = use.code ? [] : use.out.split('\n').map(l => l.split('\t')).filter(c => /%/.test(c[2] || ''))
    .map(c => `${c[0].replace(/\s*models/i, '').replace(' and ', '/')} ${/week/i.test(c[1]) ? 'tuần' : '5 giờ'} còn ${c[2].trim()}`);
  const models = [{ id: 'default', label: 'Mặc định (theo cấu hình Antigravity)', efforts: ['low', 'medium', 'high', 'xhigh'] }];
  for (const [mid, label] of mod.out.split('\n').map(l => l.trim().split('\t')).filter(c => c.length === 2 && /^[\w.-]+$/.test(c[0]))) {
    const base = mid.replace(EFFORT, ''), e = mid.match(EFFORT)?.[1], have = models.find(m => m.id === base);
    if (have) { if (e) have.efforts = [...have.efforts, e].sort((x, y) => LEVELS.indexOf(x) - LEVELS.indexOf(y)); continue; }
    models.push({ id: base, label: e ? label.replace(/\s*\([^)]*\)$/, '') : label, efforts: e ? [e] : [], inId: Boolean(e) });
  }
  return { installed: true, loggedIn: use.code === 0, quota, models };
}

export const NAME = { claude: 'Claude Code', codex: 'Codex', agy: 'Antigravity', dsh: 'DeepSeek Harness' };
export async function status(dir, { models = false } = {}) {
  const team = readTeam(dir), away = readAway();
  const fullUntil = id => Math.max(away[id] > Date.now() ? away[id] : 0, id === 'codex' ? codexFullUntil() : 0);
  const [money, ...probes] = await Promise.all([fullUntil('deepseek') ? null : balance(), ...CLIS.map(probe)]);
  const ais = {};
  CLIS.forEach((id, i) => {
    const p = probes[i];
    const note = id === team.lead ? 'điều phối' : !p.installed ? 'chưa cài trên máy' : !p.loggedIn ? 'chưa đăng nhập'
      : fullUntil(id) ? `tạm vắng: hết hạn mức, có lại khoảng ${when(fullUntil(id))}` : 'có mặt';
    ais[id] = { name: NAME[id], present: note === 'có mặt', note, quota: (p.quota || []).join(', '), selected: team.ai.includes(id),
      ...team.models[id], ...(models && p.models && { models: p.models }) };
  });
  const m = money || { ok: false, note: `tạm vắng tới khoảng ${when(fullUntil('deepseek'))}` };
  ais.deepseek = { name: 'DeepSeek', present: m.ok, note: m.ok ? `có mặt, ${m.note}` : m.note, selected: team.ai.includes('deepseek') };
  const scout = team.lead === 'claude' && fs.existsSync(path.join(HOME, '.claude', 'agents', 'fast-scout.md'));
  ais['fast-scout'] = { name: 'fast-scout (Haiku)', present: scout, note: scout ? 'có mặt' : team.lead === 'claude' ? 'chưa cài' : 'chỉ dùng được khi Claude điều phối', selected: team.ai.includes('fast-scout') };
  return { project: dir, lead: team.lead, chosen: team.chosen, ais };
}

// Phrases that call the team. Kept per PC; the installer writes them into the skill and the rules files.
const CALLS = path.join(HOME, 'Tools', 'orchestrator-ai', 'cau-goi.json');
export const DEFAULT_CALLS = ['ae ơi', 'anh em ơi', 'điểm danh'];
export function readCalls() { try { const g = JSON.parse(fs.readFileSync(CALLS, 'utf8')).goi; if (Array.isArray(g) && g.length) return g; } catch { /* default */ } return DEFAULT_CALLS; }
function editCalls(op, text) {
  const t = String(text || '').trim(), list = readCalls().filter(x => x.toLowerCase() !== t.toLowerCase());
  if (!t || /["`\\]/.test(t)) throw new Error('Câu gọi trống hoặc có dấu " ` \\');
  if (op === 'bo' && list.length === readCalls().length) throw new Error(`Không có câu gọi "${t}"`);
  const next = op === 'them' ? [...list, t] : list;
  if (!next.length) throw new Error('Phải giữ ít nhất một câu gọi');
  fs.mkdirSync(path.dirname(CALLS), { recursive: true });
  fs.writeFileSync(CALLS, JSON.stringify({ goi: next }, null, 2) + '\n');
  const r = spawnSync(process.execPath, [path.join(path.dirname(CALLS), 'install.mjs'), '--refresh'], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`Đã lưu câu gọi nhưng chưa cập nhật được skill: ${r.stdout}${r.stderr}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const [cmd, a, b] = process.argv.slice(2);
    if (cmd === 'key') { const r = await balance(); console.log(`${r.ok ? '✓' : '✗'} DeepSeek: ${r.note}`); process.exitCode = r.ok ? 0 : 1; }
    else if (cmd === 'away' || cmd === 'back') { setAway(a, cmd === 'back' ? 0 : Number(b || 60)); console.log(`${a}: ${cmd}`); }
    else if (cmd === 'goi') { if (a) editCalls(a, b); console.log(`Câu gọi team: ${readCalls().map(x => `"${x}"`).join(', ')}${a ? '\nMở chat mới ở mỗi app để dùng câu gọi mới.' : ''}`); }
    else if (cmd === 'chon') {
      // The page runs on in its own process; this command only waits for its address.
      const c = spawn(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'picker.mjs'), path.resolve(a || '.')], { detached: true, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
      const url = await new Promise(res => { let o = ''; c.stdout.on('data', d => { o += d; if (o.includes('\n')) res(o.trim()); }); c.on('close', () => res(o.trim())); });
      c.stdout.destroy(); c.unref();
      if (!/^http/.test(url)) throw new Error(url || 'Không mở được trang chọn');
      console.log(`Đã mở trang chọn: ${url}\nChọn xong bấm "Lưu team", rồi quay lại chat.`);
    }
    else {
      if (cmd === 'set' && a) writeTeam(path.resolve(b || '.'), a);
      else if (cmd === 'lead' && a) writeLead(path.resolve(b || '.'), a);
      else if (cmd !== 'status') throw new Error('Usage: node team.mjs status [dir] | lead <claude|codex|agy|dsh> [dir] | set <claude,codex,agy,deepseek,fast-scout|none> [dir] | chon [dir] | goi [them|bo "câu"] | away <ai> [minutes] | back <ai> | key');
      console.log(JSON.stringify(await status(path.resolve((cmd === 'status' ? a : b) || '.')), null, 2));
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
