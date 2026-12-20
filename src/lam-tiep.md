---
name: lam-tiep
description: Nhận bàn giao từ AI điều phối và làm tiếp việc dang dở. Dùng khi người dùng nói "làm tiếp", "tiếp tục việc của Claude" trong dự án có file HANDOFF.md.
---

# Làm tiếp việc của AI điều phối

AI điều phối của dự án (xem `lead` trong `.claude/team.json`) tạm nghỉ vì hết hạn mức hoặc hết phiên. Bạn làm tiếp trong dự án đang mở.

1. Đọc `HANDOFF.md`, `TASKS.md` và chạy `git status --short`. Không quét lại cả dự án. Không có `HANDOFF.md` thì hỏi người dùng muốn làm tiếp việc gì.
2. Nói một dòng bạn sẽ làm việc nào, rồi làm từ việc `[/]` đang dở hoặc `[ ]` kế tiếp.
   - Việc `[/]` đang giao cho AI khác: hỏi người dùng trước, AI đó có thể vẫn đang sửa file.
3. Giữ phạm vi `Files:` và chạy lệnh `Done:` của từng việc. Đạt mới đánh `[x]`.
4. Không giao việc cho AI khác và không sửa `.claude/team.json`. Các quy tắc và quyền sẵn có của bạn vẫn áp dụng.
5. Khi dừng, cập nhật `TASKS.md` và `HANDOFF.md` (dưới 80 dòng) để AI điều phối nhận lại.
