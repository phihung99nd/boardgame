# Trung Tâm Tài Liệu — Nền Tảng Web Boardgame Multiplayer (2–16 Người)

Chào mừng bạn đến với kho tài liệu thiết kế, Design System, kế hoạch triển khai và hướng dẫn vận hành cho nền tảng web boardgame multiplayer module hóa.

---

## Lộ trình đọc dành cho Chủ Dự Án (Không chuyên kỹ thuật)

Nếu bạn muốn nắm tổng quan, xem phong cách giao diện, tự cài đặt máy, cấu hình miễn phí và đưa web lên mạng, hãy đọc theo đúng thứ tự sau:

1. **Hiểu tổng thể hệ thống & Giao diện:**
   - [Bản Tóm Tắt Cốt Lõi Dự Án (`PROJECT_CONTEXT.md`)](./PROJECT_CONTEXT.md) — Tóm tắt ngắn gọn nhất về toàn bộ dự án và các quy ước chung.
   - [Tài Liệu Thiết Kế Tổng Thể (Design Spec)](./superpowers/specs/2026-12-16-modular-boardgame-platform-design.md)
   - [Design System Neo-Brutalism Đa Chủ Đề (Tiếng Việt)](./design-system/neo-brutalism-design-system.md) — Phong cách UI, font tiếng Việt & 4 Theme màu sắc.
2. **Chuẩn bị máy & Cấu hình dịch vụ miễn phí (làm 1 lần):**
   - [Hướng Dẫn 01: Cài Đặt Công Cụ Từ Con Số 0 (Node.js, Git, VS Code)](./guides/01-cai-dat-tu-con-so-0.md)
   - [Hướng Dẫn 02: Tạo & Cấu Hình Supabase Miễn Phí Từng Click](./guides/02-cau-hinh-supabase.md)
3. **Chạy thử & Đưa trang web lên mạng:**
   - [Hướng Dẫn 03: Chạy Thử Local & Tự Test 4 Người Chơi Trên 1 Máy](./guides/03-chay-local-va-tu-test.md)
   - [Hướng Dẫn 04: Đưa Trang Web Lên Mạng Miễn Phí Với GitHub & Vercel](./guides/04-deploy-len-mang.md)
4. **Điều phối AI Agent dựng hệ thống & thêm game mới:**
   - [Hướng Dẫn 05: Mẫu Câu Lệnh Giao Việc Cho AI Agent (Dựng Khung, Thêm/Sửa/Xóa Game 2D & 3D)](./guides/05-them-boardgame-moi-bang-ai.md)

---

## Lộ trình đọc BẮT BUỘC dành cho mọi AI Coding Agent

Để đảm bảo mọi AI Agent có **cùng một cách hiểu và thống nhất 100% codebase**, mọi Agent trước khi viết mã nguồn **bắt buộc** đọc theo thứ tự ưu tiên sau:

1. [**`docs/PROJECT_CONTEXT.md`**](./PROJECT_CONTEXT.md) — **Nguồn sự thật dùng chung:** Tầm nhìn, Tech Stack chốt cứng, Đồ thị phụ thuộc bất biến giữa 5 lớp (`core`, `shared/ui`, `platform`, `registry`, `app`, `games`), hằng số thời gian & quy ước đặt tên.
2. [**`docs/superpowers/specs/2026-12-16-modular-boardgame-platform-design.md`**](./superpowers/specs/2026-12-16-modular-boardgame-platform-design.md) — Thiết kế kiến trúc chi tiết, hợp đồng `GameModule`, lược đồ Supabase 2 bảng + 15 RPC, giao thức Realtime & Bot AI.
3. [**`docs/design-system/neo-brutalism-design-system.md`**](./design-system/neo-brutalism-design-system.md) — Hệ thống thiết kế **Neo-Brutalism**, bộ font tiếng Việt (`Space Grotesk` + `Be Vietnam Pro` + `JetBrains Mono`), 4 Theme màu sắc (`sunburst`, `mint-pop`, `cyber-berry`, `midnight-arcade`), component dùng chung ở `src/shared/ui/` và cách đồng bộ theme cho game 3D.
4. [**`docs/superpowers/plans/2026-12-16-modular-boardgame-platform.md`**](./superpowers/plans/2026-12-16-modular-boardgame-platform.md) — Kế hoạch chia để trị 11 Task / 5 Phase, chữ ký hàm `Interfaces`, danh sách `Review Focus` và các bước TDD.
5. Sau khi Phase 0 hoàn tất, luôn đọc thêm file `AGENTS.md` ở thư mục gốc dự án.
