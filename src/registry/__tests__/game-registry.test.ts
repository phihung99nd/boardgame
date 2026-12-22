import { describe, it, expect, vi, afterEach } from 'vitest';
import type { GameManifest } from '@/core';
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
});
