// The team page: tick the AIs for this project, then each one's model and thinking level. Saves .claude/team.json.
//   node picker.mjs <projectDir>   prints its address on the first line, opens the browser, ends after saving (or 15 min)
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { LEVEL, readTeam, saveTeam, status } from './team.mjs';

const dir = path.resolve(process.argv[2] || '.');
const token = crypto.randomBytes(12).toString('hex');

const s = await status(dir, { models: true });
const rows = Object.entries(s.ais).filter(([id]) => id !== s.lead);

// Accepts only what the page offered: known AIs, their own models and levels.
function clean(body) {
  const ai = (Array.isArray(body.ai) ? body.ai : []).filter(id => rows.some(([k]) => k === id));
  const models = {};
  for (const id of ai) {
    const list = s.ais[id].models, want = body.models?.[id] || {};
    if (!list) continue;
    const m = list.find(x => x.inId ? want.model?.startsWith(`${x.id}-`) && x.efforts.includes(want.model.slice(x.id.length + 1)) : x.id === want.model);
    if (!m) continue;
    if (m.inId) models[id] = { model: want.model };
    else if (m.id !== 'default' || (want.effort && want.effort !== 'default')) models[id] = { model: m.id, ...(m.efforts.includes(want.effort) && { effort: want.effort }) };
  }
  return { ai, models };
}

const page = () => `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Chọn team AI</title>
<style>
body{font:15px system-ui,sans-serif;background:#0f141b;color:#e6e9ee;margin:0;padding:32px}
main{max-width:760px;margin:auto} h1{font-size:20px;margin:0 0 4px} p{color:#9aa4b2;margin:0 0 20px}
.row{background:#18202b;border:1px solid #263142;border-radius:10px;padding:14px 16px;margin-bottom:10px}
.head{display:flex;gap:12px;align-items:center} .head label{font-weight:600;flex:1;display:flex;gap:10px;align-items:center;cursor:pointer}
.note{color:#9aa4b2;font-size:13px} .ok{color:#6fd08c} .pick{display:none;gap:12px;margin-top:12px;flex-wrap:wrap}
.on .pick{display:flex} .pick label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#9aa4b2;flex:1;min-width:220px}
select{background:#0f141b;color:#e6e9ee;border:1px solid #3a4a60;border-radius:8px;padding:8px;font-size:14px}
input[type=checkbox]{width:18px;height:18px} button{background:#3b82f6;color:#fff;border:0;border-radius:8px;padding:10px 22px;font-size:15px;cursor:pointer;margin-top:8px}
#done{display:none;font-size:17px;color:#6fd08c;margin-top:16px}
</style><main>
<h1>Team AI cho dự án ${esc(path.basename(dir))}</h1>
<p>${esc(dir)} · Điều phối: ${esc(s.lead ? s.ais[s.lead].name : 'chưa chốt')}. Tích AI tham gia, rồi chọn model và mức suy nghĩ. "Mặc định" là theo cấu hình của chính app đó.</p>
<form id="f"></form><button id="save">Lưu team</button><div id="done">Đã lưu. Quay lại chat và nói "xong".</div>
<script>
const S=${JSON.stringify(Object.fromEntries(rows))}, L=${JSON.stringify(LEVEL)};
const f=document.getElementById('f'), opt=(v,t,sel)=>'<option value="'+v+'"'+(sel?' selected':'')+'>'+t+'</option>';
for(const [id,a] of Object.entries(S)){
  const r=document.createElement('div'); r.className='row'+(a.selected?' on':''); r.dataset.id=id;
  const ms=a.models||[], cur=a.model||'default', base=ms.find(m=>m.inId&&cur.startsWith(m.id+'-'));
  const mid=base?base.id:cur, eff=base?cur.slice(base.id.length+1):(a.effort||'default');
  r.innerHTML='<div class="head"><label><input type="checkbox"'+(a.selected?' checked':'')+'>'+a.name+'</label><span class="note'+(a.present?' ok':'')+'">'+a.note+(a.quota?' · '+a.quota:'')+'</span></div>'
   +(ms.length?'<div class="pick"><label>Model<select class="m">'+ms.map(m=>opt(m.id,m.label,m.id===mid)).join('')+'</select></label><label>Mức suy nghĩ<select class="e"></select></label></div>':'');
  f.appendChild(r);
  const cb=r.querySelector('input'), m=r.querySelector('.m'), e=r.querySelector('.e');
  cb.onchange=()=>r.classList.toggle('on',cb.checked);
  const fill=keep=>{const x=ms.find(y=>y.id===m.value); const lv=x.inId?x.efforts:['default',...x.efforts];
    e.innerHTML=lv.map(v=>opt(v,L[v]||v,v===keep)).join(''); if(!lv.includes(keep)) e.value=x.inId?(lv.includes('high')?'high':lv[0]):'default';};
  if(m){fill(eff); m.onchange=()=>fill(e.value);}
}
document.getElementById('save').onclick=async()=>{
  const ai=[], models={};
  for(const r of f.children){ if(!r.querySelector('input').checked) continue; ai.push(r.dataset.id);
    const m=r.querySelector('.m'), e=r.querySelector('.e'); if(!m) continue;
    const x=S[r.dataset.id].models.find(y=>y.id===m.value);
    models[r.dataset.id]=x.inId?{model:m.value+'-'+e.value}:{model:m.value,effort:e.value}; }
  const res=await fetch('/luu?t=${token}',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ai,models})});
  if(res.ok){document.getElementById('done').style.display='block';document.getElementById('save').disabled=true}else alert(await res.text());
};
</script></main></html>`;
function esc(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.searchParams.get('t') !== token) { r.statusCode = 403; return r.end('Sai địa chỉ trang. Mở lại bằng "team.mjs chon".'); }
  if (q.method === 'GET' && u.pathname === '/') { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end(page()); }
  if (q.method === 'POST' && u.pathname === '/luu') {
    let b = ''; q.on('data', d => { b += d; if (b.length > 1e5) q.destroy(); });
    return q.on('end', () => {
      try {
        const { ai, models } = clean(JSON.parse(b));
        saveTeam(dir, { lead: readTeam(dir).lead, ai, models });
        r.end('ok'); setTimeout(() => process.exit(0), 500);
      } catch (e) { r.statusCode = 400; r.end(e.message); }
    });
  }
  r.statusCode = 404; r.end();
});
server.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/?t=${token}`;
  console.log(url);
  if (!process.env.ORCH_NO_BROWSER) spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true, detached: true }).unref();
});
setTimeout(() => process.exit(0), 15 * 60e3).unref();
