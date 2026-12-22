import { describe, it, expect } from 'vitest';
import {
  checkForbiddenSourcePatterns,
  deepFreeze,
  assertImmutableStep,
  runGameModuleContractTests,
} from '../game-module-contract';
import type { ValidGameAction, ValidGameState } from './fixtures/valid-game/engine';
import type { ValidGameConfig } from './fixtures/valid-game/manifest';
import type { NoBotAction, NoBotState } from './fixtures/no-bot-game/engine';
import type { NoBotConfig } from './fixtures/no-bot-game/manifest';
import { brokenEngine } from './fixtures/broken-game/engine';
import brokenEngineSource from './fixtures/broken-game/engine.ts?raw';

describe('game module contract helpers', () => {
  it('flags forbidden imports and Math.random in pure engine source', () => {
    const violations = checkForbiddenSourcePatterns(
      `import * as THREE from 'three';\nconst x = Math.random();`
    );
    expect(violations).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/three/),
        expect.stringMatching(/Math\.random/),
      ])
    );
  });

  it('flags react, @supabase/supabase-js, and @react-three/* imports across import styles', () => {
    const violations = checkForbiddenSourcePatterns(
      [
        `import { useState } from 'react';`,
        `import type { ReactNode } from 'react';`,
        `export { createClient } from "@supabase/supabase-js";`,
        `import { Canvas } from '@react-three/fiber';`,
        `const three = await import('three/examples/jsm/controls/OrbitControls');`,
      ].join('\n')
    );
    expect(violations).toHaveLength(5);
  });

  it('passes clean pure TypeScript engine source', () => {
    const violations = checkForbiddenSourcePatterns(
      `import { createSeededRng } from '@/core';\nconst randomValue = 42;\nexport const step = () => randomValue;`
    );
    expect(violations).toEqual([]);
  });

  it('deepFreezes nested objects, arrays, and cyclic references safely', () => {
    const cyclic: { nested: { list: number[] }; self?: unknown } = {
      nested: { list: [1, 2] },
    };
    cyclic.self = cyclic;

    const frozen = deepFreeze(cyclic);
    expect(() => {
      (frozen.nested.list as number[]).push(3);
    }).toThrow(TypeError);
  });

  it('throws when applyAction mutates input state', () => {
    const state = { score: 0 };
    expect(() =>
      assertImmutableStep(state, (s) => {
        s.score = 1;
        return s;
      })
    ).toThrow(TypeError);
  });

  it('detects violations in broken fixture engine (Math.random and state mutation)', () => {
    expect(checkForbiddenSourcePatterns(brokenEngineSource)).toEqual([
      expect.stringMatching(/Math\.random/),
    ]);

    const initial = brokenEngine.createInitialState({
      players: [],
      config: {},
      rngSeed: 1,
    });
    expect(() =>
      assertImmutableStep(initial, (frozen) =>
        brokenEngine.applyAction(frozen, { type: 'ROLL' }, 'seat-0')
      )
    ).toThrow(TypeError);
  });

  it('passes when step returns a new object without mutating frozen input', () => {
    const state = { score: 0, items: ['a'] };
    const next = assertImmutableStep(state, (s) => ({
      score: s.score + 1,
      items: [...s.items, 'b'],
    }));
    expect(next).toEqual({ score: 1, items: ['a', 'b'] });
    expect(state).toEqual({ score: 0, items: ['a'] });
  });
});

runGameModuleContractTests<ValidGameState, ValidGameAction, ValidGameConfig>({
  modulePath: 'tests/contract/__tests__/fixtures/valid-game',
  loadModule: async () => {
    const { validGameModule } = await import('./fixtures/valid-game');
    return validGameModule;
  },
  sampleInvalidAction: { type: 'ADD_SCORE', amount: 99 as unknown as 1 },
});

runGameModuleContractTests<NoBotState, NoBotAction, NoBotConfig>({
  modulePath: 'tests/contract/__tests__/fixtures/no-bot-game',
  loadModule: async () => {
    const { noBotGameModule } = await import('./fixtures/no-bot-game');
    return noBotGameModule;
  },
  sampleInvalidAction: { type: 'INVALID' } as unknown as NoBotAction,
});
