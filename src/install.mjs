// Orchestrator AI installer (Windows, Node 24+). Safe to run again.
//   node install.mjs                install for every AI app on this PC: any of them can then lead a project. Run again after adding an app.
//   node install.mjs --lead codex   only this AI as a lead (claude, codex, agy or dsh = DeepSeek Harness); leads installed earlier are kept.
//   node install.mjs --check        verify
//   node install.mjs --refresh      rewrite the skill and rules of the leads already installed (after the call phrases change)
//   node install.mjs --uninstall    remove what it added, for every lead
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir(), CLAUDE = path.join(HOME, '.claude');
const TOOLS = path.join(HOME, 'Tools', 'orchestrator-ai'), NEXUS = path.join(HOME, 'Tools', 'Ui_Nexus_Agent');
const SCRIPTS = ['install.mjs', 'team.mjs', 'workers.mjs', 'desktop.mjs', 'picker.mjs', 'deepseek-mcp.mjs', 'SKILL.md', 'fast-scout.md', 'lam-tiep.md'];
// MCP servers each lead gets: name -> script.
const SERVERS = { deepseek_worker: 'deepseek-mcp.mjs', team_workers: 'workers.mjs' };
const script = f => path.join(TOOLS, f).replace(/\\/g, '/');
const NODE = process.execPath.replace(/\\/g, '/');
const CLAUDE_JSON = path.join(HOME, '.claude.json'), CODEX_TOML = path.join(HOME, '.codex', 'config.toml');
const AGY_JSON = path.join(HOME, '.gemini', 'config', 'mcp_config.json');
const DSH = process.env.DSH_HOME || path.join(HOME, '.dsh'), DSH_PATCH = path.join(DSH, 'profiles', 'desktop', 'cordis.patch.yml');
const LEADS = ['claude', 'codex', 'agy', 'dsh'];
// Made by each app itself on first use. Not ~/.claude, which may hold only the DeepSeek key.
const APP_DIR = { claude: CLAUDE_JSON, codex: path.join(HOME, '.codex'), agy: path.join(HOME, '.gemini', 'antigravity'), dsh: path.dirname(DSH_PATCH) };
const SKILLS = { claude: path.join(CLAUDE, 'skills'), codex: path.join(HOME, '.codex', 'skills'), agy: path.join(HOME, '.gemini', 'config', 'skills'), dsh: path.join(DSH, 'skills') };
const skill = (app, name) => path.join(SKILLS[app], name, 'SKILL.md');
const BEGIN = '# BEGIN ORCHESTRATOR_AI', END = '# END ORCHESTRATOR_AI';
// Codex, Antigravity and DeepSeek Harness may list skills by name only, so "ae ơi" needs a line in their global rules.
const RULES = { codex: path.join(HOME, '.codex', 'AGENTS.md'), agy: path.join(HOME, '.gemini', 'GEMINI.md'), dsh: path.join(DSH, 'AGENTS.md') };
const OTHERS = ['codex', 'agy', 'dsh']; // the apps that get the rules line, and "làm tiếp" when they do not lead
const MD_BEGIN = '<!-- BEGIN ORCHESTRATOR_AI -->', MD_END = '<!-- END ORCHESTRATOR_AI -->';
const slash = f => f.replace(/\\/g, '/');
// The phrases that call the team: ~/Tools/orchestrator-ai/cau-goi.json, edited with "team.mjs goi".
const calls = () => { try { const g = JSON.parse(read(path.join(TOOLS, 'cau-goi.json'))).goi; if (Array.isArray(g) && g.length) return g; } catch { /* default */ } return ['ae ơi', 'anh em ơi', 'điểm danh']; };
const quoted = () => calls().map(c => `"${c}"`).join(', ');
const render = src => read(path.join(HERE, src)).replaceAll('{{GOI}}', quoted());
const ruleBlock = (app, leads) => [MD_BEGIN, leads.includes(app)
  ? `Khi người dùng nói ${quoted()}, "đổi team", "đổi điều phối", "đổi câu gọi" hoặc "làm tiếp": đọc và làm theo \`${slash(skill(app, 'team-ai'))}\` trước khi trả lời.`
  : `Khi người dùng nói "làm tiếp" trong dự án có HANDOFF.md: đọc và làm theo \`${slash(skill(app, 'lam-tiep'))}\` trước khi trả lời.`, MD_END].join('\n');
const ruleApps = () => OTHERS.filter(a => fs.existsSync(APP_DIR[a]));

const read = f => fs.readFileSync(f, 'utf8');
const readJson = f => fs.existsSync(f) ? JSON.parse(read(f).replace(/^\uFEFF/, '')) : {};
const ours = f => fs.existsSync(f) && read(f).includes('team.json');
const installedLeads = () => LEADS.filter(l => ours(skill(l, 'team-ai')));
// The team skill goes to every lead; "làm tiếp" (work on alone) to the other apps on this PC when they do not lead.
const copies = leads => [...leads.map(l => ['SKILL.md', skill(l, 'team-ai')]),
  ...(leads.includes('claude') ? [['fast-scout.md', path.join(CLAUDE, 'agents', 'fast-scout.md')]] : []),
  ...OTHERS.filter(a => !leads.includes(a) && fs.existsSync(APP_DIR[a])).map(a => ['lam-tiep.md', skill(a, 'lam-tiep')])];
const same = (src, dest) => fs.existsSync(dest) && read(dest) === render(src);
function backup(f) { if (fs.existsSync(f) && !fs.existsSync(`${f}.bak-orchestrator-ai`)) fs.copyFileSync(f, `${f}.bak-orchestrator-ai`); }
// Earlier versions passed work between chats with Ui_Nexus_Agent. Take it out of the apps; its folder stays.
function dropNexus() {
  const inApps = readJson(CLAUDE_JSON).mcpServers?.ui_nexus_agent || readJson(AGY_JSON).mcpServers?.ui_nexus_agent || (fs.existsSync(CODEX_TOML) && /ui_nexus/i.test(read(CODEX_TOML)));
  const inst = path.join(NEXUS, 'scripts', 'install.mjs');
  if (!inApps || !fs.existsSync(inst)) return;
  const r = spawnSync(process.execPath, [inst, '--uninstall'], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`Could not remove the old Ui_Nexus_Agent: ${r.stdout}${r.stderr}`);
  console.log(`Removed the old Ui_Nexus_Agent from the apps (its folder ${NEXUS} is left in place).`);
}
function writeSafe(file, text) {
  backup(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.orchestrator-tmp`, text);
  fs.renameSync(`${file}.orchestrator-tmp`, file);
}
function editJson(file, fn) { const o = readJson(file); fn(o); writeSafe(file, JSON.stringify(o, null, 2) + '\n'); }
function strip(t, begin = BEGIN, end = END) { const a = t.indexOf(begin), b = t.indexOf(end); return a < 0 || b < a ? t : (t.slice(0, a).trimEnd() + '\n' + t.slice(b + end.length).trimStart()).trimStart(); }
const addBlock = (file, block, begin, end) => writeSafe(file, (strip(fs.existsSync(file) ? read(file) : '', begin, end).trimEnd() + '\n\n' + block + '\n').trimStart());
const tomlBlock = [BEGIN, ...Object.entries(SERVERS).flatMap(([n, f]) => [`[mcp_servers.${n}]`, `command = ${JSON.stringify(NODE)}`, `args = [${JSON.stringify(script(f))}]`, 'tool_timeout_sec = 660']), END].join('\n');
// DeepSeek Harness: one server row per line, in YAML flow form, so a row the app adds later never lands inside ours.
// xem_viec waits up to 300 s; the Harness cuts a tool call after 60 s unless told otherwise.
const dshBlock = [BEGIN, ...Object.entries(SERVERS).map(([n, f]) => `- insert: [${JSON.stringify({ id: `orchestrator-ai-${n}`, name: '@deepseek-ai/dsh-mcp-manager/server',
  config: { serverName: n, transport: 'stdio', command: NODE, args: [script(f)], toolCallTimeoutMs: 660000 } })}]`), END].join('\n');
const jsonServers = (file, entry) => ({
  add: () => editJson(file, o => { o.mcpServers = { ...o.mcpServers }; for (const [n, f] of Object.entries(SERVERS)) o.mcpServers[n] = entry(script(f)); }),
  has: () => Object.entries(SERVERS).every(([n, f]) => readJson(file).mcpServers?.[n]?.args?.[0] === script(f)),
  remove: () => editJson(file, o => { for (const n in SERVERS) delete o.mcpServers?.[n]; }) });
// Where each lead keeps its MCP servers.
const MCP = {
  claude: { where: '~/.claude.json', file: CLAUDE_JSON, ...jsonServers(CLAUDE_JSON, f => ({ type: 'stdio', command: NODE, args: [f] })) },
  codex: { where: '~/.codex/config.toml', file: CODEX_TOML,
    add: () => addBlock(CODEX_TOML, tomlBlock),
    has: () => fs.existsSync(CODEX_TOML) && read(CODEX_TOML).includes(tomlBlock),
    remove: () => writeSafe(CODEX_TOML, strip(read(CODEX_TOML))) },
  agy: { where: '~/.gemini/config/mcp_config.json', file: AGY_JSON, ...jsonServers(AGY_JSON, f => ({ command: NODE, args: [f] })) },
  dsh: { where: '~/.dsh/profiles/desktop/cordis.patch.yml', file: DSH_PATCH,
    add: () => { if (fs.existsSync(DSH_PATCH)) writeSafe(DSH_PATCH, read(DSH_PATCH).replace(/^\[\][ \t]*$/m, '')); addBlock(DSH_PATCH, dshBlock); },
    has: () => fs.existsSync(DSH_PATCH) && read(DSH_PATCH).includes(dshBlock),
    // an empty or comments-only patch file stops the app from starting: leave "[]" then
    remove: () => { const t = strip(read(DSH_PATCH)); writeSafe(DSH_PATCH, /^-/m.test(t) ? t : `${t.trimEnd()}\n[]\n`.trimStart()); } },
};

// Shown after install: how to call the team and change things later.
const guide = () => `
Cách dùng (mở app điều phối ở thư mục dự án rồi chat):
  ${quoted().padEnd(34)} gọi team: bảng điểm danh, chốt AI điều phối, tích chọn AI + model
  "đổi team"                         chọn lại AI, model, mức suy nghĩ
  "giao cho codex <việc>"            giao một việc cho AI khác (chạy ngầm, không cần mở app của nó)
  "đổi điều phối sang <AI>"          khi AI điều phối hết hạn mức (gõ trong app của AI mới)
  "thêm câu gọi: <câu>"              đặt thêm câu gọi team; "bỏ câu gọi: <câu>" để bỏ
  "làm tiếp"                         làm tiếp việc dở theo HANDOFF.md
Sau khi đổi câu gọi, mở chat mới ở mỗi app để dùng câu mới.`;

function install(lead) {
  if (!LEADS.includes(lead)) throw new Error(`--lead must be one of: ${LEADS.join(', ')}`);
  if (!fs.existsSync(APP_DIR[lead])) throw new Error(`${APP_DIR[lead]} not found: install and open that app once first.`);
  if (path.resolve(HERE).toLowerCase() !== path.resolve(TOOLS).toLowerCase()) {
    fs.mkdirSync(TOOLS, { recursive: true });
    for (const f of SCRIPTS) fs.copyFileSync(path.join(HERE, f), path.join(TOOLS, f));
  }
  dropNexus();
  const leads = [...new Set([...installedLeads(), lead])];
  for (const [src, dest] of copies(leads)) {
    if (same(src, dest)) continue;
    if (fs.existsSync(dest) && !ours(dest)) backup(dest); // an older copy of ours is not worth restoring
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, render(src));
  }
  if (lead !== 'claude') removeCopy('lam-tiep.md', skill(lead, 'lam-tiep')); // this app now leads instead
  for (const l of leads) if (!MCP[l].has()) MCP[l].add();
  for (const a of ruleApps()) if (!(fs.existsSync(RULES[a]) && read(RULES[a]).includes(ruleBlock(a, leads)))) addBlock(RULES[a], ruleBlock(a, leads), MD_BEGIN, MD_END);
}
function installAll(list) {
  if (!list.length) throw new Error('No AI app found: install and open Claude Code, Codex, Antigravity or DeepSeek Harness once first.');
  for (const l of list) install(l);
  console.log(`\n✓ Orchestrator AI installed. Leads on this PC: ${installedLeads().join(', ')}. The user still has to: save the DeepSeek key (optional), restart the apps.`);
  console.log(guide());
}

function check() {
  const key = Boolean(process.env.DEEPSEEK_API_KEY?.trim()) || fs.existsSync(path.join(CLAUDE, '.deepseek_key'));
  const hello = f => spawnSync(process.execPath, [script(f)], { input: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n', encoding: 'utf8', timeout: 15000 }).stdout || '';
  const leads = installedLeads();
  const rows = [
    ['DeepSeek MCP starts', hello('deepseek-mcp.mjs').includes('deepseek_reason')],
    ['team_workers MCP starts', hello('workers.mjs').includes('giao_viec')],
    [`leads installed: ${leads.join(', ') || 'none'}`, leads.length > 0],
    ...leads.map(l => [`MCP registered in ${MCP[l].where}`, MCP[l].has()]),
    ...ruleApps().map(a => [`trigger line in ${path.relative(HOME, RULES[a])}`, fs.existsSync(RULES[a]) && read(RULES[a]).includes(ruleBlock(a, leads))]),
    ...copies(leads).map(([src, dest]) => [`${path.relative(HOME, dest)} up to date`, same(src, dest)]),
    ['DeepSeek key saved (only the user can do this)', key],
  ];
  for (const [what, ok] of rows) console.log(`${ok ? '✓' : '✗'} ${what}`);
  return rows.every(r => r[1]);
}

function removeCopy(src, dest) {
  if (!same(src, dest)) { if (fs.existsSync(dest)) console.log(`! ${dest} was changed, left in place`); return; }
  fs.rmSync(dest);
  if (fs.existsSync(`${dest}.bak-orchestrator-ai`)) fs.renameSync(`${dest}.bak-orchestrator-ai`, dest);
  else if (dest.endsWith('SKILL.md')) try { fs.rmdirSync(path.dirname(dest)); } catch { /* not empty */ }
}

function uninstall() {
  dropNexus();
  for (const m of Object.values(MCP)) if (fs.existsSync(m.file)) m.remove();
  for (const f of Object.values(RULES)) if (fs.existsSync(f) && read(f).includes(MD_BEGIN)) writeSafe(f, strip(read(f), MD_BEGIN, MD_END));
  for (const [src, dest] of copies(installedLeads())) removeCopy(src, dest);
  console.log(`✓ Removed. Left in place: ${path.dirname(TOOLS)}, ~/.claude/.deepseek_key and each project's .claude/team.json`);
}

try {
  if (process.platform !== 'win32') throw new Error('Windows only.');
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error(`Node 24+ needed, this is ${process.versions.node}`);
  if (process.argv.includes('--check')) process.exitCode = check() ? 0 : 1;
  else if (process.argv.includes('--uninstall')) uninstall();
  else if (process.argv.includes('--refresh')) { const l = installedLeads(); if (!l.length) throw new Error('Nothing installed yet'); for (const x of l) install(x); console.log(`✓ Updated for: ${l.join(', ')}`); }
  else { const i = process.argv.indexOf('--lead'); installAll(i > 0 ? [process.argv[i + 1]] : LEADS.filter(l => fs.existsSync(APP_DIR[l]))); }
} catch (e) { console.error(`✗ ${e.message}`); process.exitCode = 1; }
