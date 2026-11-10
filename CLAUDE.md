# TechNest: quy tắc làm việc

E-commerce đồ công nghệ, project CV fullstack. Spec: `docs/superpowers/specs/2026-11-10-technest-design.md`.
Trả lời người dùng bằng tiếng Việt.

## Quy trình mỗi chức năng (bắt buộc)

1. **Plan:** Claude viết `docs/plans/NN-<chức-năng>.md` theo skill `superpowers:writing-plans`, gồm phạm vi, file, migration, API contract, tiêu chí hoàn thành và test.
   Người dùng xem plan trước khi code.
2. **Code:** Claude giao cho Codex (skill `codex`), không tự viết phần code chính:
   ```bash
   codex exec --skip-git-repo-check -C "E:/New folder" -s workspace-write -o "<scratchpad>/codex-<task>.txt" "<yêu cầu tự đủ ý, trỏ tới file plan>" </dev/null 2>&1 | tail -5
   ```
   - Chạy nền (`run_in_background`), đọc kết quả từ file `-o`.
   - Sandbox của Codex không có mạng: Claude chạy trước mọi lệnh cần mạng (`npm install`, tải dependency Maven, generator), rồi bảo Codex dùng `./mvnw -o` và không chạy `next build`.
   - Nhắc Codex đọc `frontend/AGENTS.md` (Next.js 16 khác với những gì model đã học).
3. **Review:** Claude đọc `git diff`, chạy kiểm tra bên dưới. Sai thì tự sửa nhỏ hoặc gửi lại Codex kèm lỗi cụ thể. Báo cáo của Codex chưa phải bằng chứng.
4. **Commit:** người dùng đã cho phép Claude tự commit trong repo này (ghi đè quy tắc "không tự commit" của skill codex).
   - Mỗi chức năng một nhánh `feat/<tên>` tách từ `main`; merge `--no-ff` vào `main` khi mọi kiểm tra xanh.
   - Conventional Commits (`feat(cart): …`, `fix(order): …`, `test(…)`, `chore`, `docs`, `ci`), mỗi commit một bước có nghĩa, kèm trailer `Co-Authored-By`.
   - Chỉ push khi người dùng bảo.

## Kiểm tra

- Backend (cần Docker đang chạy): `cd backend && ./mvnw -q verify`
- Frontend: `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`
- DB dev: `docker compose up -d --wait db` (cổng 5434); backend chạy cổng 8081 vì 5432, 5433, 8080 đã có dịch vụ khác dùng trên máy dev

## Quy ước

- Schema chỉ đổi qua Flyway (`backend/src/main/resources/db/migration`), không sửa migration đã commit.
- Tiền lưu `bigint` VND; thời gian `timestamptz`, JVM chạy UTC.
- Backend chia package theo chức năng (`com.technest.<feature>`); lỗi trả `ProblemDetail`.
- Frontend gọi backend qua `/api/*` (rewrite trong `next.config.ts`); định dạng giá bằng `formatVnd` trong `@/lib/format`.
- Giao diện: dùng skill `ui-ux-pro-max` và `frontend-design`, theo token trong `docs/design-system.md`; không hard-code màu trong component.
- Secret chỉ ở `.env` (gitignore); thêm biến mới thì cập nhật `.env.example`.
