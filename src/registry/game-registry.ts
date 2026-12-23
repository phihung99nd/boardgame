import { validateManifest, type GameManifest, type GameModule } from '@/core';
import {
  DEFAULT_DISABLED_GAME_IDS,
  DISABLED_GAMES_STORAGE_KEY,
  clearAdminDisabledGameIds,
  getEnvDisabledGameIds,
  isAdminModeEnabled,
  readAdminDisabledGameIds,
  writeAdminDisabledGameIds,
} from './game-config';

export type GameDisableSource = 'none' | 'config' | 'env' | 'local';

export interface AdminGameEntry {
  manifest: GameManifest;
  enabled: boolean;
  disabledByConfig: boolean;
  disabledByEnv: boolean;
  hasLocalOverride: boolean;
  disableSource: GameDisableSource;
}

export interface GameRegistryOptions {
  staticDisabledGameIds?: readonly string[];
  envDisabledGameIds?: readonly string[];
  useLocalStorageOverride?: boolean;
}

export interface GameRegistry {
  listManifests(): GameManifest[];
  getManifest(gameId: string): GameManifest | null;
  hasGame(gameId: string): boolean;
  loadModule(gameId: string): Promise<GameModule | null>;
  subscribe?(listener: () => void): () => void;
  getVersion?(): number;
}

export interface AdminGameRegistry extends GameRegistry {
  listAllManifests(): GameManifest[];
  listAdminGameEntries(): AdminGameEntry[];
  isGameEnabled(gameId: string): boolean;
  getDisabledGameIds(): string[];
  hasLocalOverride(): boolean;
  setGameEnabled(gameId: string, enabled: boolean): void;
  setDisabledGameIds(gameIds: readonly string[]): void;
  resetAdminOverrides(): void;
  subscribe(listener: () => void): () => void;
  getVersion(): number;
}

export type ManifestMap = Record<string, unknown>;
export type GameModuleLoader = () => Promise<unknown>;
export type LoaderMap = Record<string, GameModuleLoader>;

const MANIFEST_PATH_PATTERN = /(?:^|\/)games\/([^/]+)\/manifest\.ts$/;
const INDEX_PATH_PATTERN = /(?:^|\/)games\/([^/]+)\/index\.ts$/;

function extractFolderName(path: string, pattern: RegExp): string | null {
  const match = pattern.exec(path);
  return match ? match[1] : null;
}

function extractManifestExport(mod: unknown): unknown {
  if (typeof mod === 'object' && mod !== null && 'manifest' in mod) {
    return (mod as { manifest: unknown }).manifest;
  }
  return undefined;
}

function isValidLoadedModule(candidate: unknown): candidate is GameModule {
  if (typeof candidate !== 'object' || candidate === null) {
    return false;
  }
  const mod = candidate as Record<string, unknown>;
  const hasBoardComponent =
    typeof mod.BoardComponent === 'function' ||
    (typeof mod.BoardComponent === 'object' && mod.BoardComponent !== null);

  return (
    typeof mod.manifest === 'object' &&
    mod.manifest !== null &&
    typeof mod.engine === 'object' &&
    mod.engine !== null &&
    hasBoardComponent
  );
}

function normalizeIds(ids: readonly string[]): Set<string> {
  const result = new Set<string>();
  for (const id of ids) {
    const trimmed = id.trim().toLowerCase();
    if (trimmed.length > 0) {
      result.add(trimmed);
    }
  }
  return result;
}

/**
 * Tạo GameRegistry từ danh sách manifest (nạp sẵn) và loader (lazy-load).
 * Bỏ qua các module sai định dạng, lệch tên thư mục hoặc trùng ID kèm cảnh báo.
 * Hỗ trợ ẩn/bật game qua config nguồn, biến môi trường VITE_DISABLED_GAMES và trang /admin (localStorage).
 */
export function createGameRegistry(
  manifestMap: ManifestMap,
  loaderMap: LoaderMap,
  options: GameRegistryOptions = {}
): AdminGameRegistry {
  const manifests = new Map<string, GameManifest>();
  const loaders = new Map<string, GameModuleLoader>();
  const moduleCache = new Map<string, GameModule>();
  const inFlightLoads = new Map<string, Promise<GameModule | null>>();
  const listeners = new Set<() => void>();

  const configDisabled = normalizeIds(options.staticDisabledGameIds ?? []);
  const envDisabled = normalizeIds(options.envDisabledGameIds ?? []);
  const useLocalStorage = options.useLocalStorageOverride ?? false;

  let localOverride: Set<string> | null = useLocalStorage
    ? (() => {
        const stored = readAdminDisabledGameIds();
        return stored === null ? null : normalizeIds(stored);
      })()
    : null;
  let version = 0;

  for (const [path, mod] of Object.entries(manifestMap)) {
    const folderName = extractFolderName(path, MANIFEST_PATH_PATTERN);
    if (!folderName) {
      console.warn(`[GameRegistry] Bỏ qua đường dẫn manifest không hợp lệ: ${path}`);
      continue;
    }

    const rawManifest = extractManifestExport(mod);
    const validation = validateManifest(rawManifest);
    if (!validation.valid) {
      console.warn(
        `[GameRegistry] Bỏ qua manifest không hợp lệ tại ${path}:`,
        validation.errors
      );
      continue;
    }

    const manifest = validation.value;
    if (folderName !== manifest.id) {
      console.warn(
        `[GameRegistry] Bỏ qua ${path}: tên thư mục "${folderName}" không khớp manifest.id "${manifest.id}"`
      );
      continue;
    }

    if (manifests.has(manifest.id)) {
      console.warn(
        `[GameRegistry] Bỏ qua manifest trùng ID "${manifest.id}" tại ${path}`
      );
      continue;
    }

    manifests.set(manifest.id, manifest);
  }

  for (const [path, loader] of Object.entries(loaderMap)) {
    const folderName = extractFolderName(path, INDEX_PATH_PATTERN);
    if (!folderName || typeof loader !== 'function') {
      continue;
    }
    if (!loaders.has(folderName)) {
      loaders.set(folderName, loader);
    }
  }

  function getEffectiveDisabledSet(): Set<string> {
    if (localOverride !== null) {
      return new Set(localOverride);
    }
    const merged = new Set<string>(configDisabled);
    for (const id of envDisabled) {
      merged.add(id);
    }
    return merged;
  }

  function isEnabledInternal(gameId: string): boolean {
    if (!manifests.has(gameId)) {
      return false;
    }
    return !getEffectiveDisabledSet().has(gameId.toLowerCase());
  }

  function notify(): void {
    version += 1;
    for (const listener of listeners) {
      listener();
    }
  }

  function syncFromStorageEvent(event: StorageEvent): void {
    if (event.key !== DISABLED_GAMES_STORAGE_KEY && event.key !== null) {
      return;
    }
    const stored = readAdminDisabledGameIds();
    localOverride = stored === null ? null : normalizeIds(stored);
    notify();
  }

  if (useLocalStorage && typeof window !== 'undefined') {
    window.addEventListener('storage', syncFromStorageEvent);
  }

  return {
    listManifests(): GameManifest[] {
      const disabled = getEffectiveDisabledSet();
      return Array.from(manifests.values()).filter(
        (manifest) => !disabled.has(manifest.id.toLowerCase())
      );
    },

    listAllManifests(): GameManifest[] {
      return Array.from(manifests.values());
    },

    listAdminGameEntries(): AdminGameEntry[] {
      const disabled = getEffectiveDisabledSet();
      const usingLocal = localOverride !== null;

      return Array.from(manifests.values()).map((manifest) => {
        const key = manifest.id.toLowerCase();
        const disabledByConfig = configDisabled.has(key);
        const disabledByEnv = envDisabled.has(key);
        const isDisabled = disabled.has(key);
        const enabled = !isDisabled;

        let disableSource: GameDisableSource = 'none';
        if (isDisabled) {
          if (usingLocal && !disabledByConfig && !disabledByEnv) {
            disableSource = 'local';
          } else if (disabledByEnv) {
            disableSource = 'env';
          } else if (disabledByConfig) {
            disableSource = 'config';
          } else {
            disableSource = 'local';
          }
        }

        const sourceEnabled = !disabledByConfig && !disabledByEnv;
        const hasLocalOverride = usingLocal && enabled !== sourceEnabled;

        return {
          manifest,
          enabled,
          disabledByConfig,
          disabledByEnv,
          hasLocalOverride,
          disableSource,
        };
      });
    },

    getManifest(gameId: string): GameManifest | null {
      if (!isEnabledInternal(gameId)) {
        return null;
      }
      return manifests.get(gameId) ?? null;
    },

    hasGame(gameId: string): boolean {
      return isEnabledInternal(gameId);
    },

    isGameEnabled(gameId: string): boolean {
      return isEnabledInternal(gameId);
    },

    getDisabledGameIds(): string[] {
      return Array.from(getEffectiveDisabledSet()).sort();
    },

    hasLocalOverride(): boolean {
      return localOverride !== null;
    },

    setGameEnabled(gameId: string, enabled: boolean): void {
      const key = gameId.trim().toLowerCase();
      if (!key) {
        return;
      }

      const nextDisabled = getEffectiveDisabledSet();
      if (enabled) {
        nextDisabled.delete(key);
      } else {
        nextDisabled.add(key);
      }

      localOverride = nextDisabled;
      if (useLocalStorage) {
        writeAdminDisabledGameIds(Array.from(nextDisabled));
      }
      notify();
    },

    setDisabledGameIds(gameIds: readonly string[]): void {
      const nextDisabled = normalizeIds(gameIds);
      localOverride = nextDisabled;
      if (useLocalStorage) {
        writeAdminDisabledGameIds(Array.from(nextDisabled));
      }
      notify();
    },

    resetAdminOverrides(): void {
      localOverride = null;
      if (useLocalStorage) {
        clearAdminDisabledGameIds();
      }
      notify();
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    getVersion(): number {
      return version;
    },

    async loadModule(gameId: string): Promise<GameModule | null> {
      if (!manifests.has(gameId)) {
        console.warn(`[GameRegistry] Không tìm thấy game "${gameId}" trong danh mục`);
        return null;
      }

      if (!isEnabledInternal(gameId)) {
        console.warn(
          `[GameRegistry] Game "${gameId}" đang bị tắt bởi cấu hình quản trị nên không được nạp`
        );
        return null;
      }

      const cached = moduleCache.get(gameId);
      if (cached) {
        return cached;
      }

      const pending = inFlightLoads.get(gameId);
      if (pending) {
        return pending;
      }

      const loader = loaders.get(gameId);
      if (!loader) {
        console.warn(`[GameRegistry] Không tìm thấy file index.ts cho game "${gameId}"`);
        return null;
      }

      const loadPromise = (async (): Promise<GameModule | null> => {
        try {
          const loaded = await loader();
          const candidate =
            typeof loaded === 'object' && loaded !== null && 'default' in loaded
              ? (loaded as { default: unknown }).default
              : loaded;

          if (!isValidLoadedModule(candidate)) {
            console.warn(
              `[GameRegistry] Module game "${gameId}" thiếu export hợp lệ (manifest, engine, BoardComponent)`
            );
            return null;
          }

          moduleCache.set(gameId, candidate);
          return candidate;
        } catch (error) {
          console.error(`[GameRegistry] Lỗi khi tải module game "${gameId}":`, error);
          return null;
        } finally {
          inFlightLoads.delete(gameId);
        }
      })();

      inFlightLoads.set(gameId, loadPromise);
      return loadPromise;
    },
  };
}

const manifestModules = import.meta.glob('../games/*/manifest.ts', { eager: true });
const moduleLoaders = import.meta.glob('../games/*/index.ts', { eager: false });

export const gameRegistry: AdminGameRegistry = createGameRegistry(
  manifestModules,
  moduleLoaders,
  {
    staticDisabledGameIds: DEFAULT_DISABLED_GAME_IDS,
    envDisabledGameIds: getEnvDisabledGameIds(),
    useLocalStorageOverride: isAdminModeEnabled(),
  }
);
