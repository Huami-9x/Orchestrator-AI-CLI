// MCP server "team_workers": the lead hands work to another AI's official CLI, running in the background
// in the project folder. Each job lives in <project>/.claude/jobs/<id>.json (+ .log), so it outlives this server.
//   giao_viec  start a job        xem_viec  wait for / list jobs        huy_viec  stop a job
//   chon_team  numbered team board, then save the line the user types under it
//   node workers.mjs chay <job.json>   (internal) run one job and record how it ended
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cliCmd, LEVEL, NAME, readTeam, saveTeam, status } from './team.mjs';
import { desktopBrief, desktopCommand, diffDir, MODES, resolveOutputDir, snapshotDir } from './desktop.mjs';

const WORKERS = ['claude', 'codex', 'agy'];
const QUOTA = /usage limit|limit reached|hit your .{0,20}limit|rate.?limit|quota|exhausted|resource_exhausted|\b429\b|too many requests|out of credits|insufficient balance/i;
const LOGIN = /not logged in|please log ?in|not signed in|unauthenticated|\b401\b|invalid api key/i;
const jobsDir = dir => path.join(dir, '.claude', 'jobs');
const readJob = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJob = (f, j) => { fs.writeFileSync(`${f}.tmp`, JSON.stringify(j, null, 2)); fs.renameSync(`${f}.tmp`, f); };
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

const brief = (id, j) => `Bạn là thợ ${id} trong team AI của dự án ${j.du_an}, nhận việc ${j.ma} từ AI điều phối (chạy ngầm, không ai trả lời câu hỏi của bạn).
Làm đúng việc dưới đây, chỉ sửa file trong phạm vi được giao. Được chạy lệnh build và lệnh kiểm tra (test) của dự án. Không giao việc cho AI khác, không sửa .claude/team.json, TASKS.md, HANDOFF.md, không xóa dữ liệu ngoài phạm vi việc, không gửi gì ra ngoài.
Câu trả lời cuối: dòng đầu "STATUS: DONE | ${j.ma}" (xong và kiểm tra đạt) hoặc "STATUS: BLOCKED | ${j.ma}" (kèm nguyên nhân, file:dòng), rồi file đã sửa và kết quả lệnh kiểm tra.

${j.viec}`;

// The command line for each CLI. Workers may edit the project and run commands their own guard allows; never "skip all permissions".
function command(j, text) {
  const m = j.model && j.model !== 'default' ? j.model : '', e = j.effort && j.effort !== 'default' ? j.effort : '';
  if (j.ai === 'claude') return { args: ['-p', '--permission-mode', 'auto', '--output-format', 'stream-json', '--verbose', ...(m ? ['--model', m] : []), ...(e ? ['--effort', e] : [])], stdin: true };
  if (j.ai === 'codex') return { args: ['exec', '--cd', j.du_an, '-s', 'workspace-write', '--skip-git-repo-check', '--json', '-o', j.ket_qua_file,
    ...(m ? ['-m', m] : []), ...(e ? ['-c', `model_reasoning_effort=${e}`] : []), '-'], stdin: true };
  return { args: ['-p', text, '--mode', 'auto', '--output-format', 'stream-json', ...(m ? ['--model', m] : []), ...(e ? ['--effort', e] : [])], stdin: false };
}

// One readable line per CLI event, for <id>.log.
function readable(line) {
  let o; try { o = JSON.parse(line); } catch { return line.trim(); }
  const c = o.message?.content?.[0];
  if (o.type === 'assistant' && c?.type === 'text') return `» ${c.text}`;
  if (o.type === 'assistant' && c?.type === 'tool_use') return `$ ${c.name} ${JSON.stringify(c.input).slice(0, 300)}`;
  if (o.type === 'item.completed' && o.item?.type === 'command_execution') return `$ ${o.item.command}\n${String(o.item.aggregated_output || '').slice(-600)}`;
  if (o.type === 'item.completed' && o.item?.type === 'agent_message') return `» ${o.item.text}`;
  const s = o.step_update;
  if (s?.state === 'DONE' && s.tool_name) return `$ ${s.tool_name} ${JSON.stringify(s.tool_info?.parameters || {}).slice(0, 300)}`;
  if (s?.state === 'ERROR') return `✗ ${s.tool_name || ''} ${s.tool_info?.error?.message || ''}`.slice(0, 400);
  if (o.result?.response) return `» ${o.result.response}`;
  return '';
}

// The final answer, from the last events of each CLI.
function finalAnswer(j, raw) {
  if (j.ai === 'codex') try { return fs.readFileSync(j.ket_qua_file, 'utf8').trim(); } catch { return ''; }
  for (const l of raw.split('\n').reverse()) {
    try { const o = JSON.parse(l); if (o.type === 'result') return String(o.result ?? ''); if (o.event === 'result' || o.result?.response !== undefined) return String(o.result?.response ?? ''); } catch { /* not json */ }
  }
  return '';
}

async function runJob(file) {
  const j = readJob(file), cmd = cliCmd(j.ai), log = file.replace(/\.json$/, '.log');
  if (!cmd) return writeJob(file, { ...j, trang_thai: 'loi', ket_qua: `Không tìm thấy CLI của ${j.ai} trên máy`, xong_luc: new Date().toISOString() });
  const isDesktop = j.che_do === 'desktop';
  const outDir = j.thu_muc_xuat ? resolveOutputDir(j.du_an, j.thu_muc_xuat) : null;
  let before = null;
  if (isDesktop && outDir) { fs.mkdirSync(outDir, { recursive: true }); before = snapshotDir(outDir); }
  const text = isDesktop ? desktopBrief(brief(j.ai, j), outDir) : brief(j.ai, j);
  const base = command(j, text);
  let cmdSpec;
  try { cmdSpec = isDesktop ? desktopCommand(j, base, outDir) : base; } catch (e) {
    return writeJob(file, { ...j, trang_thai: 'loi', ket_qua: e.message, xong_luc: new Date().toISOString() });
  }
  const { args, stdin } = cmdSpec;
  const out = fs.createWriteStream(log, { flags: 'a' });
  const c = spawn(cmd[0], [...cmd.slice(1), ...args], { cwd: j.du_an, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  writeJob(file, { ...j, pid_cli: c.pid });
  let raw = '', buf = '';
  const take = d => { raw += d; buf += d; const lines = buf.split('\n'); buf = lines.pop(); for (const l of lines) { const r = readable(l); if (r) out.write(`${r}\n`); } };
  c.stdout.on('data', take); c.stderr.on('data', take);
  c.stdin.end(stdin ? text : '');
  const code = await new Promise(res => { c.on('error', () => res(-1)); c.on('close', res); });
  out.end(buf);
  const answer = finalAnswer(j, raw), tail = raw.slice(-3000), now = readJob(file);
  if (now.trang_thai === 'da_huy') return;
  const state = code === 0 && answer ? 'xong' : QUOTA.test(tail) ? 'het_han_muc' : LOGIN.test(tail) ? 'chua_dang_nhap' : 'loi';
  let tep_xuat;
  if (isDesktop && outDir) { try { tep_xuat = diffDir(before, outDir, j.du_an); } catch { tep_xuat = []; } }
  writeJob(file, { ...now, trang_thai: state, ma_thoat: code, ket_qua: answer || tail.slice(-1500), ...(tep_xuat && { tep_xuat }), xong_luc: new Date().toISOString() });
}

function checkProject(dir) {
  if (!dir || !path.isAbsolute(dir) || !fs.existsSync(dir)) throw new Error('du_an phải là đường dẫn tuyệt đối tới thư mục gốc dự án');
  return path.resolve(dir);
}

function giao({ du_an, ai, viec, ma, model, effort, che_do, thu_muc_xuat }) {
  const dir = checkProject(du_an), team = readTeam(dir);
  if (!WORKERS.includes(ai)) throw new Error(`ai phải là: ${WORKERS.join(', ')}`);
  if (ai !== team.lead && !team.ai.includes(ai)) throw new Error(`${ai} không có trong team dự án này (.claude/team.json). Người dùng chọn team bằng "team.mjs chon".`);
  if (!String(viec || '').trim()) throw new Error('viec trống');
  const mode = che_do || 'cli';
  if (!MODES.includes(mode)) throw new Error(`che_do phải là: ${MODES.join(', ')}`);
  if (thu_muc_xuat && mode !== 'desktop') throw new Error('thu_muc_xuat chỉ dùng với che_do="desktop"');
  if (thu_muc_xuat) resolveOutputDir(dir, thu_muc_xuat);
  fs.mkdirSync(jobsDir(dir), { recursive: true });
  const used = fs.readdirSync(jobsDir(dir)).map(f => Number(f.match(/^T(\d+)\.json$/)?.[1] || 0));
  const id = ma ? String(ma).trim().toUpperCase() : `T${String(Math.max(0, ...used) + 1).padStart(2, '0')}`;
  if (!/^T\d{1,4}$/.test(id)) throw new Error('ma có dạng T01');
  const file = path.join(jobsDir(dir), `${id}.json`);
  if (fs.existsSync(file) && readJob(file).trang_thai === 'dang_lam') throw new Error(`${id} đang chạy`);
  const pick = team.models[ai] || {};
  const job = { ma: id, ai, du_an: dir, viec: String(viec), model: model || pick.model || 'default', effort: effort || pick.effort || 'default',
    ...(mode !== 'cli' && { che_do: mode }), ...(thu_muc_xuat && { thu_muc_xuat: String(thu_muc_xuat).trim() }),
    trang_thai: 'dang_lam', bat_dau: new Date().toISOString(), ket_qua_file: path.join(jobsDir(dir), `${id}.txt`) };
  fs.rmSync(file.replace(/\.json$/, '.log'), { force: true }); fs.rmSync(job.ket_qua_file, { force: true });
  writeJob(file, job);
  const r = spawn(process.execPath, [fileURLToPath(import.meta.url), 'chay', file], { detached: true, stdio: 'ignore', windowsHide: true });
  writeJob(file, { ...job, pid: r.pid }); r.unref();
  return { ma: id, ai, model: job.model, effort: job.effort, ...(job.che_do && { che_do: job.che_do }), trang_thai: 'dang_lam', log: file.replace(/\.json$/, '.log'),
    tiep: `Gọi xem_viec(du_an, ma="${id}", cho_giay=300) để chờ kết quả.` };
}

const show = j => ({ ma: j.ma, ai: j.ai, model: j.model, effort: j.effort, ...(j.che_do && { che_do: j.che_do }), ...(j.thu_muc_xuat && { thu_muc_xuat: j.thu_muc_xuat }), ...(j.tep_xuat && { tep_xuat: j.tep_xuat }), trang_thai: j.trang_thai, bat_dau: j.bat_dau, xong_luc: j.xong_luc, ket_qua: j.ket_qua, log: path.join(jobsDir(j.du_an), `${j.ma}.log`) });
function current(file) { // a runner that died without writing its end is reported, not left "running" forever
  const j = readJob(file);
  if (j.trang_thai === 'dang_lam' && j.pid && !alive(j.pid)) { const d = { ...j, trang_thai: 'loi', ket_qua: 'Tiến trình chạy việc đã dừng bất thường. Xem log.' }; writeJob(file, d); return d; }
  return j;
}
async function xem({ du_an, ma, cho_giay }) {
  const dir = checkProject(du_an);
  if (!ma) return { viec: fs.existsSync(jobsDir(dir)) ? fs.readdirSync(jobsDir(dir)).filter(f => /^T\d+\.json$/.test(f)).map(f => current(path.join(jobsDir(dir), f))).map(j => ({ ma: j.ma, ai: j.ai, trang_thai: j.trang_thai })) : [] };
  const file = path.join(jobsDir(dir), `${String(ma).toUpperCase()}.json`);
  if (!fs.existsSync(file)) throw new Error(`Không có việc ${ma}`);
  const until = Date.now() + Math.min(Math.max(Number(cho_giay) || 0, 0), 300) * 1000;
  let j = current(file);
  while (j.trang_thai === 'dang_lam' && Date.now() < until) { await new Promise(r => setTimeout(r, 2000)); j = current(file); }
  return show(j);
}
function huy({ du_an, ma }) {
  const file = path.join(jobsDir(checkProject(du_an)), `${String(ma).toUpperCase()}.json`);
  if (!fs.existsSync(file)) throw new Error(`Không có việc ${ma}`);
  const j = readJob(file);
  for (const pid of [j.pid_cli, j.pid].filter(Boolean)) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  writeJob(file, { ...j, trang_thai: 'da_huy', xong_luc: new Date().toISOString() });
  return { ma: j.ma, trang_thai: 'da_huy', ghi_chu: 'File thợ đã sửa dở vẫn còn: xem git diff.' };
}

// Pick the team by typing one line under a numbered board: "1, 2 neon cao, 3". A number joins that AI; words after it pick
// a model by name and/or a thinking level; no words keep what was saved. Same in every app (forms are not shown everywhere).
const LEVELS = [['rất cao', 'xhigh'], ['tối đa', 'max'], ['thấp', 'low'], ['low', 'low'], ['vừa', 'medium'], ['med', 'medium'],
  ['cao', 'high'], ['high', 'high'], ['xhigh', 'xhigh'], ['max', 'max']];
const levelOf = w => LEVELS.find(([k]) => k === w || (w.length >= 3 && k.length >= 3 && k.slice(0, 3) === w.slice(0, 3)))?.[1]; // "higt" is high
const modelOf = a => a.models?.find(m => m.inId ? a.model?.startsWith(`${m.id}-`) : m.id === (a.model || 'default'));
const example = rows => { const i = rows.findIndex(([, a]) => a.models?.length > 1), m = rows[i]?.[1].models.at(-1);
  return rows.map((r, j) => j === i ? `${j + 1} ${m.label.split(/[\s(]/)[0].toLowerCase()} cao` : `${j + 1}`).join(', '); };
function menu(rows, s, dir) {
  const using = a => { const m = modelOf(a), e = m?.inId ? a.model.slice(m.id.length + 1) : a.effort;
    return m ? ` · đang dùng: ${m.label}${e ? ` ${LEVEL[e]}` : ''}` : a.model ? ` · đang dùng: ${a.model}` : ''; };
  return [`Team AI dự án ${path.basename(dir)} (điều phối: ${NAME[s.lead] || 'chưa chốt'}). ✓ = đang trong team.`,
    ...rows.flatMap(([, a], i) => [`${i + 1}. ${a.name}${a.selected ? ' ✓' : ''}${using(a)} · ${[a.note, a.quota].filter(Boolean).join(' · ')}`,
      ...(a.models ? [`   model: ${a.models.map(m => m.label).join(', ')}`] : [])]),
    `Gõ số các AI tham gia, muốn đổi model thì ghi tên sau số, ví dụ: ${example(rows)}`,
    'Mức suy nghĩ: thấp, vừa, cao, rất cao, tối đa. Không ghi số = không tham gia. Không ghi model = giữ như đang dùng. "như cũ" = giữ cả team.'].join('\n');
}
function parseLine(line, rows, saved) {
  const ai = [], models = { ...saved };
  for (const part of String(line).toLowerCase().split(',').map(x => x.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*(.*)$/), row = m && rows[Number(m[1]) - 1];
    if (!row) throw new Error(`Không hiểu "${part}". Ví dụ đúng: 1, 2 neon cao, 3`);
    const [id, a] = row; ai.push(id);
    let rest = m[2].trim(), e = null;
    for (const [k, v] of LEVELS.slice(0, 2)) if (rest.endsWith(k)) { e = v; rest = rest.slice(0, -k.length).trim(); }
    const words = rest.split(/\s+/).filter(Boolean);
    if (!e && words.length && levelOf(words.at(-1)) && !a.models?.some(x => x.label.toLowerCase().includes(words.at(-1)))) e = levelOf(words.pop());
    if (!words.length && !e) continue; // keep what was saved
    if (!a.models) throw new Error(`${a.name} không chọn model được`);
    if (words.some(w => !/^\p{L}|\d/u.test(w))) throw new Error(`Không hiểu "${part}"`);
    const name = words.join(' ').replace(/^(mặc định|mac dinh)$/, 'default'), cur = modelOf({ ...a, ...saved[id] }) || a.models[0];
    // a short name takes the first match, lists are newest first ("opus" -> Opus 5.5, "neon" -> Gemini Neon); "mặc định" alone picks the default
    const hits = !words.length ? [cur] : a.models.filter(x => (name === 'default' ? x.id === 'default' : x.id !== 'default' && words.every(w => `${x.label} ${x.id}`.toLowerCase().includes(w))));
    if (!hits.length) throw new Error(`${a.name} không có model "${rest}". Có: ${a.models.map(x => x.label).join(', ')}`);
    const model = hits[0], eff = model.efforts.includes(e) ? e : null;
    if (model.inId) models[id] = { model: `${model.id}-${eff || (model.efforts.includes('high') ? 'high' : model.efforts[0])}` };
    else if (model.id !== 'default' || eff) models[id] = { model: model.id, ...(eff && { effort: eff }) };
    else delete models[id];
  }
  return { ai: [...new Set(ai)], models };
}

async function chon({ du_an, tra_loi }) {
  const dir = checkProject(du_an), s = await status(dir, { models: true }), t = readTeam(dir);
  const rows = Object.entries(s.ais).filter(([id]) => id !== s.lead && (id !== 'fast-scout' || s.lead === 'claude'));
  if (!tra_loi) return { luu: false, bang: menu(rows, s, dir), huong_dan: 'Hiện nguyên văn "bang" cho người dùng rồi chờ. Họ gõ một dòng thì gọi chon_team(du_an, tra_loi=<dòng đó>). Họ gõ "như cũ" thì không gọi lại.' };
  saveTeam(dir, { lead: t.lead, ...parseLine(tra_loi, rows, t.models || {}) });
  return { luu: true, team: readTeam(dir) };
}

const dir = { type: 'string', description: 'Đường dẫn tuyệt đối tới thư mục gốc dự án.' };
const tools = [
  { name: 'giao_viec', description: 'Giao một việc cho Claude, Codex hoặc Antigravity. Mặc định chạy ngầm bằng CLI chính chủ; dùng che_do="desktop" khi cần công cụ tích hợp của ứng dụng desktop (tạo ảnh, trình duyệt, MCP). Trả về ngay mã việc; lấy kết quả bằng xem_viec.',
    inputSchema: { type: 'object', required: ['du_an', 'ai', 'viec'], properties: { du_an: dir, ai: { type: 'string', enum: WORKERS },
      viec: { type: 'string', description: 'Nội dung việc: việc gì, chỉ sửa file nào, giữ nguyên gì, lệnh kiểm tra.' },
      ma: { type: 'string', description: 'Mã việc như T05 (theo TASKS.md). Bỏ trống thì tự đánh số.' },
      model: { type: 'string', description: 'Bỏ trống = model đã chọn cho thợ này trong team.json.' }, effort: { type: 'string', description: 'Mức suy nghĩ. Bỏ trống = theo team.json.' },
      che_do: { type: 'string', enum: MODES, description: 'cli (mặc định) hoặc desktop (khi cần công cụ tích hợp như tạo ảnh, trình duyệt, MCP desktop).' },
      thu_muc_xuat: { type: 'string', description: 'Thư mục con trong dự án để thợ lưu tài nguyên tạo ra (ví dụ "assets/generated").' } } } },
  { name: 'xem_viec', description: 'Xem một việc (chờ tới cho_giay giây, tối đa 300, nếu còn đang làm), hoặc liệt kê mọi việc khi bỏ trống ma. trang_thai: dang_lam, xong, loi, het_han_muc, chua_dang_nhap, da_huy.',
    inputSchema: { type: 'object', required: ['du_an'], properties: { du_an: dir, ma: { type: 'string' }, cho_giay: { type: 'number' } } } },
  { name: 'chon_team', description: 'Bảng điểm danh đánh số: AI nào có mặt, đang dùng model gì, quota. Gọi không có tra_loi để lấy "bang"; người dùng gõ một dòng thì gọi lại với tra_loi để lưu team.',
    inputSchema: { type: 'object', required: ['du_an'], properties: { du_an: dir, tra_loi: { type: 'string', description: 'Dòng người dùng gõ dưới bảng, ví dụ "1, 2 neon cao, 3".' } } } },
  { name: 'huy_viec', description: 'Dừng một việc đang chạy.', inputSchema: { type: 'object', required: ['du_an', 'ma'], properties: { du_an: dir, ma: { type: 'string' } } } },
];

async function serve() {
  const out = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
  const rl = readline.createInterface({ input: process.stdin });
  let pending = 0, closed = false;
  const settle = () => { if (closed && !pending) process.exit(0); };
  rl.on('close', () => { closed = true; settle(); });
  rl.on('line', async line => {
    let msg; try { msg = JSON.parse(line); } catch { return; }
    const { id, method, params } = msg;
    if (id === undefined) return;
    pending++;
    try {
      if (method === 'initialize') { out({ id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'team_workers', version: '1.0.0' } } }); }
      else if (method === 'ping') out({ id, result: {} });
      else if (method === 'tools/list') out({ id, result: { tools } });
      else if (method !== 'tools/call') out({ id, error: { code: -32601, message: `Method not found: ${method}` } });
      else {
        const a = params?.arguments || {}, f = { giao_viec: giao, xem_viec: xem, huy_viec: huy, chon_team: chon }[params?.name];
        try {
          if (!f) throw new Error(`Unknown tool ${params?.name}`);
          out({ id, result: { content: [{ type: 'text', text: JSON.stringify(await f(a), null, 1) }] } });
        } catch (e) { out({ id, result: { isError: true, content: [{ type: 'text', text: e.message }] } }); }
      }
    } finally { pending--; settle(); }
  });
}

if (process.argv[2] === 'chay') await runJob(path.resolve(process.argv[3]));
else await serve();
