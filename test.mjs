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
import { build, FILE, FILES } from './build.mjs';
import { codexFullUntil } from './src/team.mjs';

const md = path.resolve(import.meta.dirname, FILE);
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'orch test-')));
after(() => fs.rmSync(home, { recursive: true, force: true }));
// Stand-ins for the three official CLIs: they answer the probes and run a job from the prompt.
// A prompt containing HET_LUOT fails like a used-up quota; the answer echoes the CLI arguments.
const fake = ai => `const a = process.argv.slice(2), has = x => a.includes(x), say = o => console.log(JSON.stringify(o));
let input = ''; process.stdin.on('data', d => input += d).on('end', () => {
  const prompt = ${JSON.stringify(ai)} === 'agy' ? a[a.indexOf('-p') + 1] : input, ma = (prompt.match(/việc (T\\d+)/) || [])[1];
  const done = 'STATUS: DONE | ' + ma + ' args=' + a.filter(x => x !== prompt).join(' ');
  if (prompt.includes('HET_LUOT')) { console.error('Error: usage limit reached, try again later'); process.exit(1); }
  if (${JSON.stringify(ai)} === 'claude') {
    if (has('--input-format')) for (const l of input.trim().split('\\n')) { const r = JSON.parse(l).request_id;
      say({ type: 'control_response', response: { request_id: r, response: r === 'i' ? { account: { email: 'x@y' }, models: [{ value: 'default', displayName: 'Default', description: 'Opus 5.5 · best', supportedEffortLevels: ['low', 'high'] }, { value: 'haiku', displayName: 'Haiku', description: 'fast', supportedEffortLevels: [] }] }
        : { rate_limits: { five_hour: { utilization: 4, utilization_precise: 4.4 }, seven_day: { utilization: 93 } } } } }); }
    else { say({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'node --test' } }] } }); say({ type: 'result', result: done }); }
  } else if (${JSON.stringify(ai)} === 'codex') {
    if (has('login')) console.log('Logged in using ChatGPT');
    else { require('fs').writeFileSync(a[a.indexOf('-o') + 1], done); say({ type: 'item.completed', item: { type: 'command_execution', command: 'node --test', aggregated_output: 'pass 6' } }); }
  } else if (has('usage')) console.log('Gemini Models\\tWeekly Limit Remaining\\t8%\\t2026\\nGemini Models\\tFive Hour Limit Remaining\\t93%\\t2026');
  else if (has('models')) console.log('Fetching...\\ngemini-4-neon-high\\tGemini Neon (High)\\ngemini-4-neon-low\\tGemini Neon (Low)\\ngemini-pro-orchestrator\\tOrchestrator (Carbon)');
  else { if (has('--add-dir') && prompt.includes('TAO_TEP')) require('fs').writeFileSync(require('path').join(a[a.indexOf('--add-dir') + 1], 'out.txt'), 'ok'); say({ event: 'result', result: { status: 'SUCCESS', response: done } }); }
});
`;
const env = { ...process.env, USERPROFILE: home, HOME: home, LOCALAPPDATA: path.join(home, 'L'), APPDATA: path.join(home, 'R'), ORCH_NO_BROWSER: '1' };
for (const ai of ['claude', 'codex', 'agy']) { const f = path.join(home, `fake-${ai}.cjs`); fs.writeFileSync(f, fake(ai)); env[`ORCH_${ai.toUpperCase()}`] = f; }
delete env.DEEPSEEK_API_KEY; delete env.CLAUDE_PROJECT_DIR;
const tools = path.join(home, 'Tools', 'orchestrator-ai');
const p = (...x) => path.join(home, ...x);
const write = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
const node = (...args) => spawnSync(process.execPath, args, { env, encoding: 'utf8' });
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));

test('CAI-DAT.md is up to date', () => { assert.equal(fs.readFileSync(md, 'utf8').replace(/\r\n/g, '\n'), build()); assert.ok(!build().includes('{{LEAD}}')); });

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
  for (let i = 0; i < 2; i++) { const r = node(path.join(tools, 'install.mjs'), '--lead', 'claude'); assert.equal(r.status, 0, r.stdout + r.stderr); }

  assert.deepEqual(json(p('.claude', 'settings.json')), settings);
  assert.deepEqual(Object.keys(json(p('.claude.json')).mcpServers).sort(), ['deepseek_worker', 'mine', 'team_workers']);
  assert.ok(json(p('.gemini', 'config', 'mcp_config.json')).mcpServers.blender);
  assert.equal(fs.readFileSync(p('.claude', 'CLAUDE.md'), 'utf8'), 'my rules\n');
  const resume = [p('.codex', 'skills', 'lam-tiep'), p('.gemini', 'config', 'skills', 'lam-tiep')];
  for (const d of resume) assert.ok(fs.existsSync(path.join(d, 'SKILL.md')), d);
  assert.ok(fs.readFileSync(p('.codex', 'AGENTS.md'), 'utf8').includes('skills/lam-tiep/SKILL.md'));
  const check = node(path.join(tools, 'install.mjs'), '--check').stdout;
  assert.deepEqual(check.split(/\r?\n/).map(l => l.trim()).filter(l => l.startsWith('✗')),
    ['✗ DeepSeek key saved (only the user can do this)'], check);

  fs.appendFileSync(p('.claude', 'skills', 'team-ai', 'SKILL.md'), 'older version\n'); // upgrade over our own file
  assert.equal(node(path.join(tools, 'install.mjs'), '--lead', 'claude').status, 0);

  const u = node(path.join(tools, 'install.mjs'), '--uninstall');
  assert.equal(u.status, 0, u.stdout + u.stderr);
  assert.deepEqual(json(p('.claude.json')), { keep: 1, mcpServers: { mine: { command: 'x' } } });
  assert.deepEqual(json(p('.claude', 'settings.json')), settings);
  assert.equal(fs.readFileSync(p('.claude', 'agents', 'fast-scout.md'), 'utf8'), 'old scout\n');
  for (const d of [p('.claude', 'skills', 'team-ai'), ...resume]) assert.ok(!fs.existsSync(d), d);
  assert.equal(fs.readFileSync(p('.codex', 'config.toml'), 'utf8'), 'model = "m"\n');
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
  inst('--lead', 'claude'); inst('--lead', 'codex'); inst('--lead', 'agy'); inst('--lead', 'codex');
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
  for (const w of ['~/.claude.json', '~/.codex/config.toml', '~/.gemini/config/mcp_config.json']) assert.ok(check.includes(`✓ MCP registered in ${w}`), check);
  assert.equal(toml.split('[mcp_servers.team_workers]').length, 2, toml);
  assert.ok(json(p('.gemini', 'config', 'mcp_config.json')).mcpServers.team_workers);
  assert.equal(node(path.join(tools, 'install.mjs'), '--lead', 'gpt').status, 1);

  inst('--uninstall');
  assert.ok(!fs.readFileSync(p('.codex', 'config.toml'), 'utf8').includes('deepseek_worker'));
  assert.ok(!json(p('.gemini', 'config', 'mcp_config.json')).mcpServers.deepseek_worker);
  assert.ok(!json(p('.gemini', 'config', 'mcp_config.json')).mcpServers.team_workers);
  assert.ok(!json(p('.claude.json')).mcpServers.deepseek_worker);
  assert.equal(fs.readFileSync(p('.codex', 'AGENTS.md'), 'utf8'), 'codex rules\n');
  for (const d of leads) assert.ok(!fs.existsSync(d), d);
});

test('DeepSeek Harness can lead; the user\'s own patch rows survive', () => {
  const inst = (...a) => node(path.join(tools, 'install.mjs'), ...a), ok = r => assert.equal(r.status, 0, r.stdout + r.stderr);
  const patch = p('.dsh', 'profiles', 'desktop', 'cordis.patch.yml'), text = () => fs.readFileSync(patch, 'utf8');
  const lead = p('.dsh', 'skills', 'team-ai', 'SKILL.md'), resume = p('.dsh', 'skills', 'lam-tiep', 'SKILL.md');
  assert.match(inst('--lead', 'dsh').stderr, /open that app once first/);
  assert.ok(!fs.existsSync(p('.dsh')), 'nothing is created for an app that is not there');

  const own = '# my layer\n- id: ui-chat\n  config:\n    transcriptView: detailed\n';
  write(patch, own);
  ok(inst('--lead', 'claude')); assert.ok(fs.existsSync(resume)); assert.equal(text(), own, 'not a lead: no MCP servers');
  ok(inst('--lead', 'dsh')); ok(inst('--lead', 'dsh'));
  assert.ok(fs.existsSync(lead) && !fs.existsSync(resume));
  assert.ok(text().startsWith(own), text());
  for (const s of ['deepseek_worker', 'team_workers']) assert.equal(text().split(`"serverName":"${s}"`).length, 2, text());
  assert.equal(text().split('"toolCallTimeoutMs":660000').length, 3, 'xem_viec waits longer than the 60 s default');
  assert.ok(fs.readFileSync(p('.dsh', 'AGENTS.md'), 'utf8').includes('.dsh/skills/team-ai/SKILL.md'));
  const check = inst('--check').stdout;
  assert.match(check, /✓ leads installed: claude, dsh/);
  assert.match(check, /✓ MCP registered in ~\/\.dsh\/profiles\/desktop\/cordis\.patch\.yml/);

  const later = '- id: permission\n  config:\n    defaultPreset: workspace-write\n'; // the app adds settings below our rows
  fs.appendFileSync(patch, later);
  ok(inst('--uninstall'));
  assert.equal(text(), own + later);
  assert.ok(!fs.existsSync(lead));

  write(patch, '# empty layer\n[]\n');
  ok(inst('--lead', 'dsh')); assert.ok(!/^\[\]/m.test(text()), text());
  ok(inst('--uninstall')); assert.equal(text(), '# empty layer\n[]\n', 'an empty patch file would stop the app from starting');
  fs.rmSync(p('.dsh'), { recursive: true });

  const dir = p('dsh project'); fs.mkdirSync(dir);
  const s = JSON.parse(node(path.join(tools, 'team.mjs'), 'lead', 'dsh', dir).stdout);
  assert.equal(s.lead, 'dsh');
  assert.ok(!s.ais.dsh, 'it leads only, it is not a worker');
  node(path.join(tools, 'team.mjs'), 'set', 'codex,deepseek', dir);
  assert.deepEqual(json(path.join(dir, '.claude', 'team.json')), { lead: 'dsh', ai: ['codex', 'deepseek'] }, 'the DeepSeek API worker is separate');
  const r = spawnSync(process.execPath, [path.join(tools, 'workers.mjs')], { env, encoding: 'utf8',
    input: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'chon_team', arguments: { du_an: dir } } }) + '\n' });
  const board = JSON.parse(JSON.parse(r.stdout).result.content[0].text).bang;
  assert.match(board, /điều phối: DeepSeek Harness/);
  assert.match(board, /^2\. Codex ✓/m);
});

test('without --lead every app on this PC can lead; missing apps are skipped', () => {
  const inst = (...a) => { const r = node(path.join(tools, 'install.mjs'), ...a); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };
  const claude = fs.readFileSync(p('.claude.json'), 'utf8');
  fs.mkdirSync(p('.dsh', 'skills'), { recursive: true }); // the Harness app itself was never opened: no desktop profile
  assert.match(inst(), /Leads on this PC: claude, codex, agy\./);
  assert.ok(!fs.existsSync(p('.dsh', 'profiles')));
  write(p('.dsh', 'profiles', 'desktop', 'cordis.patch.yml'), '[]\n');
  const out = inst(); // an app added later: run it again
  assert.match(out, /Leads on this PC: claude, codex, agy, dsh\./);
  assert.equal(out.split('Cách dùng').length, 2, 'the guide is shown once');
  inst('--uninstall');
  fs.rmSync(p('.claude.json')); // ~/.claude alone may only hold the DeepSeek key
  assert.match(inst(), /Leads on this PC: codex, agy, dsh\./);
  inst('--uninstall');
  fs.rmSync(p('.dsh'), { recursive: true }); fs.writeFileSync(p('.claude.json'), claude);
  const none = spawnSync(process.execPath, [path.join(tools, 'install.mjs')], { env: { ...env, USERPROFILE: p('empty'), HOME: p('empty') }, encoding: 'utf8' });
  assert.equal(none.status, 1); assert.match(none.stderr, /No AI app found/);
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

test('each CLI is probed for login, quota and models', () => {
  const st = node(path.join(tools, 'team.mjs'), 'status', p('probe'));
  assert.equal(st.status, 0, st.stderr);
  const s = JSON.parse(st.stdout);
  assert.equal(s.ais.claude.note, 'có mặt');
  assert.equal(s.ais.claude.quota, '5 giờ còn 96%, tuần còn 7%');
  assert.equal(s.ais.agy.quota, 'Gemini tuần còn 8%, Gemini 5 giờ còn 93%');
  assert.equal(s.ais.codex.note, 'có mặt');
  const code = `import('${pathToFileURL(path.join(tools, 'team.mjs')).href}').then(async m => console.log(JSON.stringify(await m.probe('agy'))))`;
  const agy = JSON.parse(spawnSync(process.execPath, ['--input-type=module', '-e', code], { env, encoding: 'utf8' }).stdout);
  assert.deepEqual(agy.models.map(m => [m.id, m.efforts.join()]), [['default', 'low,medium,high,xhigh'], ['gemini-4-neon', 'low,high'], ['gemini-pro-orchestrator', '']]);
  const noAgy = spawnSync(process.execPath, [path.join(tools, 'team.mjs'), 'status', p('probe')], { env: { ...env, ORCH_AGY: p('missing.cjs') }, encoding: 'utf8' });
  assert.equal(JSON.parse(noAgy.stdout).ais.agy.note, 'chưa đăng nhập', 'a CLI that fails its usage call is not logged in');
});

test('workers: gate, job runs in the background, quota error, numbering, model from team.json, cancel', async () => {
  const dir = p('jobs project'); fs.mkdirSync(dir);
  let id = 0;
  const call = (name, args) => {
    const r = spawnSync(process.execPath, [path.join(tools, 'workers.mjs')], { env, encoding: 'utf8',
      input: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: { du_an: dir, ...args } } }) + '\n' });
    const m = JSON.parse(r.stdout).result;
    return m.isError ? { error: m.content[0].text } : JSON.parse(m.content[0].text);
  };
  assert.match(call('giao_viec', { ai: 'codex', viec: 'x' }).error, /không có trong team/);
  write(path.join(dir, '.claude', 'team.json'), JSON.stringify({ lead: 'claude', ai: ['codex', 'agy'], models: { agy: { model: 'gemini-4-neon-low' } } }));
  assert.match(call('giao_viec', { ai: 'gpt', viec: 'x' }).error, /ai phải là/);
  assert.match(call('giao_viec', { ai: 'codex', viec: 'x', du_an: 'rel' }).error, /tuyệt đối/);

  const a = call('giao_viec', { ai: 'codex', viec: 'thêm hàm', effort: 'low' });
  assert.equal(a.ma, 'T01'); assert.equal(a.trang_thai, 'dang_lam');
  const b = call('giao_viec', { ai: 'agy', viec: 'giao diện' });
  assert.equal(b.ma, 'T02');
  const c = call('giao_viec', { ai: 'claude', viec: 'HET_LUOT', ma: 't07' }); // the lead's own kind may work too
  assert.equal(c.ma, 'T07');

  const ra = call('xem_viec', { ma: 'T01', cho_giay: 60 });
  assert.equal(ra.trang_thai, 'xong', JSON.stringify(ra));
  assert.match(ra.ket_qua, /^STATUS: DONE \| T01 .*exec --cd .* -s workspace-write .*model_reasoning_effort=low -$/);
  assert.match(fs.readFileSync(ra.log, 'utf8'), /\$ node --test\npass 6/);
  const rb = call('xem_viec', { ma: 'T02', cho_giay: 60 });
  assert.match(rb.ket_qua, /--mode auto .*--model gemini-4-neon-low/, 'model chosen on the page is used');
  assert.doesNotMatch(rb.ket_qua, /skip-permissions/);
  const rc = call('xem_viec', { ma: 'T07', cho_giay: 60 });
  assert.equal(rc.trang_thai, 'het_han_muc', JSON.stringify(rc));
  assert.deepEqual(call('xem_viec', {}).viec.map(j => [j.ma, j.trang_thai]), [['T01', 'xong'], ['T02', 'xong'], ['T07', 'het_han_muc']]);
  assert.equal(call('giao_viec', { ai: 'codex', viec: 'y' }).ma, 'T08');
  assert.equal(call('huy_viec', { ma: 'T08' }).trang_thai, 'da_huy');
  await new Promise(r => setTimeout(r, 1500));
  assert.equal(call('xem_viec', { ma: 'T08' }).trang_thai, 'da_huy', 'a cancelled job stays cancelled');
  assert.match(call('xem_viec', { ma: 'T99' }).error, /Không có việc/);
});

test('team page: token, only offered choices, saves and stops', async () => {
  const dir = p('page'); write(path.join(dir, '.claude', 'team.json'), '{"lead":"codex","ai":[]}');
  const c = spawn(process.execPath, [path.join(tools, 'picker.mjs'), dir], { env });
  const url = await new Promise(r => c.stdout.once('data', d => r(String(d).trim())));
  const u = new URL(url);
  assert.equal((await fetch(`${u.origin}/`)).status, 403);
  const html = await (await fetch(url)).text();
  assert.ok(html.includes('Claude Code') && html.includes('Antigravity') && !html.includes('"codex":{'), 'the lead is not offered');
  const save = await fetch(`${u.origin}/luu?t=${u.searchParams.get('t')}`, { method: 'POST', body: JSON.stringify({ ai: ['claude', 'agy', 'codex', 'gpt'],
    models: { claude: { model: 'haiku', effort: 'max' }, agy: { model: 'gemini-4-neon-high' } } }) });
  assert.equal(save.status, 200);
  await new Promise(r => c.on('close', r));
  assert.deepEqual(json(path.join(dir, '.claude', 'team.json')), { lead: 'codex', ai: ['claude', 'agy'], models: { claude: { model: 'haiku' }, agy: { model: 'gemini-4-neon-high' } } });
});

test('team page opens when DeepSeek Harness leads', async () => {
  const dir = p('page dsh'); write(path.join(dir, '.claude', 'team.json'), '{"lead":"dsh","ai":[]}');
  const c = spawn(process.execPath, [path.join(tools, 'picker.mjs'), dir], { env });
  try {
    const url = await new Promise(r => c.stdout.once('data', d => r(String(d).trim())));
    assert.match(await (await fetch(url)).text(), /Điều phối: DeepSeek Harness/);
  } finally { c.kill(); }
});

test('team pick by typing: numbers join, words after a number change the model, the rest is remembered', async () => {
  const dir = p('form'), file = path.join(dir, '.claude', 'team.json');
  write(file, '{"lead":"codex","ai":["claude"],"models":{"claude":{"model":"haiku"}}}');
  const pick = tra_loi => new Promise(res => {
    const c = spawn(process.execPath, [path.join(tools, 'workers.mjs')], { env }), say = o => c.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
    let buf = ''; c.stdout.on('data', d => { buf += d; const l = buf.split('\n'); buf = l.pop(); for (const m of l.map(x => JSON.parse(x)))
      if (m.id === 2) { c.stdin.end(); res({ error: m.result.isError, text: m.result.content[0].text }); } });
    say({ id: 1, method: 'initialize', params: { capabilities: { elicitation: {} } } }); // even apps with forms get the typed board
    say({ id: 2, method: 'tools/call', params: { name: 'chon_team', arguments: { du_an: dir, ...(tra_loi && { tra_loi }) } } });
  });
  const board = JSON.parse((await pick()).text).bang;
  assert.match(board, /^1\. Claude Code ✓ · đang dùng: Haiku/m);
  assert.match(board, /^2\. Antigravity · đang dùng: Mặc định/m);
  assert.match(board, /Gemini Neon, Orchestrator \(Carbon\)/);
  await pick('1, 2 neon higt, 3');
  assert.deepEqual(json(file), { lead: 'codex', ai: ['claude', 'agy', 'deepseek'], models: { claude: { model: 'haiku' }, agy: { model: 'gemini-4-neon-high' } } });
  await pick('2');
  assert.deepEqual(json(file).models, { claude: { model: 'haiku' }, agy: { model: 'gemini-4-neon-high' } }, 'a dropped AI keeps its model for next time');
  await pick('1 mặc định cao, 2 thấp');
  assert.deepEqual(json(file), { lead: 'codex', ai: ['claude', 'agy'], models: { claude: { model: 'default', effort: 'high' }, agy: { model: 'gemini-4-neon-low' } } });
  await pick('2 orchestrator');
  assert.deepEqual(json(file).models.agy, { model: 'gemini-pro-orchestrator' });
  await pick('2 gemini');
  assert.deepEqual(json(file).models.agy, { model: 'gemini-4-neon-high' }, 'a short name takes the first match, at high when no level');
  for (const bad of ['9', '2 xyz', '1 sonnet', '1 opus', '1 haiku siêu']) assert.ok((await pick(bad)).error, bad);
});

test('call phrases: add and remove, written into the skill and the rules files', () => {
  const r0 = node(path.join(tools, 'install.mjs'), '--lead', 'codex'); assert.equal(r0.status, 0, r0.stdout + r0.stderr);
  assert.match(r0.stdout, /Cách dùng/);
  const skillOf = () => fs.readFileSync(p('.codex', 'skills', 'team-ai', 'SKILL.md'), 'utf8');
  assert.ok(skillOf().includes('"ae ơi", "anh em ơi", "điểm danh"') && !skillOf().includes('{{GOI}}'));
  const team = (...a) => node(path.join(tools, 'team.mjs'), 'goi', ...a);
  assert.equal(team('them', 'đội ơi').status, 0);
  assert.equal(team('bo', 'điểm danh').status, 0);
  assert.ok(skillOf().includes('"ae ơi", "anh em ơi", "đội ơi"'), skillOf());
  assert.ok(fs.readFileSync(p('.codex', 'AGENTS.md'), 'utf8').includes('"đội ơi"'));
  assert.match(node(path.join(tools, 'install.mjs'), '--check').stdout, /✓ \.codex.skills.team-ai.SKILL\.md up to date/);
  assert.equal(team('bo', 'không có').status, 1);
  assert.equal(team('them', 'a"b').status, 1);
  team('bo', 'ae ơi'); team('bo', 'anh em ơi');
  assert.equal(team('bo', 'đội ơi').status, 1, 'at least one phrase stays');
  assert.equal(node(path.join(tools, 'install.mjs'), '--uninstall').status, 0);
  fs.rmSync(path.join(tools, 'cau-goi.json'));
});

test('an older install with Ui_Nexus_Agent is taken out of the apps', () => {
  write(p('Tools', 'Ui_Nexus_Agent', 'scripts', 'install.mjs'), `import fs from 'node:fs'; const f = ${JSON.stringify(p('.claude.json'))};
if (process.argv.includes('--uninstall')) { const o = JSON.parse(fs.readFileSync(f, 'utf8')); delete o.mcpServers.ui_nexus_agent; fs.writeFileSync(f, JSON.stringify(o)); fs.writeFileSync(f + '.nexus-gone', ''); }`);
  write(p('.claude.json'), JSON.stringify({ mcpServers: { ui_nexus_agent: { command: 'n' } } }));
  const r = node(path.join(tools, 'install.mjs')); assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(fs.existsSync(p('.claude.json.nexus-gone')));
  assert.ok(!json(p('.claude.json')).mcpServers.ui_nexus_agent);
  node(path.join(tools, 'install.mjs'), '--uninstall');
});

test('desktop mode: validates output dir, passes --add-dir / --mcp-config without --server, and reports generated files', () => {
  const dir = p('proj-desktop');
  write(path.join(dir, '.claude', 'team.json'), JSON.stringify({ lead: 'claude', ai: ['agy'], models: { agy: { model: 'gemini-4-neon-low' } } }));
  write(path.join(dir, 'existing.txt'), 'file');
  const mcpCfg = p('claude_desktop_config.json');
  write(mcpCfg, JSON.stringify({ mcpServers: { demo: { command: 'node' } } }));
  const call = (name, args, extraEnv = {}) => {
    const r = spawnSync(process.execPath, [path.join(tools, 'workers.mjs')], { env: { ...env, ...extraEnv }, encoding: 'utf8',
      input: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { du_an: dir, ...args } } }) + '\n' });
    const msg = JSON.parse(r.stdout.trim().split('\n').pop());
    return msg.result.isError ? { error: msg.result.content[0].text } : JSON.parse(msg.result.content[0].text);
  };
  assert.match(call('giao_viec', { ai: 'agy', viec: 'tạo ảnh', che_do: 'desktop', thu_muc_xuat: '../outside' }).error, /thư mục con/);
  assert.match(call('giao_viec', { ai: 'agy', viec: 'tạo ảnh', che_do: 'desktop', thu_muc_xuat: '.git/x' }).error, /\.git/);
  assert.match(call('giao_viec', { ai: 'agy', viec: 'tạo ảnh', che_do: 'desktop', thu_muc_xuat: 'nested/.git/exports' }).error, /\.git/);
  assert.match(call('giao_viec', { ai: 'agy', viec: 'tạo ảnh', che_do: 'desktop', thu_muc_xuat: '.claude/x' }).error, /\.claude/);
  assert.match(call('giao_viec', { ai: 'agy', viec: 'tạo ảnh', che_do: 'desktop', thu_muc_xuat: 'existing.txt' }).error, /tệp đã tồn tại/);
  assert.match(call('giao_viec', { ai: 'agy', viec: 'tạo ảnh', thu_muc_xuat: 'assets/gen' }).error, /che_do="desktop"/);
  assert.match(call('giao_viec', { ai: 'agy', viec: 'tạo ảnh', che_do: 'invalid' }).error, /che_do phải là/);

  const j1 = call('giao_viec', { ai: 'agy', viec: 'TAO_TEP icon', che_do: 'desktop', thu_muc_xuat: 'assets/gen' });
  assert.equal(j1.ma, 'T01'); assert.equal(j1.che_do, 'desktop');
  const r1 = call('xem_viec', { ma: 'T01', cho_giay: 60 });
  assert.equal(r1.trang_thai, 'xong', JSON.stringify(r1));
  assert.equal(r1.che_do, 'desktop');
  assert.match(r1.ket_qua, /--add-dir .*assets[\\/]gen/);
  assert.doesNotMatch(r1.ket_qua, /--server/);
  assert.deepEqual(r1.tep_xuat, ['assets/gen/out.txt']);

  // Directory name starting with ".." inside project is allowed
  const jDot = call('giao_viec', { ai: 'agy', viec: 'TAO_TEP dot', che_do: 'desktop', thu_muc_xuat: '..assets' });
  const rDot = call('xem_viec', { ma: jDot.ma, cho_giay: 60 });
  assert.equal(rDot.trang_thai, 'xong', JSON.stringify(rDot));
  assert.deepEqual(rDot.tep_xuat, ['..assets/out.txt']);

  const j2 = call('giao_viec', { ai: 'claude', viec: 'dùng mcp desktop', che_do: 'desktop' }, { ORCHESTRATOR_CLAUDE_MCP_CONFIG: mcpCfg });
  const r2 = call('xem_viec', { ma: j2.ma, cho_giay: 60 }, { ORCHESTRATOR_CLAUDE_MCP_CONFIG: mcpCfg });
  assert.equal(r2.trang_thai, 'xong', JSON.stringify(r2));
  assert.match(r2.ket_qua, /--mcp-config .*claude_desktop_config\.json/);
});
