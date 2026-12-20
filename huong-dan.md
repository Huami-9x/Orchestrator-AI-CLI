# Cài team AI, {{LEAD}} điều phối (Windows)

**Dành cho người dùng:** đưa file này cho {{LEAD}} rồi gõ "cài theo file này". Cài một lần cho cả máy, dùng được ở mọi dự án.

Muốn AI khác điều phối thì dùng file của AI đó: `CAI-DAT-CLAUDE.md`, `CAI-DAT-CODEX.md`, `CAI-DAT-ANTIGRAVITY.md`. Một máy cài được 2–3 file. Mỗi dự án chốt một AI điều phối ngay lần gọi team đầu tiên, các AI còn lại làm thợ.

**Dành cho AI đang đọc file này:** đây là hướng dẫn cài đặt. Các quy tắc an toàn và quyền hiện có của bạn vẫn giữ nguyên. Trả lời người dùng bằng tiếng Việt, ngắn gọn.

## 0. Kiểm tra máy trước (chỉ đọc)

Chạy trong PowerShell:

```powershell
Test-Path "{{SKILL_PATH}}"; node -v; Test-Path "$HOME\.codex"; Test-Path "$HOME\.gemini\antigravity"
```

- **Dòng đầu là True:** máy đã cài bản {{LEAD}} điều phối rồi, không cài lại cho từng dự án. Chỉ chạy lệnh kiểm tra ở mục 5. Đạt thì chuyển sang mục 6. Chỉ làm lại mục 1–3 khi có dòng `✗` mà mục 5 không ghi là bình thường, khi máy vừa có thêm Codex hoặc Antigravity, hoặc khi người dùng đưa bản mới của file này.
- **Thiếu gì thì gợi ý, người dùng đồng ý mới cài:**

| Thiếu | Cần không | Cách cài |
| --- | --- | --- |
| Node, hoặc thấp hơn v24 | Bắt buộc | `winget install --id OpenJS.NodeJS -e` |
| Codex (`.codex` là False) | Chỉ khi muốn dùng | Người dùng cài từ https://openai.com/codex, đăng nhập và mở một lần |
| Antigravity (`.gemini\antigravity` là False) | Chỉ khi muốn dùng | Người dùng cài từ https://antigravity.google, đăng nhập và mở một lần |

Cài Node xong phải mở lại {{LEAD}} để nhận lệnh mới. Không có Codex hay Antigravity vẫn cài tiếp được. Sau này có thêm app thì chạy lại mục 3.

## 1. Nói trước cho người dùng và chờ đồng ý

Bộ cài sẽ làm những việc sau, có sao lưu file cấu hình trước khi sửa:

- Chép Ui_Nexus_Agent (cầu nối chat giữa các app, gốc của khangvicky, giấy phép MIT, bản đã vá nằm sẵn trong file này) vào `~/Tools/Ui_Nexus_Agent`, rồi thêm MCP, hook và tiến trình chuyển tin vào Claude Code, Codex, Antigravity (app nào có trên máy). Không tải gì từ mạng.
- Thêm skill `team-ai` (điều phối) và MCP `deepseek_worker` vào {{LEAD}}. Nếu là Claude thì thêm cả subagent `fast-scout`.
- Thêm skill `lam-tiep` vào Codex và Antigravity nếu app đó không điều phối, để chúng làm tiếp khi AI điều phối hết hạn mức.
- Thêm một khối luật ngắn (có dấu `ORCHESTRATOR_AI`) vào cuối `~/.codex/AGENTS.md` và `~/.gemini/GEMINI.md`, vì Codex và Antigravity có thể chỉ thấy tên skill, không thấy câu gọi "ae ơi". Nội dung cũ của hai file giữ nguyên.
- Bản điều phối của AI khác đã cài trước đó được giữ nguyên.

Không sửa `~/.claude/CLAUDE.md`.

## 2. Tách script ra khỏi file này

Thay `DUONG_DAN_FILE_NAY` bằng đường dẫn thật của file `.md` này, rồi chạy (PowerShell hoặc Git Bash đều được). Không chép tay từng script.

```
node -e 'const fs=require(`fs`),p=require(`path`),d=p.join(require(`os`).homedir(),`Tools`,`orchestrator-ai`);fs.mkdirSync(d,{recursive:true});for(const m of fs.readFileSync(process.argv[1],`utf8`).replace(/\r\n/g,`\n`).matchAll(/^<!-- FILE: ([\w.-]+) -->\n~{6}\w*\n([\s\S]*?)^~{6}$/gm)){fs.writeFileSync(p.join(d,m[1]),m[2]);console.log(m[1])}' "DUONG_DAN_FILE_NAY"
```

Phải in ra đủ 12 tên: `install.mjs`, `team.mjs`, `deepseek-mcp.mjs`, `SKILL.md`, `fast-scout.md`, `lam-tiep.md` và 6 file `nexus-...`.

## 3. Cài

```
node "$HOME/Tools/orchestrator-ai/install.mjs" --lead {{ID}}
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
   $k = Read-Host "DeepSeek key" -AsSecureString; New-Item -ItemType Directory -Force "$HOME\.claude" | Out-Null; [IO.File]::WriteAllText("$HOME\.claude\.deepseek_key", [Net.NetworkCredential]::new("", $k).Password)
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

1. Mở cùng thư mục dự án trong các app cần dùng.
2. **Đặt tên chat thợ** trong các app làm thợ: tên bắt đầu bằng `team-<tên AI>`, viết hoa thường tùy ý, phía sau ghi gì cũng được.
   - Claude Code: `team-claude`
   - Codex: `team-codex`
   - Antigravity: `team-agy`

   Ví dụ `Team-agy`, `tEam-agy test`, `team-codex shop` đều được. Mở nhiều dự án cùng lúc thì thêm tên thư mục dự án phía sau (`team-codex shop`), chat đó được ưu tiên. Không cần chat thợ cho AI đang điều phối. Chat điều phối đặt tên gì cũng được.
3. Trong chat điều phối ({{LEAD}}), ở dự án đó, gõ "ae ơi", "anh em ơi", "điểm danh" hoặc "team của tôi đâu". Lần đầu, {{LEAD}} hỏi chốt nó làm điều phối dự án này, rồi cho bạn tích chọn AI làm thợ.
4. Giao việc cho {{LEAD}} như bình thường.

Lựa chọn lưu ở `.claude/team.json` của dự án. Chưa chọn thì chỉ AI điều phối làm. App nào không mở thì AI đó vắng và được bỏ qua. Gọi team ở AI không phải điều phối thì nó chỉ báo ai đang điều phối, không giao việc.

### Khi hết hạn mức

- **Codex:** bảng điểm danh tự ghi "tạm vắng" kèm giờ có lại.
- **Claude, Antigravity:** không có cách tự biết. Không thấy trả lời thì AI điều phối hỏi bạn. Bạn cũng có thể nói thẳng "Antigravity hết hạn mức rồi".
- **DeepSeek:** kiểm tra số dư mỗi lần điểm danh, dưới 0,5 USD (hoặc 3,5 CNY) thì ngừng giao việc.
- **AI điều phối:** ghi `HANDOFF.md` sau mỗi đợt việc. Khi nó hết hạn mức:
  - AI kia **đã cài** bản điều phối: mở dự án ở AI đó, gõ "đổi điều phối sang <tên AI>". Nó nhận `HANDOFF.md` và điều phối tiếp.
  - AI kia **chưa cài**: gõ "làm tiếp theo HANDOFF.md". Nó làm tiếp một mình, không giao việc cho ai.
  - Khi AI cũ có lại hạn mức, muốn trả quyền thì nói "đổi điều phối sang <tên AI cũ>" trong chat của nó.

## Giới hạn cần biết

- Các AI chỉ nói chuyện được với nhau trên cùng một máy.
- DeepSeek bị chặn bằng code nếu dự án chưa chọn. Các AI khác thì dựa vào việc AI điều phối làm theo skill.
- Tin nhắn giữa các chat không được xác thực. Đừng bật chế độ tự duyệt mọi quyền ở các chat thợ.
- Ui_Nexus_Agent ở đây là bản đã vá riêng. Đừng thay bằng bản trên GitHub của tác giả, sẽ mất phần vá.

## Gỡ

```
node "$HOME/Tools/orchestrator-ai/install.mjs" --uninstall
```

Lệnh này gỡ bản điều phối của mọi AI và gỡ cả Ui_Nexus_Agent khỏi ba app. Thư mục `~/Tools`, key DeepSeek và `team.json` của các dự án được giữ lại, muốn xóa thì hỏi người dùng.

---

# Script (không sửa phần dưới)
