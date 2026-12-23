import { describe, expect, it } from 'vitest';
import { AVATARS, type GamePlayer } from '@/core';
import { runGameModuleContractTests } from '../../../../tests/contract/game-module-contract';
import battleshipModule from '../index';
import { battleshipBot } from '../bot';
import {
  FLEET_SPECS,
  battleshipEngine,
  generateRandomFleet,
  getShipCells,
  type ShipPlacement,
} from '../engine';
import { DEFAULT_BATTLESHIP_CONFIG } from '../manifest';

runGameModuleContractTests({
  modulePath: 'src/games/battleship',
  loadModule: async () => battleshipModule,
  sampleInvalidAction: { type: 'fire', row: -1, col: 0 },
});

function makePlayers(): GamePlayer[] {
  return [
    {
      seatId: 'seat-0',
      seatIndex: 0,
      displayName: 'Thuyền trưởng A',
      avatarId: AVATARS[0].id,
      isBot: false,
    },
    {
      seatId: 'seat-1',
      seatIndex: 1,
      displayName: 'Thuyền trưởng B',
      avatarId: AVATARS[1].id,
      isBot: false,
    },
  ];
}

const FIXED_FLEET_A: ShipPlacement[] = [
  { shipId: 'carrier', row: 0, col: 0, orientation: 'H' },
  { shipId: 'battleship', row: 1, col: 0, orientation: 'H' },
  { shipId: 'cruiser', row: 2, col: 0, orientation: 'H' },
  { shipId: 'submarine', row: 3, col: 0, orientation: 'H' },
  { shipId: 'destroyer', row: 4, col: 0, orientation: 'H' },
];

const FIXED_FLEET_B: ShipPlacement[] = [
  { shipId: 'carrier', row: 5, col: 5, orientation: 'V' },
  { shipId: 'battleship', row: 0, col: 9, orientation: 'V' },
  { shipId: 'cruiser', row: 9, col: 0, orientation: 'H' },
  { shipId: 'submarine', row: 7, col: 0, orientation: 'H' },
  { shipId: 'destroyer', row: 0, col: 0, orientation: 'H' },
];

describe('Battleship engine & bot rules', () => {
  it('starts in setup phase with both seats active and transitions to playing after both submit fleets', () => {
    const players = makePlayers();
    let state = battleshipEngine.createInitialState({
      players,
      config: DEFAULT_BATTLESHIP_CONFIG,
      rngSeed: 123,
    });

    expect(state.phase).toBe('setup');
    expect(battleshipEngine.getPhaseStatus(state).activeSeatIds).toEqual(['seat-0', 'seat-1']);

    state = battleshipEngine.applyAction(
      state,
      { type: 'submit_fleet', placements: FIXED_FLEET_A },
      'seat-0'
    );
    expect(state.phase).toBe('setup');
    expect(battleshipEngine.getPhaseStatus(state).activeSeatIds).toEqual(['seat-1']);

    state = battleshipEngine.applyAction(
      state,
      { type: 'submit_fleet', placements: FIXED_FLEET_B },
      'seat-1'
    );
    expect(state.phase).toBe('playing');
    expect(battleshipEngine.getPhaseStatus(state).activeSeatIds).toEqual(['seat-0']);
  });

  it('rejects invalid fleet placements (overlapping, out of bounds, missing ship)', () => {
    const state = battleshipEngine.createInitialState({
      players: makePlayers(),
      config: DEFAULT_BATTLESHIP_CONFIG,
      rngSeed: 1,
    });

    const overlapping: ShipPlacement[] = [
      { shipId: 'carrier', row: 0, col: 0, orientation: 'H' },
      { shipId: 'battleship', row: 0, col: 2, orientation: 'V' },
      { shipId: 'cruiser', row: 5, col: 0, orientation: 'H' },
      { shipId: 'submarine', row: 6, col: 0, orientation: 'H' },
      { shipId: 'destroyer', row: 7, col: 0, orientation: 'H' },
    ];
    expect(
      battleshipEngine.validateAction(state, { type: 'submit_fleet', placements: overlapping }, 'seat-0')
        .valid
    ).toBe(false);

    const outOfBounds: ShipPlacement[] = [
      { shipId: 'carrier', row: 0, col: 7, orientation: 'H' },
      { shipId: 'battleship', row: 1, col: 0, orientation: 'H' },
      { shipId: 'cruiser', row: 2, col: 0, orientation: 'H' },
      { shipId: 'submarine', row: 3, col: 0, orientation: 'H' },
      { shipId: 'destroyer', row: 4, col: 0, orientation: 'H' },
    ];
    expect(
      battleshipEngine.validateAction(state, { type: 'submit_fleet', placements: outOfBounds }, 'seat-0')
        .valid
    ).toBe(false);

    expect(
      battleshipEngine.validateAction(
        state,
        { type: 'submit_fleet', placements: FIXED_FLEET_A.slice(0, 4) },
        'seat-0'
      ).valid
    ).toBe(false);
  });

  it('tracks hits, misses, sinking, and victory when all opponent ships are sunk', () => {
    let state = battleshipEngine.createInitialState({
      players: makePlayers(),
      config: { bonusShotOnHit: true },
      rngSeed: 7,
    });
    state = battleshipEngine.applyAction(
      state,
      { type: 'submit_fleet', placements: FIXED_FLEET_A },
      'seat-0'
    );
    state = battleshipEngine.applyAction(
      state,
      { type: 'submit_fleet', placements: FIXED_FLEET_B },
      'seat-1'
    );

    // Seat 0 fires at all cells of Seat 1's fleet (with bonusShotOnHit: true)
    const allTargetCells = FIXED_FLEET_B.flatMap((p) => {
      const spec = FLEET_SPECS.find((s) => s.id === p.shipId)!;
      return getShipCells(p, spec.length);
    });

    for (const cell of allTargetCells) {
      const check = battleshipEngine.validateAction(
        state,
        { type: 'fire', row: cell.row, col: cell.col },
        'seat-0'
      );
      expect(check.valid).toBe(true);
      state = battleshipEngine.applyAction(
        state,
        { type: 'fire', row: cell.row, col: cell.col },
        'seat-0'
      );
    }

    expect(state.phase).toBe('finished');
    expect(state.winnerSeatId).toBe('seat-0');
    const phase = battleshipEngine.getPhaseStatus(state);
    expect(phase.status).toBe('finished');
    expect(phase.winnerSeatIds).toEqual(['seat-0']);
  });

  it('hides opponent unsunk ships in getPlayerView until sunk or finished', () => {
    let state = battleshipEngine.createInitialState({
      players: makePlayers(),
      config: DEFAULT_BATTLESHIP_CONFIG,
      rngSeed: 9,
    });
    state = battleshipEngine.applyAction(
      state,
      { type: 'submit_fleet', placements: FIXED_FLEET_A },
      'seat-0'
    );
    state = battleshipEngine.applyAction(
      state,
      { type: 'submit_fleet', placements: FIXED_FLEET_B },
      'seat-1'
    );

    const viewBefore = battleshipEngine.getPlayerView!(state, 'seat-0');
    expect(viewBefore.boards['seat-0'].ships).toHaveLength(5);
    expect(viewBefore.boards['seat-1'].ships).toHaveLength(0);

    // Sink Seat 1's destroyer at (0,0) and (0,1)
    state = battleshipEngine.applyAction(state, { type: 'fire', row: 0, col: 0 }, 'seat-0');
    state = battleshipEngine.applyAction(state, { type: 'fire', row: 9, col: 9 }, 'seat-1');
    state = battleshipEngine.applyAction(state, { type: 'fire', row: 0, col: 1 }, 'seat-0');

    const viewAfterSink = battleshipEngine.getPlayerView!(state, 'seat-0');
    expect(viewAfterSink.boards['seat-1'].ships).toHaveLength(1);
    expect(viewAfterSink.boards['seat-1'].ships[0].shipId).toBe('destroyer');
  });

  it('normal bot completes a full game cleanly and targets adjacent cells after a hit', async () => {
    const players = makePlayers().map((p) => ({
      ...p,
      isBot: true,
      botDifficulty: 'normal' as const,
    }));
    let state = battleshipEngine.createInitialState({
      players,
      config: DEFAULT_BATTLESHIP_CONFIG,
      rngSeed: 42,
    });

    const controller = new AbortController();
    for (let step = 0; step < 220; step += 1) {
      const phase = battleshipEngine.getPhaseStatus(state);
      if (phase.status === 'finished') break;
      const actor = phase.activeSeatIds[0];
      const action = await battleshipBot.chooseAction({
        state,
        botSeatId: actor,
        difficulty: 'normal',
        rngSeed: 500 + step,
        signal: controller.signal,
      });
      expect(action).not.toBeNull();
      expect(battleshipEngine.validateAction(state, action!, actor)).toEqual({ valid: true });
      state = battleshipEngine.applyAction(state, action!, actor);
    }

    expect(state.phase).toBe('finished');
    expect(state.winnerSeatId).not.toBeNull();

    // Target mode check: 1 unsunk hit at (4,4) -> normal bot should pick an orthogonal neighbor
    let targetState = battleshipEngine.createInitialState({
      players: makePlayers(),
      config: DEFAULT_BATTLESHIP_CONFIG,
      rngSeed: 77,
    });
    targetState = battleshipEngine.applyAction(
      targetState,
      { type: 'submit_fleet', placements: generateRandomFleet(11) },
      'seat-0'
    );
    targetState = battleshipEngine.applyAction(
      targetState,
      { type: 'submit_fleet', placements: [{ shipId: 'carrier', row: 4, col: 4, orientation: 'H' }, ...FIXED_FLEET_A.slice(1)] },
      'seat-1'
    );
    // Wait: seat-1 has carrier at (4,4) and FIXED_FLEET_A.slice(1) at rows 1,2,3,4 col 0..3 -> no overlap!
    // Seat 0 hits (4,4), Seat 1 misses (9,9)
    targetState = battleshipEngine.applyAction(
      targetState,
      { type: 'fire', row: 4, col: 4 },
      'seat-0'
    );
    targetState = battleshipEngine.applyAction(
      targetState,
      { type: 'fire', row: 9, col: 9 },
      'seat-1'
    );

    const nextAction = await battleshipBot.chooseAction({
      state: targetState,
      botSeatId: 'seat-0',
      difficulty: 'normal',
      rngSeed: 999,
      signal: controller.signal,
    });
    expect(nextAction).not.toBeNull();
    if (nextAction?.type === 'fire') {
      const dist = Math.abs(nextAction.row - 4) + Math.abs(nextAction.col - 4);
      expect(dist).toBe(1);
    }
  });
});
