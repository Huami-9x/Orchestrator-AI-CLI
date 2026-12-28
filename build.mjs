// Builds one installer per lead: CAI-DAT-<LEAD>.md = huong-dan.md (filled in) + every file in src/.
import fs from 'node:fs';
export const FILES = ['install.mjs', 'team.mjs', 'workers.mjs', 'picker.mjs', 'deepseek-mcp.mjs', 'SKILL.md', 'fast-scout.md', 'lam-tiep.md'];
export const LEADS = {
  claude: { file: 'CAI-DAT-CLAUDE.md', LEAD: 'Claude Code', SKILL_PATH: '$HOME\\.claude\\skills\\team-ai\\SKILL.md' },
  codex: { file: 'CAI-DAT-CODEX.md', LEAD: 'Codex', SKILL_PATH: '$HOME\\.codex\\skills\\team-ai\\SKILL.md' },
  agy: { file: 'CAI-DAT-ANTIGRAVITY.md', LEAD: 'Antigravity', SKILL_PATH: '$HOME\\.gemini\\config\\skills\\team-ai\\SKILL.md' },
  dsh: { file: 'CAI-DAT-DEEPSEEK.md', LEAD: 'DeepSeek Harness', SKILL_PATH: '$HOME\\.dsh\\skills\\team-ai\\SKILL.md' },
};
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
export const build = id => read('huong-dan.md').replace(/\{\{(\w+)\}\}/g, (_, k) => k === 'ID' ? id : LEADS[id][k]) + FILES.map(f => {
  const text = read(`src/${f}`);
  if (text.includes('~~~~~~') || !text.endsWith('\n')) throw new Error(`${f} cannot be embedded`);
  return `\n<!-- FILE: ${f} -->\n~~~~~~${f.endsWith('.mjs') ? 'js' : 'markdown'}\n${text}~~~~~~\n`;
}).join('');
if (import.meta.main) for (const id in LEADS) fs.writeFileSync(new URL(LEADS[id].file, import.meta.url), build(id));
