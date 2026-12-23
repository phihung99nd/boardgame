export const DISABLED_GAMES_STORAGE_KEY = 'boardgame_admin_disabled_games';

/**
 * Danh sách mặc định các game ID bị tắt ở mức mã nguồn.
 * Admin có thể thêm/bớt game ID tại đây để ẩn game khỏi app mà không cần xóa thư mục trong src/games/.
 */
export const DEFAULT_DISABLED_GAME_IDS: readonly string[] = [];

/**
 * Phân tích chuỗi danh sách game ID phân tách bằng dấu phẩy (VD: "_sandbox, poker").
 */
export function parseGameIdList(raw: string | undefined | null): string[] {
  if (!raw || typeof raw !== 'string') {
    return [];
  }

  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const id = part.trim().toLowerCase();
    if (id.length > 0) {
      seen.add(id);
    }
  }
  return Array.from(seen);
}

/**
 * Kiểm tra chế độ quản trị (/admin & ghi đè localStorage) có được bật hay không.
 * - Mặc định chỉ bật khi chạy local (`import.meta.env.DEV === true`).
 * - Khi build/deploy production, tự động tắt và ẩn hoàn toàn để người chơi không thể tự ý đổi cấu hình.
 * - Chỉ bật ngoài môi trường dev nếu cấu hình rõ ràng `VITE_ENABLE_ADMIN=true`.
 */
export function isAdminModeEnabled(envOverride?: {
  dev?: boolean;
  enableAdmin?: string;
}): boolean {
  if (envOverride !== undefined) {
    return Boolean(envOverride.dev) || envOverride.enableAdmin?.trim().toLowerCase() === 'true';
  }
  const env = import.meta.env as { DEV?: boolean; VITE_ENABLE_ADMIN?: string };
  if (env.DEV) {
    return true;
  }
  return env.VITE_ENABLE_ADMIN?.trim().toLowerCase() === 'true';
}

/**
 * Đọc danh sách game bị tắt từ biến môi trường VITE_DISABLED_GAMES.
 */
export function getEnvDisabledGameIds(rawEnv?: string): string[] {
  if (rawEnv !== undefined) {
    return parseGameIdList(rawEnv);
  }
  const env = import.meta.env as Record<string, string | undefined>;
  return parseGameIdList(env.VITE_DISABLED_GAMES);
}

function getLocalStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Đọc danh sách ghi đè do admin cấu hình trên trình duyệt (localStorage).
 * Trả về `null` nếu chưa có ghi đè local (dùng mặc định config/env).
 */
export function readAdminDisabledGameIds(): string[] | null {
  const storage = getLocalStorage();
  if (!storage) {
    return null;
  }

  try {
    const raw = storage.getItem(DISABLED_GAMES_STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return null;
    }
    const normalized = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim().length > 0) {
        normalized.add(item.trim().toLowerCase());
      }
    }
    return Array.from(normalized);
  } catch {
    return null;
  }
}

export function writeAdminDisabledGameIds(disabledIds: readonly string[]): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }

  const normalized = Array.from(
    new Set(
      disabledIds
        .map((id) => id.trim().toLowerCase())
        .filter((id) => id.length > 0)
    )
  ).sort();

  storage.setItem(DISABLED_GAMES_STORAGE_KEY, JSON.stringify(normalized));
}

export function clearAdminDisabledGameIds(): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  storage.removeItem(DISABLED_GAMES_STORAGE_KEY);
}

export function formatEnvDisabledGames(disabledIds: readonly string[]): string {
  const sorted = Array.from(new Set(disabledIds.map((id) => id.trim()).filter(Boolean))).sort();
  return `VITE_DISABLED_GAMES=${sorted.join(',')}`;
}

export function formatConfigDisabledGamesSnippet(disabledIds: readonly string[]): string {
  const sorted = Array.from(new Set(disabledIds.map((id) => id.trim()).filter(Boolean))).sort();
  if (sorted.length === 0) {
    return 'export const DEFAULT_DISABLED_GAME_IDS: readonly string[] = [];';
  }
  const items = sorted.map((id) => `  '${id}',`).join('\n');
  return `export const DEFAULT_DISABLED_GAME_IDS: readonly string[] = [\n${items}\n];`;
}
