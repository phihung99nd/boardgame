# PROJECT CONTEXT — Nguồn Sự Thật Dùng Chung Cho Mọi AI Agent

> **BẮT BUỘC ĐỌC TRƯỚC KHI CODE:** Mọi AI Agent làm việc trên kho mã nguồn này — dù đang dựng phần lõi, sửa hạ tầng Supabase, dựng UI hay thêm một tựa boardgame mới — **bắt buộc đọc hết tài liệu này trước tiên** để đảm bảo toàn đội ngũ AI dùng chung một tư duy, một bộ từ vựng, một hệ thống thiết kế và một ranh giới kiến trúc duy nhất.

---

## 1. Dự án này là gì? (1 đoạn tóm tắt)

Nền tảng web chơi **boardgame multiplayer cho nhóm bạn 2–16 người/phòng** (tùy theo cấu hình từng tựa game), chạy **0 đồng trên Free Tier** (Supabase Free + Vercel Free), **không cần tài khoản/đăng nhập**. Trọng tâm là **kiến trúc module hóa cắm-là-chạy**: mỗi tựa boardgame nằm trọn trong 1 thư mục `src/games/<game-id>/` — có thể thêm, sửa, xóa độc lập mà không chạm vào mã nguồn lõi và không làm hỏng các tựa game khác. Hệ thống hỗ trợ Bot AI chạy theo luật/heuristic, hỗ trợ cả giao diện 2D lẫn 3D (Three.js), và áp dụng **Design System Neo-Brutalism tiếng Việt đa chủ đề (4 Theme)**.

---

## 2. Thứ bậc Tài liệu Nguồn (Single Source of Truth)

Khi có bất kỳ thắc mắc hay xung đột chi tiết nào giữa các file, tuân theo thứ tự ưu tiên từ cao xuống thấp sau:

1. **Bản tóm tắt cốt lõi (file này):** [`docs/PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md) — Luật chơi chung, ranh giới phụ thuộc và hằng số toàn cục.
2. **Thiết kế kiến trúc (Spec):** [`docs/superpowers/specs/2026-12-16-modular-boardgame-platform-design.md`](./superpowers/specs/2026-12-16-modular-boardgame-platform-design.md) — Toàn bộ luồng nghiệp vụ, hợp đồng `GameModule`, lược đồ DB & Realtime.
3. **Hệ thống thiết kế UI (Design System):** [`docs/design-system/neo-brutalism-design-system.md`](./design-system/neo-brutalism-design-system.md) — Neo-Brutalism, font tiếng Việt, 4 bảng màu Theme, component dùng chung & quy tắc 3D theme.
4. **Kế hoạch triển khai chia để trị (Plan):** [`docs/superpowers/plans/2026-12-16-modular-boardgame-platform.md`](./superpowers/plans/2026-12-16-modular-boardgame-platform.md) — Danh sách file chính xác, chữ ký hàm, phân chia 11 Task / 5 Phase và test bắt buộc.
5. **Hướng dẫn vận hành & giao việc AI:** [`docs/guides/`](./guides/) — Hướng dẫn cài đặt, Supabase, chạy local, deploy và prompt mẫu.

---

## 3. Ngăn xếp công nghệ chốt cứng (Locked Tech Stack)

| Lớp | Công nghệ bắt buộc | Ghi chú cứng |
|---|---|---|
| Ngôn ngữ & Build | TypeScript (`strict: true`), Vite, React 19, React Router v7 | Alias `@/*` → `./src/*`. |
| UI & Styling | Tailwind CSS, shadcn/ui, Lucide Icons, Zustand | Phong cách **Neo-Brutalism**, 4 Theme qua `[data-theme="..."]`. |
| Font tiếng Việt | `Space Grotesk` (Display) + `Be Vietnam Pro` (Body/UI) + `JetBrains Mono` (Mã phòng/Số) | Nạp từ Google Fonts có đầy đủ dấu tiếng Việt. |
| Đồ họa 3D tùy chọn | `three`, `@react-three/fiber@^9`, `@react-three/drei`, `@types/three` | Tách chunk `three-vendor`, chỉ tải khi vào game `renderMode: '3d'`. |
| Back-end & Realtime | `@supabase/supabase-js@^2` (Postgres + Presence + Broadcast) | Không dùng Supabase Auth; mọi ghi DB qua 15 RPC `SECURITY DEFINER`. |
| Kiểm thử | Vitest, React Testing Library, jsdom | Mọi thay đổi phải qua `npm run typecheck && npm test && npm run build`. |
| Deploy | Vercel Free Tier (`vercel.json` SPA rewrite) | Hỗ trợ thay thế Cloudflare Pages. |

---

## 4. Đồ thị Phụ thuộc Bất Biến (Strict Dependency Rules)

Đây là **luật kiến trúc quan trọng nhất** để nhiều AI Agent làm song song mà không làm rối codebase:

```text
src/core/          ──▶ Không phụ thuộc nội bộ (TypeScript thuần: types, THEMES, AVATARS, PRNG, validation)
                       (TUYỆT ĐỐI không import React, Supabase, Three.js)

src/shared/ui/     ──▶ Chỉ import React, Tailwind/shadcn, @/core
                       (SafeThreeCanvas.tsx là file riêng, KHÔNG re-export ở index.ts)

src/platform/      ──▶ Chỉ import @/core và @supabase/supabase-js
                       (Không import React UI, không import src/games/*)

src/registry/      ──▶ Import @/core và tự động quét ../games/* qua import.meta.glob

src/app/           ──▶ Import @/core, @/shared/ui, @/platform/*, @/registry/*
                       (TUYỆT ĐỐI không hard-code tên hay import trực tiếp 1 game cụ thể nào;
                        KHÔNG import SafeThreeCanvas hay three trực tiếp)

src/games/<id>/    ──▶
  • manifest.ts    ──▶ Chỉ import @/core (TUYỆT ĐỐI không React, Supabase, Three.js)
  • engine.ts      ──▶ Chỉ import @/core (TypeScript thuần, dùng createSeededRng, cấm Math.random)
  • bot.ts         ──▶ Chỉ import @/core và ./engine (TypeScript thuần, cấm Math.random)
  • ui.tsx         ──▶ Import React, @/core, @/shared/ui (và nếu 3D: three, @react-three/*,
                       @/shared/ui/SafeThreeCanvas). TUYỆT ĐỐI không import @/platform/* hay @/app/*.
```

---

## 5. Các Hằng Số & Quy Ước Toàn Dự Án (Không được tự ý đổi)

### 5.1. Ràng buộc phòng chơi & thời gian
- **Số ghế tối đa:** Linh hoạt theo `manifest.maxPlayers` của game đang chọn, hỗ trợ trong khoảng **`2..16`** (`seatIndex: 0 .. maxPlayers - 1`). Mọi game khai báo `minPlayers` và `maxPlayers` là số nguyên trong `2..16`.
- **Bảng chữ cái mã phòng (6 ký tự):** `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (loại bỏ `0, O, 1, I, L`).
- **Định danh phiên:**
  - `localStorage`: lưu `nickname` (tối đa 24 ký tự), `avatarId`, và `boardgame_theme_id`.
  - `sessionStorage`: lưu `{ sessionId, sessionSecret }` riêng theo từng Tab trình duyệt (hỗ trợ F5 vào lại đúng ghế + mở 4 tab tự test 4 người trên 1 máy).
- **Mốc thời gian cứng:**
  - Chuyển Chủ phòng khi mất Presence: **`4_000 ms`** (4 giây), người chơi thật online có `seatIndex` nhỏ nhất nhận quyền qua RPC nguyên tử `claim_host`.
  - Dọn ghế offline / chuyển thành Bot tạm giữa ván: **`30_000 ms`** (30 giây).
  - Heartbeat của Host: **`60_000 ms`** (60 giây).
  - Phòng công khai hiển thị trong danh sách: hoạt động trong **15 phút** gần nhất; tự dọn phòng rác quá **24 giờ**.
  - Độ trễ tự nhiên của Bot trên Host: **`600–1200 ms`**; timeout tối đa cho `chooseAction`: **`5_000 ms`**.
  - Giới hạn thời gian lượt người chơi thật (với game có `supportsBots: true`): **`30_000 ms`** (30 giây) — tính ngầm `20` giây đầu không hiện đồng hồ, hiển thị đếm ngược **`10` giây cuối** trên `GameShell`; hết giờ Host tự gọi `module.bot.chooseAction` (mức `easy`) đi thay để tránh treo bàn.
  - Chat phòng: tối đa **200 ký tự**, giới hạn **1 tin/giây**, giữ tối đa **50 tin** trong bộ nhớ RAM (không lưu DB); 6 biểu cảm nhanh: `👍 😂 😱 🔥 👏 😅`.

### 5.2. Xử lý sự cố & Rời phòng giữa ván
- **Thoát giữa ván (`leave_room` hoặc offline > 30s):**
  1. Nếu người rời là Host → chuyển quyền Host trước.
  2. Nếu còn 0 người thật → xóa phòng.
  3. Nếu game `supportsBots: true` → đổi ghế đó thành **Bot thay thế tạm** (`is_bot = true`, `is_temp_replacement = true`, `bot_difficulty = 'normal'`, tên `Tên cũ (Bot)`). Khi `return_to_lobby` sẽ tự động xóa sạch mọi ghế `is_temp_replacement = true`.
  4. Nếu game `supportsBots: false` → dừng ván, đưa phòng về `'lobby'` và xóa ghế người vừa rời.
- **Phòng chờ (`lobby`):** Tự động dọn ghế offline quá 30 giây (`evict_offline_seat`) **và** Host có nút `✕` mời/xóa thủ công bất kỳ ghế khách nào (`kick_seat` + `SEAT_KICKED`).
- **Cách ly lỗi:** Mọi `<GameBoard />` bọc trong `GameErrorBoundary`; mọi lời gọi `engine`/`bot` bọc `try/catch`; mọi game 3D bọc `SafeThreeCanvas`.

### 5.3. Quy ước Design System & Đa Chủ Đề
- **Ngôn ngữ giao diện:** 100% **tiếng Việt** tự nhiên, ngắn gọn, thân thiện.
- **4 Theme chuẩn (`ThemeId`):** `'sunburst'` (mặc định), `'mint-pop'`, `'cyber-berry'`, `'midnight-arcade'` (Dark Neo-Brutalism).
- **Quy tắc chống lệch màu:**
  - UI 2D luôn dùng semantic tokens (`bg-bg`, `bg-surface`, `text-ink`, `border-border`, `bg-primary`, `shadow-brutal`...) — **cấm** hard-code `bg-white` / `text-black` hay mã hex cố định cho nền/chữ.
  - UI 3D luôn đọc màu từ `props.theme` (`ThemePalette` truyền trong `GameBoardProps`) — đổi theme chỉ đổi màu trong scene, **không unmount `<Canvas>`**.
  - Màu phân biệt ghế theo `seatIndex` (`getSeatColor(theme, seatIndex)`): 4 màu chuẩn `theme.seatColors[0..3]` là Đỏ san hô `#FF6B6B`, Xanh dương `#38BDF8`, Xanh lá `#4ADE80`, Vàng `#FACC15`, và tự động mở rộng bảng màu phụ (`#A78BFA`, `#FB923C`, `#F472B6`, `#2DD4BF`) cho các phòng có từ 5 ghế trở lên.

### 5.4. Quy ước đặt tên (Naming Conventions)
- **Thư mục game & `manifest.id`:** `kebab-case` không dấu khớp regex `/^[a-z0-9_-]+$/` (VD: `co-ca-ngua`, `meo-no`, `_sandbox`). Tên thư mục **bắt buộc trùng khớp 100%** với `manifest.id`.
- **Tên file React Component:** `PascalCase.tsx` (VD: `LobbyView.tsx`, `BrutalButton.tsx`).
- **Tên file logic / service / store:** `kebab-case.ts` (VD: `match-controller.ts`, `game-registry.ts`), riêng Zustand hook dùng `useAppStore.ts`.
- **Tên hàm SQL RPC:** `snake_case` (đúng 15 hàm cố định trong `001_initial_schema.sql`), ánh xạ 1–1 sang `camelCase` trong `RoomService`.
- **Commit message:** Conventional Commits (`feat(core): ...`, `feat(ui): ...`, `fix(room): ...`, `test(contract): ...`, `docs: ...`).

---

## 6. Cổng Nghiệm Thu Bắt Buộc Trước Khi Mọi AI Agent Báo Hoàn Thành

Bất kỳ AI Agent nào trước khi kết thúc công việc đều phải chạy thành công đủ 3 lệnh sau và báo kết quả thực tế:

```powershell
npm run typecheck
npm test
npm run build
```

- Nếu là tác vụ thêm/sửa game trong `src/games/<id>/`: **bắt buộc** có file test gọi `runGameModuleContractTests(...)` và tuyệt đối **không có thay đổi nào ngoài thư mục `src/games/<id>/`**.
