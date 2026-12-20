// node --test test.mjs   Runs everything in a throwaway home folder; real app configs are never touched.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { build, FILES, LEADS } from './build.mjs';
import { chatDir, codexFullUntil, pickChat } from './src/team.mjs';

const md = path.resolve(import.meta.dirname, LEADS.claude.file);
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'orch test-')));
after(() => fs.rmSync(home, { recursive: true, force: true }));
const env = { ...process.env, USERPROFILE: home, HOME: home, LOCALAPPDATA: path.join(home, 'L'), APPDATA: path.join(home, 'R') };
delete env.DEEPSEEK_API_KEY; delete env.CLAUDE_PROJECT_DIR;
const tools = path.join(home, 'Tools', 'orchestrator-ai');
const p = (...x) => path.join(home, ...x);
const write = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
const node = (...args) => spawnSync(process.execPath, args, { env, encoding: 'utf8' });
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));

test('the .md files are up to date', () => { for (const id in LEADS) assert.equal(fs.readFileSync(path.resolve(import.meta.dirname, LEADS[id].file), 'utf8').replace(/\r\n/g, '\n'), build(id), id); });

for (const [shell, args] of [['powershell', ['-NoProfile', '-Command']], [process.env.SHELL || 'bash', ['-c']]]) {
  test(`extract command works in ${path.basename(shell)}`, () => {
    fs.rmSync(tools, { recursive: true, force: true });
    const cmd = fs.readFileSync(md, 'utf8').match(/^node -e .*$/m)[0].replace('DUONG_DAN_FILE_NAY', md.replace(/\\/g, '/'));
    const r = spawnSync(shell, [...args, cmd], { env, encoding: 'utf8' });
    assert.equal(r.stdout.trim().split(/\r?\n/).length, FILES.length, r.stderr);
    for (const f of fs.readdirSync(tools)) assert.equal(fs.readFileSync(path.join(tools, f), 'utf8'), fs.readFileSync(`src/${f}`, 'utf8').replace(/\r\n/g, '\n'));
  });
}

test('install keeps settings, can run twice; uninstall restores', () => {
  const settings = { enabledPlugins: { 'ponytail@ponytail': true }, theme: 'auto' };
  write(p('.claude', 'settings.json'), JSON.stringify(settings));
  write(p('.claude', 'CLAUDE.md'), 'my rules\n');
  write(p('.claude.json'), JSON.stringify({ keep: 1, mcpServers: { mine: { command: 'x' } } }));
  write(p('.codex', 'config.toml'), 'model = "m"\n');
  write(p('.codex', 'AGENTS.md'), 'codex rules\n');
  write(p('.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { blender: { command: 'b' } } }));
  fs.mkdirSync(p('.gemini', 'antigravity'), { recursive: true });
  write(p('.claude', 'agents', 'fast-scout.md'), 'old scout\n');
  for (let i = 0; i < 2; i++) { const r = node(path.join(tools, 'install.mjs')); assert.equal(r.status, 0, r.stdout + r.stderr); }

  assert.deepEqual(json(p('.claude', 'settings.json')).enabledPlugins, settings.enabledPlugins);
  assert.equal(json(p('.claude', 'settings.json')).hooks.Stop.length, 1);
  assert.deepEqual(Object.keys(json(p('.claude.json')).mcpServers).sort(), ['deepseek_worker', 'mine', 'ui_nexus_agent']);
  assert.ok(json(p('.gemini', 'config', 'mcp_config.json')).mcpServers.blender);
  assert.equal(fs.readFileSync(p('.claude', 'CLAUDE.md'), 'utf8'), 'my rules\n');
  const resume = [p('.codex', 'skills', 'lam-tiep'), p('.gemini', 'config', 'skills', 'lam-tiep')];
  for (const d of resume) assert.ok(fs.existsSync(path.join(d, 'SKILL.md')), d);
  assert.ok(fs.readFileSync(p('.codex', 'AGENTS.md'), 'utf8').includes('skills/lam-tiep/SKILL.md'));
  const check = node(path.join(tools, 'install.mjs'), '--check').stdout;
  assert.deepEqual(check.split(/\r?\n/).map(l => l.trim()).filter(l => l.startsWith('✗')),
    ['✗ DeepSeek key saved (only the user can do this)', '✗ hooks trusted in Codex', '✗ sidecar has started inside Antigravity'], check);

  fs.appendFileSync(p('.claude', 'skills', 'team-ai', 'SKILL.md'), 'older version\n'); // upgrade over our own file
  assert.equal(node(path.join(tools, 'install.mjs')).status, 0);

  const u = node(path.join(tools, 'install.mjs'), '--uninstall');
  assert.equal(u.status, 0, u.stdout + u.stderr);
  assert.deepEqual(json(p('.claude.json')), { keep: 1, mcpServers: { mine: { command: 'x' } } });
  assert.deepEqual({ ...json(p('.claude', 'settings.json')), hooks: undefined }, { ...settings, hooks: undefined });
  assert.equal(fs.readFileSync(p('.claude', 'agents', 'fast-scout.md'), 'utf8'), 'old scout\n');
  for (const d of [p('.claude', 'skills', 'team-ai'), ...resume]) assert.ok(!fs.existsSync(d), d);
  assert.ok(!fs.readFileSync(p('.codex', 'config.toml'), 'utf8').includes('ui_nexus_agent'));
});

test('team choice', () => {
  const dir = p('Dự án A'); fs.mkdirSync(dir);
  const team = (...a) => node(path.join(tools, 'team.mjs'), ...a);
  let s = JSON.parse(team('status', dir).stdout);
  assert.equal(s.chosen, false);
  assert.ok(Object.values(s.ais).every(a => !a.selected));
  s = JSON.parse(team('set', 'codex,deepseek', dir).stdout);
  assert.deepEqual(Object.entries(s.ais).filter(([, a]) => a.selected).map(([k]) => k), ['codex', 'deepseek']);
  assert.equal(team('set', 'gpt', dir).status, 1);
  assert.deepEqual(json(path.join(dir, '.claude', 'team.json')).ai, ['codex', 'deepseek']);
  assert.equal(s.lead, null);
  s = JSON.parse(team('lead', 'codex', dir).stdout);
  assert.equal(s.lead, 'codex');
  assert.equal(s.ais.codex.note, 'điều phối');
  assert.match(s.ais['fast-scout'].note, /Claude điều phối/);
  assert.deepEqual(json(path.join(dir, '.claude', 'team.json')), { lead: 'codex', ai: ['deepseek'] }, 'the lead is not its own worker');
  team('set', 'claude,codex', dir);
  assert.deepEqual(json(path.join(dir, '.claude', 'team.json')), { lead: 'codex', ai: ['claude'] });
  assert.equal(team('lead', 'deepseek', dir).status, 1);
  team('set', 'none', dir);
  assert.deepEqual(json(path.join(dir, '.claude', 'team.json')), { lead: 'codex', ai: [] });
});

test('Codex and Antigravity can lead too, next to Claude', () => {
  const inst = (...a) => { const r = node(path.join(tools, 'install.mjs'), ...a); assert.equal(r.status, 0, r.stdout + r.stderr); };
  inst(); inst('--lead', 'codex'); inst('--lead', 'agy'); inst('--lead', 'codex');
  const leads = [p('.claude', 'skills', 'team-ai'), p('.codex', 'skills', 'team-ai'), p('.gemini', 'config', 'skills', 'team-ai')];
  for (const d of leads) assert.ok(fs.existsSync(path.join(d, 'SKILL.md')), d);
  for (const d of [p('.codex', 'skills', 'lam-tiep'), p('.gemini', 'config', 'skills', 'lam-tiep')]) assert.ok(!fs.existsSync(d), d);
  const rules = fs.readFileSync(p('.codex', 'AGENTS.md'), 'utf8');
  assert.ok(rules.startsWith('codex rules\n') && rules.includes('"ae ơi"') && rules.includes('skills/team-ai/SKILL.md'), rules);
  assert.equal(rules.split('BEGIN ORCHESTRATOR_AI').length, 2, rules);
  assert.ok(fs.readFileSync(p('.gemini', 'GEMINI.md'), 'utf8').includes('config/skills/team-ai/SKILL.md'));
  const toml = fs.readFileSync(p('.codex', 'config.toml'), 'utf8');
  assert.ok(toml.startsWith('model = "m"'), toml);
  assert.equal(toml.split('[mcp_servers.deepseek_worker]').length, 2, toml);
  assert.ok(json(p('.gemini', 'config', 'mcp_config.json')).mcpServers.deepseek_worker);
  const check = node(path.join(tools, 'install.mjs'), '--check').stdout;
  assert.match(check, /✓ leads installed: claude, codex, agy/);
  for (const w of ['~/.claude.json', '~/.codex/config.toml', '~/.gemini/config/mcp_config.json']) assert.ok(check.includes(`✓ DeepSeek MCP registered in ${w}`), check);
  assert.equal(node(path.join(tools, 'install.mjs'), '--lead', 'gpt').status, 1);

  inst('--uninstall');
  assert.ok(!fs.readFileSync(p('.codex', 'config.toml'), 'utf8').includes('deepseek_worker'));
  assert.ok(!json(p('.gemini', 'config', 'mcp_config.json')).mcpServers.deepseek_worker);
  assert.ok(!json(p('.claude.json')).mcpServers.deepseek_worker);
  assert.equal(fs.readFileSync(p('.codex', 'AGENTS.md'), 'utf8'), 'codex rules\n');
  for (const d of leads) assert.ok(!fs.existsSync(d), d);
});

test('Codex limits are read from its newest log', () => {
  const dir = p('logs', '2026'), soon = Math.floor(Date.now() / 1000) + 3600;
  const line = (used, resets_at) => JSON.stringify({ payload: { rate_limits: { limit_id: 'codex', primary: { used_percent: used, resets_at }, secondary: { used_percent: 1, resets_at } } } }) + '\n';
  assert.equal(codexFullUntil(p('logs')), 0);
  write(path.join(dir, 'a.jsonl'), line(100, soon)); fs.utimesSync(path.join(dir, 'a.jsonl'), 1, 1);
  assert.equal(codexFullUntil(p('logs')), soon * 1000);
  fs.writeFileSync(path.join(dir, 'b.jsonl.zst'), zstdCompressSync(Buffer.from(line(100, soon) + line(4, soon))));
  assert.equal(codexFullUntil(p('logs')), 0, 'newest entry wins');
  write(path.join(dir, 'b.jsonl.zst'), 'broken');
  assert.equal(codexFullUntil(p('logs')), soon * 1000, 'broken log is skipped');
  write(path.join(dir, 'a.jsonl'), line(100, 1000));
  assert.equal(codexFullUntil(p('logs')), 0, 'limit already reset');
});

test('DeepSeek balance and away mark', async () => {
  const dir = p('money'); fs.mkdirSync(dir);
  let code = 200, total = '5.00', currency = 'USD';
  const api = http.createServer((q, r) => { assert.equal(q.url, '/user/balance'); r.statusCode = code; r.end(JSON.stringify({ is_available: Number(total) > 0, balance_infos: [{ currency, total_balance: total }] })); });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  const team = (...a) => new Promise(res => { const c = spawn(process.execPath, [path.join(tools, 'team.mjs'), ...a], { env: { ...env, DEEPSEEK_API_KEY: 'test-key', DEEPSEEK_BASE_URL: `http://127.0.0.1:${api.address().port}` } }); let o = ''; c.stdout.on('data', d => o += d); c.on('close', s => res({ o, s })); });
  const ds = async () => JSON.parse((await team('status', dir)).o).ais.deepseek;
  try {
    const k = await team('key'); assert.equal(k.s, 0); assert.match(k.o, /còn 5.00 USD/); assert.ok(!k.o.includes('test-key'));
    assert.equal((await ds()).present, true);
    await team('away', 'deepseek', '5'); assert.match((await ds()).note, /tạm vắng/);
    await team('back', 'deepseek'); assert.equal((await ds()).present, true);
    total = '0.10'; assert.equal((await ds()).present, false);
    total = '3.00'; currency = 'CNY'; assert.equal((await ds()).present, false);
    code = 401; assert.equal((await team('key')).s, 1);
    assert.equal((await team('away', 'gpt')).s, 1);
  } finally { api.close(); }
});

test('team chat: any case after team-, own folder only, project name first, duplicates reported', () => {
  // same as Ui_Nexus_Agent's norm()
  const norm = s => String(s ?? '').replace(/[đĐ]/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const c = (app, id, title, cwd = '', archived) => ({ app, id, title, cwd, archived }), dirOf = x => x.cwd;
  const pick = (chats, app, dir = 'C:/p/shop') => pickChat(chats, app, dir, norm, dirOf);
  const chats = [c('codex', '1', 'team-codex'), c('codex', '2', 'team-codex shop'), c('codex', '3', 'team-codex blog'), c('agy', '4', 'team-agy'), c('agy', '5', 'team-agy'), c('agy', '6', 'team-agy x', '', true)];
  assert.equal(pick(chats, 'codex').to, 'codex:2');
  assert.equal(pick(chats, 'codex', 'C:/p/new').to, 'codex:1');
  assert.equal(pick(chats, 'agy', 'C:/p/x').duplicates, 1);
  assert.equal(pick([c('codex', '3', 'team-codex blog')], 'codex').to, 'codex:3', 'any name after team-<ai> is fine');
  assert.equal(pick([c('codex', '3', 'team-codex blog'), c('codex', '7', 'team-codex sale')], 'codex').duplicates, 1);
  for (const t of ['Team-agy', 'tEam-agy test', 'TEAM-AGY: giao diện']) assert.equal(pick([c('agy', '9', t)], 'agy')?.to, 'agy:9', t);
  for (const t of ['team-agyx', 'my team-agy', 'team-codex']) assert.equal(pick([c('agy', '9', t)], 'agy'), null, t);
  assert.equal(pick([c('agy', '9', 'Team-agy', 'C:\\Other')], 'agy'), null, 'a chat of another folder is never used');
  assert.equal(pick([c('agy', '8', 'Team-agy', 'C:\\Other'), c('agy', '9', 'team-agy anything', 'c:\\P\\Shop')], 'agy').to, 'agy:9');
});

test('Ui_Nexus patch: Claude chats from ~/.claude/sessions, merged with the old records', () => {
  write(p('L', 'Claude-Data', 'u', 'claude-code-sessions', 'a', 'b', 'local_1.json'), JSON.stringify({ sessionId: 'local_1', title: 'old name', cliSessionId: 'cli-old', lastActivityAt: 1, cwd: 'C:\\one' }));
  write(p('.claude', 'sessions', '11.json'), JSON.stringify({ hostSessionId: 'local_1', sessionId: 'cli-new', name: 'team-claude', updatedAt: 5, cwd: 'C:\\one' }));
  write(p('.claude', 'sessions', '12.json'), JSON.stringify({ hostSessionId: 'local_2', sessionId: 'cli-2', name: 'Team-claude x', updatedAt: 3, cwd: 'C:\\two' }));
  write(p('.claude', 'sessions', '12.abc.key'), 'not json');
  const code = `import('${pathToFileURL(path.resolve('src/nexus-core.mjs')).href}').then(async m => console.log(JSON.stringify((await m.directory({ fresh: true })).filter(e => e.app === 'claude'))))`;
  const r = spawnSync(process.execPath, ['-e', code], { env: { ...env, NEXUS_DATA_DIR: p('nexus-data') }, encoding: 'utf8' });
  const list = JSON.parse(r.stdout || '[]').sort((x, y) => x.id.localeCompare(y.id));
  assert.deepEqual(list.map(e => [e.id, e.title, e.cwd, e.cli.sort().join()]), [['local_1', 'team-claude', 'C:\\one', 'cli-new,cli-old'], ['local_2', 'Team-claude x', 'C:\\two', 'cli-2']], r.stderr);
});

test('Ui_Nexus patch: a Codex chat is known from the thread id in _meta, not its title', () => {
  const tid = '01a293dd-6d85-7eb2-822f-dc6b1685f31e';
  const call = meta => JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'nexus_inbox', arguments: {}, ...(meta && { _meta: meta }) } }) + '\n';
  const run = input => JSON.parse(spawnSync(process.execPath, [path.resolve('src/nexus-mcp.mjs')], { input, env: { ...env, NEXUS_APP: 'codex', NEXUS_DATA_DIR: p('nexus-data') }, encoding: 'utf8' }).stdout).result;
  assert.ok(run(call()).isError, 'no title, no thread id: unknown sender');
  for (const meta of [{ threadId: tid }, { 'x-codex-turn-metadata': { thread_id: tid } }]) assert.ok(!run(call(meta)).isError, JSON.stringify(meta));
  assert.ok(run(call({ threadId: 'not-a-thread' })).isError);
});

test('chat folder: Codex log and Antigravity index', () => {
  write(p('.codex', 'sessions', '2026', '12', 'rollout-x-abc.jsonl'), JSON.stringify({ type: 'session_meta', payload: { cwd: 'C:\\Claude\\shop' } }) + '\n');
  assert.equal(chatDir({ app: 'codex', id: 'abc' }, home), 'C:\\Claude\\shop');
  assert.equal(chatDir({ app: 'codex', id: 'none' }, home), '');
  write(p('.gemini', 'antigravity', 'agyhub_summaries_proto.pb'), '\x12$id-1\x08Team-agy\x22!file:///c:/Claude/D%E1%BB%B1%20%C3%A1n\x01');
  assert.equal(chatDir({ app: 'agy', id: 'id-1' }, home).toLowerCase(), 'c:\\claude\\dự án');
  assert.equal(chatDir({ app: 'claude', id: 'x', cwd: 'C:\\a' }, home), 'C:\\a');
});

test('DeepSeek: team gate, file limits, writes only complete answers', async () => {
  const dir = p('shop'), outside = p('outside.txt');
  write(path.join(dir, 'a.js'), 'let a'); write(path.join(dir, '.env'), 'S=1'); write(outside, 'x');
  fs.symlinkSync(home, path.join(dir, 'link'), 'junction');
  const seen = []; let finish = 'stop';
  const api = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d).on('end', () => {
    seen.push({ ...JSON.parse(b), auth: q.headers.authorization });
    r.end(JSON.stringify({ choices: [{ finish_reason: finish, message: { content: '```js\nlet b\n```' } }], usage: {} })); }); });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  const call = (name, args) => new Promise((res, rej) => {
    const c = spawn(process.execPath, [path.join(tools, 'deepseek-mcp.mjs')], { cwd: dir, env: { ...env, DEEPSEEK_API_KEY: 'test-key', DEEPSEEK_BASE_URL: `http://127.0.0.1:${api.address().port}` } });
    let out = ''; c.stdout.on('data', d => out += d); c.on('error', rej);
    c.on('close', () => { const m = JSON.parse(out).result; res({ error: Boolean(m.isError), text: m.content[0].text }); });
    c.stdin.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { task: 't', ...args } } }) + '\n');
  });
  try {
    assert.match((await call('deepseek_code', {})).text, /not in this project's team/);
    write(path.join(dir, '.claude', 'team.json'), '{"ai":["deepseek"]}');
    for (const f of ['.env', '../outside.txt', outside, 'link/outside.txt', '.claude/team.json']) {
      assert.ok((await call('deepseek_code', { context_files: [f] })).error, f);
      assert.ok((await call('deepseek_code', { output_file: f, overwrite: true })).error, f);
    }
    assert.ok((await call('deepseek_code', { output_file: 'a.js' })).error);
    assert.equal(seen.length, 0, 'nothing may be sent when a check fails');

    assert.equal((await call('deepseek_code', { context_files: ['a.js'], output_file: 'sub/b.js' })).error, false);
    assert.equal(fs.readFileSync(path.join(dir, 'sub', 'b.js'), 'utf8'), 'let b\n');
    assert.equal(seen[0].model, 'deepseek-flash');
    assert.match(seen[0].messages[1].content, /let a/);
    await call('deepseek_reason', {});
    assert.equal(seen[1].model, 'deepseek-v4-pro');

    finish = 'length';
    assert.ok((await call('deepseek_code', { output_file: 'a.js', overwrite: true })).error);
    assert.equal(fs.readFileSync(path.join(dir, 'a.js'), 'utf8'), 'let a');
  } finally { api.close(); }
});
