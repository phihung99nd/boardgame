# Hướng Dẫn 05: Cách Giao Việc Cho AI Agent (Dựng Bộ Khung & Thêm Boardgame Mới)

Tài liệu này cung cấp sẵn **mẫu câu lệnh (Prompt)** để bạn sao chép và giao cho bất kỳ AI Agent nào (Antigravity, Claude Code, Cursor, Codex...). Bạn **không cần biết lập trình** — chỉ cần giao đúng quy trình và kiểm tra đúng 3 lệnh nghiệm thu ở cuối.

---

## Phần A: Quy trình giao AI Agent dựng Bộ Khung Lõi (Chia Để Trị)

Để các AI Agent không giẫm chân nhau, luôn tuân theo đúng 3 chặng từ file kế hoạch [2026-12-16-modular-boardgame-platform.md](../superpowers/plans/2026-12-16-modular-boardgame-platform.md):

1. **Chặng 1 (Bắt buộc làm đầu tiên):** Giao **Phase 0 (Task 1 → Task 3)** cho 1 AI Agent để dựng nền móng và khóa chặt hợp đồng `src/core/`.
2. **Chặng 2 (Có thể giao song song 3 AI Agent hoặc giao lần lượt từng gói):**
   - **Agent A:** Phase 1 (Task 4 & Task 5 — Supabase SQL, phiên làm việc, phòng chơi, chuyển Host).
   - **Agent B:** Phase 2 (Task 6 & Task 7 — Đồng bộ ván chơi `MatchController` & `BotRunner`).
   - **Agent C:** Phase 3 (Task 8, Task 9 & Task 10 — Registry tự động & toàn bộ giao diện).
3. **Chặng 3 (Chốt & Nghiệm thu):** Giao **Phase 4 (Task 11)** để tạo module kiểm chứng `_sandbox` và chạy toàn bộ test tích hợp.

### Mẫu câu lệnh giao 1 gói công việc (copy-paste)

```text
Hãy đọc kỹ 4 tài liệu nguồn chuẩn của dự án trước khi viết bất kỳ dòng code nào:
1. docs/PROJECT_CONTEXT.md (BẮT BUỘC — ngữ cảnh chung, đồ thị phụ thuộc & quy ước toàn dự án)
2. docs/superpowers/specs/2026-12-16-modular-boardgame-platform-design.md
3. docs/design-system/neo-brutalism-design-system.md (Neo-Brutalism, font tiếng Việt & 4 Theme)
4. docs/superpowers/plans/2026-12-16-modular-boardgame-platform.md

Nhiệm vụ của bạn: Chỉ triển khai đúng [GHI RÕ: Phase 0 (Task 1-3) / Phase 1 (Task 4-5) / Phase 2 (Task 6-7) / Phase 3 (Task 8-10) / Phase 4 (Task 11)].
- Tuân thủ tuyệt đối đồ thị phụ thuộc trong PROJECT_CONTEXT.md, chính xác tên file/chữ ký hàm trong mục Interfaces của từng Task và toàn bộ tokens Neo-Brutalism (không hard-code màu tĩnh).
- Không sửa các file ngoài phạm vi gói việc của bạn.
- Làm theo quy trình TDD (viết test trước → chạy fail → code → chạy pass).
- Trước khi báo xong, bắt buộc chạy `npm run typecheck`, `npm test` và `npm run build` và gửi lại kết quả thực tế.
```

---

## Phần B: Mẫu câu lệnh giao AI Agent THÊM MỘT BOARDGAME MỚI

Sau khi bộ khung đã hoàn thành, mỗi khi bạn muốn thêm một tựa game mới (ví dụ: *Cờ Ca-rô*, *Cờ Cá Ngựa*, *UNO*, *Cờ Tỷ Phú mini*...), hãy sao chép mẫu sau và điền vào phần trong ngoặc vuông `[...]`:

### Mẫu lệnh chuẩn cho game mới (hỗ trợ cả 2D và 3D)

```text
Hãy thêm một module boardgame mới vào hệ thống theo đúng kiến trúc module hóa.

1. Đọc trước (BẮT BUỘC để thống nhất hoàn toàn với dự án):
   - AGENTS.md
   - docs/PROJECT_CONTEXT.md
   - docs/design-system/neo-brutalism-design-system.md
   - docs/superpowers/specs/2026-12-16-modular-boardgame-platform-design.md (mục 6)
   - src/core/types/game-module.ts
   - tests/contract/game-module-contract.ts

2. Thông tin tựa game mới:
   - Tên thư mục & ID: src/games/[ten-game-khong-dau-viet-thuong, vd: co-ca-ngua]
   - Tên hiển thị: [VD: Cờ Cá Ngựa]
   - Số người chơi: [2 đến 4]
   - Kiểu hiển thị: [2D hoặc 3D — nếu chọn 3D thì đặt renderMode: '3d', bọc cảnh 3D trong `@/shared/ui/SafeThreeCanvas` và đọc màu từ `props.theme`]
   - Hỗ trợ Bot AI: [Có (mức Dễ & Thường) / Không]
   - Luật chơi chi tiết:
     [Mô tả luật chơi, điều kiện thắng, các nước đi hợp lệ, có ẩn thông tin nào trên tay không...]

3. Quy tắc BẮT BUỘC:
   - Toàn bộ mã nguồn game mới phải nằm trọn trong thư mục `src/games/[ten-game]/`.
   - TUYỆT ĐỐI KHÔNG sửa bất kỳ file nào trong `src/core/`, `src/shared/`, `src/platform/`, `src/registry/`, `src/app/` hay `supabase/`.
   - `engine.ts`, `bot.ts`, `manifest.ts` chỉ được viết bằng TypeScript thuần (chỉ import `@/core`): KHÔNG import React, Supabase, Three.js hay dùng `Math.random()` (phải dùng `createSeededRng` từ `@/core`).
   - UI (`ui.tsx`) tuân thủ Design System Neo-Brutalism: tái sử dụng `BrutalButton`, `BrutalCard`, `BrutalBadge` từ `@/shared/ui`, dùng semantic tokens (`bg-surface`, `text-ink`, `border-border`, `shadow-brutal`...) và màu ghế `props.theme.seatColors` — TUYỆT ĐỐI không hard-code màu nền/chữ tĩnh để tương thích cả 4 Theme (kể cả chế độ tối `midnight-arcade`).
   - Nếu là game 3D: chỉ import `three` / `@react-three/fiber` / `@react-three/drei` / `@/shared/ui/SafeThreeCanvas` bên trong `ui.tsx` (hoặc file con phục vụ cảnh 3D), đọc màu trực tiếp từ `props.theme` và không unmount `<Canvas>` khi đổi Theme.
   - Viết đầy đủ unit test cho luật chơi, bot và bắt buộc gọi `runGameModuleContractTests` trong `src/games/[ten-game]/__tests__/`.
   - Giao diện 100% tiếng Việt rõ dấu, chơi tốt trên cả máy tính lẫn điện thoại.

4. Nghiệm thu:
   - Chạy `npm run typecheck`, `npm test` và `npm run build` đến khi toàn bộ đều PASS trước khi hoàn tất.
```

---

## Phần C: Cách SỬA hoặc XÓA một boardgame an toàn

### Khi muốn SỬA một tựa game đã có
Giao cho AI Agent với câu lệnh ngắn gọn:
```text
Hãy đọc trước `docs/PROJECT_CONTEXT.md` và `docs/design-system/neo-brutalism-design-system.md`.
Sau đó sửa tựa game trong thư mục `src/games/[ten-game]/` theo yêu cầu sau: [mô tả chỗ muốn sửa].
Tuyệt đối chỉ chỉnh sửa các file bên trong `src/games/[ten-game]/`, giữ nguyên phong cách Neo-Brutalism đa chủ đề, cập nhật test tương ứng, rồi chạy `npm run typecheck`, `npm test`, `npm run build` để xác nhận không làm hỏng hệ thống.
```

### Khi muốn XÓA hẳn một tựa game (kể cả xóa game mẫu `_sandbox`)
Bạn **không cần gọi AI Agent** — tự làm trong 10 giây:
1. Mở VS Code → cột bên trái tìm thư mục `src/games/[ten-game]` (ví dụ `src/games/_sandbox`).
2. Chuột phải vào đúng thư mục đó → chọn **Delete (Xóa)**.
3. Mở Terminal (`Ctrl + ~`) chạy kiểm tra nhanh:
   ```powershell
   npm run typecheck
   npm test
   npm run build
   ```
4. Đẩy lên GitHub (`git add .`, `git commit -m "chore: xoa game"`, `git push`) → tựa game biến mất sạch sẽ khỏi danh mục mà không làm hỏng bất kỳ phần nào của trang web!

---

## Phần D: Bảng kiểm nghiệm thu 6 điểm cho chủ dự án (Không cần đọc code)

Mỗi khi AI Agent báo *"Em đã làm xong!"*, bạn chỉ cần kiểm tra nhanh 6 gạch đầu dòng này:

- [ ] **1. Phạm vi file sạch sẽ:** Khi thêm/sửa 1 game mới, AI Agent **chỉ** chạm vào thư mục `src/games/<ten-game>/` (không sửa lung tung phần lõi).
- [ ] **2. Cả 3 lệnh kiểm định đều xanh:** `npm run typecheck`, `npm test`, `npm run build` đều chạy không có lỗi đỏ.
- [ ] **3. Tự hiện trong Phòng chờ:** Chạy `npm run dev`, tạo phòng mới và thấy tựa game mới tự xuất hiện trong danh sách chọn game (có nhãn `3D` nếu là game 3D).
- [ ] **4. Chơi thử 2 tab + Bot mượt mà:** Mở 2 tab trình duyệt cùng vào 1 phòng, thêm 1 Bot (nếu game hỗ trợ), chơi trọn 1 ván tới màn hình kết quả rồi bấm **Về phòng chờ**.
- [ ] **5. Đổi 4 Theme & Dấu tiếng Việt chuẩn:** Bấm nút **Đổi Theme** qua cả 4 chủ đề (nhất là chế độ tối **Đêm Arcade**) ngay trong ván chơi — chữ tiếng Việt rõ dấu không vỡ font, không bị chữ tối chìm trên nền tối, không mất kết nối phòng.
- [ ] **6. Đẩy lên mạng không lỗi:** Chạy `git push` lên GitHub và kiểm tra trang web trên Vercel vẫn mở bình thường trên cả máy tính lẫn điện thoại.
