# AGENTS.md — Hướng Dẫn Bắt Buộc Cho Mọi AI Agent

> **BẮT BUỘC ĐỌC TRƯỚC KHI VIẾT CODE:** Trước khi thực hiện bất kỳ thay đổi nào, hãy đọc đủ bộ tài liệu nguồn sự thật theo thứ tự ưu tiên sau:
> 1. [`docs/PROJECT_CONTEXT.md`](./docs/PROJECT_CONTEXT.md) — Luật chơi chung, hằng số toàn cục & ranh giới phụ thuộc.
> 2. [`docs/superpowers/specs/2026-12-16-modular-boardgame-platform-design.md`](./docs/superpowers/specs/2026-12-16-modular-boardgame-platform-design.md) — Thiết kế kiến trúc & nghiệp vụ.
> 3. [`docs/design-system/neo-brutalism-design-system.md`](./docs/design-system/neo-brutalism-design-system.md) — Design System Neo-Brutalism tiếng Việt & 4 Theme.
> 4. [`docs/superpowers/plans/2026-12-16-modular-boardgame-platform.md`](./docs/superpowers/plans/2026-12-16-modular-boardgame-platform.md) — Kế hoạch triển khai chi tiết.

## 1. Luật Cứng Khi Thêm Hoặc Sửa Game

- **Không sửa lõi khi thêm game:** Mỗi tựa game phải nằm trọn trong `src/games/<game-id>/` (tên thư mục `kebab-case` khớp `/^[a-z0-9_-]+$/` và trùng khớp 100% với `manifest.id`). Không chỉnh sửa `src/core/`, `src/platform/`, `src/registry/`, `src/shared/ui/` hoặc `src/app/` khi thêm game mới.
- **Không hard-code danh sách game:** `src/app/` và `src/platform/` tuyệt đối không import trực tiếp bất kỳ thư mục game nào; mọi game được nạp tự động qua `src/registry/`.
- **Quy tắc PRNG (tất định):** `engine.ts` và `bot.ts` là TypeScript thuần, **cấm dùng `Math.random()`** — phải dùng `createSeededRng` từ `@/core`.
- **Kiểm thử hợp đồng bắt buộc:** Mọi module game mới/sửa trong `src/games/<id>/` bắt buộc có file test gọi `runGameModuleContractTests(...)`.

## 2. Đồ Thị Phụ Thuộc Bất Biến & Ranh Giới 3D

```text
src/core/          ──▶ Không phụ thuộc nội bộ (TS thuần; cấm React, Supabase, Three.js)
src/shared/ui/     ──▶ Chỉ import React, Tailwind/shadcn, @/core
                       (SafeThreeCanvas.tsx tách riêng, KHÔNG re-export ở index.ts)
src/platform/      ──▶ Chỉ import @/core và @supabase/supabase-js (cấm React UI, src/games/*)
src/registry/      ──▶ Import @/core và quét ../games/* qua import.meta.glob
src/app/           ──▶ Import @/core, @/shared/ui, @/platform/*, @/registry/*
                       (Cấm import trực tiếp game cụ thể, SafeThreeCanvas hoặc three)
src/games/<id>/    ──▶
  • manifest.ts    ──▶ Chỉ import @/core (cấm React, Supabase, Three.js)
  • engine.ts      ──▶ Chỉ import @/core (cấm Math.random)
  • bot.ts         ──▶ Chỉ import @/core và ./engine (cấm Math.random)
  • ui.tsx         ──▶ Chỉ import React, @/core, @/shared/ui (+ three, @react-three/*,
                       @/shared/ui/SafeThreeCanvas nếu renderMode: '3d').
                       Cấm import @/platform/* hay @/app/*.
```

- **Ranh giới 3D:** `three`, `@react-three/fiber`, `@react-three/drei` được tách vào chunk riêng `three-vendor` trong `vite.config.ts` để chỉ tải khi người dùng mở game `renderMode: '3d'`. Game 3D nhận màu từ `props.theme` (`ThemePalette`) và cập nhật trực tiếp trong scene mà không unmount `<Canvas>`.
- **UI 2D:** Luôn dùng tiếng Việt và semantic tokens (`bg-bg`, `bg-surface`, `text-ink`, `border-border`, `shadow-brutal`...), cấm hard-code `bg-white`, `text-black` hay mã hex tĩnh.

## 3. Lệnh Kiểm Thử Bắt Buộc Trước Khi Hoàn Thành

Mọi thay đổi trước khi kết thúc công việc phải chạy sạch cả 3 lệnh sau:

```powershell
npm run typecheck
npm test
npm run build
```
