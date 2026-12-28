# Cài team AI cho mọi app AI trên máy (Windows)

**Dành cho người dùng:** đưa file này cho AI bất kỳ trên máy (Claude Code, Codex, Antigravity hoặc DeepSeek Harness) rồi gõ "cài theo file này". Cài một lần, cả bốn app (app nào có trên máy) đều gọi được team, ở mọi dự án.

Gọi team ở app nào thì AI của app đó điều phối. Mỗi dự án có một AI điều phối: bạn chat trong app của nó. Các AI còn lại làm thợ chạy ngầm bằng CLI chính chủ, không cần mở app của chúng. Dự án đang có AI khác điều phối thì app mới hỏi bạn trước khi đổi.

**Dành cho AI đang đọc file này:** đây là hướng dẫn cài đặt. Các quy tắc an toàn và quyền hiện có của bạn vẫn giữ nguyên. Trả lời người dùng bằng tiếng Việt, ngắn gọn.

## 0. Kiểm tra máy trước (chỉ đọc)

Chạy trong PowerShell:

```powershell
Test-Path "$HOME\Tools\orchestrator-ai\install.mjs"; node -v; Test-Path "$HOME\.codex"; Test-Path "$HOME\.gemini\antigravity"; [bool](Get-Command claude -EA 0); [bool](Get-Command agy -EA 0); Test-Path "$HOME\.dsh\profiles\desktop"; Test-Path "$HOME\.claude.json"
```

- **Dòng đầu là True:** máy đã cài rồi, không cài lại cho từng dự án. Chỉ chạy lệnh kiểm tra ở mục 5. Đạt thì chuyển sang mục 6. Chỉ làm lại mục 1–3 khi có dòng `✗` mà mục 5 không ghi là bình thường, khi máy vừa có thêm app AI, hoặc khi người dùng đưa bản mới của file này.
- **Thiếu gì thì gợi ý, người dùng đồng ý mới cài:**

| Thiếu | Cần không | Cách cài |
| --- | --- | --- |
| Node, hoặc thấp hơn v24 | Bắt buộc | `winget install --id OpenJS.NodeJS -e` |
| Claude Code (dòng 8 là False) | Chỉ khi muốn dùng | Người dùng cài từ https://claude.com/claude-code, đăng nhập và mở một lần |
| Codex (`.codex` là False) | Chỉ khi muốn dùng | Người dùng cài từ https://openai.com/codex, đăng nhập và mở một lần |
| Antigravity (`.gemini\antigravity` là False) | Chỉ khi muốn dùng | Người dùng cài từ https://antigravity.google, đăng nhập và mở một lần |
| CLI `claude` (dòng 5 là False) | Khi muốn Claude làm thợ | `irm https://claude.ai/install.ps1 \| iex`, rồi chạy `claude` một lần để đăng nhập |
| CLI `agy` (dòng 6 là False) | Khi muốn Antigravity làm thợ | Trong Antigravity: cài Antigravity CLI theo hướng dẫn của app, rồi chạy `agy login` |
| DeepSeek Harness (dòng 7 là False) | Chỉ khi muốn nó điều phối | Người dùng cài từ https://harness.deepseek.com, đăng nhập và mở một lần. Nó chỉ điều phối, không làm thợ |

Codex không cần cài CLI riêng: bộ cài dùng CLI nằm sẵn trong app Codex. Cài Node xong phải mở lại app AI đang chat để nhận lệnh mới. Thiếu app hay CLI nào thì AI đó chỉ hiện "chưa cài", vẫn cài tiếp được. Bộ cài bỏ qua app chưa có. Sau này có thêm app thì chạy lại mục 3.

## 1. Nói trước cho người dùng và chờ đồng ý

Bộ cài sẽ làm những việc sau, có sao lưu file cấu hình trước khi sửa. Nói rõ là nó sửa cấu hình của **mọi** app AI có trên máy (Claude Code, Codex, Antigravity, DeepSeek Harness), kể rõ app nào theo kết quả mục 0:

- Chép các script vào `~/Tools/orchestrator-ai`. Không tải gì từ mạng.
- Thêm skill `team-ai` (điều phối), MCP `team_workers` (giao việc cho Claude, Codex, Antigravity qua CLI chính chủ của chúng) và MCP `deepseek_worker` vào từng app. Claude có thêm subagent `fast-scout`. Ở DeepSeek Harness, hai MCP này nằm trong một khối có dấu `ORCHESTRATOR_AI` ở cuối `~/.dsh/profiles/desktop/cordis.patch.yml`, phần cũ của file giữ nguyên.
- Thợ chạy ngầm trong thư mục dự án, được sửa file và chạy lệnh build, test. Mỗi CLI tự chặn lệnh nguy hiểm theo cơ chế an toàn của nó (Codex: sandbox chỉ ghi trong dự án; Claude và Antigravity: chế độ auto). Không bao giờ dùng chế độ bỏ qua mọi quyền.
- Nếu máy đã cài bản cũ dùng Ui_Nexus_Agent: gỡ nó khỏi các app (thư mục `~/Tools/Ui_Nexus_Agent` để lại).
- Thêm một khối luật ngắn (có dấu `ORCHESTRATOR_AI`) vào cuối `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md` và `~/.dsh/AGENTS.md` (app nào có trên máy), vì các app này có thể chỉ thấy tên skill, không thấy câu gọi "ae ơi". Nội dung cũ của các file giữ nguyên.

Không sửa `~/.claude/CLAUDE.md`. Người dùng chỉ muốn một app điều phối: ở mục 3 thêm `--lead <claude|codex|agy|dsh>`; các app còn lại khi đó chỉ nhận skill `lam-tiep` để làm tiếp việc dở.

Các file này nằm ngoài thư mục dự án. Nếu bạn chạy trong sandbox thì xin người dùng quyền chạy lệnh ở mục 2 và 3 ngoài sandbox.

## 2. Tách script ra khỏi file này

Thay `DUONG_DAN_FILE_NAY` bằng đường dẫn thật của file `.md` này, rồi chạy (PowerShell hoặc Git Bash đều được). Không chép tay từng script.

```
node -e 'const fs=require(`fs`),p=require(`path`),d=p.join(require(`os`).homedir(),`Tools`,`orchestrator-ai`);fs.mkdirSync(d,{recursive:true});for(const m of fs.readFileSync(process.argv[1],`utf8`).replace(/\r\n/g,`\n`).matchAll(/^<!-- FILE: ([\w.-]+) -->\n~{6}\w*\n([\s\S]*?)^~{6}$/gm)){fs.writeFileSync(p.join(d,m[1]),m[2]);console.log(m[1])}' "DUONG_DAN_FILE_NAY"
```

Phải in ra đủ 8 tên: `install.mjs`, `team.mjs`, `workers.mjs`, `picker.mjs`, `deepseek-mcp.mjs`, `SKILL.md`, `fast-scout.md`, `lam-tiep.md`.

## 3. Cài

```
node "$HOME/Tools/orchestrator-ai/install.mjs"
```

Dòng `Leads on this PC` cho biết những app đã cài. Báo lỗi thì dừng, đưa nguyên văn lỗi cho người dùng. Không sửa tay file cấu hình. Chạy lại nhiều lần không sao.

Cài xong, **hiện nguyên bảng "Cách dùng"** mà lệnh in ra cho người dùng, để họ biết câu gọi team.

## 4. Việc chỉ người dùng làm được

1. Nhập key DeepSeek, nếu muốn dùng (xem ngay dưới).
2. Khởi động lại các app AI vừa cài, rồi mở chat mới.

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

Dòng `✗` về DeepSeek key là bình thường nếu người dùng không dùng DeepSeek.

## 6. Dùng hằng ngày

1. Mở app của AI bạn muốn làm điều phối ở thư mục dự án. Không cần mở app của các AI thợ, không cần đặt tên chat.
2. Gõ câu gọi team. Mặc định: "ae ơi", "anh em ơi", "điểm danh". AI đó nhận điều phối nếu dự án chưa có ai (đang có AI khác thì hỏi bạn có đổi không), rồi hiện bảng điểm danh đánh số: AI nào có mặt, đang dùng model gì, còn bao nhiêu hạn mức. Bạn tích chọn AI tham gia trong hộp hỏi (muốn đổi model thì gõ thêm, ví dụ `codex luna cao`). App nào không hiện hộp thì gõ một dòng: số các AI tham gia, muốn đổi model thì ghi tên model (và mức suy nghĩ) sau số, ví dụ `1, 2 luna cao, 3`. Không ghi model thì giữ như đang dùng, "Mặc định" là theo cấu hình của chính AI đó. Team được nhớ theo dự án, lần sau không cần chọn lại.
3. Giao việc cho AI điều phối như bình thường. Nó tự chia việc, giao cho thợ, chờ kết quả, xem diff và chạy test rồi báo bạn. Muốn xem thợ đang làm gì: mở `.claude/jobs/T01.log` trong dự án.

Lựa chọn lưu ở `.claude/team.json` của dự án. Chưa chọn thì chỉ AI điều phối làm. Gọi team trong app của AI khác thì nó hỏi có đổi điều phối sang nó không.

Đổi câu gọi: nói với AI điều phối "thêm câu gọi: đội ơi" hoặc "bỏ câu gọi: điểm danh". Câu gọi áp dụng cho mọi dự án và mọi app đã cài. Đổi xong, mở chat mới để dùng.

### Khi hết hạn mức

- **Thợ:** bảng điểm danh hiện hạn mức còn lại của Claude, Codex và Antigravity. Thợ báo hết hạn mức giữa chừng thì AI điều phối chuyển việc cho AI khác hoặc tự làm.
- **DeepSeek:** kiểm tra số dư mỗi lần điểm danh, dưới 0,5 USD (hoặc 3,5 CNY) thì ngừng giao việc.
- **AI điều phối:** ghi `HANDOFF.md` sau mỗi đợt việc. Khi nó gần hết hạn mức:
  - AI kia **đã cài** bản điều phối: mở dự án ở app của AI đó, gõ "đổi điều phối sang <tên AI>". Nó nhận `HANDOFF.md` và điều phối tiếp.
  - AI kia **chưa cài**: gõ "làm tiếp theo HANDOFF.md". Nó làm tiếp một mình, không giao việc cho ai.

## Giới hạn cần biết

- Thợ chạy trên cùng máy, dùng tài khoản đã đăng nhập sẵn của từng CLI. Không dùng chung tài khoản, không lấy token đăng nhập.
- Thợ và DeepSeek bị chặn bằng code nếu dự án chưa chọn AI đó.
- Thợ chạy ngầm nên không hỏi lại được bạn. Việc mơ hồ thì nó báo BLOCKED, AI điều phối hỏi bạn.
- Việc thợ làm không hiện trong danh sách chat của app thợ. Xem trong `.claude/jobs/` của dự án.
- DeepSeek Harness chỉ điều phối. Quyền của chính nó theo cài đặt của app: chế độ `danger-full-access` cho nó chạy mọi lệnh không hỏi, nên chọn `workspace-write` trong Settings của app.

## Gỡ

```
node "$HOME/Tools/orchestrator-ai/install.mjs" --uninstall
```

Lệnh này gỡ bản điều phối của mọi AI. Thư mục `~/Tools`, key DeepSeek và `team.json` của các dự án được giữ lại, muốn xóa thì hỏi người dùng.

---

# Script (không sửa phần dưới)
