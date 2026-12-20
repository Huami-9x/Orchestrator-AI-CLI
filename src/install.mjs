// Orchestrator AI installer (Windows, Node 24+, Git). Safe to run again.
//   node install.mjs              install
//   node install.mjs --check      verify
//   node install.mjs --uninstall  remove what it added (also removes Ui_Nexus_Agent from the apps)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir(), CLAUDE = path.join(HOME, '.claude');
const TOOLS = path.join(HOME, 'Tools', 'orchestrator-ai'), NEXUS = path.join(HOME, 'Tools', 'Ui_Nexus_Agent');
const NEXUS_URL = 'https://github.com/khangvicky/Ui_Nexus_Agent.git';
const NEXUS_COMMIT = 'd3a1178c5c5cc012be232653572d1d9b6c4ceff8'; // reviewed commit; never update without a new review
const SCRIPTS = ['install.mjs', 'team.mjs', 'deepseek-mcp.mjs', 'SKILL.md', 'fast-scout.md', 'lam-tiep.md'];
const SERVER = path.join(TOOLS, 'deepseek-mcp.mjs').replace(/\\/g, '/');
const CLAUDE_JSON = path.join(HOME, '.claude.json');
const COPIES = [['SKILL.md', path.join(CLAUDE, 'skills', 'team-ai', 'SKILL.md')], ['fast-scout.md', path.join(CLAUDE, 'agents', 'fast-scout.md')],
  // "làm tiếp" in Codex / Antigravity, when the app is on this PC
  ...[[path.join(HOME, '.codex'), ['skills']], [path.join(HOME, '.gemini', 'antigravity'), ['..', 'config', 'skills']]]
    .filter(([app]) => fs.existsSync(app)).map(([app, dir]) => ['lam-tiep.md', path.join(app, ...dir, 'lam-tiep', 'SKILL.md')])];

const read = f => fs.readFileSync(f, 'utf8');
const same = (a, b) => fs.existsSync(b) && read(a) === read(b);
function backup(f) { if (fs.existsSync(f) && !fs.existsSync(`${f}.bak-orchestrator-ai`)) fs.copyFileSync(f, `${f}.bak-orchestrator-ai`); }
function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}\n${r.error?.message || ''}${r.stdout || ''}${r.stderr || ''}`);
  return r.stdout.trim();
}
const git = (...a) => run('git', ['-C', NEXUS, ...a]);
function nexus(...args) {
  const r = spawnSync(process.execPath, [path.join(NEXUS, 'scripts', 'install.mjs'), ...args], { stdio: 'inherit', windowsHide: true });
  return r.status === 0;
}
function editClaudeJson(fn) {
  const o = fs.existsSync(CLAUDE_JSON) ? JSON.parse(read(CLAUDE_JSON)) : {};
  fn(o);
  backup(CLAUDE_JSON);
  fs.writeFileSync(`${CLAUDE_JSON}.orchestrator-tmp`, JSON.stringify(o, null, 2) + '\n');
  fs.renameSync(`${CLAUDE_JSON}.orchestrator-tmp`, CLAUDE_JSON);
}

function install() {
  if (!fs.existsSync(NEXUS)) {
    fs.mkdirSync(path.dirname(NEXUS), { recursive: true });
    run('git', ['clone', '--quiet', '--no-checkout', NEXUS_URL, NEXUS]);
    git('checkout', '--quiet', '--detach', NEXUS_COMMIT);
  } else if (git('rev-parse', 'HEAD') !== NEXUS_COMMIT) {
    if (git('status', '--porcelain')) throw new Error(`${NEXUS} has local changes. Ask the user before touching it.`);
    git('fetch', '--quiet', 'origin');
    git('checkout', '--quiet', '--detach', NEXUS_COMMIT);
  }
  if (git('rev-parse', 'HEAD') !== NEXUS_COMMIT || git('status', '--porcelain')) throw new Error(`${NEXUS} is not the reviewed commit ${NEXUS_COMMIT}`);
  if (path.resolve(HERE).toLowerCase() !== path.resolve(TOOLS).toLowerCase()) {
    fs.mkdirSync(TOOLS, { recursive: true });
    for (const f of SCRIPTS) fs.copyFileSync(path.join(HERE, f), path.join(TOOLS, f));
  }
  for (const [src, dest] of COPIES) {
    if (same(path.join(TOOLS, src), dest)) continue;
    if (fs.existsSync(dest) && !read(dest).includes('team.json')) backup(dest); // an older copy of ours is not worth restoring
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(TOOLS, src), dest);
  }
  editClaudeJson(o => { o.mcpServers = { ...o.mcpServers, deepseek_worker: { type: 'stdio', command: process.execPath.replace(/\\/g, '/'), args: [SERVER] } }; });
  if (!nexus()) throw new Error('Ui_Nexus_Agent install failed (see above)');
  console.log('\n✓ Orchestrator AI installed. The user still has to: save the DeepSeek key, restart the apps, trust the Codex hooks.');
}

function check() {
  const key = Boolean(process.env.DEEPSEEK_API_KEY?.trim()) || fs.existsSync(path.join(CLAUDE, '.deepseek_key'));
  const hello = spawnSync(process.execPath, [SERVER], { input: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n', encoding: 'utf8', timeout: 15000 });
  const rows = [
    ['Ui_Nexus_Agent at the reviewed commit', fs.existsSync(NEXUS) && git('rev-parse', 'HEAD') === NEXUS_COMMIT && !git('status', '--porcelain')],
    ['DeepSeek MCP starts', hello.stdout?.includes('deepseek_reason') === true],
    ['DeepSeek MCP registered in ~/.claude.json', fs.existsSync(CLAUDE_JSON) && JSON.parse(read(CLAUDE_JSON)).mcpServers?.deepseek_worker?.args?.[0] === SERVER],
    ...COPIES.map(([src, dest]) => [`${path.relative(HOME, dest)} up to date`, same(path.join(HERE, src), dest)]),
    ['DeepSeek key saved (only the user can do this)', key],
  ];
  for (const [what, ok] of rows) console.log(`${ok ? '✓' : '✗'} ${what}`);
  const nexusOk = fs.existsSync(NEXUS) && nexus('--check');
  return rows.every(r => r[1]) && nexusOk;
}

function uninstall() {
  if (fs.existsSync(NEXUS) && !nexus('--uninstall')) throw new Error('Ui_Nexus_Agent uninstall failed (see above)');
  if (fs.existsSync(CLAUDE_JSON)) editClaudeJson(o => { if (o.mcpServers) delete o.mcpServers.deepseek_worker; });
  for (const [src, dest] of COPIES) {
    if (!same(path.join(HERE, src), dest)) { if (fs.existsSync(dest)) console.log(`! ${dest} was changed, left in place`); continue; }
    fs.rmSync(dest);
    if (fs.existsSync(`${dest}.bak-orchestrator-ai`)) fs.renameSync(`${dest}.bak-orchestrator-ai`, dest);
  }
  for (const [, dest] of COPIES) if (dest.endsWith('SKILL.md')) try { fs.rmdirSync(path.dirname(dest)); } catch { /* absent or not empty */ }
  console.log(`✓ Removed. Left in place: ${path.dirname(TOOLS)}, ~/.claude/.deepseek_key and each project's .claude/team.json`);
}

try {
  if (process.platform !== 'win32') throw new Error('Windows only.');
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error(`Node 24+ needed, this is ${process.versions.node}`);
  if (process.argv.includes('--check')) process.exitCode = check() ? 0 : 1;
  else if (process.argv.includes('--uninstall')) uninstall();
  else install();
} catch (e) { console.error(`✗ ${e.message}`); process.exitCode = 1; }
