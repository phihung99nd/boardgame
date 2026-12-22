# Design System: Neo-Brutalism Đa Chủ Đề (Tiếng Việt)

- **Phiên bản:** 1.0 (2026-12-16)
- **Phạm vi áp dụng:** Toàn bộ vỏ nền tảng (`src/app/`) và **tất cả các module boardgame 2D & 3D** (`src/games/*`).
- **Quy tắc vàng cho mọi AI Agent:** Không tự sáng tác hệ thống màu rời rạc, không hard-code mã màu hex cho nền/chữ/viền trong component UI; luôn dùng **semantic tokens** định nghĩa trong tài liệu này để toàn bộ trang web và mọi bàn chơi tự động ăn khớp khi người dùng đổi Theme.

---

## 1. Tinh thần thẩm mỹ Neo-Brutalism cho Boardgame

Giao diện lấy cảm hứng từ **hộp boardgame hiện đại, thẻ bài in sắc nét và nhãn dán (sticker)**:
- **Viền rõ nét, dứt khoát:** Mọi thẻ, nút bấm, ô nhập liệu, badge đều có viền đậm `2px` hoặc `3px` màu tương phản cao (`var(--color-border)`).
- **Bóng đổ cứng (Hard Offset Shadow — tuyệt đối không dùng blur):** Bóng dịch chuyển sang phải và xuống dưới với độ mờ `0px` (ví dụ `4px 4px 0px var(--color-shadow)`).
- **Phản hồi xúc giác (Tactile Press):** Khi bấm nút hoặc chọn thẻ, phần tử dịch chuyển xuống đúng bằng độ sâu bóng (`translate(2px, 2px)` hoặc `translate(4px, 4px)`) và bóng thu nhỏ về `0px` — tạo cảm giác bấm phím cơ / quân cờ thật tay.
- **Tương phản cao, không lạm dụng gradient mềm:** Ưu tiên khối màu phẳng (flat solid colors), họa tiết nền nhẹ dạng lưới chấm (dot-grid) tùy chọn với độ mờ thấp để nền không bị đơn điệu.
- **Bo góc tiết chế:** Không dùng bo tròn mềm kiểu glassmorphism; dùng góc vuông nhẹ (`4px` đến `10px`), riêng badge/avatar có thể dùng `9999px` (pill/tròn) kèm viền đậm `2px`.

---

## 2. Hệ thống Font chữ tương thích 100% Tiếng Việt

Tiếng Việt có hệ thống dấu mũ + dấu thanh chồng nhau (`ệ`, `ở`, `ữ`, `ẫ`, `ắ`). Mọi font được chọn đều hỗ trợ đầy đủ bảng mã **`vietnamese` subset** trên Google Fonts để tuyệt đối không xảy ra lỗi vỡ dấu hay nhảy sang font hệ thống:

| Vai trò | Font chính | Weight nạp | Font dự phòng (Fallback) | Khi nào dùng |
|---|---|---|---|---|
| **Display / Heading** | **`Space Grotesk`** | `600`, `700` | `'Be Vietnam Pro', system-ui, sans-serif` | Logo, tiêu đề trang, tiêu đề thẻ game, tên ván đấu, nút CTA lớn. |
| **Body / UI Tiếng Việt** | **`Be Vietnam Pro`** | `400`, `500`, `600`, `700`, `800` | `system-ui, -apple-system, sans-serif` | Toàn bộ văn bản tiếng Việt, mô tả luật, tên người chơi, chat, nút phụ, thông báo lỗi. |
| **Mono / Số liệu & Mã** | **`JetBrains Mono`** | `500`, `700` | `ui-monospace, monospace` | Mã phòng 6 ký tự (`A7K9M2`), điểm số, bộ đếm lượt, đồng hồ đếm ngược, số ghế (`2/4`). |

### Nạp font chuẩn trong `index.html`
```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&family=Space+Grotesk:wght@600;700&display=swap"
  rel="stylesheet"
/>
```

### Thang chữ chuẩn (Typography Scale)
- `display-lg`: `text-3xl sm:text-4xl font-display font-bold tracking-tight leading-tight`
- `heading-md`: `text-xl sm:text-2xl font-display font-bold tracking-tight`
- `heading-sm`: `text-lg font-display font-bold`
- `body`: `text-sm sm:text-base font-sans leading-relaxed`
- `label`: `text-xs font-sans font-bold uppercase tracking-wider`
- `code-room`: `text-xl sm:text-2xl font-mono font-bold tracking-[0.2em] uppercase`

---

## 3. Hệ thống Đa Chủ Đề (4 Theme Neo-Brutalism)

### Cơ chế kỹ thuật
- Theme hiện tại được gắn vào thẻ gốc `<html data-theme="sunburst">` và lưu bền vững ở `localStorage` dưới khóa **`boardgame_theme_id`**.
- **Chống nháy màn hình (Anti-FOUC):** Một đoạn script inline ngắn trong `<head>` của `index.html` đọc `localStorage.getItem('boardgame_theme_id')` và gắn `data-theme` ngay trước khi React render.
- Toàn bộ bảng màu được định nghĩa đồng bộ tại **2 nơi liên kết chặt**:
  1. CSS Variables trong `src/index.css` (cho Tailwind & toàn bộ giao diện 2D).
  2. Hằng số TypeScript trong `src/core/theme.ts` (`THEMES`, `ThemeId`, `ThemePalette`) để `ThemeSwitcher` hiển thị chấm màu preview và các module game **2D & 3D (Three.js)** nhận mã hex trực tiếp qua `props.theme` trong `GameBoardProps`.

### Bảng màu chi tiết của 4 Theme

Mọi cặp màu nền–chữ chính đều đảm bảo độ tương phản **≥ 4.5:1 (WCAG AA)** để đọc rõ trên cả màn hình điện thoại ngoài trời.

#### Theme 1: `sunburst` — **Nắng Boardgame** *(Mặc định)*
Cảm giác ấm áp, vui tươi như buổi tụ họp chơi cờ cuối tuần.

| Token CSS | Giá trị Hex | Vai trò |
|---|---|---|
| `--color-bg` | `#FFF8E7` | Nền trang chính (kem ấm) |
| `--color-surface` | `#FFFFFF` | Nền thẻ, modal, khung phòng chờ |
| `--color-surface-alt` | `#FEF0C7` | Nền phụ, khung luật chơi, ô nổi bật nhẹ |
| `--color-ink` | `#18181B` | Chữ chính (đen than) |
| `--color-ink-muted` | `#52525B` | Chữ phụ, mô tả ngắn |
| `--color-border` | `#18181B` | Viền Neo-Brutalism |
| `--color-shadow` | `#18181B` | Bóng đổ cứng |
| `--color-primary` | `#FFD23F` | Nút hành động chính (vàng nắng) |
| `--color-primary-ink` | `#18181B` | Chữ trên nền Primary |
| `--color-secondary` | `#38BDF8` | Nút phụ, nhãn thông tin (xanh trời) |
| `--color-secondary-ink` | `#0C1929` | Chữ trên nền Secondary |
| `--color-accent` | `#FF6B6B` | Điểm nhấn, nhãn `3D`, biểu tượng nổi (san hô) |
| `--color-accent-ink` | `#18181B` | Chữ trên nền Accent |
| `--color-success` | `#4ADE80` | Đã sẵn sàng, online, chiến thắng |
| `--color-warning` | `#FB923C` | Cảnh báo nhẹ, đang chờ kết nối lại |
| `--color-danger` | `#F43F5E` | Lỗi, rời phòng, xóa/đuổi ghế |
| `--color-danger-ink` | `#FFFFFF` | Chữ trên nền Danger |

#### Theme 2: `mint-pop` — **Bạc Hà Pop**
Tươi mát, sạch sẽ, hợp cho các ván chơi chiến thuật dài.

| Token CSS | Giá trị Hex |
|---|---|
| `--color-bg` | `#ECFDF5` |
| `--color-surface` | `#FFFFFF` |
| `--color-surface-alt` | `#D1FAE5` |
| `--color-ink` | `#0F172A` |
| `--color-ink-muted` | `#475569` |
| `--color-border` | `#0F172A` |
| `--color-shadow` | `#0F172A` |
| `--color-primary` | `#34D399` |
| `--color-primary-ink` | `#06281E` |
| `--color-secondary` | `#A78BFA` |
| `--color-secondary-ink` | `#1E1038` |
| `--color-accent` | `#FB923C` |
| `--color-accent-ink` | `#18181B` |
| `--color-success` | `#22C55E` |
| `--color-warning` | `#FACC15` |
| `--color-danger` | `#EF4444` |
| `--color-danger-ink` | `#FFFFFF` |

#### Theme 3: `cyber-berry` — **Kẹo Dâu Cá Tính**
Năng lượng cao, đậm chất pop-art / party game.

| Token CSS | Giá trị Hex |
|---|---|
| `--color-bg` | `#FFF1F2` |
| `--color-surface` | `#FFFFFF` |
| `--color-surface-alt` | `#FFE4E6` |
| `--color-ink` | `#1E1B4B` |
| `--color-ink-muted` | `#4C477A` |
| `--color-border` | `#1E1B4B` |
| `--color-shadow` | `#1E1B4B` |
| `--color-primary` | `#FB7185` |
| `--color-primary-ink` | `#1E1B4B` |
| `--color-secondary` | `#FACC15` |
| `--color-secondary-ink` | `#1E1B4B` |
| `--color-accent` | `#60A5FA` |
| `--color-accent-ink` | `#0F172A` |
| `--color-success` | `#4ADE80` |
| `--color-warning` | `#F59E0B` |
| `--color-danger` | `#E11D48` |
| `--color-danger-ink` | `#FFFFFF` |

#### Theme 4: `midnight-arcade` — **Đêm Arcade (Dark Neo-Brutalism)**
Chế độ tối cho nhóm bạn chơi khuya — giữ nguyên chất Neo-Brutalism với viền sáng sắc nét và bóng đen sâu.

| Token CSS | Giá trị Hex |
|---|---|
| `--color-bg` | `#111827` |
| `--color-surface` | `#1F2937` |
| `--color-surface-alt` | `#2B3548` |
| `--color-ink` | `#F9FAFB` |
| `--color-ink-muted` | `#CBD5E1` |
| `--color-border` | `#F8FAFC` |
| `--color-shadow` | `#000000` |
| `--color-primary` | `#FACC15` |
| `--color-primary-ink` | `#111827` |
| `--color-secondary` | `#22D3EE` |
| `--color-secondary-ink` | `#082F49` |
| `--color-accent` | `#F472B6` |
| `--color-accent-ink` | `#111827` |
| `--color-success` | `#4ADE80` |
| `--color-warning` | `#FB923C` |
| `--color-danger` | `#FB7185` |
| `--color-danger-ink` | `#111827` |

### Bộ màu phân biệt Ghế Người Chơi (Cố định theo Seat Index)
Để dễ nhận diện người chơi trên bàn cờ/bảng điểm ở mọi game (kể cả trong 3D), sử dụng hàm `getSeatColor(theme, seatIndex)` từ `@/core`:
- **4 ghế cơ bản (`theme.seatColors[0..3]`):**
  - Ghế 0 (`--color-seat-0`): `#FF6B6B` (Đỏ san hô)
  - Ghế 1 (`--color-seat-1`): `#38BDF8` (Xanh dương)
  - Ghế 2 (`--color-seat-2`): `#4ADE80` (Xanh lá)
  - Ghế 3 (`--color-seat-3`): `#FACC15` (Vàng)
- **Ghế mở rộng (từ ghế 4 trở lên, tối đa 16 ghế):** `getSeatColor` tự động xoay vòng kết hợp thêm `#A78BFA` (Tím), `#FB923C` (Cam), `#F472B6` (Hồng), `#2DD4BF` (Ngọc).

---

## 4. Quy chuẩn Hình học, Bóng đổ & Chuyển động (Elevation & Motion)

| Token / Class tiện ích | Giá trị chuẩn | Cách dùng |
|---|---|---|
| Viền chuẩn | `border-2 border-border` (`2px`) | Nút nhỏ, badge, ô nhập liệu, chip chat. |
| Viền nổi bật | `border-[3px] border-border` (`3px`) | Thẻ phòng, modal, khung bàn chơi chính, nút CTA lớn. |
| Bo góc chuẩn | `rounded-md` (`6px`) hoặc `rounded-lg` (`8px`) | Thẻ, nút, input, dialog. |
| `shadow-brutal-sm` | `2px 2px 0px var(--color-shadow)` | Badge, nút icon nhỏ, chip biểu cảm. |
| `shadow-brutal` | `4px 4px 0px var(--color-shadow)` | Nút chuẩn, thẻ ghế, thẻ danh mục game. |
| `shadow-brutal-lg` | `6px 6px 0px var(--color-shadow)` | Modal/Dialog, hộp kết quả cuối ván, thẻ nổi bật ở Trang chủ. |
| Hiệu ứng nhấn nút | `hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none transition-transform duration-100` | Mọi nút bấm tương tác chính. |
| Trạng thái Disabled | `opacity-55 cursor-not-allowed shadow-none translate-x-0 translate-y-0` | Nút bị khóa (VD: Bắt đầu ván khi chưa đủ người sẵn sàng). |
| Focus Ring (Trợ năng) | `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-accent` | Hỗ trợ điều hướng bàn phím rõ ràng. |
| Thanh cuộn tùy chỉnh | Rộng/cao `12px`, viền `2px solid var(--color-border)`, track `var(--color-surface-alt)`, thumb `var(--color-primary)` (hover `secondary`, active `accent`) | Ghi đè scrollbar mặc định trong `src/index.css` để đồng bộ cả 4 Theme (có fallback `scrollbar-width: thin` cho Firefox). |

---

## 5. Thư viện Component Neo-Brutalism Dùng Chung (`src/shared/ui/` & `ThemeSwitcher`)

Các component UI cơ bản đặt tại **`src/shared/ui/`** (xây dựng trên nền shadcn/ui + Tailwind tokens) để cả vỏ ứng dụng (`src/app/`) lẫn mọi module game (`src/games/*/ui.tsx`) dùng chung mà không tạo phụ thuộc vòng. Riêng `ThemeSwitcher` đặt trong `src/app/components/ThemeSwitcher.tsx`:

1. **`BrutalButton`** (`variant`: `'primary' | 'secondary' | 'accent' | 'surface' | 'danger' | 'ghost'`, `size`: `'sm' | 'md' | 'lg' | 'icon'`)
2. **`BrutalCard`** (`variant`: `'surface' | 'alt' | 'primary'`, `elevation`: `'sm' | 'md' | 'lg'`)
3. **`BrutalBadge`** (`tone`: `'primary' | 'secondary' | 'accent' | 'success' | 'warning' | 'danger' | 'neutral'`) — dùng cho nhãn `Chủ phòng`, `BOT`, `3D`, `Demo`, `Công khai`, `Riêng tư`, `Sẵn sàng`.
4. **`BrutalInput`** — ô nhập liệu viền `2px`, nền `bg-surface`, bóng cứng `shadow-brutal-sm`, hỗ trợ trạng thái lỗi viền `border-danger`.
5. **`BrutalModal`** — hộp thoại viền `3px`, bóng `shadow-brutal-lg`, nền che phía sau tối mờ nhẹ (`bg-black/50`).
6. **`SafeThreeCanvas`** (`src/shared/ui/SafeThreeCanvas.tsx` — **không** re-export ở `src/shared/ui/index.ts`, chỉ được import trực tiếp bởi `ui.tsx` của game 3D để giữ tách gói `three-vendor`).
7. **`ThemeSwitcher`** (`src/app/components/ThemeSwitcher.tsx`) — nút gọn hiển thị chấm màu theme hiện tại ở thanh đầu trang (mở popover chọn nhanh 1 trong 4 theme với tên tiếng Việt + 3 chấm màu đại diện; đổi ngay lập tức mà **không tải lại trang** và **không làm mất kết nối phòng/ván chơi**).

---

## 6. Quy chuẩn áp dụng cho Module Game 2D & 3D

### Với Module Game 2D (`renderMode: '2d'`)
- Luôn ưu tiên dùng các class Tailwind gắn token (`bg-bg`, `bg-surface`, `bg-surface-alt`, `text-ink`, `text-ink-muted`, `border-border`, `bg-primary`, `text-primary-ink`, `shadow-brutal`) và các component `BrutalButton`, `BrutalCard`, `BrutalBadge`.
- Dùng `getSeatColor(props.theme, seatIndex)` (hoặc `seatColors[seatIndex]` với game tối đa 4 người) để đồng nhất quân cờ/điểm số của từng người chơi với thanh người chơi trên `GameShell`.
- Tránh đặt màu chữ cứng như `text-black` hoặc `bg-white` trực tiếp (vì khi người dùng bật theme tối `midnight-arcade`, chữ đen trên nền tối sẽ không đọc được!).

### Với Module Game 3D (`renderMode: '3d'` — Three.js / React Three Fiber)
- Các cảnh Three.js dùng mã màu hex trực tiếp trong WebGL thay vì CSS class. Do đó, bộ khung truyền trực tiếp **`theme: ThemePalette`** vào `GameBoardProps` (định nghĩa trong `src/core/types/game-module.ts`).
- Nhờ đó, module game 3D đọc `props.theme.bg`, `props.theme.primary`, `props.theme.seatColors[i]` hoàn toàn sạch sẽ mà **không cần import bất kỳ file nào từ `src/app/`**!
- Đổi theme giữa ván 3D chỉ cập nhật màu nền `<color attach="background" args={[theme.bg]} />` và vật liệu — **không unmount `<Canvas>`**, đảm bảo mượt và không mất WebGL context.

---

## 7. Quy chuẩn Responsive (Desktop & Mobile)

- **Mobile-first (`≥ 360px`):** Nút bấm có vùng chạm tối thiểu `44px × 44px`, chữ tối thiểu `14px` cho nội dung chính, không để tràn ngang (`overflow-x-hidden` trên trang vỏ).
- **Bố cục Phòng chờ:** Mobile xếp dọc 1 cột (Danh sách ghế → Chọn game → Nút Sẵn sàng/Bắt đầu; Chat nằm trong ngăn kéo/tab gọn); Desktop (`lg:`) chia 2 cột trực quan (Ghế & Chat bên trái, Danh mục game & Cấu hình bên phải).
- **Bố cục Bàn chơi:** Thanh `GameShell` trên cùng siêu gọn (`h-14`), nhường toàn bộ diện tích còn lại (`flex-1 min-h-0`) cho `<GameBoard />` — đặc biệt quan trọng với bàn cờ 3D trên màn hình điện thoại.
