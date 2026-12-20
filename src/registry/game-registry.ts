import { validateManifest, type GameManifest, type GameModule } from '@/core';

export interface GameRegistry {
  listManifests(): GameManifest[];
  getManifest(gameId: string): GameManifest | null;
  hasGame(gameId: string): boolean;
  loadModule(gameId: string): Promise<GameModule | null>;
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

/**
 * Tạo GameRegistry từ danh sách manifest (nạp sẵn) và loader (lazy-load).
 * Bỏ qua các module sai định dạng, lệch tên thư mục hoặc trùng ID kèm cảnh báo.
 */
export function createGameRegistry(
  manifestMap: ManifestMap,
  loaderMap: LoaderMap
): GameRegistry {
  const manifests = new Map<string, GameManifest>();
  const loaders = new Map<string, GameModuleLoader>();
  const moduleCache = new Map<string, GameModule>();
  const inFlightLoads = new Map<string, Promise<GameModule | null>>();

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

  return {
    listManifests(): GameManifest[] {
      return Array.from(manifests.values());
    },

    getManifest(gameId: string): GameManifest | null {
      return manifests.get(gameId) ?? null;
    },

    hasGame(gameId: string): boolean {
      return manifests.has(gameId);
    },

    async loadModule(gameId: string): Promise<GameModule | null> {
      const cached = moduleCache.get(gameId);
      if (cached) {
        return cached;
      }

      const pending = inFlightLoads.get(gameId);
      if (pending) {
        return pending;
      }

      if (!manifests.has(gameId)) {
        console.warn(`[GameRegistry] Không tìm thấy game "${gameId}" trong danh mục`);
        return null;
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

export const gameRegistry: GameRegistry = createGameRegistry(
  manifestModules,
  moduleLoaders
);
