# Modular Boardgame Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dựng hoàn chỉnh bộ khung nền tảng web boardgame multiplayer (2–4 người/phòng) theo kiến trúc module hóa cắm-là-chạy, có tạo/tìm phòng, Bot AI heuristic, tự động phục hồi kết nối/chuyển Chủ phòng, phong cách UI **Neo-Brutalism tiếng Việt đa chủ đề (4 Theme)**, sẵn sàng hỗ trợ cả game 2D và 3D, kèm 1 module kiểm chứng tối giản `_sandbox`.

**Architecture:** React 19 SPA (Vite + TypeScript + Tailwind + shadcn/ui) kết hợp Supabase Hybrid: Postgres (bảng `rooms`, `room_seats`, view công khai và 15 hàm RPC `SECURITY DEFINER`) lưu vòng đời phòng + snapshot ván chơi, còn Supabase Realtime (Presence + Broadcast) đồng bộ trạng thái tức thì. Logic game & Bot viết bằng TypeScript thuần nằm trọn trong từng thư mục `src/games/<game-id>/` và được Vite tự động nạp (`import.meta.glob`), chỉ tải mã game (và thư viện 3D Three.js nếu là game 3D) khi người chơi mở đúng game đó. Giao diện dùng bộ CSS tokens `[data-theme="..."]` + thư viện component Neo-Brutalism dùng chung tại `src/shared/ui/`.

**Tech Stack:** React 19, TypeScript (`strict: true`), Vite, React Router v7, Tailwind CSS, shadcn/ui, Lucide Icons, Google Fonts tiếng Việt (`Space Grotesk`, `Be Vietnam Pro`, `JetBrains Mono`), Zustand, `@supabase/supabase-js`, `three`, `@react-three/fiber@^9`, `@react-three/drei`, `@types/three`, Vitest, React Testing Library, jsdom.

**Required Context (mọi AI agent phải đọc đủ 3 tài liệu trước khi làm task):**
- [PROJECT_CONTEXT.md](../../PROJECT_CONTEXT.md) — Nguồn sự thật dùng chung, đồ thị phụ thuộc & quy ước toàn dự án.
- [2026-12-16-modular-boardgame-platform-design.md](../specs/2026-12-16-modular-boardgame-platform-design.md) — Thiết kế kiến trúc & nghiệp vụ.
- [neo-brutalism-design-system.md](../../design-system/neo-brutalism-design-system.md) — Hệ thống thiết kế Neo-Brutalism, font tiếng Việt & 4 Theme màu sắc.

---

## Global Constraints

- Số ghế tối đa mỗi phòng là **4** (`seat_index` từ `0` đến `3`), bao gồm cả người thật và Bot; mỗi game quy định `minPlayers` và `maxPlayers` trong khoảng `2..4`.
- Không sử dụng hệ thống tài khoản hay Supabase Auth: `nickname` (tối đa 24 ký tự) và `avatarId` mặc định lưu ở `localStorage`; phiên tham gia phòng `{ sessionId, sessionSecret }` lưu riêng theo từng tab ở `sessionStorage`.
- Mã phòng gồm đúng **6 ký tự in hoa** rút từ bảng `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (bỏ `0`, `O`, `1`, `I`, `L`).
- Ngôn ngữ giao diện toàn ứng dụng là **tiếng Việt**, hiển thị responsive cho cả máy tính và điện thoại (`≥ 360px`).
- Phong cách giao diện bắt buộc là **Neo-Brutalism đa chủ đề** theo `neo-brutalism-design-system.md`: bộ font tiếng Việt `Space Grotesk` + `Be Vietnam Pro` + `JetBrains Mono`; 4 Theme (`sunburst`, `mint-pop`, `cyber-berry`, `midnight-arcade`) qua `[data-theme="..."]` lưu ở `localStorage('boardgame_theme_id')`; cấm hard-code màu nền/chữ (`bg-white`, `text-black`, hex tĩnh) trong component UI 2D; mọi game nhận `theme: ThemePalette` qua `GameBoardProps` để cả game 2D & 3D đổi theme mượt mà không làm mất kết nối hay unmount `<Canvas>`.
- Không có bất kỳ danh sách game hard-code nào trong `src/app/` hoặc `src/platform/`; mọi game đều nạp tự động từ `src/games/*`.
- Đồ thị phụ thuộc bất biến (theo `PROJECT_CONTEXT.md` §4): `src/games/<id>/ui.tsx` chỉ được import `react`, `@/core`, `@/shared/ui` (và thư viện 3D + `@/shared/ui/SafeThreeCanvas` nếu `renderMode: '3d'`), tuyệt đối không import `@/app/*` hay `@/platform/*`. `src/app/` tuyệt đối không import `SafeThreeCanvas` hay `three`.
- `engine.ts`, `bot.ts`, `manifest.ts` trong từng module game **tuyệt đối không được import** `react`, `@supabase/supabase-js`, `three` hay `@react-three/*`, và **không được dùng `Math.random()`** (phải dùng PRNG có seed ở `src/core/rng.ts`).
- Thư viện 3D (`three`, `@react-three/fiber@^9`, `@react-three/drei`) phải được tách chunk bất đồng bộ (code-splitting) để không tải ở Trang chủ, Phòng chờ hay game 2D.
- Mọi thao tác ghi Postgres đều đi qua hàm RPC `SECURITY DEFINER` kiểm tra `sessionId` + `sessionSecret`; không bao giờ trả `session_secret_hash` hay `session_id` của người khác về client.
- Thời gian chờ cố định theo spec: chuyển Chủ phòng sau **4 giây** mất Presence; dọn ghế treo / thay thế Bot khi mất kết nối sau **30 giây**; heartbeat phòng mỗi **60 giây**; phòng công khai hiện trong danh sách khi hoạt động trong **15 phút** gần nhất; tự dọn phòng rác quá **24 giờ**; độ trễ Bot tự nhiên **600ms–1200ms**; timeout Bot **5000ms**; chat tối đa **200 ký tự**, **1 tin/giây**, giữ tối đa **50 tin** trên RAM (không lưu DB).

---

## Review Focus

1. **Hành động đồng thời hoặc nhấp đúp khi mạng chậm (`MatchController`):** Hai người gửi `PLAYER_ACTION` cùng lúc hoặc một người bấm đúp hai lần phải được xếp hàng xử lý tuần tự trên Host, từ chối nước đi thừa/lỗi phiên bản một cách sạch sẽ mà không ghi đè `stateVersion`. *(Đã khóa test ở Task 6.)*
2. **Host đổi sang game có `maxPlayers` nhỏ hơn hoặc `supportsBots: false` khi phòng chờ đã có sẵn Bot/người chơi:** Phải tự động gỡ các Bot không tương thích và chặn bấm Bắt đầu (kèm thông báo rõ ràng) nếu số người thật vượt `maxPlayers` thay vì để lại Bot mồ côi. *(Đã khóa test ở Task 4 & Task 10.)*
3. **Phòng đang trỏ `selected_game_id` tới một thư mục game vừa bị xóa hoặc có `manifest` lỗi:** Registry phải bỏ qua module lỗi với cảnh báo, và Phòng chờ tự đưa về trạng thái *"Chưa chọn game"* để Host chọn game khác mà không sập trang. *(Đã khóa test ở Task 8 & Task 10.)*
4. **Thoát giữa ván (`leave_room` / `evict_offline_seat`) của Host vs Khách trong 3 nhánh (`supportsBots: true`, `supportsBots: false`, hết người thật):** Host rời phải chuyển quyền Host sang ghế người thật online trước, sau đó chuyển ghế cũ thành Bot thay thế tạm (`is_temp_replacement: true`) nếu hỗ trợ Bot, dừng ván về Lobby nếu không hỗ trợ Bot, hoặc xóa phòng nếu còn 0 người thật — không bao giờ làm treo lượt. *(Đã khóa test ở Task 4 & Task 11.)*
5. **Bot ném lỗi, treo quá 5000ms, trả về nước đi sai luật, hoặc bị hủy giữa độ trễ 600–1200ms khi đổi Host / về Lobby:** `BotRunner` phải hủy timer ngay qua `AbortController` và chuyển sang trạng thái lỗi có thể hồi phục cho Host thay vì lặp vô hạn hay bắn nước đi ma sau khi ván đã kết thúc. *(Đã khóa test ở Task 7.)*

---

## Bản Đồ Chia Để Trị (Parallel Execution Map)

```text
[PHASE 0 — NỀN MÓNG & HỢP ĐỒNG LÕI (Bắt buộc xong trước)]
  Task 1 (Scaffold + 3D chunks + AGENTS.md)
    └── Task 2 (src/core/* frozen types, PRNG, avatars, validation)
          └── Task 3 (tests/contract/game-module-contract.ts)
                │
    ┌───────────┼───────────────────────────────┐
    ▼           ▼                               ▼
[PHASE 1]    [PHASE 2]                       [PHASE 3]
(Agent A)    (Agent B)                       (Agent C)
Task 4       Task 6 (MatchController)        Task 8 (Auto-discovery Registry)
 (SQL+RPC)   Task 7 (BotRunner)              Task 9 (Home + Browse + Avatar)
Task 5                                       Task 10 (Lobby + GameShell +
 (Profile +                                           ErrorBoundary + Safe3D)
  Room + Presence + HostMigration)
    │           │                               │
    └───────────┴───────────────┬───────────────┘
                                ▼
             [PHASE 4 — TÍCH HỢP & NGHIỆM THU]
             Task 11 (_sandbox module + E2E integration tests
                      + verify xóa _sandbox sạch sẽ)
```

---

## Phase 0: Nền Móng & Đóng Băng Hợp Đồng Lõi

### Task 1: Project Scaffold, Tooling, 3D Code-Splitting & `AGENTS.md`

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
- Create: `vite.config.ts`, `vitest.config.ts`
- Create: `index.html`, `src/main.tsx`, `src/index.css`, `src/App.tsx`
- Create: `components.json` (cấu hình shadcn/ui chuẩn với alias `@/*`)
- Create: `.env.example`, `.gitignore`, `vercel.json`
- Create: `AGENTS.md`
- Test: `tests/setup/smoke.test.ts`

**Interfaces:**
- Consumes: Không có (tác vụ khởi đầu).
- Produces:
  - Các npm scripts chuẩn: `dev`, `build`, `preview`, `typecheck` (`tsc --noEmit`), `lint`, `test` (`vitest run`), `test:watch`.
  - Alias TypeScript/Vite `@/*` → `./src/*`.
  - Cấu hình `vite.config.ts` tách thủ công `three`, `@react-three/fiber`, `@react-three/drei` vào chunk riêng `three-vendor`.
  - File `AGENTS.md` ở gốc dự án tóm tắt luật cứng cho mọi AI agent (không sửa lõi khi thêm game, ranh giới 3D, quy tắc PRNG & test hợp đồng).

- [ ] **Step 1: Khởi tạo khung dự án Vite + React 19 + TypeScript + Tailwind + shadcn/ui + Three.js + Vitest**
  - Cài đặt dependencies: `react@^19`, `react-dom@^19`, `react-router-dom@^7`, `zustand@^5`, `@supabase/supabase-js@^2`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`, `three`, `@react-three/fiber@^9`, `@react-three/drei`.
  - Cài đặt devDependencies: `typescript`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `@types/react`, `@types/react-dom`, `@types/three`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `eslint`, `prettier`.
  - Trong `tsconfig.app.json` bật `"strict": true`, `"noUnusedLocals": true`, `"noUnusedParameters": true`, `"paths": { "@/*": ["./src/*"] }`.
  - Trong `vite.config.ts` cấu hình `build.rollupOptions.output.manualChunks` tách các gói `three` và `@react-three/*` thành chunk `three-vendor`.
  - Tạo `index.html` nạp bộ Google Fonts hỗ trợ tiếng Việt (`Space Grotesk`, `Be Vietnam Pro`, `JetBrains Mono`) kèm script inline trong `<head>` đọc `localStorage.getItem('boardgame_theme_id')` gắn `<html data-theme="...">` chống nháy màu (anti-FOUC).
  - Tạo `src/index.css` khai báo đầy đủ CSS variables cho 4 Theme (`[data-theme="sunburst"]`, `[data-theme="mint-pop"]`, `[data-theme="cyber-berry"]`, `[data-theme="midnight-arcade"]`), ánh xạ vào Tailwind `@theme` tokens (`bg`, `surface`, `surface-alt`, `ink`, `ink-muted`, `border`, `shadow`, `primary`, `secondary`, `accent`, `success`, `warning`, `danger`, `seat-0..3`) và các tiện ích bóng cứng `shadow-brutal-sm`, `shadow-brutal`, `shadow-brutal-lg`.
  - Tạo `.env.example` với đúng 2 biến `VITE_SUPABASE_URL=` và `VITE_SUPABASE_ANON_KEY=`.
  - Tạo `vercel.json` với rewrite `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }` để link mời `/room/:code` và thao tác F5 không bị lỗi 404 khi deploy lên Vercel.
  - Tạo `.gitignore` bỏ qua `node_modules`, `dist`, `.env.local`, `.env.*.local`.
  - Tạo `AGENTS.md` dẫn thẳng AI Agent đọc `docs/PROJECT_CONTEXT.md`, Design Spec, Design System Neo-Brutalism và Master Plan, tóm tắt đồ thị phụ thuộc bất biến và lệnh kiểm thử bắt buộc `npm run typecheck && npm test && npm run build`.

- [ ] **Step 2: Viết smoke test kiểm tra môi trường Vitest + React Testing Library**

```ts
// tests/setup/smoke.test.ts
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '@/App';

describe('App smoke', () => {
  it('renders application root without crashing', () => {
    render(<App />);
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Chạy kiểm tra typecheck, test và build**
  - Run: `npm run typecheck` → Expected: exit code 0.
  - Run: `npm test` → Expected: `tests/setup/smoke.test.ts` PASS.
  - Run: `npm run build` → Expected: `dist/` được tạo sạch, không có file chunk `three-vendor` được tải sẵn trong `dist/index.html`.

- [ ] **Step 4: Commit**

```bash
git add .
git commit -m "chore: scaffold vite react19 ts tailwind threejs vitest workspace"
```

---

### Task 2: Frozen Core Types, Seeded PRNG, Avatars & Validation (`src/core/`)

**Files:**
- Create: `src/core/types/player.ts`
- Create: `src/core/types/room.ts`
- Create: `src/core/types/game-module.ts`
- Create: `src/core/types/protocol.ts`
- Create: `src/core/types/index.ts`
- Create: `src/core/theme.ts`
- Create: `src/core/avatars.ts`
- Create: `src/core/rng.ts`
- Create: `src/core/validation.ts`
- Create: `src/core/index.ts`
- Test: `src/core/__tests__/core.test.ts`

**Interfaces:**
- Consumes: Không có.
- Produces (tất cả re-export từ `@/core`):
  - `ThemeId` (`'sunburst' | 'mint-pop' | 'cyber-berry' | 'midnight-arcade'`), `ThemePalette` (chứa toàn bộ mã hex khớp 1–1 với `neo-brutalism-design-system.md` §3 + `seatColors: [string, string, string, string]`), `THEMES: readonly ThemePalette[]`, `DEFAULT_THEME_ID = 'sunburst'`, `THEME_STORAGE_KEY = 'boardgame_theme_id'`, `isValidThemeId(id: string): id is ThemeId`, `getThemeById(id: ThemeId): ThemePalette`.
  - `AvatarOption`, `AVATARS` (16 avatar dựng sẵn có `id`, `label`, `emoji`, `bgClass`), `isValidAvatarId(id: string): boolean`.
  - `PlayerProfile` (`{ nickname: string; avatarId: string }`), `TabSession` (`{ sessionId: string; sessionSecret: string }`), `BotDifficulty` (`'easy' | 'normal'`), `Seat` (`{ id: string; roomId: string; seatIndex: 0 | 1 | 2 | 3; isBot: boolean; isTempReplacement: boolean; botDifficulty: BotDifficulty | null; displayName: string; avatarId: string; isReady: boolean; joinedAt: string }`).
  - `RoomStatus` (`'lobby' | 'playing'`), `Room`, `PublicRoomSummary`, `ChatMessage`, `QuickReaction`, `QUICK_REACTIONS` (`['👍', '😂', '😱', '🔥', '👏', '😅']`).
  - `GameManifest<TConfig>`, `GamePlayer`, `GamePhaseStatus`, `GameEngine<TState, TAction, TConfig>`, `GameBotAdapter<TState, TAction>`, `GameBoardProps<TState, TAction, TConfig>` (gồm `theme: ThemePalette`), `GameModule<TState, TAction, TConfig>` (khớp chính xác từng thuộc tính ở Spec §6.3, gồm cả `renderMode?: '2d' | '3d'`, `isInternalDemo?: boolean`).
  - `ProtocolEvent` (discriminated union cho `ROOM_SYNC`, `SEAT_KICKED`, `PLAYER_ACTION`, `STATE_SYNC`, `ACTION_REJECTED`, `CHAT_MESSAGE`, `QUICK_REACTION`), `PresenceState`, `RoomTransport` interface (`connect`, `disconnect`, `send`, `onEvent`, `onPresenceChange`, `getOnlineSeatIds`).
  - `SeededRng` (`{ next(): number; nextInt(min: number, max: number): number; pick<T>(items: readonly T[]): T; shuffle<T>(items: readonly T[]): T[] }`), `createSeededRng(seed: number): SeededRng`.
  - `ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'`, `normalizeRoomCode(raw: string): string`, `isValidRoomCode(code: string): boolean`, `validateNickname(raw: string): { valid: true; value: string } | { valid: false; reason: string }`, `validateManifest(manifest: unknown): { valid: true; value: GameManifest } | { valid: false; errors: string[] }` (chấp nhận `id` khớp regex `/^[a-z0-9_-]+$/`, hỗ trợ `_sandbox`).

- [ ] **Step 1: Viết failing tests cho PRNG, Avatars, Room Code, Nickname và Manifest Validation**

```ts
// src/core/__tests__/core.test.ts
import { describe, it, expect } from 'vitest';
import {
  AVATARS,
  isValidAvatarId,
  THEMES,
  DEFAULT_THEME_ID,
  isValidThemeId,
  getThemeById,
  createSeededRng,
  normalizeRoomCode,
  isValidRoomCode,
  validateNickname,
  validateManifest,
} from '@/core';

describe('core primitives', () => {
  it('provides 12 to 16 unique preset avatars', () => {
    expect(AVATARS.length).toBeGreaterThanOrEqual(12);
    expect(AVATARS.length).toBeLessThanOrEqual(16);
    const ids = new Set(AVATARS.map((a) => a.id));
    expect(ids.size).toBe(AVATARS.length);
    expect(isValidAvatarId(AVATARS[0].id)).toBe(true);
    expect(isValidAvatarId('non-existent')).toBe(false);
  });

  it('defines 4 valid Neo-Brutalism themes with 4 distinct seat colors each', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['sunburst', 'mint-pop', 'cyber-berry', 'midnight-arcade']);
    expect(DEFAULT_THEME_ID).toBe('sunburst');
    expect(isValidThemeId('midnight-arcade')).toBe(true);
    expect(isValidThemeId('unknown')).toBe(false);
    expect(getThemeById('sunburst').seatColors).toHaveLength(4);
  });

  it('produces identical sequences from createSeededRng for the same seed', () => {
    const a = createSeededRng(42);
    const b = createSeededRng(42);
    expect([a.nextInt(1, 6), a.nextInt(1, 6), a.shuffle([1, 2, 3, 4])]).toEqual([
      b.nextInt(1, 6),
      b.nextInt(1, 6),
      b.shuffle([1, 2, 3, 4]),
    ]);
  });

  it('validates 6-char room codes excluding 0, O, 1, I, L', () => {
    expect(normalizeRoomCode(' a7k-9m2 ')).toBe('A7K9M2');
    expect(isValidRoomCode('A7K9M2')).toBe(true);
    expect(isValidRoomCode('A0K9M2')).toBe(false);
    expect(isValidRoomCode('AOK9M2')).toBe(false);
    expect(isValidRoomCode('A1K9M2')).toBe(false);
    expect(isValidRoomCode('AIK9M2')).toBe(false);
    expect(isValidRoomCode('ALK9M2')).toBe(false);
    expect(isValidRoomCode('SHORT')).toBe(false);
  });

  it('validates nickname trimming and max 24 chars', () => {
    expect(validateNickname('  Minh  ')).toEqual({ valid: true, value: 'Minh' });
    expect(validateNickname('   ').valid).toBe(false);
    expect(validateNickname('a'.repeat(25)).valid).toBe(false);
  });

  it('rejects invalid game manifests and accepts valid 2d/3d manifests', () => {
    const valid = {
      id: 'my-game_1',
      name: 'Trò thử nghiệm',
      shortDescription: 'Mô tả ngắn',
      rulesSummary: ['Luật 1'],
      minPlayers: 2,
      maxPlayers: 4,
      estimatedMinutes: 10,
      tags: ['vui'],
      supportsBots: true,
      botDifficulties: ['easy', 'normal'],
      renderMode: '3d',
      defaultConfig: {},
    };
    expect(validateManifest(valid).valid).toBe(true);
    expect(validateManifest({ ...valid, minPlayers: 1 }).valid).toBe(false);
    expect(validateManifest({ ...valid, maxPlayers: 5 }).valid).toBe(false);
    expect(validateManifest({ ...valid, minPlayers: 4, maxPlayers: 2 }).valid).toBe(false);
    expect(validateManifest({ ...valid, id: 'Bad ID!' }).valid).toBe(false);
    expect(validateManifest({ ...valid, renderMode: 'vr' }).valid).toBe(false);
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/core/__tests__/core.test.ts` → Expected: FAIL (modules not found).

- [ ] **Step 3: Triển khai toàn bộ files trong `src/core/`**
  - Viết các type files trong `src/core/types/` bám sát Spec §6.3 & §7.2.
  - Triển khai PRNG thuật toán Mulberry32 trong `src/core/rng.ts` (`shuffle` trả mảng mới không mutate đầu vào).
  - Khai báo 16 avatar đa dạng (động vật/nhân vật thân thiện với nền màu Tailwind phân biệt rõ) trong `src/core/avatars.ts`.
  - Triển khai `normalizeRoomCode` (trim, uppercase, bỏ khoảng trắng/dấu gạch ngang), `isValidRoomCode`, `validateNickname`, `validateManifest` trong `src/core/validation.ts`.

- [ ] **Step 4: Chạy test & typecheck xác nhận xanh**
  - Run: `npx vitest run src/core/__tests__/core.test.ts && npm run typecheck` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core
git commit -m "feat(core): freeze platform types, seeded rng, avatars, and manifest validation"
```

---

### Task 3: Reusable Game Module Contract Test Suite (`tests/contract/`)

**Files:**
- Create: `tests/contract/game-module-contract.ts`
- Test: `tests/contract/__tests__/game-module-contract.test.ts`

**Interfaces:**
- Consumes: `GameModule`, `GamePlayer`, `validateManifest` từ `@/core`.
- Produces:
  - `runGameModuleContractTests<TState, TAction, TConfig>(options: { modulePath: string; loadModule: () => Promise<GameModule<TState, TAction, TConfig>>; sampleInvalidAction?: TAction })`: đăng ký nhóm `describe` của Vitest kiểm tra mọi luật hợp đồng của một module game:
    1. `manifest` vượt qua `validateManifest`.
    2. `engine.ts`, `bot.ts`, `manifest.ts` trong thư mục `modulePath` không chứa import `react`, `@supabase/supabase-js`, `three`, `@react-three/*` và không gọi `Math.random(`.
    3. `createInitialState` cho kết quả giống hệt nhau với cùng `rngSeed` và serialize/deserialize qua `JSON.parse(JSON.stringify(...))` nguyên vẹn.
    4. `validateAction` và `applyAction` không mutate state đầu vào (`Object.freeze` đệ quy).
    5. Nếu `manifest.supportsBots === true`: `module.bot` bắt buộc tồn tại; chạy mô phỏng tối đa 200 bước với bot `easy` và `normal`, mọi nước đi Bot trả về đều vượt qua `validateAction` và tôn trọng `AbortSignal`.
    6. Nếu có `getPlayerView`: trả về kết quả JSON-serializable và không mutate state gốc.

- [ ] **Step 1: Viết failing test cho chính bộ contract suite (dùng 1 fixture hợp lệ và 1 fixture cố tình vi phạm mutate state / dùng `Math.random`)**

```ts
// tests/contract/__tests__/game-module-contract.test.ts
import { describe, it, expect } from 'vitest';
import { checkForbiddenSourcePatterns, assertImmutableStep } from '../game-module-contract';

describe('game module contract helpers', () => {
  it('flags forbidden imports and Math.random in pure engine source', () => {
    const violations = checkForbiddenSourcePatterns(
      `import * as THREE from 'three';\nconst x = Math.random();`
    );
    expect(violations).toEqual(
      expect.arrayContaining([expect.stringMatching(/three/), expect.stringMatching(/Math\.random/)])
    );
  });

  it('passes clean pure TypeScript engine source', () => {
    const violations = checkForbiddenSourcePatterns(
      `import { createSeededRng } from '@/core';\nexport const step = () => 1;`
    );
    expect(violations).toEqual([]);
  });

  it('throws when applyAction mutates input state', () => {
    const state = { score: 0 };
    expect(() =>
      assertImmutableStep(state, (s) => {
        s.score = 1;
        return s;
      })
    ).toThrow();
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run tests/contract/__tests__/game-module-contract.test.ts` → Expected: FAIL.

- [ ] **Step 3: Triển khai `tests/contract/game-module-contract.ts`**
  - Xuất `checkForbiddenSourcePatterns(source: string): string[]`, `deepFreeze<T>(obj: T): T`, `assertImmutableStep`, và `runGameModuleContractTests`.

- [ ] **Step 4: Chạy test xác nhận xanh**
  - Run: `npx vitest run tests/contract/__tests__/game-module-contract.test.ts && npm run typecheck` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/contract
git commit -m "test(contract): add reusable game module contract test suite"
```

---

## Phase 1: Hạ Tầng Supabase, Phiên Làm Việc & Quản Lý Phòng
*(Có thể giao cho Agent A chạy song song với Phase 2 & Phase 3 ngay sau khi Phase 0 hoàn tất.)*

### Task 4: Supabase SQL Schema, Views, RLS & Atomic RPCs (`supabase/migrations/`)

**Files:**
- Create: `supabase/migrations/001_initial_schema.sql`
- Create: `src/platform/supabase/client.ts`
- Create: `src/platform/supabase/rpc-types.ts`
- Test: `src/platform/supabase/__tests__/schema-contract.test.ts`

**Interfaces:**
- Consumes: `Room`, `Seat`, `PublicRoomSummary`, `BotDifficulty` từ `@/core`.
- Produces:
  - File `supabase/migrations/001_initial_schema.sql` chạy 1 lần trên Supabase SQL Editor (idempotent hoặc sạch từ đầu), gồm:
    - Extension `pgcrypto` (dùng `digest` băm `session_secret` → `session_secret_hash`).
    - Bảng `public.rooms` và `public.room_seats` (gồm cột `is_temp_replacement boolean not null default false`), ràng buộc `max_players between 2 and 4`, `seat_index between 0 and 3`, `unique(room_id, seat_index)`.
    - View `public.public_room_seats` chỉ trả về `id, room_id, seat_index, is_bot, is_temp_replacement, bot_difficulty, display_name, avatar_id, is_ready, joined_at` (ẩn tuyệt đối `session_id` và `session_secret_hash`).
    - Bật RLS trên `rooms` và `room_seats`; chặn mọi `INSERT/UPDATE/DELETE` trực tiếp từ `anon`; chỉ cho phép `SELECT` thông qua RPC hoặc view an toàn.
    - Đúng **15 hàm RPC `SECURITY DEFINER`** (đều `set search_path = public`):
      1. `create_room(p_name, p_is_public, p_display_name, p_avatar_id, p_session_id, p_session_secret)`
      2. `join_room_by_code(p_code, p_display_name, p_avatar_id, p_session_id, p_session_secret)` (tự nhận lại ghế cũ nếu trùng `session_id` + khớp `session_secret`)
      3. `leave_room(p_room_id, p_seat_id, p_session_secret, p_game_supports_bots)` (xử lý đủ 3 nhánh giữa ván: chuyển Host trước nếu Host rời; xóa phòng nếu hết người thật; chuyển thành Bot tạm `is_temp_replacement = true`, `bot_difficulty = 'normal'` nếu `p_game_supports_bots = true`, ngược lại dừng ván về `'lobby'` và xóa ghế)
      4. `kick_seat(p_room_id, p_host_seat_id, p_session_secret, p_target_seat_id)` (chỉ ở `'lobby'`)
      5. `evict_offline_seat(p_room_id, p_host_seat_id, p_session_secret, p_target_seat_id, p_game_supports_bots)` (ở `'lobby'` xóa ghế; ở `'playing'` chạy đúng luật thoát giữa ván)
      6. `toggle_ready(p_room_id, p_seat_id, p_session_secret, p_is_ready)`
      7. `update_lobby_settings(p_room_id, p_host_seat_id, p_session_secret, p_selected_game_id, p_game_config, p_is_public, p_game_max_players, p_game_supports_bots)` (tự xóa toàn bộ Bot nếu `p_game_supports_bots = false`, và tự xóa Bot dư có `seat_index` lớn nhất nếu tổng ghế vượt `p_game_max_players`)
      8. `add_bot(p_room_id, p_host_seat_id, p_session_secret, p_difficulty, p_display_name, p_avatar_id)`
      9. `remove_bot(p_room_id, p_host_seat_id, p_session_secret, p_bot_seat_id)`
      10. `start_match(p_room_id, p_host_seat_id, p_session_secret, p_initial_state)`
      11. `return_to_lobby(p_room_id, p_host_seat_id, p_session_secret)` (tự động xóa mọi ghế `is_temp_replacement = true`, đặt `is_ready = false` cho ghế người thật, xóa `game_state`, đặt `state_version = 0`)
      12. `persist_game_snapshot(p_room_id, p_host_seat_id, p_session_secret, p_expected_version, p_next_state, p_next_version)` (optimistic concurrency: từ chối nếu `rooms.state_version <> p_expected_version`)
      13. `claim_host(p_room_id, p_claimant_seat_id, p_session_secret, p_expected_old_host_id)` (nguyên tử: `UPDATE rooms SET host_seat_id = p_claimant_seat_id WHERE id = p_room_id AND host_seat_id = p_expected_old_host_id`)
      14. `heartbeat_room(p_room_id, p_host_seat_id, p_session_secret)`
      15. `list_public_rooms()` (dọn phòng `last_active_at < now() - interval '24 hours'` rồi trả về phòng công khai ở `'lobby'`, còn chỗ, `last_active_at > now() - interval '15 minutes'`).
  - `getSupabaseClient()`, `isSupabaseConfigured()` trong `src/platform/supabase/client.ts`.

- [ ] **Step 1: Viết failing schema contract test kiểm tra đủ bảng, cột, view bảo mật, 15 RPC và kiểm tra biến môi trường**

```ts
// src/platform/supabase/__tests__/schema-contract.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isSupabaseConfigured } from '../client';

const REQUIRED_RPCS = [
  'create_room',
  'join_room_by_code',
  'leave_room',
  'kick_seat',
  'evict_offline_seat',
  'toggle_ready',
  'update_lobby_settings',
  'add_bot',
  'remove_bot',
  'start_match',
  'return_to_lobby',
  'persist_game_snapshot',
  'claim_host',
  'heartbeat_room',
  'list_public_rooms',
];

describe('supabase schema contract', () => {
  const sql = readFileSync(
    resolve(process.cwd(), 'supabase/migrations/001_initial_schema.sql'),
    'utf8'
  );

  it('defines rooms, room_seats with is_temp_replacement, RLS, and safe public view', () => {
    expect(sql).toMatch(/create table\s+public\.rooms/i);
    expect(sql).toMatch(/create table\s+public\.room_seats/i);
    expect(sql).toMatch(/is_temp_replacement\s+boolean/i);
    expect(sql).toMatch(/alter table\s+public\.rooms\s+enable row level security/i);
    expect(sql).toMatch(/alter table\s+public\.room_seats\s+enable row level security/i);
    expect(sql).toMatch(/create\s+(or replace\s+)?view\s+public\.public_room_seats/i);
  });

  it('defines all 15 SECURITY DEFINER RPC functions', () => {
    for (const fn of REQUIRED_RPCS) {
      expect(sql).toMatch(new RegExp(`create\\s+(or replace\\s+)?function\\s+public\\.${fn}\\s*\\(`, 'i'));
    }
  });

  it('enforces safe room code alphabet without 0, O, 1, I, L', () => {
    expect(sql).toContain('ABCDEFGHJKMNPQRSTUVWXYZ23456789');
  });

  it('reports unconfigured when env vars are missing', () => {
    expect(typeof isSupabaseConfigured()).toBe('boolean');
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/platform/supabase/__tests__/schema-contract.test.ts` → Expected: FAIL.

- [ ] **Step 3: Viết `supabase/migrations/001_initial_schema.sql`, `src/platform/supabase/rpc-types.ts`, và `src/platform/supabase/client.ts`**
  - Trong SQL, dùng helper nội bộ `verify_seat_secret(p_seat_id uuid, p_secret text) returns boolean` và `generate_room_code() returns text` (vòng lặp sinh mã 6 ký tự tránh trùng `rooms.code`).
  - Trong `update_lobby_settings`, xử lý rõ nhánh Review Focus #2 (tự xóa bot nếu `!p_game_supports_bots` hoặc xóa bot có `seat_index` lớn nhất đến khi số ghế `<= p_game_max_players`).
  - Trong `leave_room` và `evict_offline_seat`, xử lý rõ nhánh Review Focus #4 (chuyển Host trước nếu người rời là Host, xóa phòng nếu không còn người thật, đổi thành `is_temp_replacement = true` nếu `p_game_supports_bots = true` và đổi tên hiển thị sang `display_name || ' (Bot)'`, hoặc reset về `'lobby'` nếu không hỗ trợ Bot).
  - Trong `client.ts`, khởi tạo singleton Supabase client lười (lazy), ném lỗi tiếng Việt dễ hiểu nếu thiếu `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.

- [ ] **Step 4: Chạy test & typecheck xác nhận xanh**
  - Run: `npx vitest run src/platform/supabase/__tests__/schema-contract.test.ts && npm run typecheck` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/001_initial_schema.sql src/platform/supabase
git commit -m "feat(supabase): add schema migration, RLS views, 15 RPCs, and client"
```

---

### Task 5: Profile/Tab Session Storage, Room Service, Realtime Transport & Host Migration (`src/platform/profile/`, `src/platform/room/`)

**Files:**
- Create: `src/platform/profile/profile-storage.ts`
- Create: `src/platform/room/room-service.ts`
- Create: `src/platform/room/supabase-transport.ts`
- Create: `src/platform/room/presence-host-manager.ts`
- Test: `src/platform/profile/__tests__/profile-storage.test.ts`
- Test: `src/platform/room/__tests__/presence-host-manager.test.ts`

**Interfaces:**
- Consumes: `PlayerProfile`, `TabSession`, `Room`, `Seat`, `RoomTransport`, `ProtocolEvent` từ `@/core`; `getSupabaseClient` từ `@/platform/supabase/client`.
- Produces:
  - `ProfileStorage`: `getProfile(): PlayerProfile | null`, `saveProfile(profile: PlayerProfile): void`, `getThemeId(): ThemeId`, `saveThemeId(themeId: ThemeId): void`, `getOrCreateTabSession(): TabSession`, `getActiveRoomCode(): string | null`, `setActiveRoomCode(code: string | null): void`.
  - `RoomService` (interface + `SupabaseRoomService`) với đúng 16 phương thức camelCase: `createRoom`, `joinRoomByCode`, `leaveRoom`, `kickSeat`, `evictOfflineSeat`, `toggleReady`, `updateLobbySettings`, `addBot`, `removeBot`, `startMatch`, `returnToLobby`, `persistGameSnapshot`, `claimHost`, `heartbeatRoom`, `listPublicRooms`, `getRoomSnapshot`.
  - `SupabaseRoomTransport`: triển khai `RoomTransport` dùng kênh `room:<roomId>` (Broadcast + Presence).
  - `PresenceHostManager`:
    - `constructor(deps: { roomId: string; mySeatId: string; sessionSecret: string; transport: RoomTransport; roomService: Pick<RoomService, 'claimHost' | 'evictOfflineSeat' | 'heartbeatRoom'>; getRoomState: () => { hostSeatId: string; status: RoomStatus; seats: Seat[]; gameSupportsBots: boolean }; onHostChanged: (newHostSeatId: string) => void; onRoomChanged: () => void })`
    - `start(): void`, `stop(): void` (dọn sạch mọi `setTimeout` / `setInterval` khi rời phòng).

- [ ] **Step 1: Viết failing tests cho `ProfileStorage` và `PresenceHostManager`**

```ts
// src/platform/profile/__tests__/profile-storage.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { createProfileStorage } from '../profile-storage';

describe('ProfileStorage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('persists nickname/avatar in localStorage and unique tab session in sessionStorage', () => {
    const storage = createProfileStorage();
    storage.saveProfile({ nickname: 'Lan', avatarId: 'fox' });
    expect(storage.getProfile()).toEqual({ nickname: 'Lan', avatarId: 'fox' });

    const s1 = storage.getOrCreateTabSession();
    const s2 = storage.getOrCreateTabSession();
    expect(s1).toEqual(s2);
    expect(s1.sessionId).toBeTruthy();
    expect(s1.sessionSecret).toBeTruthy();
  });
});
```

```ts
// src/platform/room/__tests__/presence-host-manager.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PresenceHostManager } from '../presence-host-manager';

describe('PresenceHostManager', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('migrates host after 4000ms only from lowest online seat_index', async () => {
    // Setup mock transport with seat 0 (host) leaving, seat 1 & seat 2 online.
    // Assert seat 2 does NOT call claimHost at 4000ms; seat 1 DOES call claimHost at 4000ms.
    // Assert if seat 0 reconnects at 3000ms, claimHost is cancelled and never called.
  });

  it('evicts offline human guest after 30000ms only on active Host and ignores bots', async () => {
    // Setup active Host (seat 0), offline human (seat 1), bot (seat 2).
    // Advance 29999ms -> evictOfflineSeat NOT called.
    // Advance 1ms -> evictOfflineSeat called once for seat 1, never for bot seat 2.
  });

  it('sends heartbeat every 60000ms while Host and clears all timers on stop()', async () => {
    // Advance 120000ms -> heartbeatRoom called twice; call stop(); advance 120000ms -> still twice.
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/platform/profile src/platform/room` → Expected: FAIL.

- [ ] **Step 3: Triển khai `profile-storage.ts`, `room-service.ts`, `supabase-transport.ts`, `presence-host-manager.ts`**
  - Dùng `crypto.randomUUID()` sinh `sessionId` và `sessionSecret`.
  - Trong `PresenceHostManager`, hằng số rõ ràng: `HOST_MIGRATION_DELAY_MS = 4_000`, `OFFLINE_EVICT_DELAY_MS = 30_000`, `HEARTBEAT_INTERVAL_MS = 60_000`.
  - Khi Host mới giành quyền thành công, kiểm tra ngay các ghế offline hiện có (nếu Host cũ vẫn offline đủ 30 giây thì cũng được dọn).

- [ ] **Step 4: Chạy test & typecheck xác nhận xanh**
  - Run: `npx vitest run src/platform/profile src/platform/room && npm run typecheck` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/platform/profile src/platform/room
git commit -m "feat(room): add tab session storage, room RPC service, transport, and host migration"
```

---

## Phase 2: Động Cơ Đồng Bộ Ván Chơi & Bot Runner
*(Có thể giao cho Agent B chạy song song với Phase 1 & Phase 3 ngay sau khi Phase 0 hoàn tất.)*

### Task 6: Match Controller, Sequential Action Queue & Snapshot Sync (`src/platform/match/`)

**Files:**
- Create: `src/platform/match/match-controller.ts`
- Test: `src/platform/match/__tests__/match-controller.test.ts`

**Interfaces:**
- Consumes: `GameModule`, `GamePlayer`, `GamePhaseStatus`, `RoomTransport`, `ProtocolEvent` từ `@/core`.
- Produces:
  - `MatchSnapshot<TState>`: `{ state: TState; stateVersion: number; phaseStatus: GamePhaseStatus; moduleError: string | null }`.
  - `MatchController<TState, TAction, TConfig>`:
    - `start(initialState: TState, initialVersion: number, isHost: boolean): void`
    - `stop(): void`
    - `promoteToHost(latestState: TState, latestVersion: number): void`
    - `demoteFromHost(): void`
    - `dispatchAction(action: TAction, actorSeatId?: string): Promise<{ ok: boolean; reason?: string }>` (nếu là Host → đưa thẳng vào hàng đợi tuần tự nội bộ; nếu là Khách → gửi `PLAYER_ACTION` kèm `actionId` và chờ `STATE_SYNC` hoặc `ACTION_REJECTED` khớp `actionId` với timeout `5000ms`)
    - `getPlayerViewState(viewerSeatId: string): TState` (bọc `try/catch` quanh `engine.getPlayerView`)
    - `subscribe(listener: (snapshot: MatchSnapshot<TState>) => void): () => void`

- [ ] **Step 1: Viết failing tests (bao gồm Review Focus #1: xử lý tuần tự hành động đồng thời / nhấp đúp và cách ly lỗi engine)**

```ts
// src/platform/match/__tests__/match-controller.test.ts
import { describe, it, expect, vi } from 'vitest';
import { MatchController } from '../match-controller';

describe('MatchController', () => {
  it('queues concurrent PLAYER_ACTION events sequentially on Host without stateVersion collision', async () => {
    // Dispatch 2 valid actions in the same tick; assert stateVersion increments 0 -> 1 -> 2,
    // persistSnapshot called with expectedVersion 0->1 then 1->2, and 2 STATE_SYNC events broadcast.
  });

  it('rejects invalid or stale double-click actions via ACTION_REJECTED without mutating state', async () => {
    // Client sends action twice; second fails validateAction; assert second promise resolves { ok: false, reason }.
  });

  it('accepts full snapshot from STATE_SYNC when stateVersion jumps ahead and ignores stale versions', () => {
    // Client at version 1 receives version 4 -> updates to 4; then receives version 3 -> ignored.
  });

  it('catches runtime exceptions thrown by engine.applyAction and sets moduleError instead of crashing', async () => {
    // Engine throws Error('boom'); assert controller catches, exposes moduleError, does not throw unhandled rejection.
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/platform/match` → Expected: FAIL.

- [ ] **Step 3: Triển khai `src/platform/match/match-controller.ts`**
  - Dùng chuỗi Promise (`actionQueue = actionQueue.then(...)`) trên Host để đảm bảo xử lý hoàn toàn tuần tự.
  - Bọc `try/catch` cho toàn bộ 4 lời gọi `validateAction`, `applyAction`, `getPhaseStatus`, `getPlayerView`.
  - Khi Host xử lý xong 1 action hợp lệ: cập nhật `stateVersion += 1`, phát `STATE_SYNC` ngay, sau đó gọi `persistSnapshot(expectedVersion, nextState, nextVersion)` bất đồng bộ (log cảnh báo nếu lưu snapshot thất bại để không làm kẹt lượt).

- [ ] **Step 4: Chạy test & typecheck xác nhận xanh**
  - Run: `npx vitest run src/platform/match && npm run typecheck` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/platform/match
git commit -m "feat(match): add host-authoritative match controller with sequential action queue"
```

---

### Task 7: Host-Only Heuristic Bot Runner (`src/platform/bot/`)

**Files:**
- Create: `src/platform/bot/bot-runner.ts`
- Test: `src/platform/bot/__tests__/bot-runner.test.ts`

**Interfaces:**
- Consumes: `GameModule`, `Seat`, `createSeededRng` từ `@/core`; `MatchController` từ `@/platform/match/match-controller`.
- Produces:
  - `BotRunner<TState, TAction, TConfig>`:
    - `constructor(deps: { module: GameModule<TState, TAction, TConfig>; controller: MatchController<TState, TAction, TConfig>; getSeats: () => Seat[]; isHost: () => boolean; onBotError: (message: string) => void; delayRangeMs?: [number, number]; timeoutMs?: number })` (mặc định `delayRangeMs = [600, 1200]`, `timeoutMs = 5000`)
    - `start(): void`
    - `stop(): void` (hủy ngay `AbortController` và toàn bộ timer đang chờ)

- [ ] **Step 1: Viết failing tests (bao gồm Review Focus #5: treo quá 5000ms, lỗi runtime, nước đi sai luật, hủy khi về Lobby / đổi Host)**

```ts
// src/platform/bot/__tests__/bot-runner.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BotRunner } from '../bot-runner';

describe('BotRunner', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('never executes when client is not Host', async () => {
    // isHost = () => false; advance 5000ms -> chooseAction called 0 times.
  });

  it('waits 600-1200ms then dispatches bot action on Host, including isTempReplacement bots', async () => {
    // Active seat is a temp replacement bot; at 500ms not dispatched; at 1200ms dispatched once.
  });

  it('aborts pending delay and chooseAction immediately on stop() without dispatching ghost moves', async () => {
    // Start turn, advance 400ms, call stop(), advance 5000ms -> dispatchAction called 0 times and signal.aborted === true.
  });

  it('reports recoverable error and stops retrying when chooseAction hangs > 5000ms, throws, or returns illegal move', async () => {
    // Test 3 sub-cases: never-resolving promise -> timeout at 5000ms calls onBotError;
    // rejected promise -> calls onBotError;
    // invalid move -> calls onBotError and does not loop infinitely.
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/platform/bot` → Expected: FAIL.

- [ ] **Step 3: Triển khai `src/platform/bot/bot-runner.ts`**
  - Theo dõi khóa `(stateVersion, botSeatId)` để chắc chắn mỗi lượt chỉ lên lịch chạy Bot tối đa 1 lần.
  - Dùng `Promise.race([module.bot.chooseAction(...), timeoutPromise(5000)])` + truyền `AbortController.signal` cho `chooseAction`.
  - Hỗ trợ chuỗi nhiều lượt Bot đi liên tiếp tự nhiên khi `stateVersion` tăng sau mỗi lượt.

- [ ] **Step 4: Chạy test & typecheck xác nhận xanh**
  - Run: `npx vitest run src/platform/bot && npm run typecheck` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/platform/bot
git commit -m "feat(bot): add host-only bot runner with natural delay, abort, and timeout guards"
```

---

## Phase 3: Registry Tự Động & Giao Diện Ứng Dụng
*(Có thể giao cho Agent C chạy song song với Phase 1 & Phase 2 ngay sau khi Phase 0 hoàn tất.)*

### Task 8: Auto-Discovery Game Registry (`src/registry/`)

**Files:**
- Create: `src/registry/game-registry.ts`
- Test: `src/registry/__tests__/game-registry.test.ts`

**Interfaces:**
- Consumes: `GameManifest`, `GameModule`, `validateManifest` từ `@/core`.
- Produces:
  - `GameRegistry` interface:
    - `listManifests(): GameManifest[]`
    - `getManifest(gameId: string): GameManifest | null`
    - `hasGame(gameId: string): boolean`
    - `loadModule(gameId: string): Promise<GameModule | null>` (có cache sau lần tải đầu tiên)
  - `createGameRegistry(manifestMap, loaderMap): GameRegistry` (cho phép inject giả lập trong unit test)
  - `gameRegistry: GameRegistry` (singleton dùng `import.meta.glob('../games/*/manifest.ts', { eager: true })` và `import.meta.glob('../games/*/index.ts', { eager: false })`).

- [ ] **Step 1: Viết failing tests (bao gồm Review Focus #3: bỏ qua manifest lỗi/trùng ID và trả `null` an toàn khi game đã bị xóa)**

```ts
// src/registry/__tests__/game-registry.test.ts
import { describe, it, expect, vi } from 'vitest';
import { createGameRegistry } from '../game-registry';

describe('createGameRegistry', () => {
  it('registers valid manifests, skips invalid or duplicate IDs with warnings, and lazy-loads modules', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const loader = vi.fn(async () => ({ default: { manifest: validManifest, engine: {}, BoardComponent: () => null } }));
    const reg = createGameRegistry(
      {
        '../games/good/manifest.ts': { manifest: validManifest },
        '../games/bad/manifest.ts': { manifest: { id: 'BAD!', minPlayers: 1 } },
        '../games/dup/manifest.ts': { manifest: validManifest },
      },
      { '../games/good/index.ts': loader }
    );

    expect(reg.listManifests().map((m) => m.id)).toEqual(['good']);
    expect(loader).not.toHaveBeenCalled();
    expect(await reg.loadModule('good')).not.toBeNull();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(await reg.loadModule('good')).not.toBeNull();
    expect(loader).toHaveBeenCalledTimes(1); // cached
    expect(await reg.loadModule('deleted-game')).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/registry` → Expected: FAIL.

- [ ] **Step 3: Triển khai `src/registry/game-registry.ts`**
  - Kiểm tra khớp tên thư mục với `manifest.id`; ghi `console.warn` và bỏ qua nếu không hợp lệ hoặc trùng ID.
  - Bọc `try/catch` trong `loadModule` để nếu file game lỗi cú pháp hoặc thiếu export thì ghi log và trả `null` thay vì crash toàn trang.

- [ ] **Step 4: Chạy test & typecheck xác nhận xanh**
  - Run: `npx vitest run src/registry && npm run typecheck` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/registry
git commit -m "feat(registry): add auto-discovery lazy-loading game registry with fault tolerance"
```

---

### Task 9: Neo-Brutalism Shared UI (`src/shared/ui/`), Theme Switcher, Store, Trang Chủ & Trang Tìm Phòng

**Files:**
- Create: `src/shared/ui/BrutalButton.tsx`, `src/shared/ui/BrutalCard.tsx`, `src/shared/ui/BrutalBadge.tsx`, `src/shared/ui/BrutalInput.tsx`, `src/shared/ui/BrutalModal.tsx`, `src/shared/ui/index.ts`
- Create: `src/app/store/useAppStore.ts`
- Create: `src/app/components/ThemeSwitcher.tsx`
- Create: `src/app/components/AvatarPicker.tsx`
- Create: `src/app/components/SupabaseSetupBanner.tsx` (hiện hướng dẫn tiếng Việt nhẹ nhàng nếu chạy local mà chưa điền `.env.local`)
- Create: `src/app/pages/HomePage.tsx`
- Create: `src/app/pages/BrowseRoomsPage.tsx`
- Modify: `src/App.tsx` (gắn `BrowserRouter` với 3 route `/`, `/rooms`, `/room/:code` + đồng bộ `data-theme` trên `<html>`)
- Test: `src/app/__tests__/home-and-browse.test.tsx`

**Interfaces:**
- Consumes: `AVATARS`, `THEMES`, `ThemeId`, `getThemeById`, `validateNickname`, `normalizeRoomCode`, `isValidRoomCode` từ `@/core`; `ProfileStorage`, `RoomService` từ `@/platform/*`; `gameRegistry` từ `@/registry/game-registry`.
- Produces:
  - `src/shared/ui/index.ts`: xuất `BrutalButton`, `BrutalCard`, `BrutalBadge`, `BrutalInput`, `BrutalModal` tuân thủ Design System Neo-Brutalism (chỉ dùng semantic tokens, tuyệt đối không re-export `SafeThreeCanvas`).
  - `ThemeSwitcher`: chọn nhanh 1 trong 4 theme (`sunburst`, `mint-pop`, `cyber-berry`, `midnight-arcade`), cập nhật `document.documentElement.dataset.theme` và lưu `localStorage('boardgame_theme_id')` ngay lập tức không tải lại trang.
  - `useAppStore`: giữ `themeId`, `setThemeId`, `profile`, `tabSession`, `room`, `seats`, `onlineSeatIds`, `messages`, `reactions`, `toast`.
  - Routes: `/` (`HomePage`), `/rooms` (`BrowseRoomsPage`), `/room/:code` (`RoomPage`).

- [ ] **Step 1: Viết failing UI tests cho `ThemeSwitcher`, Trang chủ và Trang Tìm phòng**

```tsx
// src/app/__tests__/home-and-browse.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomePage } from '@/app/pages/HomePage';
import { BrowseRoomsPage } from '@/app/pages/BrowseRoomsPage';
import { ThemeSwitcher } from '@/app/components/ThemeSwitcher';

describe('ThemeSwitcher, HomePage & BrowseRoomsPage', () => {
  it('switches themes live, updates html[data-theme], and persists to localStorage', () => {
    render(<ThemeSwitcher />);
    // Open switcher, click "Đêm Arcade" -> document.documentElement.dataset.theme === 'midnight-arcade'
    // and localStorage.getItem('boardgame_theme_id') === 'midnight-arcade'.
  });

  it('blocks creating/joining room until nickname is non-empty and lets user pick an avatar', () => {
    // Render HomePage, verify validation message on empty nickname, fill nickname + pick avatar,
    // enter lowercase room code 'a7k9m2' -> calls joinRoomByCode with 'A7K9M2'.
  });

  it('renders public rooms list with seat ratio and empty state', async () => {
    // Render BrowseRoomsPage with mocked listPublicRooms returning 1 room (2/4) and empty list case.
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/app/__tests__/home-and-browse.test.tsx` → Expected: FAIL.

- [ ] **Step 3: Triển khai `src/shared/ui/*`, store, `ThemeSwitcher`, `AvatarPicker`, `SupabaseSetupBanner`, `HomePage`, `BrowseRoomsPage` và cập nhật `src/App.tsx`**
  - Tuân thủ chặt `docs/design-system/neo-brutalism-design-system.md`: viền đậm `border-2`/`border-[3px]`, bóng cứng `shadow-brutal`, hiệu ứng nhấn nút xúc giác, font tiếng Việt `Space Grotesk` + `Be Vietnam Pro` + `JetBrains Mono`, không hard-code màu nền/chữ tĩnh.
  - Đặt `ThemeSwitcher` ở thanh tiêu đề dùng chung để người chơi đổi màu bất cứ lúc nào.
  - Nếu người dùng mở thẳng link mời `/room/A7K9M2` khi chưa từng đặt nickname, tự lưu đường dẫn đích và hiện hộp thoại chọn Nickname + Avatar ngay trước khi vào phòng.

- [ ] **Step 4: Chạy test & typecheck xác nhận xanh**
  - Run: `npx vitest run src/app/__tests__/home-and-browse.test.tsx && npm run typecheck` → Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/ui src/App.tsx src/app/store src/app/components/ThemeSwitcher.tsx src/app/components/AvatarPicker.tsx src/app/components/SupabaseSetupBanner.tsx src/app/pages/HomePage.tsx src/app/pages/BrowseRoomsPage.tsx src/app/__tests__/home-and-browse.test.tsx
git commit -m "feat(ui): add neo-brutalism primitives, multi-theme switcher, home, and room browser"
```

---

### Task 10: Phòng Chờ (`LobbyView`), Chat/Biểu Cảm, Khung Bàn Chơi (`GameShell`), `GameErrorBoundary` & `SafeThreeCanvas`

**Files:**
- Create: `src/shared/ui/SafeThreeCanvas.tsx` (tách riêng khỏi `src/shared/ui/index.ts`)
- Create: `src/app/components/GameErrorBoundary.tsx`
- Create: `src/app/components/RoomChat.tsx`
- Create: `src/app/components/LobbyView.tsx`
- Create: `src/app/components/GameShell.tsx`
- Create: `src/app/pages/RoomPage.tsx`
- Test: `src/app/__tests__/room-shell.test.tsx`

**Interfaces:**
- Consumes: `GameModule`, `GameManifest`, `Seat`, `Room`, `QUICK_REACTIONS`, `getThemeById` từ `@/core`; `BrutalButton`, `BrutalCard`, `BrutalBadge`, `BrutalModal` từ `@/shared/ui`; `RoomService`, `PresenceHostManager`, `MatchController`, `BotRunner` từ `@/platform/*`; `gameRegistry` từ `@/registry/game-registry`.
- Produces:
  - `GameErrorBoundary`: bọc `<GameBoard />`, bắt mọi lỗi render và hiển thị thông báo kèm nút `[Quay lại phòng chờ]` (Host) / `[Rời phòng]`.
  - `SafeThreeCanvas` (`src/shared/ui/SafeThreeCanvas.tsx`): component bọc dùng chung cho mọi game 3D (`checkWebGLSupport()`, lắng nghe `webglcontextlost`, giải phóng WebGL context khi unmount). **Quan trọng:** `RoomPage`, `GameShell` và `src/shared/ui/index.ts` tuyệt đối không được import `SafeThreeCanvas` — chỉ các module game 3D (`src/games/<id>/ui.tsx`) mới import nó trực tiếp, đảm bảo Vite không kéo `three-vendor` vào gói tải chính.
  - `RoomChat`: chat tối đa 200 ký tự, chống spam 1 tin/giây, giữ tối đa 50 tin gần nhất + 6 biểu cảm nhanh (`👍 😂 😱 🔥 👏 😅`).
  - `LobbyView`: quản lý 4 ghế (tô màu theo `seatColors[0..3]`), nút `+ Thêm Bot` (ẩn khi `supportsBots === false`), nút `✕` mời/xóa ghế khách cho Host, chọn game (gắn nhãn `3D` khi `renderMode === '3d'`, nhãn `Demo` khi `isInternalDemo`), `ConfigEditor` tùy chọn, sao chép link mời, `ThemeSwitcher`, nút `Sẵn sàng` / `Bắt đầu ván`.
  - `GameShell`: thanh điều khiển phòng Neo-Brutalism gọn nhẹ (`h-14`, có `ThemeSwitcher` đổi màu ngay trong ván mà không unmount `<GameBoard />`), truyền `theme={getThemeById(themeId)}` vào `<GameBoard />`, vùng bàn chơi (`w-full h-full overflow-hidden` cho `renderMode === '3d'`), hộp kết quả cuối ván (`[Chơi lại]` / `[Về phòng chờ]`), kết nối đầy đủ `RoomPage`.

- [ ] **Step 1: Viết failing tests (bao gồm Review Focus #2 và #3 + cách ly lỗi + chat limit + WebGL fallback)**

```tsx
// src/app/__tests__/room-shell.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GameErrorBoundary } from '@/app/components/GameErrorBoundary';
import { SafeThreeCanvas } from '@/shared/ui/SafeThreeCanvas';
import { RoomChat } from '@/app/components/RoomChat';
import { LobbyView } from '@/app/components/LobbyView';

describe('Room UI & Fault Isolation', () => {
  it('isolates crashing game UI inside GameErrorBoundary and offers return-to-lobby for Host', () => {
    const Boom = () => {
      throw new Error('broken board');
    };
    const onReturn = vi.fn();
    render(
      <GameErrorBoundary gameName="Game lỗi" isHost={true} onReturnToLobby={onReturn} onLeaveRoom={vi.fn()}>
        <Boom />
      </GameErrorBoundary>
    );
    expect(screen.getByText(/Game lỗi/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quay lại phòng chờ/i }));
    expect(onReturn).toHaveBeenCalledTimes(1);
  });

  it('hides Add Bot controls when selected game has supportsBots=false and blocks start if seats exceed maxPlayers', () => {
    // Render LobbyView with 3 human seats and a 2-player supportsBots=false game;
    // assert "+ Thêm Bot" is absent and "Bắt đầu ván" button is disabled with clear explanation.
  });

  it('falls back gracefully to "Chưa chọn game" when room references a deleted game ID', () => {
    // Render LobbyView with selectedGameId="deleted-game" not in registry -> renders "Chưa chọn game", no crash.
  });

  it('enforces 200-char limit, 1 msg/sec rate limit, and keeps at most 50 messages in RoomChat', () => {
    // Send two messages within 500ms -> onSend called once; pass 55 messages -> renders last 50.
  });

  it('renders Vietnamese fallback inside SafeThreeCanvas when WebGL is unavailable', () => {
    render(<SafeThreeCanvas webglSupportedOverride={false}>{null}</SafeThreeCanvas>);
    expect(screen.getByText(/WebGL/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/app/__tests__/room-shell.test.tsx` → Expected: FAIL.

- [ ] **Step 3: Triển khai `GameErrorBoundary`, `SafeThreeCanvas`, `RoomChat`, `LobbyView`, `GameShell`, và `RoomPage`**
  - Lưu ý `SafeThreeCanvas` chỉ import `@react-three/fiber` khi thực sự được render (nên dùng `React.lazy` hoặc chỉ để các module game 3D import `SafeThreeCanvas` trực tiếp để không kéo `three-vendor` vào chunk chính!).
  - Trong `RoomPage`: gắn `PresenceHostManager`, `MatchController`, `BotRunner`, xử lý `SEAT_KICKED` (chuyển hướng về `/` kèm thông báo), xử lý Host chuyển quyền mượt mà không làm mất màn hình game.

- [ ] **Step 4: Chạy test, typecheck & kiểm tra bundle code-splitting 3D**
  - Run: `npx vitest run src/app && npm run typecheck && npm run build`
  - Expected: toàn bộ test PASS và file `dist/index.html` không preload `three-vendor`.

- [ ] **Step 5: Commit**

```bash
git add src/shared/ui/SafeThreeCanvas.tsx src/app
git commit -m "feat(ui): add lobby, game shell, room chat, error boundary, and safe 3D canvas"
```

---

## Phase 4: Module Kiểm Chứng `_sandbox` & Kiểm Thử Tích Hợp Đầu-Cuối

### Task 11: Minimal `_sandbox` Verification Module & End-to-End Platform Integration Tests

**Files:**
- Create: `src/games/_sandbox/manifest.ts`
- Create: `src/games/_sandbox/engine.ts`
- Create: `src/games/_sandbox/bot.ts`
- Create: `src/games/_sandbox/ui.tsx`
- Create: `src/games/_sandbox/index.ts`
- Test: `src/games/_sandbox/__tests__/sandbox.test.ts`
- Test: `tests/integration/platform-flow.test.ts`

**Interfaces:**
- Consumes: `GameModule`, `createSeededRng` từ `@/core`; `BrutalButton`, `BrutalCard`, `BrutalBadge` từ `@/shared/ui`; `runGameModuleContractTests` từ `tests/contract/game-module-contract.ts`.
- Produces:
  - Module kiểm chứng `_sandbox` ("Đua Chạm Mốc 10 Điểm"):
    - `manifest`: `id: '_sandbox'`, `isInternalDemo: true`, `minPlayers: 2`, `maxPlayers: 4`, `supportsBots: true`, `botDifficulties: ['easy', 'normal']`, `renderMode: '2d'`, `defaultConfig: { targetScore: 10 }`.
    - `engine`: mỗi lượt người chơi chọn `{ type: 'roll' }` (tung 1–3 điểm theo PRNG có seed) hoặc `{ type: 'use_bonus' }` (dùng lá thưởng bí mật +2 điểm 1 lần/ván); `getPlayerView` ẩn trạng thái lá thưởng của người khác để kiểm chứng cơ chế ẩn thông tin trên UI.
    - `bot`: mức `easy` chọn ngẫu nhiên hợp lệ; mức `normal` ưu tiên dùng lá thưởng khi có thể về đích ngay trong lượt đó.
    - `ui`: bảng điểm Neo-Brutalism gọn nhẹ dùng `BrutalCard` / `BrutalButton` và `theme.seatColors` (không hard-code màu tĩnh), nút thao tác rõ ràng, hiển thị lá thưởng bí mật của riêng mình.

- [ ] **Step 1: Viết failing tests gồm Contract Suite cho `_sandbox` và Integration Test toàn luồng (bao gồm Review Focus #4)**

```ts
// src/games/_sandbox/__tests__/sandbox.test.ts
import { resolve } from 'node:path';
import { runGameModuleContractTests } from '../../../../tests/contract/game-module-contract';

runGameModuleContractTests({
  modulePath: resolve(process.cwd(), 'src/games/_sandbox'),
  loadModule: async () => (await import('../index')).default,
});
```

```ts
// tests/integration/platform-flow.test.ts
import { describe, it, expect, vi } from 'vitest';
import { createGameRegistry } from '@/registry/game-registry';
import { MatchController } from '@/platform/match/match-controller';
import { BotRunner } from '@/platform/bot/bot-runner';
import sandboxModule from '@/games/_sandbox';

describe('platform end-to-end integration flow', () => {
  it('runs a 4-seat match (2 humans + 2 bots), handles mid-match human departure -> temp bot takeover, host migration, finish, and lobby cleanup', async () => {
    // 1. Start match with 2 humans (seat 0 Host, seat 1 Guest) + 2 bots (seat 2, seat 3).
    // 2. Seat 0 & Seat 1 play valid actions; bots auto-play via BotRunner.
    // 3. Simulate Seat 0 (Host) departing -> seat 1 promoted to Host, seat 0 converted to isTempReplacement bot.
    // 4. Seat 1's BotRunner drives remaining bot turns until phaseStatus.status === 'finished'.
    // 5. Assert winnerSeatIds non-empty, all synced clients match final stateVersion.
  });

  it('keeps registry and app build clean when _sandbox module is removed', () => {
    const emptyRegistry = createGameRegistry({}, {});
    expect(emptyRegistry.listManifests()).toEqual([]);
    expect(emptyRegistry.hasGame('_sandbox')).toBe(false);
  });
});
```

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `npx vitest run src/games/_sandbox tests/integration` → Expected: FAIL.

- [ ] **Step 3: Triển khai `src/games/_sandbox/{manifest,engine,bot,ui,index}.ts`**
  - Tuân thủ tuyệt đối ranh giới: `engine.ts` & `bot.ts` chỉ import từ `@/core`, không dùng `Math.random()`.

- [ ] **Step 4: Chạy toàn bộ bộ kiểm thử và build sản phẩm cuối**
  - Run: `npm run typecheck && npm test && npm run build`
  - Expected: 100% test PASS (bao gồm smoke, core, contract, supabase schema, profile, presence/host migration, match controller, bot runner, registry, UI, `_sandbox`, integration) và `npm run build` thành công không cảnh báo lỗi.

- [ ] **Step 5: Commit**

```bash
git add src/games/_sandbox tests/integration
git commit -m "feat(sandbox): add minimal verification module and end-to-end platform tests"
```
