# Orchestrator AI — Bản CLI thuần

> **Bạn đang ở nhánh `main` (Phần 1 — Bản CLI thuần).**
> Repo này chia làm **2 phần** trên 2 nhánh để bạn chọn đúng bản mình cần:
>
> | Phần | Nhánh | Tác dụng | Tải file cài đặt |
> | :--- | :--- | :--- | :--- |
> | **Phần 1: Bản CLI thuần** *(đang xem)* | [`main`](https://github.com/Huami-9x/Orchestrator-AI-CLI/tree/main) | Gọn nhẹ, chỉ chạy thợ ngầm qua CLI chính chủ (`claude`, `codex`, `agy`). Phù hợp cho lập trình thuần túy. | [CAI-DAT.md (CLI thuần)](https://github.com/Huami-9x/Orchestrator-AI-CLI/blob/main/CAI-DAT.md) |
> | **Phần 2: Bản Hybrid (CLI + Desktop)** | [`desktop-workers`](https://github.com/Huami-9x/Orchestrator-AI-CLI/tree/desktop-workers) | Giữ nguyên toàn bộ bản CLI thuần **+ bổ sung chế độ `desktop`** (`che_do="desktop"`, `thu_muc_xuat`) cho các việc cần công cụ tích hợp sẵn (xuất tài nguyên/ảnh với `agy --add-dir`, nạp MCP desktop với `claude --mcp-config`, tự liệt kê `tep_xuat`). | [CAI-DAT.md (Hybrid Desktop)](https://github.com/Huami-9x/Orchestrator-AI-CLI/blob/desktop-workers/CAI-DAT.md) |
>
> Bản cũ (các AI chat với nhau qua Ui_Nexus): [Huami-9x/Orchestrator-AI](https://github.com/Huami-9x/Orchestrator-AI).

---

## Tác dụng của bản CLI thuần (`main`)

Một AI (**Claude Code**, **Codex**, **Antigravity** hoặc **DeepSeek Harness**) điều phối các AI còn lại và DeepSeek. Bạn chat trong app của AI điều phối; các AI thợ chạy ngầm hoàn toàn bằng CLI chính chủ của chúng, không cần mở app thợ. Cài một lần cho cả máy, team và model được nhớ riêng theo từng dự án.

## Hướng dẫn cài đặt

1. Tải file [CAI-DAT.md](CAI-DAT.md) của nhánh `main`.
2. Đưa file này cho AI bất kỳ trên máy (Claude Code, Codex, Antigravity hoặc DeepSeek Harness) và gõ: **`cài theo file này`**.
3. Khởi động lại các app AI đã cài.

File `CAI-DAT.md` đã chứa đủ mọi script, không cần tải cả repo. DeepSeek Harness chỉ điều phối, không làm thợ.

## Hướng dẫn sử dụng nhanh

- **Gọi team / điểm danh:** gõ `"ae ơi"`, `"anh em ơi"` hoặc `"điểm danh"` (đổi được bằng `"thêm câu gọi: ..."`, `"bỏ câu gọi: ..."`).
- **Chọn / đổi team & model:** tích chọn AI, model và mức suy nghĩ ngay trong chat (`"đổi team"`).
- **Giao việc & làm tiếp:** giao việc trực tiếp cho AI khác; dùng `"làm tiếp"` để tiếp tục phiên dở theo `HANDOFF.md`; dùng `"đổi điều phối sang <AI>"` khi AI điều phối hết hạn mức.

## Sửa bộ cài

Sửa trong `src/` hoặc `huong-dan.md`, rồi:

```bash
node build.mjs
node --test test.mjs
```

File `CAI-DAT.md` được tạo tự động, đừng sửa tay. Test chạy trong thư mục tạm, không đụng cấu hình thật. Không đưa API key vào repo này.
