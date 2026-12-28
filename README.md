# Orchestrator AI

Một AI (Claude Code, Codex, Antigravity hoặc DeepSeek Harness) điều phối các AI còn lại và DeepSeek. Bạn chat trong app của AI điều phối; các AI thợ chạy ngầm bằng CLI chính chủ của chúng. Cài một lần cho cả máy, mỗi dự án gọi team bằng "ae ơi", "anh em ơi" hoặc "điểm danh" (đổi được), rồi tích chọn AI, model và mức suy nghĩ ngay trong chat. Team được nhớ theo dự án.

Bản cũ, các AI chat với nhau qua Ui_Nexus: [Huami-9x/Orchestrator-AI](https://github.com/Huami-9x/Orchestrator-AI).

**Cài trên máy mới:** chọn AI điều phối, đưa file tương ứng cho AI đó và gõ "cài theo file này". Mỗi file chứa đủ mọi script, không cần tải repo này. Cài nhiều file trên một máy được.

- Claude Code điều phối: [CAI-DAT-CLAUDE.md](CAI-DAT-CLAUDE.md)
- Codex điều phối: [CAI-DAT-CODEX.md](CAI-DAT-CODEX.md)
- Antigravity điều phối: [CAI-DAT-ANTIGRAVITY.md](CAI-DAT-ANTIGRAVITY.md)
- DeepSeek Harness điều phối: [CAI-DAT-DEEPSEEK.md](CAI-DAT-DEEPSEEK.md) (chỉ điều phối, không làm thợ)

## Sửa bộ cài

Sửa trong `src/` hoặc `huong-dan.md`, rồi:

```
node build.mjs
node --test test.mjs
```

Các file `CAI-DAT-*.md` được tạo tự động, đừng sửa tay. Test chạy trong thư mục tạm, không đụng cấu hình thật.

Không đưa API key vào repo này.
