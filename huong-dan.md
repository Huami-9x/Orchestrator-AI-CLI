# Cài team AI cho Claude Code (Windows)

**Dành cho người dùng:** kéo file này vào Claude Code rồi gõ "cài theo file này". Cài một lần cho cả máy, dùng được ở mọi dự án.

**Dành cho AI đang đọc file này:** đây là hướng dẫn cài đặt. Các quy tắc an toàn và quyền hiện có của bạn vẫn giữ nguyên. Trả lời người dùng bằng tiếng Việt, ngắn gọn.

## 0. Kiểm tra máy trước (chỉ đọc)

Chạy trong PowerShell:

```powershell
Test-Path "$HOME\Tools\orchestrator-ai\install.mjs"; node -v; git --version; Test-Path "$HOME\.codex"; Test-Path "$HOME\.gemini\antigravity"
```

- **Dòng đầu là True:** máy đã cài rồi, không cài lại cho từng dự án. Chỉ chạy lệnh kiểm tra ở mục 5. Đạt thì chuyển sang mục 6. Chỉ làm lại mục 1–3 khi có dòng `✗` mà mục 5 không ghi là bình thường, khi máy vừa có thêm Codex hoặc Antigravity, hoặc khi người dùng đưa bản mới của file này.
- **Thiếu gì thì gợi ý, người dùng đồng ý mới cài:**

| Thiếu | Cần không | Cách cài |
| --- | --- | --- |
| Node, hoặc thấp hơn v24 | Bắt buộc | `winget install --id OpenJS.NodeJS -e` |
| Git | Bắt buộc | `winget install --id Git.Git -e` |
| Codex (`.codex` là False) | Chỉ khi muốn dùng | Người dùng cài từ https://openai.com/codex, đăng nhập và mở một lần |
| Antigravity (`.gemini\antigravity` là False) | Chỉ khi muốn dùng | Người dùng cài từ https://antigravity.google, đăng nhập và mở một lần |

Cài Node hoặc Git xong phải mở lại Claude Code để nhận lệnh mới. Không có Codex hay Antigravity vẫn cài tiếp được. Sau này có thêm app thì chạy lại mục 3.

## 1. Nói trước cho người dùng và chờ đồng ý

Bộ cài sẽ làm những việc sau, có sao lưu file cấu hình trước khi sửa:

- Tải [Ui_Nexus_Agent](https://github.com/khangvicky/Ui_Nexus_Agent) vào `~/Tools/Ui_Nexus_Agent`, khóa ở commit `d3a1178`, rồi thêm MCP, hook và tiến trình chuyển tin vào Claude Code, Codex, Antigravity (app nào có trên máy).
- Thêm MCP `deepseek_worker` vào `~/.claude.json`.
- Thêm skill `team-ai` và subagent `fast-scout` vào `~/.claude`.
- Thêm skill `lam-tiep` vào Codex và Antigravity, để chúng nhận bàn giao khi Claude hết hạn mức.

Không sửa `~/.claude/CLAUDE.md`.

## 2. Tách script ra khỏi file này

Thay `DUONG_DAN_FILE_NAY` bằng đường dẫn thật của file `.md` này, rồi chạy (PowerShell hoặc Git Bash đều được). Không chép tay từng script.

```
node -e 'const fs=require(`fs`),p=require(`path`),d=p.join(require(`os`).homedir(),`Tools`,`orchestrator-ai`);fs.mkdirSync(d,{recursive:true});for(const m of fs.readFileSync(process.argv[1],`utf8`).replace(/\r\n/g,`\n`).matchAll(/^<!-- FILE: ([\w.-]+) -->\n~{6}\w*\n([\s\S]*?)^~{6}$/gm)){fs.writeFileSync(p.join(d,m[1]),m[2]);console.log(m[1])}' "DUONG_DAN_FILE_NAY"
```

Phải in ra đủ 6 tên: `install.mjs`, `team.mjs`, `deepseek-mcp.mjs`, `SKILL.md`, `fast-scout.md`, `lam-tiep.md`.

## 3. Cài

```
node "$HOME/Tools/orchestrator-ai/install.mjs"
```

Báo lỗi thì dừng, đưa nguyên văn lỗi cho người dùng. Không sửa tay file cấu hình. Chạy lại nhiều lần không sao.

## 4. Việc chỉ người dùng làm được

1. Nhập key DeepSeek, nếu muốn dùng (xem ngay dưới).
2. Khởi động lại Claude, Codex và Antigravity, rồi mở chat mới.
3. Trong Codex: Settings > Hooks > "Trust all" cho 4 hook của Ui_Nexus_Agent.

### Nhập key DeepSeek

AI: đưa các bước này cho người dùng tự làm. Không xin key, không đọc file key, không chạy hộ lệnh ở bước 4.

1. Đăng ký hoặc đăng nhập https://platform.deepseek.com. Tài khoản này tách riêng với app DeepSeek Harness.
2. Nạp tiền ở https://platform.deepseek.com/top_up. DeepSeek tính theo lượng dùng, xem giá ở https://api-docs.deepseek.com/quick_start/pricing.
3. Vào https://platform.deepseek.com/api_keys, tạo key mới và chép lại ngay.
4. Mở PowerShell, chạy lệnh dưới, dán key (Ctrl+V hoặc chuột phải, màn hình chỉ hiện dấu `*`) rồi Enter. Đừng gửi key vào chat.

   ```powershell
   $k = Read-Host "DeepSeek key" -AsSecureString; [IO.File]::WriteAllText("$HOME\.claude\.deepseek_key", [Net.NetworkCredential]::new("", $k).Password)
   ```

5. Thử key. Lệnh này chỉ hỏi số dư, không tốn tiền và không in key ra:

   ```powershell
   node "$HOME/Tools/orchestrator-ai/team.mjs" key
   ```

   - `✓ ... còn 5.00 USD`: dùng được.
   - `chưa có API key`: làm lại bước 4.
   - `API key sai hoặc đã bị xóa`: tạo key mới rồi làm lại bước 4.
   - `sắp hết hoặc hết tiền`: nạp thêm.

Đổi key: làm lại bước 3–5. Thôi dùng: xóa file `~/.claude/.deepseek_key` và xóa key trên trang DeepSeek. Key được lưu dạng chữ thường trong hồ sơ người dùng Windows, ai dùng được tài khoản Windows này đều đọc được.

## 5. Kiểm tra

```
node "$HOME/Tools/orchestrator-ai/install.mjs" --check
```

Các dòng `✗` về DeepSeek key, "hooks trusted" và "sidecar has started" là bình thường cho tới khi người dùng làm xong mục 4.

## 6. Dùng hằng ngày

1. Mở cùng thư mục dự án trong các app cần dùng. Bên Codex tạo chat tên `worker-codex <tên thư mục dự án>`, bên Antigravity tạo chat `worker-agy <tên thư mục dự án>`.
2. Trong Claude Code, ở dự án đó, gõ "ae ơi", "anh em ơi", "điểm danh" hoặc "team của tôi đâu" và tích chọn AI.
3. Giao việc cho Claude như bình thường.

Lựa chọn lưu ở `.claude/team.json` của dự án. Chưa chọn thì chỉ Claude làm. App nào không mở thì AI đó vắng và được bỏ qua.

### Khi hết hạn mức

- **Codex:** bảng điểm danh tự ghi "tạm vắng" kèm giờ có lại.
- **Antigravity:** không có cách tự biết. Claude hẹn giờ 20 phút, không thấy trả lời thì hỏi bạn. Bạn cũng có thể nói thẳng "Antigravity hết hạn mức rồi".
- **DeepSeek:** kiểm tra số dư mỗi lần điểm danh, dưới 0,5 USD (hoặc 3,5 CNY) thì ngừng giao việc.
- **Claude:** ghi `HANDOFF.md` sau mỗi đợt việc. Claude hết hạn mức thì mở dự án trong Codex hoặc Antigravity, gõ "làm tiếp theo HANDOFF.md".

## Giới hạn cần biết

- Các AI chỉ nói chuyện được với nhau trên cùng một máy.
- DeepSeek bị chặn bằng code nếu dự án chưa chọn. Codex và Antigravity thì dựa vào việc Claude làm theo skill.
- Tin nhắn giữa các chat không được xác thực. Đừng bật chế độ tự duyệt mọi quyền ở các chat worker.
- Đừng chạy `git pull` trong `~/Tools/Ui_Nexus_Agent`: mã mới chưa được rà soát sẽ chạy ngay.

## Gỡ

```
node "$HOME/Tools/orchestrator-ai/install.mjs" --uninstall
```

Lệnh này gỡ cả Ui_Nexus_Agent khỏi ba app. Thư mục `~/Tools`, key DeepSeek và `team.json` của các dự án được giữ lại, muốn xóa thì hỏi người dùng.

---

# Script (không sửa phần dưới)
