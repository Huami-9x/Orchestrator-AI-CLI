// Orchestrator AI installer (Windows, Node 24+). Safe to run again.
//   node install.mjs --lead codex   install, with this AI as a lead (claude, codex or agy; default claude).
//                                   Run once per AI that may lead; leads installed earlier are kept.
//   node install.mjs --check        verify
//   node install.mjs --uninstall    remove what it added, for every lead (also removes Ui_Nexus_Agent from the apps)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir(), CLAUDE = path.join(HOME, '.claude');
const TOOLS = path.join(HOME, 'Tools', 'orchestrator-ai'), NEXUS = path.join(HOME, 'Tools', 'Ui_Nexus_Agent');
// Ui_Nexus_Agent (MIT, by khangvicky) ships inside this installer, patched; never fetched from GitHub.
const NEXUS_FILES = [['nexus-core.mjs', 'scripts/nexus-core.mjs'], ['nexus-mcp.mjs', 'scripts/nexus-mcp.mjs'], ['nexus.mjs', 'scripts/nexus.mjs'],
  ['nexus-install.mjs', 'scripts/install.mjs'], ['nexus-SKILL.md', 'SKILL.md'], ['nexus-LICENSE.md', 'LICENSE']];
const SCRIPTS = ['install.mjs', 'team.mjs', 'deepseek-mcp.mjs', 'SKILL.md', 'fast-scout.md', 'lam-tiep.md', 'nexus-core.mjs', 'nexus-mcp.mjs', 'nexus.mjs', 'nexus-install.mjs', 'nexus-SKILL.md', 'nexus-LICENSE.md'];
const SERVER = path.join(TOOLS, 'deepseek-mcp.mjs').replace(/\\/g, '/');
const NODE = process.execPath.replace(/\\/g, '/');
const CLAUDE_JSON = path.join(HOME, '.claude.json'), CODEX_TOML = path.join(HOME, '.codex', 'config.toml');
const AGY_JSON = path.join(HOME, '.gemini', 'config', 'mcp_config.json');
const LEADS = ['claude', 'codex', 'agy'];
const APP_DIR = { claude: CLAUDE, codex: path.join(HOME, '.codex'), agy: path.join(HOME, '.gemini', 'antigravity') };
const SKILLS = { claude: path.join(CLAUDE, 'skills'), codex: path.join(HOME, '.codex', 'skills'), agy: path.join(HOME, '.gemini', 'config', 'skills') };
const skill = (app, name) => path.join(SKILLS[app], name, 'SKILL.md');
const BEGIN = '# BEGIN ORCHESTRATOR_AI', END = '# END ORCHESTRATOR_AI';
// Codex and Antigravity may list skills by name only, so "ae ơi" needs a line in their global rules.
const RULES = { codex: path.join(HOME, '.codex', 'AGENTS.md'), agy: path.join(HOME, '.gemini', 'GEMINI.md') };
const MD_BEGIN = '<!-- BEGIN ORCHESTRATOR_AI -->', MD_END = '<!-- END ORCHESTRATOR_AI -->';
const slash = f => f.replace(/\\/g, '/');
const ruleBlock = (app, leads) => [MD_BEGIN, leads.includes(app)
  ? `Khi người dùng nói "ae ơi", "anh em ơi", "điểm danh", "gọi team", "team của tôi đâu", "đổi team", "đổi điều phối" hoặc "làm tiếp", hay khi nhận tin bắt đầu bằng "[VIỆC T": đọc và làm theo \`${slash(skill(app, 'team-ai'))}\` trước khi trả lời.`
  : `Khi người dùng nói "làm tiếp" trong dự án có HANDOFF.md: đọc và làm theo \`${slash(skill(app, 'lam-tiep'))}\` trước khi trả lời.`, MD_END].join('\n');
const ruleApps = () => ['codex', 'agy'].filter(a => fs.existsSync(APP_DIR[a]));

const read = f => fs.readFileSync(f, 'utf8');
const readJson = f => fs.existsSync(f) ? JSON.parse(read(f).replace(/^\uFEFF/, '')) : {};
const ours = f => fs.existsSync(f) && read(f).includes('team.json');
const installedLeads = () => LEADS.filter(l => ours(skill(l, 'team-ai')));
// The team skill goes to every lead; "làm tiếp" (work on alone) to Codex / Antigravity on this PC when they do not lead.
const copies = leads => [...leads.map(l => ['SKILL.md', skill(l, 'team-ai')]),
  ...(leads.includes('claude') ? [['fast-scout.md', path.join(CLAUDE, 'agents', 'fast-scout.md')]] : []),
  ...['codex', 'agy'].filter(a => !leads.includes(a) && fs.existsSync(APP_DIR[a])).map(a => ['lam-tiep.md', skill(a, 'lam-tiep')])];
const same = (a, b) => fs.existsSync(b) && read(a) === read(b);
function backup(f) { if (fs.existsSync(f) && !fs.existsSync(`${f}.bak-orchestrator-ai`)) fs.copyFileSync(f, `${f}.bak-orchestrator-ai`); }
function nexus(...args) {
  const r = spawnSync(process.execPath, [path.join(NEXUS, 'scripts', 'install.mjs'), ...args], { stdio: 'inherit', windowsHide: true });
  return r.status === 0;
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
const tomlBlock = [BEGIN, '[mcp_servers.deepseek_worker]', `command = ${JSON.stringify(NODE)}`, `args = [${JSON.stringify(SERVER)}]`, 'tool_timeout_sec = 660', END].join('\n');
// Where each lead keeps its MCP servers.
const MCP = {
  claude: { where: '~/.claude.json', file: CLAUDE_JSON,
    add: () => editJson(CLAUDE_JSON, o => { o.mcpServers = { ...o.mcpServers, deepseek_worker: { type: 'stdio', command: NODE, args: [SERVER] } }; }),
    has: () => readJson(CLAUDE_JSON).mcpServers?.deepseek_worker?.args?.[0] === SERVER,
    remove: () => editJson(CLAUDE_JSON, o => { if (o.mcpServers) delete o.mcpServers.deepseek_worker; }) },
  codex: { where: '~/.codex/config.toml', file: CODEX_TOML,
    add: () => addBlock(CODEX_TOML, tomlBlock),
    has: () => fs.existsSync(CODEX_TOML) && read(CODEX_TOML).includes(tomlBlock),
    remove: () => writeSafe(CODEX_TOML, strip(read(CODEX_TOML))) },
  agy: { where: '~/.gemini/config/mcp_config.json', file: AGY_JSON,
    add: () => editJson(AGY_JSON, o => { o.mcpServers = { ...o.mcpServers, deepseek_worker: { command: NODE, args: [SERVER] } }; }),
    has: () => readJson(AGY_JSON).mcpServers?.deepseek_worker?.args?.[0] === SERVER,
    remove: () => editJson(AGY_JSON, o => { if (o.mcpServers) delete o.mcpServers.deepseek_worker; }) },
};

function install(lead) {
  if (!LEADS.includes(lead)) throw new Error(`--lead must be one of: ${LEADS.join(', ')}`);
  if (!fs.existsSync(APP_DIR[lead])) throw new Error(`${APP_DIR[lead]} not found: install and open that app once first.`);
  if (path.resolve(HERE).toLowerCase() !== path.resolve(TOOLS).toLowerCase()) {
    fs.mkdirSync(TOOLS, { recursive: true });
    for (const f of SCRIPTS) fs.copyFileSync(path.join(HERE, f), path.join(TOOLS, f));
  }
  for (const [src, dest] of NEXUS_FILES) {
    fs.mkdirSync(path.dirname(path.join(NEXUS, dest)), { recursive: true });
    fs.copyFileSync(path.join(TOOLS, src), path.join(NEXUS, dest));
  }
  const leads = [...new Set([...installedLeads(), lead])];
  for (const [src, dest] of copies(leads)) {
    if (same(path.join(TOOLS, src), dest)) continue;
    if (fs.existsSync(dest) && !ours(dest)) backup(dest); // an older copy of ours is not worth restoring
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(TOOLS, src), dest);
  }
  if (lead !== 'claude') removeCopy('lam-tiep.md', skill(lead, 'lam-tiep')); // this app now leads instead
  for (const l of leads) if (!MCP[l].has()) MCP[l].add();
  for (const a of ruleApps()) if (!(fs.existsSync(RULES[a]) && read(RULES[a]).includes(ruleBlock(a, leads)))) addBlock(RULES[a], ruleBlock(a, leads), MD_BEGIN, MD_END);
  if (!nexus()) throw new Error('Ui_Nexus_Agent install failed (see above)');
  console.log(`\n✓ Orchestrator AI installed. Leads on this PC: ${leads.join(', ')}. The user still has to: save the DeepSeek key, restart the apps, trust the Codex hooks.`);
}

function check() {
  const key = Boolean(process.env.DEEPSEEK_API_KEY?.trim()) || fs.existsSync(path.join(CLAUDE, '.deepseek_key'));
  const hello = spawnSync(process.execPath, [SERVER], { input: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n', encoding: 'utf8', timeout: 15000 });
  const leads = installedLeads();
  const rows = [
    ['Ui_Nexus_Agent files up to date', NEXUS_FILES.every(([src, dest]) => same(path.join(HERE, src), path.join(NEXUS, dest)))],
    ['DeepSeek MCP starts', hello.stdout?.includes('deepseek_reason') === true],
    [`leads installed: ${leads.join(', ') || 'none'}`, leads.length > 0],
    ...leads.map(l => [`DeepSeek MCP registered in ${MCP[l].where}`, MCP[l].has()]),
    ...ruleApps().map(a => [`trigger line in ${path.relative(HOME, RULES[a])}`, fs.existsSync(RULES[a]) && read(RULES[a]).includes(ruleBlock(a, leads))]),
    ...copies(leads).map(([src, dest]) => [`${path.relative(HOME, dest)} up to date`, same(path.join(HERE, src), dest)]),
    ['DeepSeek key saved (only the user can do this)', key],
  ];
  for (const [what, ok] of rows) console.log(`${ok ? '✓' : '✗'} ${what}`);
  const nexusOk = fs.existsSync(NEXUS) && nexus('--check');
  return rows.every(r => r[1]) && nexusOk;
}

function removeCopy(src, dest) {
  if (!same(path.join(HERE, src), dest)) { if (fs.existsSync(dest)) console.log(`! ${dest} was changed, left in place`); return; }
  fs.rmSync(dest);
  if (fs.existsSync(`${dest}.bak-orchestrator-ai`)) fs.renameSync(`${dest}.bak-orchestrator-ai`, dest);
  else if (dest.endsWith('SKILL.md')) try { fs.rmdirSync(path.dirname(dest)); } catch { /* not empty */ }
}

function uninstall() {
  if (fs.existsSync(NEXUS) && !nexus('--uninstall')) throw new Error('Ui_Nexus_Agent uninstall failed (see above)');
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
  else { const i = process.argv.indexOf('--lead'); install(i > 0 ? process.argv[i + 1] : 'claude'); }
} catch (e) { console.error(`✗ ${e.message}`); process.exitCode = 1; }
