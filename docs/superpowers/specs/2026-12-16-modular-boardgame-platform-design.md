# Tài Liệu Thiết Kế: Nền Tảng Web Boardgame Multiplayer Module Hóa (Core Platform)

- **Ngày tạo:** 2026-12-16
- **Trạng thái:** Bản hoàn chỉnh — đã đồng bộ Design System Neo-Brutalism & Project Context
- **Tài liệu liên quan bắt buộc đọc cùng:**
  - [PROJECT_CONTEXT.md](../../PROJECT_CONTEXT.md) — Tóm tắt cốt lõi, luật phụ thuộc & quy ước toàn dự án cho mọi AI Agent.
  - [neo-brutalism-design-system.md](../../design-system/neo-brutalism-design-system.md) — Hệ thống thiết kế UI Neo-Brutalism, font tiếng Việt & 4 Theme màu sắc.
- **Phạm vi:** Bộ khung hệ thống tổng thể (Core Platform) — **chưa triển khai tựa boardgame thương mại/cụ thể nào** ở giai đoạn này.
- **Đối tượng đọc tài liệu:**
  1. Chủ dự án (không chuyên sâu kỹ thuật) — để duyệt phạm vi, trải nghiệm và các quyết định lớn.
  2. Các AI Coding Agent — để lập kế hoạch chia để trị và triển khai từng gói công việc độc lập mà không cần đoán mò.

---

## 1. Mục tiêu & Lý do xây dựng (Intent & Why)

Xây dựng một nền tảng web chơi boardgame multiplayer nhẹ, miễn phí vận hành, phục vụ **nhóm bạn 2–4 người mỗi phòng** ở giai đoạn demo.

Điểm cốt lõi của dự án không phải là làm một tựa game đơn lẻ, mà là **dựng trước một bộ khung hệ thống (Core Platform) chuẩn hóa theo kiến trúc module hóa**:
- Mỗi tựa boardgame nằm trọn trong **một thư mục riêng biệt**.
- Có thể **thêm, sửa hoặc xóa** bất kỳ tựa game nào mà **không cần chỉnh sửa mã nguồn phần lõi** và **không làm hỏng các game khác hay hệ thống phòng chơi**.
- Được thiết kế tối ưu cho quy trình **giao việc chia để trị cho nhiều AI agent**: ranh giới giữa phần lõi, hạ tầng mạng và module game được khóa chặt bằng hợp đồng TypeScript và bộ kiểm thử tự động.
- Đi kèm bộ **tài liệu hướng dẫn từng bước cho người không biết gì về kỹ thuật** (từ cài công cụ, tạo tài khoản dịch vụ miễn phí, chạy thử trên máy cá nhân đến đưa trang web lên mạng).

---

## 2. Mục tiêu, Ngoài phạm vi & Điều tối kỵ

### 2.1. Mục tiêu (Goals)
1. **Vào chơi tức thì không rào cản:** Không cần đăng ký/đăng nhập tài khoản. Người chơi chỉ cần nhập **tên hiển thị (nickname)** và chọn **avatar** để phân biệt nhau trong phòng.
2. **Quản lý phòng đầy đủ:**
   - **Tạo phòng** với 2 chế độ: *Công khai* (hiện ở trang Tìm phòng) hoặc *Riêng tư* (chỉ vào bằng mã phòng hoặc link mời).
   - **Tìm phòng:** Xem danh sách các phòng công khai đang mở, còn chỗ trống và còn hoạt động; vào phòng nhanh bằng **mã phòng 6 ký tự** hoặc **đường dẫn mời**.
   - **Phòng chờ (Lobby):** Tối đa 4 ghế (người thật + Bot). Chủ phòng chọn tựa game từ danh mục, tùy chỉnh thiết lập của game (nếu có), thêm/xóa Bot; mọi người bấm *Sẵn sàng* để vào ván. Chơi xong quay lại phòng chờ để chơi tiếp hoặc đổi sang tựa game khác mà không cần tạo phòng mới.
3. **Kiến trúc Module Game cắm-là-chạy (Plug-and-Play):**
   - Bộ khung tự động phát hiện toàn bộ game nằm trong `src/games/<game-id>/`.
   - Thêm game = tạo 1 thư mục theo chuẩn; xóa game = xóa đúng thư mục đó.
   - Phần luật chơi và Bot viết bằng TypeScript thuần, tách biệt hoàn toàn với React và Supabase.
4. **Bot AI chạy theo luật/heuristic cho nhóm thiếu người:**
   - Hỗ trợ tùy chọn theo từng game (`supportsBots: true/false`).
   - Chủ phòng có thể thêm Bot vào các ghế trống ở phòng chờ với độ khó (ví dụ: *Dễ*, *Thường*).
   - Bot chạy trên máy Chủ phòng với độ trễ tự nhiên (`600ms–1200ms`), sử dụng giao diện hàm bất đồng bộ (`async`) để mở rộng được trong tương lai.
5. **Độ bền kết nối & Tiện ích cơ bản:**
   - Người chơi rớt mạng hoặc tải lại trang (`F5`) tự động kết nối lại đúng ghế và nhận trạng thái bàn chơi mới nhất.
   - Nếu Chủ phòng thoát hoặc rớt mạng, hệ thống tự động bầu Chủ phòng mới tiếp quản ván chơi và Bot.
   - Chat chữ và biểu cảm nhanh trong phòng; giao diện tiếng Việt; hiển thị tốt trên cả máy tính lẫn điện thoại.
6. **Vận hành 0 đồng trên Free Tier:** Sử dụng Supabase Free Tier (Postgres + Realtime) kết hợp hosting tĩnh miễn phí (Vercel hoặc Cloudflare Pages).
7. **Tài liệu "không cần biết tech":** Bao gồm trọn bộ hướng dẫn Markdown cài đặt, cấu hình Supabase, chạy local (kèm cách tự test nhiều người trên 1 máy), deploy lên mạng, và quy trình giao việc cho AI Agent thêm tựa game mới.

### 2.2. Ngoài phạm vi giai đoạn này (Non-Goals)
- Không làm hệ thống tài khoản, mật khẩu, hồ sơ lâu dài, danh sách bạn bè, bảng xếp hạng hay lưu lịch sử ván đấu cũ.
- Không làm chống gian lận mức server (anti-cheat chống người chơi mở DevTools soi dữ liệu mạng với game ẩn bài).
- Không tối ưu cho game hành động thời gian thực 60fps (vật lý liên tục, phản xạ từng mili-giây).
- Không tích hợp Bot gọi LLM API trả phí (chỉ chuẩn bị sẵn chữ ký hàm `async`).
- Không làm chế độ Khán giả (Spectator) hay gọi thoại/video tích hợp.
- Không lập trình tựa boardgame cụ thể nào (như UNO, Cờ Tỷ Phú, Cờ Cá Ngựa...) trong giai đoạn dựng bộ khung này — chỉ tạo **1 module kiểm chứng tối giản (`_sandbox`)** để xác minh bộ khung hoạt động trơn tru.

### 2.3. Điều tối kỵ (Anti-Goals)
- Thêm hoặc xóa một tựa game mà phải sửa nhiều file rải rác trong phần lõi hoặc phải chạy lại SQL migration.
- Lỗi runtime bên trong giao diện/logic của một tựa game làm trắng toàn bộ trang web hoặc khóa chết phòng khiến người chơi không quay lại được phòng chờ.
- Nhiều máy trong phòng cùng chạy Bot khiến Bot gửi trùng nước đi, hoặc mất Host khiến ván đấu treo vĩnh viễn.
- Module game phụ thuộc trực tiếp vào Supabase SDK hoặc tầng mạng (làm AI agent khó code game mới và khó nâng cấp lên server sau này).
- Tài liệu cài đặt/deploy bỏ qua bước nhỏ hoặc dùng toàn thuật ngữ kỹ thuật khiến người không rành tech không tự làm theo được.

---

## 3. Ràng buộc hệ thống (Constraints)

| Hạng mục | Ràng buộc | Hệ quả thiết kế |
|---|---|---|
| Số người chơi | Tối đa **4 ghế/phòng** (người + bot) | Tải mạng rất nhỏ; bố cục UI tối ưu sẵn cho 2–4 người chơi trên cả desktop và mobile. |
| Hạ tầng Free Tier | **Supabase Free Tier** (500MB DB, 200 kết nối Realtime đồng thời, 2 triệu Broadcast messages/tháng, tự tạm dừng sau 7 ngày không hoạt động) + **Vercel / Cloudflare Pages Free** | Không ghi tin nhắn chat, hiệu ứng hover hay sự kiện vụn vào Postgres; chỉ ghi DB cho vòng đời phòng và bản chụp (snapshot) sau mỗi nước đi hợp lệ. Có cơ chế tự lọc & dọn phòng hết hạn để không phình DB. |
| Quy trình phát triển | **Nhiều AI Agent làm việc chia để trị** | Phải đóng băng sớm hợp đồng dữ liệu ở `src/core/` và có bộ kiểm thử hợp đồng tự động (contract tests) để các gói công việc phát triển độc lập mà ghép lại vẫn khớp. |
| Đối tượng vận hành | Chủ dự án **không chuyên kỹ thuật** | Quy trình cấu hình Supabase tối giản (chỉ dán 1 file SQL chạy 1 lần, không cần cấu hình Auth phức tạp), lệnh chạy gọn, hướng dẫn cài đặt & deploy chi tiết từng click chuột. |

---

## 4. Các phương án kiến trúc đã cân nhắc (Approaches)

Trước khi chốt thiết kế, 3 phương án thực tế đã được so sánh:

1. **Phương án 1 — React SPA (Vite) + Supabase Hybrid *(Đã chọn)***
   - *Mô tả:* Front-end SPA tĩnh (React + TypeScript + Vite + Tailwind + shadcn/ui) kết hợp Supabase Postgres (lưu phòng & snapshot ván chơi) và Supabase Realtime (Presence + Broadcast). Logic game & Bot chạy bằng TypeScript thuần trên máy Host.
   - *Ưu điểm:* 1 codebase duy nhất cực thân thiện với AI agent; mỗi game nằm gọn trong 1 thư mục tự động nạp; nhẹ cho Supabase Free Tier; độ trễ thấp; không có cold-start backend; dễ dàng tách phần `engine.ts` đưa lên server về sau nếu cần chống gian lận.
   - *Nhược điểm:* Dự án Supabase Free tạm dừng nếu 7 ngày không có truy cập (bật lại bằng 1 click); cần xử lý chặt cơ chế chuyển Host khi Host rớt mạng.
2. **Phương án 2 — Next.js Full-stack + Supabase Postgres**
   - *Mô tả:* Mọi hành động đi qua Next.js Server Actions / API Routes ghi Postgres rồi đồng bộ qua Realtime.
   - *Đánh đổi:* Có sẵn server-authoritative nhưng độ trễ cao hơn, tốn nhiều lượt ghi DB, khó làm nhịp trễ tự nhiên cho vòng lặp Bot chạy trên Serverless Function, và AI agent dễ vướng lỗi ranh giới Server/Client Component.
3. **Phương án 3 — React SPA + Cloudflare Workers & Durable Objects**
   - *Mô tả:* Monorepo có server WebSocket giữ trạng thái phòng trên RAM bằng Durable Objects.
   - *Đánh đổi:* Chuẩn multiplayer nhất nhưng không dùng Supabase; cấu hình monorepo và triển khai 2 môi trường chạy phức tạp hơn đáng kể cho giai đoạn demo và cho người không chuyên kỹ thuật.

**Quyết định:** Chọn **Phương án 1** theo thống nhất của chủ dự án vì cân bằng tốt nhất giữa chi phí 0 đồng, trải nghiệm demo 2–4 người có Bot heuristic, khả năng cắm-rút module cho AI agent và độ đơn giản khi tự cài đặt/deploy.

---

## 5. Thiết kế tổng thể hệ thống

### 5.1. Ngăn xếp công nghệ (Tech Stack — *Đề xuất của kiến trúc sư*)
- **Ngôn ngữ:** TypeScript (`strict: true`).
- **Front-end:** React 19 + Vite + React Router.
- **Giao diện (UI) & Design System:** Tailwind CSS + shadcn/ui + Lucide Icons tuân thủ chặt [Design System Neo-Brutalism](../../design-system/neo-brutalism-design-system.md): viền đậm, bóng đổ cứng, hiệu ứng nhấn xúc giác, bộ font tương thích 100% dấu tiếng Việt (`Space Grotesk` + `Be Vietnam Pro` + `JetBrains Mono`) và hỗ trợ chuyển đổi trực tiếp giữa **4 Theme màu sắc** (`sunburst`, `mint-pop`, `cyber-berry`, `midnight-arcade`) lưu ở `localStorage`.
- **Đồ họa 3D tùy chọn (cho các module game 3D):** `three` + `@react-three/fiber` (v9 tương thích React 19) + `@react-three/drei` + `@types/three`. Các thư viện này chỉ được tách chunk tự động (code-splitting) và tải khi người chơi vào một tựa game 3D — không làm nặng Trang chủ, Phòng chờ hay các game 2D.
- **Quản lý trạng thái ứng dụng:** Zustand (gọn nhẹ, dễ kiểm thử, tránh boilerplate).
- **Back-end & Realtime:** Supabase (`@supabase/supabase-js`) gồm Postgres + Realtime (Presence & Broadcast).
- **Kiểm thử & Chất lượng mã:** Vitest + React Testing Library + ESLint + Prettier.
- **Triển khai (Deploy):** Vercel Free Tier (kết nối GitHub tự động deploy, có sẵn hướng dẫn cho người không rành tech; có ghi chú thay thế bằng Cloudflare Pages).

### 5.2. Luồng trải nghiệm người dùng (User Flows)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. TRANG CHỦ (/)                                                        │
│    • Nhập Nickname + Chọn Avatar (bộ 12–16 avatar có sẵn)               │
│    • 3 lối vào: [Tạo phòng] | [Tìm phòng công khai] | [Nhập mã 6 ký tự] │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 2. PHÒNG CHỜ — LOBBY (/room/:code)                                      │
│    • Hiển thị Mã phòng + nút Sao chép Link mời + Trạng thái Công khai   │
│    • 4 Ghế (tối đa): Người chơi (Avatar, Tên, Huy hiệu Host, Sẵn sàng)  │
│      hoặc Bot (Huy hiệu BOT, Độ khó) hoặc Ghế trống (+ Thêm Bot)        │
│    • Danh mục Game (Host chọn game từ các module tự động phát hiện)     │
│    • Khu vực Thiết lập riêng của game (nếu game có config)              │
│    • Khung Chat nhanh & Biểu cảm                                        │
│    • Nút [Sẵn sàng] (Khách) / [Bắt đầu ván] (Host khi đủ minPlayers)    │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ (Host bấm Bắt đầu)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 3. BÀN CHƠI — MATCH SHELL (/room/:code, status = 'playing')             │
│    • Thanh trên cùng (do Core quản lý): Tên game, Ghế người chơi & lượt │
│      hiện tại, trạng thái kết nối, nút Chat/Biểu cảm, nút [Về phòng chờ]│
│      (Host) / [Rời phòng]                                               │
│    • Vùng trung tâm (bọc trong GameErrorBoundary):                      │
│      Component <GameBoard /> của đúng module game đang chơi             │
│    • Khi kết thúc ván: Hiện bảng kết quả chuẩn hóa (hoặc của game) +    │
│      nút [Chơi lại] / [Về phòng chờ để đổi game] (do Host điều khiển)   │
└─────────────────────────────────────────────────────────────────────────┘
```

### 5.3. Danh tính phiên không cần tài khoản (*Đề xuất của kiến trúc sư*)
Để **không cần cấu hình Supabase Auth** (giảm bước cài đặt cho người không rành tech) **và** cho phép một người mở 2–4 tab trên cùng một trình duyệt để tự test multiplayer dễ dàng:
- **Hồ sơ tiện lợi (`localStorage`):** Lưu `nickname` và `avatarId` mặc định để lần sau mở web không phải chọn lại.
- **Định danh phiên theo Tab (`sessionStorage`):** Mỗi tab trình duyệt tự sinh một cặp `{ sessionId: UUID, sessionSecret: UUID }` lưu trong `sessionStorage`.
  - Khi người chơi tải lại trang (`F5`) hoặc rớt mạng rồi vào lại đúng tab đó, `sessionId` vẫn giữ nguyên nên hệ thống tự nhận diện và khôi phục đúng ghế.
  - Khi mở thêm tab mới để tự test 2–4 người chơi trên cùng máy, tab mới có `sessionId` riêng nên đóng vai người chơi khác hoàn toàn độc lập.
  - Mọi thao tác ghi nhạy cảm lên Postgres (tạo phòng, cập nhật trạng thái ván chơi, chuyển Host, đổi game, xóa ghế) đi qua các hàm **Supabase Postgres RPC (`SECURITY DEFINER`)** xác thực `sessionId` + `sessionSecret` đối chiếu với bảng ghế, đảm bảo người ở phòng khác không thể phá dữ liệu phòng này mà vẫn không cần màn hình đăng nhập.

---

## 6. Kiến trúc Module Hóa cho Boardgame (Game Module SDK)

Đây là phần quan trọng nhất của toàn bộ hệ thống. Mọi AI agent về sau sẽ làm việc dựa trên hợp đồng này.

### 6.1. Cấu trúc thư mục dự án

```text
boardgame/
├── docs/
│   ├── README.md                 # Mục lục trung tâm cho Chủ dự án & AI Agent
│   ├── PROJECT_CONTEXT.md        # [BẮT BUỘC ĐỌC] Ngữ cảnh cốt lõi & quy ước chung cho mọi AI Agent
│   ├── design-system/
│   │   └── neo-brutalism-design-system.md  # Hệ thống thiết kế Neo-Brutalism, font VN & 4 Theme
│   ├── superpowers/              # Tài liệu thiết kế & kế hoạch triển khai
│   └── guides/                   # Bộ hướng dẫn cho người không rành tech + hướng dẫn AI thêm game
│       ├── 01-cai-dat-tu-con-so-0.md
│       ├── 02-cau-hinh-supabase.md
│       ├── 03-chay-local-va-tu-test.md
│       ├── 04-deploy-len-mang.md
│       └── 05-them-boardgame-moi-bang-ai.md
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql  # 1 file SQL duy nhất chạy trên Supabase SQL Editor
├── src/
│   ├── core/                     # [ĐÓNG BĂNG SỚM] Toàn bộ interface & kiểu dữ liệu lõi (TS thuần)
│   │   ├── types/
│   │   │   ├── player.ts         # PlayerProfile, Seat, AvatarId
│   │   │   ├── room.ts           # Room, RoomStatus, ChatMessage, Reaction
│   │   │   ├── game-module.ts    # GameManifest, GameEngine, GameBot, GameModule, GameBoardProps
│   │   │   └── protocol.ts       # Các gói tin Broadcast & Transport interface
│   │   ├── theme.ts              # ThemeId, ThemePalette, 4 bộ màu THEMES, seatColors
│   │   ├── avatars.ts            # Danh sách 12–16 avatar dựng sẵn (SVG/Emoji)
│   │   ├── rng.ts                # PRNG có seed (Mulberry32)
│   │   └── validation.ts         # Hàm kiểm tra hợp lệ manifest, nickname & room code
│   ├── shared/
│   │   └── ui/                   # Component Neo-Brutalism dùng chung cho cả app & games
│   │       ├── BrutalButton.tsx, BrutalCard.tsx, BrutalBadge.tsx, BrutalInput.tsx, BrutalModal.tsx
│   │       ├── index.ts          # Chỉ xuất component 2D (KHÔNG re-export SafeThreeCanvas)
│   │       └── SafeThreeCanvas.tsx  # Component bọc 3D riêng biệt (chỉ game 3D import trực tiếp)
│   ├── platform/                 # Lớp hạ tầng (Supabase, Realtime, Host Election, Bot Runner)
│   │   ├── supabase/             # Client + gọi RPC
│   │   ├── room/                 # RoomService, Presence, HostMigration, Reconnect
│   │   ├── match/                # MatchController, ActionDispatcher, SnapshotSync
│   │   ├── bot/                  # BotRunner (chỉ chạy trên Host)
│   │   └── profile/              # Quản lý localStorage (nickname/avatar/theme) + sessionStorage (tab)
│   ├── registry/                 # Tự động quét & quản lý danh mục Game Module
│   │   └── game-registry.ts      # Dùng Vite import.meta.glob tự nạp manifest & lazy-load module
│   ├── app/                      # Giao diện vỏ ứng dụng (Pages + Shared Shell Components)
│   │   ├── pages/                # HomePage, BrowseRoomsPage, RoomPage
│   │   ├── components/           # ThemeSwitcher, AvatarPicker, LobbyView, GameShell, GameErrorBoundary, RoomChat
│   │   └── store/                # Zustand stores
│   └── games/                    # [KHU VỰC CẮM MODULE GAME] Mỗi game = 1 thư mục độc lập
│       └── _sandbox/             # Module kiểm chứng siêu tối giản (có thể xóa bất cứ lúc nào)
│           ├── manifest.ts       # Khai báo thông tin game (eager loaded)
│           ├── engine.ts         # Luật chơi TypeScript thuần (không import React/Supabase)
│           ├── bot.ts            # Bot heuristic TypeScript thuần (tùy chọn)
│           ├── ui.tsx            # Giao diện bàn chơi React
│           ├── index.ts          # Kết nối manifest + engine + bot + ui thành GameModule
│           └── __tests__/        # Unit test & chạy bộ Game Contract Test Suite
├── tests/
│   └── contract/
│       └── game-module-contract.ts # Hàm kiểm thử dùng chung cho MỌI module game mới
└── AGENTS.md                     # Quy tắc ngắn gọn đặt ở gốc repo cho mọi AI agent đọc trước khi code
```

### 6.2. Cơ chế Tự động phát hiện (Auto-Discovery Registry)
- `src/registry/game-registry.ts` sử dụng 2 dòng `import.meta.glob` của Vite:
  1. `import.meta.glob('../games/*/manifest.ts', { eager: true })` → Nạp ngay thông tin hiển thị (tên, mô tả, số người, `supportsBots`, ảnh đại diện) cho trang chủ và phòng chờ với dung lượng siêu nhẹ.
  2. `import.meta.glob('../games/*/index.ts', { eager: false })` → Chỉ tải (lazy-load) mã nguồn logic + giao diện của game khi phòng thực sự chọn hoặc bắt đầu chơi game đó.
- **Khung hiển thị cho game 3D (`renderMode: '3d'`):** `GameShell` cấp cho `<GameBoard />` một khung hiển thị tràn vùng trung tâm có kích thước xác định (`w-full h-full overflow-hidden`, chặn cuộn trang ngoài ý muốn khi xoay camera bằng chuột/cảm ứng) để `<Canvas>` của Three.js hoạt động ổn định trên cả máy tính lẫn điện thoại.
- **Quy tắc an toàn:**
  - Nếu 1 thư mục có `manifest` không hợp lệ (ví dụ `minPlayers < 2`, `maxPlayers > 16`, trùng `id`), Registry ghi cảnh báo và bỏ qua game lỗi đó thay vì làm sập ứng dụng.
  - Nếu đang có phòng lưu `selected_game_id` của một game vừa bị xóa khỏi thư mục `src/games/`, giao diện Phòng chờ tự nhận biết game không còn tồn tại và đưa về trạng thái *"Chưa chọn game"* để Host chọn game khác mà không crash.
  - **Không có danh sách game hard-code ở bất kỳ đâu trong `src/app/` hay `src/platform/`.**

### 6.3. Hợp đồng `GameModule` (Giao diện chuẩn cho mọi tựa game)

Mỗi thư mục game xuất ra một đối tượng tuân thủ `GameModule<TState, TAction, TConfig>`:

```ts
export type BotDifficulty = 'easy' | 'normal';

export interface GameManifest<TConfig = Record<string, unknown>> {
  id: string;                      // Trùng tên thư mục, chỉ gồm [a-z0-9-_]
  name: string;                    // Tên hiển thị tiếng Việt
  shortDescription: string;        // Mô tả ngắn 1–2 câu
  rulesSummary: string[];          // 3–5 gạch đầu dòng luật cơ bản hiển thị trong phòng chờ
  minPlayers: number;              // Số người tối thiểu (2..16)
  maxPlayers: number;              // Số người tối đa (2..16)
  estimatedMinutes: number;        // Thời lượng ước tính
  tags: string[];                  // VD: ['chiến thuật', 'thẻ bài', 'vui nhộn']
  supportsBots: boolean;           // true -> Lobby hiện nút "+ Thêm Bot"
  botDifficulties?: BotDifficulty[];
  renderMode?: '2d' | '3d';        // Mặc định '2d'; nếu '3d' hiển thị nhãn 3D ở Lobby & cấp viewport tràn khung
  defaultConfig: TConfig;          // Cấu hình mặc định của game
  isInternalDemo?: boolean;        // Đánh dấu module _sandbox kiểm chứng (ẩn/hiện có nhãn "Demo")
}

export interface GamePlayer {
  seatId: string;
  seatIndex: number;               // 0 .. maxPlayers - 1
  displayName: string;
  avatarId: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
}

export interface GamePhaseStatus {
  status: 'playing' | 'finished';
  /** Danh sách seatId được phép hành động ở trạng thái hiện tại.
   *  - Game theo lượt: mảng có 1 phần tử [currentSeatId]
   *  - Game chọn đồng thời theo pha: mảng nhiều phần tử [seatA, seatB, ...] */
  activeSeatIds: string[];
  winnerSeatIds?: string[];        // Rỗng nếu hòa
  resultSummary?: string;          // Tóm tắt kết quả ngắn gọn (tiếng Việt)
}

export interface GameEngine<TState, TAction, TConfig = Record<string, unknown>> {
  /** Khởi tạo trạng thái ván mới. Phải thuần túy & xác định (deterministic) dựa trên rngSeed. */
  createInitialState(params: {
    players: GamePlayer[];
    config: TConfig;
    rngSeed: number;
  }): TState;

  /** Kiểm tra nước đi có hợp lệ không. Không được sửa đổi (mutate) state. */
  validateAction(
    state: TState,
    action: TAction,
    actorSeatId: string
  ): { valid: true } | { valid: false; reason: string };

  /** Áp dụng nước đi và trả về state mới (immutable, serialize được sang JSON). */
  applyAction(state: TState, action: TAction, actorSeatId: string): TState;

  /** Cho bộ khung & Bot Runner biết ai đang tới lượt và ván đã kết thúc chưa. */
  getPhaseStatus(state: TState): GamePhaseStatus;

  /** Tùy chọn: lọc trạng thái hiển thị cho từng góc nhìn người chơi (ẩn bài người khác trên UI). */
  getPlayerView?(state: TState, viewerSeatId: string): TState;
}

export interface GameBotAdapter<TState, TAction> {
  /** Chọn nước đi cho Bot. Khai báo async để sau này dễ mở rộng thuật toán nặng hoặc LLM. */
  chooseAction(params: {
    state: TState;
    botSeatId: string;
    difficulty: BotDifficulty;
    rngSeed: number;
    signal: AbortSignal;
  }): Promise<TAction | null>;
}

export interface GameBoardProps<TState, TAction, TConfig = Record<string, unknown>> {
  state: TState;                   // Đã đi qua getPlayerView (nếu game có định nghĩa)
  players: GamePlayer[];
  mySeatId: string;
  phaseStatus: GamePhaseStatus;
  config: TConfig;
  isHost: boolean;
  /** Bảng màu của Theme Neo-Brutalism hiện tại (để cả game 2D & 3D đồng bộ màu mà không import src/app). */
  theme: ThemePalette;
  /** Gửi nước đi lên bộ khung; trả về Promise biết được nước đi được chấp nhận hay bị từ chối. */
  dispatchAction: (action: TAction) => Promise<{ ok: boolean; reason?: string }>;
}

export interface GameModule<TState = unknown, TAction = unknown, TConfig = Record<string, unknown>> {
  manifest: GameManifest<TConfig>;
  engine: GameEngine<TState, TAction, TConfig>;
  bot?: GameBotAdapter<TState, TAction>;
  BoardComponent: React.ComponentType<GameBoardProps<TState, TAction, TConfig>>;
  /** Tùy chọn: giao diện cho Host chỉnh luật phụ trong phòng chờ */
  ConfigEditor?: React.ComponentType<{
    config: TConfig;
    onChange: (next: TConfig) => void;
    disabled: boolean;
  }>;
}
```

**Lưu ý quan trọng về tính tương lai (Future-proofing):**
- `TState` và `TAction` **bắt buộc thuần JSON-serializable** (không chứa `Date`, `Map`, `Set`, hàm hay class instance) để truyền qua Broadcast và lưu snapshot vào `jsonb` của Postgres không bị mất dữ liệu.
- `engine.ts` và `bot.ts` **bắt buộc dùng bộ sinh số ngẫu nhiên theo seed (PRNG có sẵn trong `src/core/rng.ts`)** thay vì `Math.random()`, giúp tái hiện lỗi dễ dàng và kiểm thử tự động 100% ổn định.
- **Ranh giới 3D nghiêm ngặt:** `three`, `@react-three/fiber`, `@react-three/drei` **chỉ được phép import trong `ui.tsx`** (và các file dựng cảnh 3D phụ của riêng module game đó), **tuyệt đối không import trong `engine.ts`, `bot.ts` hay `manifest.ts`**. Nhờ vậy bộ kiểm thử luật game/bot chạy siêu nhanh trên Node mà không cần GPU/WebGL, và trang chủ không bao giờ phải tải thư viện 3D.
- Vì `engine.ts` có sẵn `getPlayerView` và không phụ thuộc trình duyệt, nếu về sau muốn nâng cấp lên Server-Authoritative chống gian lận, chỉ cần đưa lớp `MatchController` lên server mà **không phải sửa mã nguồn bất kỳ tựa game nào**.

### 6.4. Cách ly lỗi (Fault Isolation) & An toàn WebGL (3D)
- `<GameBoard />` luôn được bọc bên trong `GameErrorBoundary` của `GameShell`.
- Cung cấp sẵn component bọc `SafeThreeCanvas` (tại `src/shared/ui/SafeThreeCanvas.tsx` — tách riêng không re-export chung để giữ tách chunk `three-vendor`) cho các game 3D dùng chung: tự kiểm tra trình duyệt có hỗ trợ WebGL hay không, lắng nghe sự kiện `webglcontextlost` để hiện thông báo thân thiện (thay vì màn hình đen trắng), và tự động giải phóng tài nguyên GPU khi người chơi bấm **Về phòng chờ** hoặc đổi game (tránh chạm giới hạn số WebGL context của trình duyệt).
- Mọi lời gọi `validateAction`, `applyAction`, `getPhaseStatus`, `getPlayerView`, `bot.chooseAction` trong `MatchController` và `BotRunner` đều nằm trong khối `try / catch`.
- Nếu xảy ra lỗi runtime bên trong một game module:
  - Giao diện hiện khung báo lỗi rõ ràng kèm tên game và nút **"Quay lại phòng chờ"** (Host bấm kéo toàn bộ phòng về Lobby; người chơi khác có thể rời phòng hoặc chờ Host đưa về Lobby).
  - Không làm sập toàn trang, không mất kết nối phòng và không ảnh hưởng các game khác.

---

## 7. Thiết kế Dữ liệu & Đồng bộ Multiplayer (Supabase Hybrid)

### 7.1. Lược đồ Cơ sở dữ liệu (Postgres — 2 bảng chính)

1. **Bảng `rooms`:**
   - `id` (`uuid`, PK)
   - `code` (`text`, UNIQUE, 6 ký tự in hoa dễ đọc như `A7K9M2` — loại bỏ `0/O/1/I/L` tránh đọc nhầm)
   - `name` (`text`, tên phòng, tối đa 40 ký tự)
   - `is_public` (`boolean`, mặc định `true`)
   - `status` (`text`, `'lobby' | 'playing'`)
   - `host_seat_id` (`uuid`, ghế đang giữ quyền Chủ phòng)
   - `selected_game_id` (`text`, nullable)
   - `game_config` (`jsonb`, mặc định `'{}'`)
   - `game_state` (`jsonb`, nullable — lưu bản chụp trạng thái bàn chơi mới nhất)
   - `state_version` (`integer`, mặc định `0` — tăng lên 1 sau mỗi nước đi hợp lệ)
   - `max_players` (`integer`, mặc định `4`, ràng buộc `2..16`, tự động đồng bộ theo `manifest.maxPlayers` của game được chọn)
   - `created_at`, `updated_at`, `last_active_at` (`timestamptz`)

2. **Bảng `room_seats`:**
   - `id` (`uuid`, PK)
   - `room_id` (`uuid`, FK → `rooms.id` ON DELETE CASCADE)
   - `seat_index` (`integer`, `0..15`, UNIQUE theo `(room_id, seat_index)`)
   - `session_id` (`text`, nullable cho Bot)
   - `session_secret_hash` (`text`, nullable cho Bot — không bao giờ trả về client khi truy vấn danh sách ghế!)
   - `is_bot` (`boolean`, mặc định `false`)
   - `is_temp_replacement` (`boolean`, mặc định `false` — đánh dấu Bot thay thế tạm khi có người thoát giữa ván, sẽ tự xóa khi quay về Lobby)
   - `bot_difficulty` (`text`, nullable: `'easy' | 'normal'`)
   - `display_name` (`text`, tối đa 24 ký tự)
   - `avatar_id` (`text`)
   - `is_ready` (`boolean`, mặc định `false`; Bot luôn `true`)
   - `joined_at` (`timestamptz`)

3. **Bảo mật dữ liệu (RLS + RPC):**
   - Bật RLS trên cả 2 bảng. Client chỉ có quyền `SELECT` trực tiếp trên các cột công khai (hoặc qua View `public_room_seats` ẩn hoàn toàn `session_secret_hash` và `session_id`).
   - Mọi thao tác ghi đều đi qua tập hàm Postgres RPC (`SECURITY DEFINER`) xác thực `session_id` + `session_secret` và kiểm tra vai trò (Host vs Thành viên):
     - `create_room(...)`
     - `join_room_by_code(...)` (hỗ trợ cả vào mới lẫn nhận lại ghế cũ khi reconnect cùng `session_id`)
     - `leave_room(...)` (khi ở `'lobby'`: xóa ghế, chuyển Host nếu Host rời, xóa phòng nếu hết người thật; khi ở `'playing'`: chuyển Host trước nếu Host rời, xóa phòng nếu hết người thật, còn lại thì nếu game hỗ trợ Bot → chuyển ghế đó thành Bot thay thế tạm mức `'normal'` với `is_temp_replacement = true`, nếu game không hỗ trợ Bot → tự dừng ván đưa phòng về `'lobby'` và xóa ghế người rời)
     - `kick_seat(room_id, host_seat_id, secret, target_seat_id)` (chỉ Host ở `'lobby'`: mời/xóa thủ công một ghế khách bất kỳ)
     - `evict_offline_seat(room_id, host_seat_id, secret, target_seat_id)` (chỉ Host: dọn ghế mất kết nối quá 30 giây — ở `'lobby'` thì xóa ghế; ở `'playing'` thì áp dụng đúng luật thoát giữa ván như `leave_room`)
     - `toggle_ready(...)`
     - `update_lobby_settings(...)` (chỉ Host: đổi game, sửa `game_config`, đổi Công khai/Riêng tư; khi đổi game sang game không hỗ trợ bot hoặc `maxPlayers` nhỏ hơn số ghế hiện tại → tự điều chỉnh/xóa bot thừa hợp lý)
     - `add_bot(...)` / `remove_bot(...)` (chỉ Host)
     - `start_match(...)` / `return_to_lobby(...)` (chỉ Host; `return_to_lobby` tự động xóa toàn bộ ghế có `is_temp_replacement = true` và đặt lại `is_ready = false` cho người thật)
     - `persist_game_snapshot(room_id, host_seat_id, secret, expected_version, next_state, next_version)` (chỉ Host, kiểm tra chống ghi đè bằng `expected_version` — optimistic concurrency)
     - `claim_host(room_id, claimant_seat_id, secret, expected_old_host_id)` (nguyên tử: chỉ đúng 1 người giành được quyền Host nếu Host cũ rớt mạng)
     - `heartbeat_room(...)` (Host cập nhật `last_active_at` mỗi 60 giây)
     - `list_public_rooms()` (chỉ trả về phòng công khai ở trạng thái `'lobby'`, còn chỗ trống và hoạt động trong 15 phút gần nhất; đồng thời có thể dọn phòng chết quá 24 giờ để giữ DB luôn gọn).

### 7.2. Giao thức Realtime & Đồng bộ (Supabase Channel `room:<room_id>`)

| Kênh / Sự kiện | Chiều gửi | Mục đích & Hành vi |
|---|---|---|
| **Presence** | Hai chiều (Supabase quản lý) | Theo dõi danh sách `seatId` đang kết nối thực tế; hiện chấm xanh/xám trên từng ghế. |
| `ROOM_SYNC` | Host → Cả phòng | Báo phòng chờ thay đổi (ai vào/ra, sẵn sàng, đổi game, thêm/xóa bot, bắt đầu ván, về Lobby, ván bị dừng do người thoát) để các máy tải lại trạng thái mới nhất tức thì. |
| `SEAT_KICKED` | Host → Ghế bị mời ra | Báo cho máy khách biết mình vừa bị Chủ phòng mời ra khỏi phòng chờ để tự điều hướng về Trang chủ kèm thông báo nhẹ. |
| `PLAYER_ACTION` | Khách → Host | Gửi nước đi `{ actionId, actorSeatId, payload, clientStateVersion }`. |
| `STATE_SYNC` | Host → Cả phòng | Phát `{ stateVersion, gameState, lastActorSeatId, actionId }` ngay sau khi Host áp dụng nước đi thành công (song song lưu snapshot vào Postgres). |
| `ACTION_REJECTED` | Host → Người gửi | Trả lý do nước đi không hợp lệ (hiển thị toast nhẹ). |
| `CHAT_MESSAGE` | Bất kỳ → Cả phòng | Tin nhắn chữ (tối đa 200 ký tự, giới hạn chống spam phía client 1 tin/giây), giữ tối đa 50 tin trong bộ nhớ trình duyệt, không lưu DB. |
| `QUICK_REACTION` | Bất kỳ → Cả phòng | Biểu cảm nhanh (6–8 emoji như 👍 😂 😱 🔥 👏 😅) hiện nổi ngắn gần avatar người gửi. |

### 7.3. Quy trình Rớt mạng, Vào lại, Dọn ghế treo & Chuyển Chủ phòng (Host Migration)
1. **Khách rớt mạng tạm thời / bấm F5:**
   - Khi mở lại `/room/:code` trên cùng tab, trình duyệt đọc `sessionId` từ `sessionStorage`, gọi `join_room_by_code` nhận lại đúng ghế cũ, tải `game_state` & `state_version` mới nhất từ Postgres rồi nối lại kênh Realtime.
2. **Dọn ghế mất kết nối / đóng hẳn tab trong Phòng chờ (`status = 'lobby'`):**
   - **Tự động sau 30 giây:** Máy Host theo dõi thời điểm mỗi ghế người thật biến mất khỏi Supabase Presence. Nếu sau **30 giây** ghế đó chưa quay lại, Host gọi `evict_offline_seat` để xóa ghế treo và phát `ROOM_SYNC`.
   - **Thủ công bởi Chủ phòng:** Host có nút mời ra khỏi phòng (`✕`) trên từng ghế khách (gọi `kick_seat` + phát `SEAT_KICKED`), giúp dọn ngay các ghế treo hoặc ghế trùng nếu người chơi lỡ mở lại link trên tab mới.
3. **Thoát giữa ván hoặc mất kết nối hẳn trong lúc chơi (`status = 'playing'`):**
   - **Thoát chủ động (`[Rời phòng]`):** Áp dụng ngay lập tức qua RPC `leave_room`.
   - **Mất kết nối đột ngột / đóng tab:** Chờ **30 giây** (cho phép người chơi rớt mạng thoáng qua kịp F5 quay lại đúng ghế); quá 30 giây Host gọi `evict_offline_seat`.
   - **Cách xử lý thống nhất cho cả 2 trường hợp trên (giữ nguyên hợp đồng `GameEngine` không cần thêm hook bỏ cuộc):**
     - Nếu người rời đang là Host: chuyển quyền Host sang ghế người thật đang online kế tiếp trước.
     - Nếu không còn người thật nào trong phòng: xóa phòng.
     - Nếu tựa game đang chơi có **`supportsBots: true`**: tự động chuyển ghế đó thành **Bot thay thế tạm** (`is_bot = true`, `is_temp_replacement = true`, độ khó `'normal'`, hiển thị tên dạng `Tên cũ (Bot)`) để nhóm còn lại tiếp tục chơi hết ván; `BotRunner` trên Host tự động điều khiển ghế này khi tới lượt. Khi ván kết thúc và về Lobby (`return_to_lobby`), hệ thống tự xóa mọi ghế `is_temp_replacement = true`.
     - Nếu tựa game đang chơi có **`supportsBots: false`**: hệ thống tự động dừng ván, đặt `rooms.status = 'lobby'`, xóa ghế người vừa thoát và phát `ROOM_SYNC` kèm thông báo lý do cho những người còn lại.
4. **Host rớt mạng đột ngột:**
   - Các máy khách phát hiện `host_seat_id` biến mất khỏi Supabase Presence.
   - Chờ **4 giây** (grace period tránh mạng chập chờn tức thời).
   - Nếu sau 4 giây Host cũ chưa quay lại, người chơi thật đang online có **`seat_index` nhỏ nhất** gọi RPC nguyên tử `claim_host(room_id, mySeatId, secret, oldHostSeatId)`.
   - Nếu thành công: Host mới tải `game_state` mới nhất từ Postgres, phát `ROOM_SYNC` + `STATE_SYNC` cho cả phòng và kích hoạt lại `BotRunner` (nếu đang tới lượt Bot). Nếu Host cũ vẫn không quay lại sau tổng cộng **30 giây**, Host mới áp dụng đúng quy tắc dọn ghế treo / chuyển thành Bot thay thế ở mục 2 & 3.
   - Khi Host cũ quay lại trong vòng 30 giây, máy đó tải lại phòng thấy mình không còn là Host nên tự chuyển về vai trò người chơi thường mượt mà.
5. **Đồng bộ khi lệch phiên bản:** Nếu máy khách nhận `STATE_SYNC` có `stateVersion > localVersion + 1`, nó chấp nhận luôn snapshot đầy đủ trong `STATE_SYNC` (vì mỗi `STATE_SYNC` mang toàn bộ `gameState` kích thước nhỏ vài KB cho boardgame 2–4 người) nên không bao giờ bị lệch trạng thái tích lũy.

### 7.4. Cơ chế vận hành Bot AI (`BotRunner`)
- **Chỉ chạy trên máy đang giữ quyền Host** (`isHost === true && room.status === 'playing'`).
- Mỗi khi `state_version` thay đổi hoặc khi Host mới vừa tiếp quản:
  1. Gọi `engine.getPhaseStatus(gameState)`.
  2. Nếu `status === 'playing'`, tìm xem trong `activeSeatIds` có ghế nào là Bot không.
  3. Khởi tạo `AbortController` cho `(stateVersion, botSeatId)`.
  4. Đợi ngẫu nhiên `600ms – 1200ms` (hủy ngay nếu phòng về Lobby, đổi Host, hoặc `stateVersion` đã tiến lên).
  5. Gọi `await module.bot.chooseAction({ state, botSeatId, difficulty, rngSeed, signal })`.
  6. Đưa action thu được vào đúng pipeline `validateAction → applyAction → broadcast STATE_SYNC → persist snapshot` như người chơi thật.
  7. **Chống treo (Safety guard):** Bọc timeout tối đa `5000ms` cho `chooseAction`. Nếu Bot ném lỗi hoặc trả về nước đi không hợp lệ, ghi log rõ nguyên nhân và hiện thông báo cho Host (cho phép Host bấm "Về phòng chờ") thay vì vòng lặp vô hạn.
- **Tự động đi khi người chơi thật hết giờ (`humanTurnTimeoutMs = 30_000 ms`):**
  - Với game có `module.bot`, khi `activeSeatIds` là lượt người chơi thật, `BotRunner` trên Host đặt bộ đếm ngầm `30_000 ms` gắn với `(stateVersion, seatId)` và hủy ngay nếu có nước đi mới.
  - Phía giao diện (`GameShell`) ẩn bộ đếm trong `20` giây đầu và chỉ hiển thị đếm ngược **`10s` → `0s`** ở 10 giây cuối; khi chạm `0s`, Host tự động gọi `module.bot.chooseAction` (độ khó `'easy'`) để thực hiện nước đi hợp lệ thay thế.

---

## 8. Bộ Tài liệu Bàn giao & Chiến lược Chia Để Trị cho AI Agent

### 8.1. Chiến lược chia gói công việc độc lập (Workstreams)
Để giao cho các AI agent triển khai tuần tự hoặc song song mà không giẫm chân nhau:

1. **Gói 0 — Khởi tạo & Đóng băng Hợp đồng lõi (`src/core/`, `AGENTS.md`, cấu hình dự án & Design System tokens):**
   - Tạo khung dự án Vite + React 19 + TS + Tailwind + shadcn/ui + Vitest, nạp bộ font tiếng Việt (`Space Grotesk`, `Be Vietnam Pro`, `JetBrains Mono`), cài sẵn CSS variables cho 4 Theme Neo-Brutalism (kèm script chống nháy theme khi tải trang), cài sẵn nhóm thư viện 3D (`three`, `@react-three/fiber@^9`, `@react-three/drei`, `@types/three`) và cấu hình Vite tách chunk tự động cho thư viện 3D.
   - Viết đầy đủ các kiểu dữ liệu lõi (`src/core/types/*`), bảng màu `THEMES` (`src/core/theme.ts`), PRNG có seed (`src/core/rng.ts`), danh sách avatar (`src/core/avatars.ts`), và bộ **Game Module Contract Test Suite** (`tests/contract/game-module-contract.ts`).
   - *Điểm chốt:* Khi Gói 0 xong, Gói 1, 2, 3 có thể giao cho các AI agent khác nhau làm song song!
2. **Gói 1 — Hạ tầng Supabase & Quản lý Phòng (`supabase/migrations/`, `src/platform/supabase/`, `src/platform/room/`, `src/platform/profile/`):**
   - Viết 1 file SQL hoàn chỉnh (`001_initial_schema.sql`) gồm bảng, index, view ẩn secret, RLS và toàn bộ hàm RPC.
   - Triển khai `ProfileStorage`, `RoomService`, `PresenceManager`, `HostMigrationManager`.
3. **Gói 2 — Động cơ Đồng bộ Ván chơi & Bot Runner (`src/platform/match/`, `src/platform/bot/`):**
   - Triển khai `MatchController` (xử lý `PLAYER_ACTION`, `STATE_SYNC`, hàng đợi tuần tự trên Host, ghi snapshot) và `BotRunner` (độ trễ tự nhiên, hủy an toàn, chống treo).
   - Viết unit & integration test hoàn chỉnh bằng Mock Transport (không cần Supabase thật khi chạy test).
4. **Gói 3 — Registry Tự động, Thư viện UI Neo-Brutalism & Giao diện Ứng dụng (`src/registry/`, `src/shared/ui/`, `src/app/`):**
   - Triển khai `game-registry.ts` (auto-discovery + lazy load + xử lý game lỗi/bị xóa).
   - Triển khai thư viện component Neo-Brutalism dùng chung tại `src/shared/ui/` (`BrutalButton`, `BrutalCard`, `BrutalBadge`, `BrutalInput`, `BrutalModal` và `SafeThreeCanvas` tách riêng) + bộ đổi 4 Theme (`ThemeSwitcher`).
   - Dựng các trang: Trang chủ (Profile + Tạo/Tìm/Nhập mã), Danh sách phòng công khai, Phòng chờ (Lobby + Chọn game + Thêm/Xóa Bot), Khung Bàn chơi (`GameShell` truyền `theme` vào `<GameBoard />`, hỗ trợ khung 2D/3D + `GameErrorBoundary` + Chat/Emoji nhanh), tối ưu responsive cho cả desktop và mobile.
5. **Gói 4 — Module Kiểm chứng `_sandbox` & Kiểm thử Đầu-Cuối (`src/games/_sandbox/`):**
   - Tạo 1 module kiểm chứng siêu tối giản (ví dụ trò "Đua Chạm Mốc 10 Điểm" — mỗi lượt tung số 1–3 hoặc cộng điểm, hỗ trợ 2–4 người + Bot Dễ/Thường, có `getPlayerView`, có kết thúc ván). Mục đích **duy nhất** là kiểm chứng toàn bộ bộ khung từ đầu đến cuối; được gắn cờ `isInternalDemo: true` và có thể xóa trong 1 thao tác mà không ảnh hưởng gì.
   - Chạy kiểm chứng toàn bộ: hợp đồng module, mô phỏng 4 người chơi + Bot, rớt mạng/F5, chuyển Host, và test xóa thử `_sandbox` xem build vẫn xanh.
6. **Gói 5 — Bộ Tài liệu Hướng dẫn cho Người Không Chuyên Kỹ Thuật (`docs/guides/`):**
   - `01-cai-dat-tu-con-so-0.md`: Cài Node.js, Git, VS Code từ đầu trên Windows (và ghi chú macOS), giải thích ngắn từng công cụ dùng để làm gì bằng ngôn ngữ đời thường.
   - `02-cau-hinh-supabase.md`: Tạo tài khoản Supabase miễn phí, tạo project, chỗ dán file `001_initial_schema.sql` bấm Run, chỗ lấy 2 khóa `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` điền vào file `.env.local` (kèm mục xử lý các lỗi thường gặp).
   - `03-chay-local-va-tu-test.md`: Chạy web trên máy cá nhân, cách mở 2–4 tab trình duyệt tự đóng vai nhiều người chơi + thêm Bot để kiểm thử, và cách xử lý khi máy báo lỗi phổ biến.
   - `04-deploy-len-mang.md`: Đưa mã nguồn lên GitHub, nối Vercel Free Tier, nhập 2 biến môi trường, bấm Deploy để có link gửi cho nhóm bạn chơi thử (và nhắc về việc Supabase Free tự tạm dừng sau 7 ngày không dùng + cách bật lại bằng 1 click).
   - `05-them-boardgame-moi-bang-ai.md`: Mẫu câu lệnh (prompt template) chuẩn để chủ dự án copy-paste giao cho bất kỳ AI Agent nào khi muốn thêm một tựa boardgame mới, kèm danh sách kiểm tra nghiệm thu nhanh.

---

## 9. Phần để người/AI triển khai tự quyết (Left to the Builder)

Các chi tiết sau không cố định cứng trong tài liệu thiết kế này; AI agent thực hiện kế hoạch có thể chọn phương án hợp lý miễn tuân thủ hợp đồng, `PROJECT_CONTEXT.md` và `neo-brutalism-design-system.md`:
- Bố cục chi tiết khoảng cách nội bộ từng màn hình (miễn giữ đúng hệ thống token màu, font tiếng Việt, viền đậm và bóng cứng Neo-Brutalism).
- Thiết kế SVG/Emoji cụ thể cho 12–16 avatar dựng sẵn.
- Tên hàm helper nội bộ và cấu trúc chi tiết bên trong từng thư mục của `src/platform/` và `src/app/`.
- Cách tổ chức file test chi tiết miễn đảm bảo bộ kiểm thử hợp đồng module (`game-module-contract.ts`) và các luồng lõi đều vượt qua.
