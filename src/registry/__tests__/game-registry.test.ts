import { describe, it, expect, vi, afterEach } from 'vitest';
import type { GameManifest } from '@/core';
import { isAdminModeEnabled } from '../game-config';
import { createGameRegistry } from '../game-registry';

const validManifest: GameManifest = {
  id: 'good',
  name: 'Cờ Thử Nghiệm',
  shortDescription: 'Trò chơi mẫu để kiểm thử registry',
  rulesSummary: ['Mỗi lượt thực hiện 1 hành động hợp lệ'],
  minPlayers: 2,
  maxPlayers: 4,
  estimatedMinutes: 10,
  tags: ['chiến thuật'],
  supportsBots: true,
  botDifficulties: ['easy', 'normal'],
  renderMode: '2d',
  defaultConfig: {},
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createGameRegistry', () => {
  it('registers valid manifests, skips invalid or duplicate IDs with warnings, and lazy-loads modules', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const loader = vi.fn(async () => ({
      default: {
        manifest: validManifest,
        engine: {},
        BoardComponent: () => null,
      },
    }));

    const reg = createGameRegistry(
      {
        '../games/good/manifest.ts': { manifest: validManifest },
        '../games/bad/manifest.ts': { manifest: { id: 'BAD!', minPlayers: 1 } },
        '../games/dup/manifest.ts': { manifest: validManifest },
      },
      { '../games/good/index.ts': loader }
    );

    expect(reg.listManifests().map((m) => m.id)).toEqual(['good']);
    expect(reg.hasGame('good')).toBe(true);
    expect(reg.hasGame('bad')).toBe(false);
    expect(reg.hasGame('dup')).toBe(false);
    expect(reg.getManifest('good')).toEqual(validManifest);
    expect(reg.getManifest('deleted-game')).toBeNull();

    expect(loader).not.toHaveBeenCalled();
    expect(await reg.loadModule('good')).not.toBeNull();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(await reg.loadModule('good')).not.toBeNull();
    expect(loader).toHaveBeenCalledTimes(1); // cached
    expect(await reg.loadModule('deleted-game')).toBeNull();
    expect(warn).toHaveBeenCalled();
  });

  it('skips valid manifests whose folder name does not match manifest.id', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reg = createGameRegistry(
      {
        '../games/wrong-folder/manifest.ts': { manifest: validManifest },
      },
      {}
    );

    expect(reg.listManifests()).toEqual([]);
    expect(reg.hasGame('good')).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('skips duplicate manifest IDs from multiple matching paths with warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reg = createGameRegistry(
      {
        '../games/good/manifest.ts': { manifest: validManifest },
        '/src/games/good/manifest.ts': { manifest: validManifest },
      },
      {}
    );

    expect(reg.listManifests()).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('returns null safely when loader is missing, throws, or returns incomplete module', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const brokenManifest: GameManifest = { ...validManifest, id: 'broken' };
    const incompleteManifest: GameManifest = { ...validManifest, id: 'incomplete' };
    const noLoaderManifest: GameManifest = { ...validManifest, id: 'no-loader' };

    const reg = createGameRegistry(
      {
        '../games/broken/manifest.ts': { manifest: brokenManifest },
        '../games/incomplete/manifest.ts': { manifest: incompleteManifest },
        '../games/no-loader/manifest.ts': { manifest: noLoaderManifest },
      },
      {
        '../games/broken/index.ts': async () => {
          throw new Error('Syntax or chunk load error');
        },
        '../games/incomplete/index.ts': async () => ({
          default: { manifest: incompleteManifest },
        }),
      }
    );

    expect(await reg.loadModule('broken')).toBeNull();
    expect(await reg.loadModule('incomplete')).toBeNull();
    expect(await reg.loadModule('no-loader')).toBeNull();
    expect(warn).toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
  });

  it('deduplicates concurrent loadModule calls and handles empty registry', async () => {
    const emptyReg = createGameRegistry({}, {});
    expect(emptyReg.listManifests()).toEqual([]);
    expect(emptyReg.hasGame('_sandbox')).toBe(false);

    const loader = vi.fn(async () => ({
      default: {
        manifest: validManifest,
        engine: {},
        BoardComponent: () => null,
      },
    }));

    const reg = createGameRegistry(
      { '../games/good/manifest.ts': { manifest: validManifest } },
      { '../games/good/index.ts': loader }
    );

    const [first, second] = await Promise.all([
      reg.loadModule('good'),
      reg.loadModule('good'),
    ]);

    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('respects static config, env disabled list, localStorage override, and reset', async () => {
    localStorage.clear();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const alphaManifest: GameManifest = { ...validManifest, id: 'alpha', name: 'Alpha' };
    const betaManifest: GameManifest = { ...validManifest, id: 'beta', name: 'Beta' };
    const gammaManifest: GameManifest = { ...validManifest, id: 'gamma', name: 'Gamma' };

    const alphaLoader = vi.fn(async () => ({
      default: { manifest: alphaManifest, engine: {}, BoardComponent: () => null },
    }));
    const betaLoader = vi.fn(async () => ({
      default: { manifest: betaManifest, engine: {}, BoardComponent: () => null },
    }));

    const reg = createGameRegistry(
      {
        '../games/alpha/manifest.ts': { manifest: alphaManifest },
        '../games/beta/manifest.ts': { manifest: betaManifest },
        '../games/gamma/manifest.ts': { manifest: gammaManifest },
      },
      {
        '../games/alpha/index.ts': alphaLoader,
        '../games/beta/index.ts': betaLoader,
      },
      {
        staticDisabledGameIds: ['alpha'],
        envDisabledGameIds: ['beta'],
        useLocalStorageOverride: true,
      }
    );

    const listener = vi.fn();
    const unsubscribe = reg.subscribe(listener);

    expect(reg.listManifests().map((m) => m.id)).toEqual(['gamma']);
    expect(reg.listAllManifests().map((m) => m.id)).toEqual(['alpha', 'beta', 'gamma']);
    expect(reg.hasGame('alpha')).toBe(false);
    expect(reg.getManifest('beta')).toBeNull();
    expect(await reg.loadModule('alpha')).toBeNull();
    expect(alphaLoader).not.toHaveBeenCalled();

    // Admin overrides locally: re-enable alpha, disable gamma
    reg.setGameEnabled('alpha', true);
    reg.setGameEnabled('gamma', false);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(reg.hasLocalOverride()).toBe(true);
    expect(reg.listManifests().map((m) => m.id)).toEqual(['alpha']);
    expect(await reg.loadModule('alpha')).not.toBeNull();
    expect(alphaLoader).toHaveBeenCalledTimes(1);

    // Check admin entries metadata
    const entries = reg.listAdminGameEntries();
    const alphaEntry = entries.find((entry) => entry.manifest.id === 'alpha');
    const betaEntry = entries.find((entry) => entry.manifest.id === 'beta');
    expect(alphaEntry?.enabled).toBe(true);
    expect(alphaEntry?.hasLocalOverride).toBe(true);
    expect(betaEntry?.enabled).toBe(false);
    expect(betaEntry?.disableSource).toBe('env');

    // Reset back to source config/env defaults
    reg.resetAdminOverrides();
    expect(reg.hasLocalOverride()).toBe(false);
    expect(reg.listManifests().map((m) => m.id)).toEqual(['gamma']);
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    expect(warn).toHaveBeenCalled();
    localStorage.clear();
  });

  it('enables admin mode only in dev or when VITE_ENABLE_ADMIN=true', () => {
    expect(isAdminModeEnabled({ dev: true, enableAdmin: undefined })).toBe(true);
    expect(isAdminModeEnabled({ dev: false, enableAdmin: undefined })).toBe(false);
    expect(isAdminModeEnabled({ dev: false, enableAdmin: 'false' })).toBe(false);
    expect(isAdminModeEnabled({ dev: false, enableAdmin: 'true' })).toBe(true);
  });

  it('ignores localStorage overrides when useLocalStorageOverride is false (production)', () => {
    localStorage.setItem(
      'boardgame_admin_disabled_games',
      JSON.stringify(['good'])
    );

    const reg = createGameRegistry(
      { '../games/good/manifest.ts': { manifest: validManifest } },
      {},
      { useLocalStorageOverride: false }
    );

    expect(reg.isGameEnabled('good')).toBe(true);
    expect(reg.hasLocalOverride()).toBe(false);
    localStorage.clear();
  });
});
