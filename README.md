# Orchestrator AI

Một AI (Claude Code, Codex hoặc Antigravity) điều phối các AI còn lại và DeepSeek. Cài một lần cho cả máy, mỗi dự án tự chọn AI bằng câu "ae ơi", "điểm danh" hoặc "team của tôi đâu".

**Cài trên máy mới:** chọn AI điều phối, đưa file tương ứng cho AI đó và gõ "cài theo file này". Mỗi file chứa đủ mọi script, không cần tải repo này. Cài 2–3 file trên một máy được.

- Claude Code điều phối: [CAI-DAT-CLAUDE.md](CAI-DAT-CLAUDE.md)
- Codex điều phối: [CAI-DAT-CODEX.md](CAI-DAT-CODEX.md)
- Antigravity điều phối: [CAI-DAT-ANTIGRAVITY.md](CAI-DAT-ANTIGRAVITY.md)

## Sửa bộ cài

Sửa trong `src/` hoặc `huong-dan.md`, rồi:

```
node build.mjs
node --test test.mjs
```

Các file `CAI-DAT-*.md` được tạo tự động, đừng sửa tay. Test chạy trong thư mục tạm, không đụng cấu hình thật.

Không đưa API key vào repo này.
