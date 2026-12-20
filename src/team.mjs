// Per-project AI team: which AIs are present on this PC and which ones this project may use.
//   node team.mjs status [projectDir]          JSON board
//   node team.mjs set codex,agy [projectDir]   save the choice ("none" = Claude only)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const AIS = ['codex', 'agy', 'deepseek', 'fast-scout'];
const HOME = os.homedir();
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
  const ais = {};
  for (const [id, a] of Object.entries(APPS)) {
    const chat = nexus && pickChat(chats, id, project, nexus.norm);
    const note = !fs.existsSync(a.dir) ? 'chưa cài trên máy'
      : !nexus ? 'chưa cài Ui_Nexus_Agent'
      : !running.has(a.exe) ? 'app chưa mở'
      : !chat ? `chưa có chat "worker-${id} ${project}"`
      : chat.duplicates ? `có ${chat.duplicates + 1} chat trùng tên, hãy đổi tên thành "worker-${id} ${project}"` : 'có mặt';
    ais[id] = { name: a.name, present: note === 'có mặt', note, selected: team.ai.includes(id), ...(chat ? { chat: chat.title, to: chat.to } : {}) };
  }
  const key = Boolean(getApiKey());
  ais.deepseek = { name: 'DeepSeek', present: key, note: key ? 'có mặt (đã có key)' : 'chưa có API key', selected: team.ai.includes('deepseek') };
  const scout = fs.existsSync(path.join(HOME, '.claude', 'agents', 'fast-scout.md'));
  ais['fast-scout'] = { name: 'fast-scout (Haiku)', present: scout, note: scout ? 'có mặt' : 'chưa cài', selected: team.ai.includes('fast-scout') };
  return { project: dir, chosen: team.chosen, ais };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const [cmd, a, b] = process.argv.slice(2);
    if (cmd === 'set' && a) writeTeam(path.resolve(b || '.'), a);
    else if (cmd !== 'status') throw new Error('Usage: node team.mjs status [dir] | set <codex,agy,deepseek,fast-scout|none> [dir]');
    console.log(JSON.stringify(await status(path.resolve((cmd === 'set' ? b : a) || '.')), null, 2));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
