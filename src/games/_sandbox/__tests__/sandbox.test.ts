import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getThemeById, type GamePlayer } from '@/core';
import { runGameModuleContractTests } from '../../../../tests/contract/game-module-contract';
import uiSource from '../ui.tsx?raw';

runGameModuleContractTests({
  modulePath: 'src/games/_sandbox',
  loadModule: async () => (await import('../index')).default,
  sampleInvalidAction: { type: 'invalid_action' } as never,
});

function createPlayers(): GamePlayer[] {
  return [
    {
      seatId: 'seat-0',
      seatIndex: 0,
      displayName: 'Minh',
      avatarId: 'cat',
      isBot: false,
    },
    {
      seatId: 'seat-1',
      seatIndex: 1,
      displayName: 'Lan',
      avatarId: 'fox',
      isBot: false,
    },
    {
      seatId: 'seat-2',
      seatIndex: 2,
      displayName: 'Bot Dễ',
      avatarId: 'panda',
      isBot: true,
      botDifficulty: 'easy',
    },
  ];
}

describe('_sandbox module rules, hidden state, bot heuristics, and UI', () => {
  afterEach(() => {
    cleanup();
  });

  it('declares expected manifest metadata for internal verification demo', async () => {
    const mod = (await import('../index')).default;
    expect(mod.manifest).toMatchObject({
      id: '_sandbox',
      name: 'Đua Chạm Mốc 10 Điểm',
      isInternalDemo: true,
      minPlayers: 2,
      maxPlayers: 4,
      supportsBots: true,
      botDifficulties: ['easy', 'normal'],
      renderMode: '2d',
      defaultConfig: { targetScore: 10 },
    });
  });

  it('supports roll (1-3) and one-time secret +2 bonus, finishing when reaching targetScore', async () => {
    const mod = (await import('../index')).default;
    const players = createPlayers();
    let state = mod.engine.createInitialState({
      players,
      config: { targetScore: 5 },
      rngSeed: 42,
    });

    // Seat 0 uses secret bonus (+2)
    expect(mod.engine.validateAction(state, { type: 'use_bonus' }, 'seat-0')).toEqual({
      valid: true,
    });
    state = mod.engine.applyAction(state, { type: 'use_bonus' }, 'seat-0');
    expect(state.players.find((p) => p.seatId === 'seat-0')?.score).toBe(2);
    expect(state.players.find((p) => p.seatId === 'seat-0')?.bonusAvailable).toBe(false);

    // Seat 1 rolls 1-3 points
    state = mod.engine.applyAction(state, { type: 'roll' }, 'seat-1');
    const seat1Score = state.players.find((p) => p.seatId === 'seat-1')?.score ?? 0;
    expect(seat1Score).toBeGreaterThanOrEqual(1);
    expect(seat1Score).toBeLessThanOrEqual(3);

    // Seat 2 rolls
    state = mod.engine.applyAction(state, { type: 'roll' }, 'seat-2');

    // Seat 0 cannot use bonus a second time
    const secondBonus = mod.engine.validateAction(state, { type: 'use_bonus' }, 'seat-0');
    expect(secondBonus.valid).toBe(false);

    // Seat 0 rolls until finishing (score >= 5)
    let safety = 0;
    while (mod.engine.getPhaseStatus(state).status === 'playing' && safety < 20) {
      const activeSeatId = mod.engine.getPhaseStatus(state).activeSeatIds[0];
      state = mod.engine.applyAction(state, { type: 'roll' }, activeSeatId);
      safety += 1;
    }

    const phase = mod.engine.getPhaseStatus(state);
    expect(phase.status).toBe('finished');
    expect(phase.activeSeatIds).toEqual([]);
    expect(phase.winnerSeatIds).toHaveLength(1);
  });

  it('hides other players secret bonus availability in getPlayerView', async () => {
    const mod = (await import('../index')).default;
    const players = createPlayers();
    let state = mod.engine.createInitialState({
      players,
      config: { targetScore: 10 },
      rngSeed: 99,
    });

    state = mod.engine.applyAction(state, { type: 'use_bonus' }, 'seat-0');

    const viewForSeat0 = mod.engine.getPlayerView!(state, 'seat-0');
    const viewForSeat1 = mod.engine.getPlayerView!(state, 'seat-1');

    expect(viewForSeat0.players.find((p) => p.seatId === 'seat-0')?.bonusAvailable).toBe(false);
    expect(viewForSeat0.players.find((p) => p.seatId === 'seat-1')?.bonusAvailable).toBeNull();
    expect(viewForSeat0.players.find((p) => p.seatId === 'seat-2')?.bonusAvailable).toBeNull();

    expect(viewForSeat1.players.find((p) => p.seatId === 'seat-0')?.bonusAvailable).toBeNull();
    expect(viewForSeat1.players.find((p) => p.seatId === 'seat-1')?.bonusAvailable).toBe(true);
    expect(viewForSeat1.players.find((p) => p.seatId === 'seat-2')?.bonusAvailable).toBeNull();
    expect(viewForSeat1.lastMove?.actionType).toBeNull();
  });

  it('normal bot prioritizes use_bonus when score + 2 reaches targetScore', async () => {
    const mod = (await import('../index')).default;
    const players = createPlayers();
    const baseState = mod.engine.createInitialState({
      players,
      config: { targetScore: 10 },
      rngSeed: 77,
    });

    const nearFinishState = {
      ...baseState,
      turnIndex: 2,
      players: baseState.players.map((p) =>
        p.seatId === 'seat-2' ? { ...p, score: 8, bonusAvailable: true } : p
      ),
    };

    const action = await mod.bot!.chooseAction({
      state: nearFinishState,
      botSeatId: 'seat-2',
      difficulty: 'normal',
      rngSeed: 123,
      signal: new AbortController().signal,
    });

    expect(action).toEqual({ type: 'use_bonus' });
  });

  it('renders Neo-Brutalism scoreboard without forbidden imports or static colors and dispatches actions', async () => {
    expect(uiSource).not.toMatch(/\bbg-white\b|\btext-black\b|@\/platform|@\/app/);
    expect(uiSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

    const mod = (await import('../index')).default;
    const players = createPlayers();
    const rawState = mod.engine.createInitialState({
      players,
      config: { targetScore: 10 },
      rngSeed: 11,
    });
    const viewState = mod.engine.getPlayerView!(rawState, 'seat-0');
    const dispatchAction = vi.fn().mockResolvedValue({ ok: true });
    const Board = mod.BoardComponent;

    render(
      createElement(Board, {
        state: viewState,
        players,
        mySeatId: 'seat-0',
        phaseStatus: mod.engine.getPhaseStatus(rawState),
        config: { targetScore: 10 },
        isHost: true,
        theme: getThemeById('sunburst'),
        dispatchAction,
      })
    );

    expect(screen.getByText(/Đua Chạm Mốc 10 Điểm/i)).toBeTruthy();
    expect(screen.getByText(/Sẵn sàng/i)).toBeTruthy();
    expect(screen.getAllByText(/Bí mật/i).length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: /Tung xúc xắc/i }));
    await waitFor(() => {
      expect(dispatchAction).toHaveBeenCalledWith({ type: 'roll' });
    });

    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: /Dùng lá thưởng/i }) as HTMLButtonElement).disabled
      ).toBe(false);
    });

    fireEvent.click(screen.getByRole('button', { name: /Dùng lá thưởng/i }));
    await waitFor(() => {
      expect(dispatchAction).toHaveBeenCalledWith({ type: 'use_bonus' });
    });
  });
});
