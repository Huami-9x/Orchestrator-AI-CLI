// node --test test.mjs   Runs everything in a throwaway home folder; real app configs are never touched.
// Needs network once, to clone Ui_Nexus_Agent.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { after, test } from 'node:test';
import { build } from './build.mjs';
import { codexFullUntil, pickChat } from './src/team.mjs';

const md = path.resolve(import.meta.dirname, 'CAI-DAT-TEAM-AI.md');
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'orch test-')));
after(() => fs.rmSync(home, { recursive: true, force: true }));
const env = { ...process.env, USERPROFILE: home, HOME: home, LOCALAPPDATA: path.join(home, 'L'), APPDATA: path.join(home, 'R') };
delete env.DEEPSEEK_API_KEY; delete env.CLAUDE_PROJECT_DIR;
const tools = path.join(home, 'Tools', 'orchestrator-ai');
const p = (...x) => path.join(home, ...x);
const write = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
const node = (...args) => spawnSync(process.execPath, args, { env, encoding: 'utf8' });
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));

test('the .md is up to date', () => assert.equal(fs.readFileSync(md, 'utf8').replace(/\r\n/g, '\n'), build()));

for (const [shell, args] of [['powershell', ['-NoProfile', '-Command']], [process.env.SHELL || 'bash', ['-c']]]) {
  test(`extract command works in ${path.basename(shell)}`, () => {
    fs.rmSync(tools, { recursive: true, force: true });
    const cmd = fs.readFileSync(md, 'utf8').match(/^node -e .*$/m)[0].replace('DUONG_DAN_FILE_NAY', md.replace(/\\/g, '/'));
    const r = spawnSync(shell, [...args, cmd], { env, encoding: 'utf8' });
    assert.equal(r.stdout.trim().split(/\r?\n/).length, 6, r.stderr);
    for (const f of fs.readdirSync(tools)) assert.equal(fs.readFileSync(path.join(tools, f), 'utf8'), fs.readFileSync(`src/${f}`, 'utf8').replace(/\r\n/g, '\n'));
  });
}

test('install keeps settings, can run twice; uninstall restores', () => {
  const settings = { enabledPlugins: { 'ponytail@ponytail': true }, theme: 'auto' };
  write(p('.claude', 'settings.json'), JSON.stringify(settings));
  write(p('.claude', 'CLAUDE.md'), 'my rules\n');
  write(p('.claude.json'), JSON.stringify({ keep: 1, mcpServers: { mine: { command: 'x' } } }));
  write(p('.codex', 'config.toml'), 'model = "m"\n');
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
  team('set', 'none', dir);
  assert.deepEqual(json(path.join(dir, '.claude', 'team.json')).ai, []);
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

test('worker chat: project name first, duplicates reported, others ignored', () => {
  const norm = s => s.toLowerCase(), c = (app, id, title, archived) => ({ app, id, title, archived });
  const chats = [c('codex', '1', 'worker-codex'), c('codex', '2', 'worker-codex shop'), c('codex', '3', 'worker-codex blog'), c('agy', '4', 'worker-agy'), c('agy', '5', 'worker-agy'), c('agy', '6', 'worker-agy x', true)];
  assert.equal(pickChat(chats, 'codex', 'shop', norm).to, 'codex:2');
  assert.equal(pickChat(chats, 'codex', 'new', norm).to, 'codex:1');
  assert.equal(pickChat(chats, 'agy', 'x', norm).duplicates, 1);
  assert.equal(pickChat([c('codex', '3', 'worker-codex blog')], 'codex', 'shop', norm), null);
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
