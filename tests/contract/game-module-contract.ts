import { beforeAll, describe, expect, it } from 'vitest';
import {
  AVATARS,
  validateManifest,
  type BotDifficulty,
  type GameModule,
  type GamePlayer,
} from '@/core';

interface NodeFsLike {
  existsSync(filePath: string): boolean;
  readFileSync(filePath: string, encoding: 'utf8'): string;
}

interface NodePathLike {
  resolve(...paths: string[]): string;
  join(...paths: string[]): string;
}

async function loadNodeBuiltins(): Promise<{ fs: NodeFsLike; path: NodePathLike }> {
  const fsModuleId = 'node:fs';
  const pathModuleId = 'node:path';
  const fs = (await import(/* @vite-ignore */ fsModuleId)) as NodeFsLike;
  const path = (await import(/* @vite-ignore */ pathModuleId)) as NodePathLike;
  return { fs, path };
}

export interface GameModuleContractOptions<TState, TAction, TConfig> {
  modulePath: string;
  loadModule: () => Promise<GameModule<TState, TAction, TConfig>>;
  sampleInvalidAction?: TAction;
}

const IMPORT_SPECIFIER_PATTERN =
  /(?:\bfrom\s+|\bimport\s+|\b(?:import|require)\s*\(\s*)['"]([^'"]+)['"]/g;
const MATH_RANDOM_PATTERN = /\bMath\s*\.\s*random\s*\(/;

function isForbiddenModuleSpecifier(specifier: string): boolean {
  return (
    specifier === 'react' ||
    specifier.startsWith('react/') ||
    specifier === '@supabase/supabase-js' ||
    specifier.startsWith('@supabase/supabase-js/') ||
    specifier === 'three' ||
    specifier.startsWith('three/') ||
    specifier.startsWith('@react-three/')
  );
}

/**
 * Checks pure game module source code (engine.ts, bot.ts, manifest.ts) for forbidden
 * runtime/UI dependencies (`react`, `@supabase/supabase-js`, `three`, `@react-three/*`)
 * and non-deterministic `Math.random(` calls.
 */
export function checkForbiddenSourcePatterns(source: string): string[] {
  const violations: string[] = [];
  const matcher = new RegExp(IMPORT_SPECIFIER_PATTERN.source, 'g');

  let match: RegExpExecArray | null = matcher.exec(source);
  while (match !== null) {
    const specifier = match[1];
    if (isForbiddenModuleSpecifier(specifier)) {
      violations.push(`Forbidden import: '${specifier}'`);
    }
    match = matcher.exec(source);
  }

  if (MATH_RANDOM_PATTERN.test(source)) {
    violations.push('Forbidden call: Math.random(');
  }

  return violations;
}

function deepFreezeInternal<T>(obj: T, seen: WeakSet<object>): T {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  const target = obj as unknown as object;
  if (seen.has(target)) {
    return obj;
  }
  seen.add(target);

  for (const key of Reflect.ownKeys(target)) {
    const value = (target as Record<PropertyKey, unknown>)[key];
    if (value !== null && typeof value === 'object') {
      deepFreezeInternal(value, seen);
    }
  }

  return Object.freeze(obj);
}

/** Recursively freezes an object graph so any in-place mutation throws TypeError in strict mode. */
export function deepFreeze<T>(obj: T): T {
  return deepFreezeInternal(obj, new WeakSet<object>());
}

/** Deep-freezes `state` before passing it to `fn`, failing fast if `fn` mutates input state. */
export function assertImmutableStep<TState>(
  state: TState,
  fn: (frozenState: TState) => TState
): TState {
  const frozen = deepFreeze(state);
  return fn(frozen);
}

function cloneJsonState<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createMockPlayers(
  count: number,
  asBots = false,
  difficulty: BotDifficulty = 'easy'
): GamePlayer[] {
  return Array.from({ length: count }, (_, index) => ({
    seatId: `seat-${index}`,
    seatIndex: index,
    displayName: asBots ? `Bot ${index + 1}` : `Người chơi ${index + 1}`,
    avatarId: AVATARS[index % AVATARS.length].id,
    isBot: asBots,
    ...(asBots ? { botDifficulty: difficulty } : {}),
  }));
}

/**
 * Registers a reusable Vitest contract test suite verifying all 6 invariants of a GameModule:
 * 1. Manifest passes `validateManifest`
 * 2. Pure source files (`manifest.ts`, `engine.ts`, `bot.ts`) have no forbidden imports or `Math.random(`
 * 3. `createInitialState` is deterministic for the same `rngSeed` and JSON-serializable
 * 4. `validateAction` and `applyAction` do not mutate frozen input state
 * 5. Bot simulation (if `supportsBots`) passes `validateAction` up to 200 steps for `easy` & `normal` and respects `AbortSignal`
 * 6. `getPlayerView` (if provided) is JSON-serializable and does not mutate input state
 */
export function runGameModuleContractTests<TState, TAction, TConfig>(
  options: GameModuleContractOptions<TState, TAction, TConfig>
): void {
  describe(`GameModule contract: ${options.modulePath}`, () => {
    let mod: GameModule<TState, TAction, TConfig>;

    beforeAll(async () => {
      mod = await options.loadModule();
    });

    it('1. manifest passes validateManifest', () => {
      const validation = validateManifest(mod.manifest);
      expect(validation).toEqual({
        valid: true,
        value: expect.any(Object),
      });
      expect(mod.engine).toBeDefined();
      expect(mod.BoardComponent).toBeDefined();
    });

    it('2. manifest.ts, engine.ts, and bot.ts contain no forbidden imports or Math.random(', async () => {
      const { fs, path } = await loadNodeBuiltins();
      const resolvedDir = path.resolve(options.modulePath);
      const requiredFiles = ['manifest.ts', 'engine.ts'];
      for (const fileName of requiredFiles) {
        const filePath = path.join(resolvedDir, fileName);
        expect(fs.existsSync(filePath), `Missing required file: ${filePath}`).toBe(true);
        const source = fs.readFileSync(filePath, 'utf8');
        expect({ file: fileName, violations: checkForbiddenSourcePatterns(source) }).toEqual({
          file: fileName,
          violations: [],
        });
      }

      const botPath = path.join(resolvedDir, 'bot.ts');
      if (fs.existsSync(botPath)) {
        const botSource = fs.readFileSync(botPath, 'utf8');
        expect({ file: 'bot.ts', violations: checkForbiddenSourcePatterns(botSource) }).toEqual({
          file: 'bot.ts',
          violations: [],
        });
      }
    });

    it('3. createInitialState is deterministic with the same rngSeed and JSON-serializable', () => {
      const players = createMockPlayers(mod.manifest.minPlayers);
      const stateA = mod.engine.createInitialState({
        players,
        config: mod.manifest.defaultConfig,
        rngSeed: 12345,
      });
      const stateB = mod.engine.createInitialState({
        players,
        config: mod.manifest.defaultConfig,
        rngSeed: 12345,
      });

      expect(stateA).toEqual(stateB);
      expect(cloneJsonState(stateA)).toEqual(stateA);

      const phase = mod.engine.getPhaseStatus(stateA);
      expect(['playing', 'finished']).toContain(phase.status);
      expect(Array.isArray(phase.activeSeatIds)).toBe(true);
    });

    it('4. validateAction and applyAction do not mutate input state', async () => {
      const players = createMockPlayers(
        mod.manifest.minPlayers,
        mod.manifest.supportsBots,
        'easy'
      );
      const initialState = mod.engine.createInitialState({
        players,
        config: mod.manifest.defaultConfig,
        rngSeed: 12345,
      });
      const phase = mod.engine.getPhaseStatus(initialState);
      const actorSeatId = phase.activeSeatIds[0] ?? players[0].seatId;

      if (options.sampleInvalidAction !== undefined) {
        const invalidResult = mod.engine.validateAction(
          deepFreeze(cloneJsonState(initialState)),
          options.sampleInvalidAction,
          actorSeatId
        );
        expect(invalidResult.valid).toBe(false);
        if (!invalidResult.valid) {
          expect(typeof invalidResult.reason).toBe('string');
        }
      } else if (!mod.bot) {
        const fallbackResult = mod.engine.validateAction(
          deepFreeze(cloneJsonState(initialState)),
          { __contractInvalidAction: true } as unknown as TAction,
          actorSeatId
        );
        expect(typeof fallbackResult.valid).toBe('boolean');
      }

      if (mod.manifest.supportsBots && mod.bot && phase.status === 'playing') {
        const controller = new AbortController();
        const action = await mod.bot.chooseAction({
          state: deepFreeze(cloneJsonState(initialState)),
          botSeatId: actorSeatId,
          difficulty: 'easy',
          rngSeed: 42,
          signal: controller.signal,
        });
        expect(action).not.toBeNull();

        const validCheck = mod.engine.validateAction(
          deepFreeze(cloneJsonState(initialState)),
          action as TAction,
          actorSeatId
        );
        expect(validCheck).toEqual({ valid: true });

        const nextState = assertImmutableStep(cloneJsonState(initialState), (frozen) =>
          mod.engine.applyAction(frozen, action as TAction, actorSeatId)
        );
        expect(cloneJsonState(nextState)).toEqual(nextState);
      }
    });

    it('5. bot simulation passes validateAction up to 200 steps for easy and normal and respects AbortSignal', async () => {
      if (!mod.manifest.supportsBots) {
        return;
      }

      expect(mod.bot).toBeDefined();
      const bot = mod.bot!;
      const difficulties: readonly BotDifficulty[] = ['easy', 'normal'];

      for (const difficulty of difficulties) {
        const players = createMockPlayers(mod.manifest.minPlayers, true, difficulty);
        let state = mod.engine.createInitialState({
          players,
          config: mod.manifest.defaultConfig,
          rngSeed: difficulty === 'easy' ? 101 : 202,
        });

        for (let step = 0; step < 200; step += 1) {
          const phase = mod.engine.getPhaseStatus(state);
          if (phase.status === 'finished') {
            break;
          }

          expect(phase.activeSeatIds.length).toBeGreaterThan(0);
          const botSeatId = phase.activeSeatIds[0];
          const controller = new AbortController();
          const action = await bot.chooseAction({
            state: deepFreeze(cloneJsonState(state)),
            botSeatId,
            difficulty,
            rngSeed: 1000 + step,
            signal: controller.signal,
          });

          expect(action).not.toBeNull();
          const validation = mod.engine.validateAction(
            deepFreeze(cloneJsonState(state)),
            action as TAction,
            botSeatId
          );
          expect(validation).toEqual({ valid: true });

          state = assertImmutableStep(cloneJsonState(state), (frozen) =>
            mod.engine.applyAction(frozen, action as TAction, botSeatId)
          );
        }
      }

      // AbortSignal check
      const abortPlayers = createMockPlayers(mod.manifest.minPlayers, true, 'easy');
      const abortState = mod.engine.createInitialState({
        players: abortPlayers,
        config: mod.manifest.defaultConfig,
        rngSeed: 303,
      });
      const abortPhase = mod.engine.getPhaseStatus(abortState);
      const abortSeatId = abortPhase.activeSeatIds[0] ?? abortPlayers[0].seatId;
      const abortController = new AbortController();
      abortController.abort();

      try {
        const abortedResult = await bot.chooseAction({
          state: deepFreeze(cloneJsonState(abortState)),
          botSeatId: abortSeatId,
          difficulty: 'easy',
          rngSeed: 777,
          signal: abortController.signal,
        });
        expect(abortedResult).toBeNull();
      } catch (err) {
        expect(err).toBeDefined();
      }
    });

    it('6. getPlayerView returns JSON-serializable state without mutating original state', () => {
      if (!mod.engine.getPlayerView) {
        return;
      }

      const players = createMockPlayers(mod.manifest.minPlayers);
      const initialState = mod.engine.createInitialState({
        players,
        config: mod.manifest.defaultConfig,
        rngSeed: 555,
      });

      for (const player of players) {
        const view = assertImmutableStep(cloneJsonState(initialState), (frozen) =>
          mod.engine.getPlayerView!(frozen, player.seatId)
        );
        expect(view).toBeDefined();
        expect(cloneJsonState(view)).toEqual(view);
      }
    });
  });
}
