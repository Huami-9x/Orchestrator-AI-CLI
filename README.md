# Orchestrator AI

Một AI (Claude Code, Codex, Antigravity hoặc DeepSeek Harness) điều phối các AI còn lại và DeepSeek. Bạn chat trong app của AI điều phối; các AI thợ chạy ngầm bằng CLI chính chủ của chúng. Cài một lần cho cả máy, mỗi dự án gọi team bằng "ae ơi", "anh em ơi" hoặc "điểm danh" (đổi được), rồi tích chọn AI, model và mức suy nghĩ ngay trong chat. Team được nhớ theo dự án.

Bản cũ, các AI chat với nhau qua Ui_Nexus: [Huami-9x/Orchestrator-AI](https://github.com/Huami-9x/Orchestrator-AI).

**Cài trên máy mới:** đưa file [CAI-DAT.md](CAI-DAT.md) cho AI bất kỳ trên máy và gõ "cài theo file này". File chứa đủ mọi script, không cần tải repo này. Nó cài cho mọi app AI có trên máy; sau đó gọi team ở app nào thì AI của app đó điều phối. DeepSeek Harness chỉ điều phối, không làm thợ.

## Sửa bộ cài

Sửa trong `src/` hoặc `huong-dan.md`, rồi:

```
node build.mjs
node --test test.mjs
```

File `CAI-DAT.md` được tạo tự động, đừng sửa tay. Test chạy trong thư mục tạm, không đụng cấu hình thật.

Không đưa API key vào repo này.
