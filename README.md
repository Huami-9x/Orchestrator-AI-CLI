# Orchestrator AI

Claude Code điều phối Codex, Antigravity và DeepSeek. Cài một lần cho cả máy, mỗi dự án tự chọn AI bằng câu "ae ơi", "điểm danh" hoặc "team của tôi đâu".

**Cài trên máy mới:** đưa [CAI-DAT-TEAM-AI.md](CAI-DAT-TEAM-AI.md) cho Claude Code và gõ "cài theo file này". File đó chứa đủ mọi script, không cần tải repo này.

## Sửa bộ cài

Sửa trong `src/` hoặc `huong-dan.md`, rồi:

```
node build.mjs
node --test test.mjs
```

`CAI-DAT-TEAM-AI.md` được tạo tự động, đừng sửa tay. Test chạy trong thư mục tạm, không đụng cấu hình thật.

Không đưa API key vào repo này.
