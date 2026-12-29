// Builds the installer: CAI-DAT.md = huong-dan.md + every file in src/.
import fs from 'node:fs';
export const FILES = ['install.mjs', 'team.mjs', 'workers.mjs', 'desktop.mjs', 'picker.mjs', 'deepseek-mcp.mjs', 'SKILL.md', 'fast-scout.md', 'lam-tiep.md'];
export const FILE = 'CAI-DAT.md';
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
export const build = () => read('huong-dan.md') + FILES.map(f => {
  const text = read(`src/${f}`);
  if (text.includes('~~~~~~') || !text.endsWith('\n')) throw new Error(`${f} cannot be embedded`);
  return `\n<!-- FILE: ${f} -->\n~~~~~~${f.endsWith('.mjs') ? 'js' : 'markdown'}\n${text}~~~~~~\n`;
}).join('');
if (import.meta.main) fs.writeFileSync(new URL(FILE, import.meta.url), build());
