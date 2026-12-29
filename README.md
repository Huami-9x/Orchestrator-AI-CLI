# Orchestrator AI — Bản Hybrid (CLI + Desktop)

> **Bạn đang ở nhánh `desktop-workers` (Phần 2 — Bản Hybrid CLI + Desktop).**
> Repo này chia làm **2 phần** trên 2 nhánh để bạn chọn đúng bản mình cần:
>
> | Phần | Nhánh | Tác dụng | Tải file cài đặt |
> | :--- | :--- | :--- | :--- |
> | **Phần 1: Bản CLI thuần** | [`main`](https://github.com/Huami-9x/Orchestrator-AI-CLI/tree/main) | Gọn nhẹ, chỉ chạy thợ ngầm qua CLI chính chủ (`claude`, `codex`, `agy`). Phù hợp cho lập trình thuần túy. | [CAI-DAT.md (CLI thuần)](https://github.com/Huami-9x/Orchestrator-AI-CLI/blob/main/CAI-DAT.md) |
> | **Phần 2: Bản Hybrid (CLI + Desktop)** *(đang xem)* | [`desktop-workers`](https://github.com/Huami-9x/Orchestrator-AI-CLI/tree/desktop-workers) | Giữ nguyên toàn bộ chế độ CLI thuần **+ bổ sung chế độ `desktop`** (`che_do="desktop"`, `thu_muc_xuat`) cho các việc cần công cụ tích hợp sẵn (xuất tài nguyên/ảnh với `agy --add-dir`, nạp MCP desktop với `claude --mcp-config`, tự liệt kê `tep_xuat`). | [CAI-DAT.md (Hybrid Desktop)](https://github.com/Huami-9x/Orchestrator-AI-CLI/blob/desktop-workers/CAI-DAT.md) |
>
> Bản cũ (các AI chat với nhau qua Ui_Nexus): [Huami-9x/Orchestrator-AI](https://github.com/Huami-9x/Orchestrator-AI).

---

## Tác dụng của bản Hybrid (`desktop-workers`)

- **Giữ nguyên 100% luồng CLI:** Một AI (Claude Code, Codex, Antigravity hoặc DeepSeek Harness) điều phối các AI còn lại và DeepSeek. Gọi team bằng `"ae ơi"`, `"anh em ơi"`, `"điểm danh"` (đổi được), chọn AI/model/mức suy nghĩ ngay trong chat, nhớ theo từng dự án.
- **Thêm chế độ `desktop` (`che_do="desktop"` + `thu_muc_xuat`):**
  - **Antigravity (`agy`):** Cấp quyền thư mục xuất nằm trong dự án qua `--add-dir <thu_muc_xuat>` để thợ lưu tài nguyên tạo ra (ảnh, file xuất...) trực tiếp vào dự án.
  - **Claude Code (`claude`):** Hỗ trợ nạp thêm cấu hình MCP desktop qua biến môi trường `ORCHESTRATOR_CLAUDE_MCP_CONFIG` (`--mcp-config`).
  - **An toàn đường dẫn & theo dõi đầu ra:** Tự kiểm tra `thu_muc_xuat` nằm trong dự án (chặn `..`, symlink trỏ ra ngoài, `.git`, `.claude`, trùng file có sẵn) và tự đối chiếu thư mục trước/sau khi chạy để trả danh sách `tep_xuat` trong `xem_viec`.

## Hướng dẫn cài đặt

1. Tải file [CAI-DAT.md](CAI-DAT.md) của nhánh `desktop-workers`.
2. Đưa file này cho AI bất kỳ trên máy (Claude Code, Codex, Antigravity hoặc DeepSeek Harness) và gõ: **`cài theo file này`**.
3. Khởi động lại các app AI đã cài.

File `CAI-DAT.md` đã chứa đủ mọi script, không cần tải cả repo. DeepSeek Harness chỉ điều phối, không làm thợ.

## Hướng dẫn sử dụng nhanh

- **Gọi team / đổi team:** gõ `"ae ơi"`, `"anh em ơi"`, `"điểm danh"` hoặc `"đổi team"`.
- **Giao việc code bình thường (mặc định `cli`):** nhờ điều phối viên giao việc như cũ (chạy ngầm, không cần mở app thợ).
- **Giao việc cần công cụ tích hợp / xuất tài nguyên (`desktop`):** điều phối viên gọi `giao_viec` với `che_do="desktop"` và `thu_muc_xuat="assets/generated"` (ví dụ). Sau khi xong, `xem_viec` trả thêm danh sách tệp mới tạo trong `tep_xuat`.
- **Dùng thêm MCP của Claude Desktop cho thợ `claude` (tùy chọn):** đặt biến môi trường `ORCHESTRATOR_CLAUDE_MCP_CONFIG` trỏ tới file JSON cấu hình MCP (ví dụ `%APPDATA%\Claude\claude_desktop_config.json`).

## Sửa bộ cài

Sửa trong `src/` hoặc `huong-dan.md`, rồi:

```bash
node build.mjs
node --test test.mjs
```

File `CAI-DAT.md` được tạo tự động, đừng sửa tay. Test chạy trong thư mục tạm, không đụng cấu hình thật. Không đưa API key vào repo này.
