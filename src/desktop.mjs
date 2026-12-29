// Desktop-mode adapter for team_workers: supports tasks needing built-in tools
// (e.g. Antigravity --add-dir for generated assets, Claude --mcp-config for desktop MCP).
import fs from 'node:fs';
import path from 'node:path';

export const MODES = ['cli', 'desktop'];
const FORBIDDEN_TOP = new Set(['.git', '.claude']);

const isOutside = (root, target) => {
  const rel = path.relative(root, target);
  return !rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel);
};

// Validates thu_muc_xuat stays strictly inside du_an (resolving existing symlinks/junctions),
// is not inside .git/.claude, and does not point to an existing regular file.
export function resolveOutputDir(du_an, thu_muc_xuat) {
  if (!thu_muc_xuat) return null;
  const raw = String(thu_muc_xuat).trim();
  if (!raw) return null;
  const realRoot = fs.realpathSync(path.resolve(du_an));
  const target = path.resolve(realRoot, raw);
  if (isOutside(realRoot, target)) {
    throw new Error(`thu_muc_xuat phải là thư mục con nằm trong dự án: ${raw}`);
  }
  const badSeg = path.relative(realRoot, target).split(path.sep).find(s => FORBIDDEN_TOP.has(s.toLowerCase()));
  if (badSeg) {
    throw new Error(`thu_muc_xuat không được nằm trong ${badSeg}: ${raw}`);
  }
  let probe = target;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  const realProbe = fs.realpathSync(probe);
  if (realProbe !== realRoot && isOutside(realRoot, realProbe)) {
    throw new Error(`thu_muc_xuat trỏ ra ngoài dự án qua liên kết: ${raw}`);
  }
  if (fs.existsSync(target) && !fs.statSync(target).isDirectory()) {
    throw new Error(`thu_muc_xuat trùng với một tệp đã tồn tại: ${raw}`);
  }
  return target;
}

export function desktopBrief(baseBrief, outDir) {
  const extra = [
    'Chế độ: desktop — sử dụng các công cụ tích hợp sẵn mà AI của bạn hỗ trợ (như tạo ảnh, trình duyệt, MCP đã cấu hình) khi việc yêu cầu.',
    ...(outDir ? [`Thư mục xuất tài nguyên được phép: ${outDir} (lưu toàn bộ tệp tạo ra vào thư mục này và liệt kê đường dẫn trong báo cáo).`] : []),
  ];
  return `${baseBrief}\n\n${extra.join('\n')}`;
}

export function desktopCommand(j, baseCmd, outDir) {
  const args = [...baseCmd.args];
  if (j.ai === 'agy') {
    if (outDir) args.push('--add-dir', outDir);
  } else if (j.ai === 'claude') {
    const cfg = process.env.ORCHESTRATOR_CLAUDE_MCP_CONFIG?.trim();
    if (cfg) {
      if (!fs.existsSync(cfg)) throw new Error(`Không tìm thấy tệp ORCHESTRATOR_CLAUDE_MCP_CONFIG: ${cfg}`);
      args.push('--mcp-config', cfg);
    }
  }
  return { ...baseCmd, args };
}

export function snapshotDir(dir) {
  const map = new Map();
  if (!dir || !fs.existsSync(dir)) return map;
  const walk = d => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        try {
          const st = fs.statSync(full);
          map.set(full, `${st.size}:${st.mtimeMs}`);
        } catch { /* temp file vanished */ }
      }
    }
  };
  walk(dir);
  return map;
}

export function diffDir(before, dir, baseDir) {
  const after = snapshotDir(dir), changed = [];
  for (const [full, sig] of after) {
    if (before.get(full) !== sig) changed.push(path.relative(baseDir, full).replace(/\\/g, '/'));
  }
  return changed.sort();
}
