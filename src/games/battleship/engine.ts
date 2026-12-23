import {
  createSeededRng,
  type GameEngine,
  type GamePhaseStatus,
  type GamePlayer,
} from '@/core';
import { DEFAULT_BATTLESHIP_CONFIG, type BattleshipConfig } from './manifest';

export const GRID_SIZE = 10;
export const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;

export type ShipId = 'carrier' | 'battleship' | 'cruiser' | 'submarine' | 'destroyer';
export type Orientation = 'H' | 'V';
export type ShotResult = 'hit' | 'miss';
export type BattleshipPhase = 'setup' | 'playing' | 'finished';

export interface ShipSpec {
  id: ShipId;
  name: string;
  length: number;
}

export const FLEET_SPECS: readonly ShipSpec[] = [
  { id: 'carrier', name: 'Tàu sân bay', length: 5 },
  { id: 'battleship', name: 'Thiết giáp hạm', length: 4 },
  { id: 'cruiser', name: 'Tuần dương hạm', length: 3 },
  { id: 'submarine', name: 'Tàu ngầm', length: 3 },
  { id: 'destroyer', name: 'Khu trục hạm', length: 2 },
] as const;

export interface ShipPlacement {
  shipId: ShipId;
  row: number;
  col: number;
  orientation: Orientation;
}

export interface PlacedShip extends ShipPlacement {
  length: number;
  hits: number;
  sunk: boolean;
}

export interface ShotRecord {
  row: number;
  col: number;
  result: ShotResult;
  sunkShipId?: ShipId;
}

export interface PlayerBoardState {
  fleetReady: boolean;
  ships: PlacedShip[];
  /** Các phát bắn mà đối thủ đã bắn vào bảng này. */
  incomingShots: ShotRecord[];
}

export interface LastMoveInfo {
  actorSeatId: string;
  targetSeatId: string;
  row: number;
  col: number;
  result: ShotResult;
  sunkShipId?: ShipId;
}

export interface BattleshipState {
  phase: BattleshipPhase;
  seatOrder: string[];
  playerNames: Record<string, string>;
  boards: Record<string, PlayerBoardState>;
  currentTurnSeatId: string | null;
  winnerSeatId: string | null;
  turnCount: number;
  lastMove: LastMoveInfo | null;
  config: BattleshipConfig;
}

export type BattleshipAction =
  | {
      type: 'submit_fleet';
      placements: ShipPlacement[];
    }
  | {
      type: 'fire';
      row: number;
      col: number;
    };

export function formatCoord(row: number, col: number): string {
  const colLabel = COL_LABELS[col] ?? '?';
  return `${colLabel}${row + 1}`;
}

export function getShipSpec(shipId: ShipId): ShipSpec | undefined {
  return FLEET_SPECS.find((spec) => spec.id === shipId);
}

export function getShipCells(placement: ShipPlacement, length: number): Array<{ row: number; col: number }> {
  const cells: Array<{ row: number; col: number }> = [];
  for (let i = 0; i < length; i += 1) {
    cells.push({
      row: placement.orientation === 'V' ? placement.row + i : placement.row,
      col: placement.orientation === 'H' ? placement.col + i : placement.col,
    });
  }
  return cells;
}

export function validateFleetPlacements(
  placements: readonly ShipPlacement[]
): { valid: true; ships: PlacedShip[] } | { valid: false; reason: string } {
  if (!Array.isArray(placements) || placements.length !== FLEET_SPECS.length) {
    return { valid: false, reason: `Cần bố trí đủ ${FLEET_SPECS.length} con tàu.` };
  }

  const seenShipIds = new Set<ShipId>();
  const occupied = new Set<string>();
  const ships: PlacedShip[] = [];

  for (const placement of placements) {
    if (!placement || typeof placement !== 'object') {
      return { valid: false, reason: 'Dữ liệu đặt tàu không hợp lệ.' };
    }

    const spec = getShipSpec(placement.shipId);
    if (!spec) {
      return { valid: false, reason: 'Loại tàu không hợp lệ.' };
    }

    if (seenShipIds.has(placement.shipId)) {
      return { valid: false, reason: `Tàu ${spec.name} bị đặt trùng lặp.` };
    }
    seenShipIds.add(placement.shipId);

    if (placement.orientation !== 'H' && placement.orientation !== 'V') {
      return { valid: false, reason: 'Hướng đặt tàu chỉ có thể là ngang hoặc dọc.' };
    }

    if (!Number.isInteger(placement.row) || !Number.isInteger(placement.col)) {
      return { valid: false, reason: 'Tọa độ đặt tàu phải là số nguyên.' };
    }

    const cells = getShipCells(placement, spec.length);
    for (const cell of cells) {
      if (cell.row < 0 || cell.row >= GRID_SIZE || cell.col < 0 || cell.col >= GRID_SIZE) {
        return { valid: false, reason: `Tàu ${spec.name} vượt ra ngoài lưới 10×10.` };
      }
      const key = `${cell.row},${cell.col}`;
      if (occupied.has(key)) {
        return { valid: false, reason: `Tàu ${spec.name} bị chồng lên tàu khác.` };
      }
      occupied.add(key);
    }

    ships.push({
      shipId: placement.shipId,
      row: placement.row,
      col: placement.col,
      orientation: placement.orientation,
      length: spec.length,
      hits: 0,
      sunk: false,
    });
  }

  if (seenShipIds.size !== FLEET_SPECS.length) {
    return { valid: false, reason: `Cần bố trí đủ ${FLEET_SPECS.length} loại tàu khác nhau.` };
  }

  return { valid: true, ships };
}

export function generateRandomFleet(rngSeed: number): ShipPlacement[] {
  const rng = createSeededRng(rngSeed);
  const occupied = new Set<string>();
  const placements: ShipPlacement[] = [];

  for (const spec of FLEET_SPECS) {
    const candidates: ShipPlacement[] = [];
    for (const orientation of ['H', 'V'] as const) {
      const maxRow = orientation === 'V' ? GRID_SIZE - spec.length : GRID_SIZE - 1;
      const maxCol = orientation === 'H' ? GRID_SIZE - spec.length : GRID_SIZE - 1;
      for (let row = 0; row <= maxRow; row += 1) {
        for (let col = 0; col <= maxCol; col += 1) {
          const candidate: ShipPlacement = { shipId: spec.id, row, col, orientation };
          const cells = getShipCells(candidate, spec.length);
          const overlaps = cells.some((cell) => occupied.has(`${cell.row},${cell.col}`));
          if (!overlaps) {
            candidates.push(candidate);
          }
        }
      }
    }

    const chosen = rng.pick(candidates);
    for (const cell of getShipCells(chosen, spec.length)) {
      occupied.add(`${cell.row},${cell.col}`);
    }
    placements.push(chosen);
  }

  return placements;
}

function getOpponentSeatId(seatOrder: readonly string[], actorSeatId: string): string | null {
  return seatOrder.find((id) => id !== actorSeatId) ?? null;
}

function normalizeConfig(config: Partial<BattleshipConfig> | undefined): BattleshipConfig {
  return {
    bonusShotOnHit: Boolean(config?.bonusShotOnHit ?? DEFAULT_BATTLESHIP_CONFIG.bonusShotOnHit),
  };
}

export const battleshipEngine: GameEngine<BattleshipState, BattleshipAction, BattleshipConfig> = {
  createInitialState({ players, config }) {
    const sortedPlayers = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
    const seatOrder = sortedPlayers.map((p: GamePlayer) => p.seatId);
    const playerNames: Record<string, string> = {};
    const boards: Record<string, PlayerBoardState> = {};

    for (const player of sortedPlayers) {
      playerNames[player.seatId] = player.displayName;
      boards[player.seatId] = {
        fleetReady: false,
        ships: [],
        incomingShots: [],
      };
    }

    return {
      phase: 'setup',
      seatOrder,
      playerNames,
      boards,
      currentTurnSeatId: null,
      winnerSeatId: null,
      turnCount: 0,
      lastMove: null,
      config: normalizeConfig(config),
    };
  },

  validateAction(state, action, actorSeatId) {
    if (!state.seatOrder.includes(actorSeatId)) {
      return { valid: false, reason: 'Ghế không thuộc ván đấu này.' };
    }

    if (state.phase === 'finished') {
      return { valid: false, reason: 'Ván đấu đã kết thúc.' };
    }

    if (!action || typeof action !== 'object') {
      return { valid: false, reason: 'Hành động không hợp lệ.' };
    }

    if (state.phase === 'setup') {
      if (action.type !== 'submit_fleet') {
        return { valid: false, reason: 'Đang ở giai đoạn dàn trận, chỉ có thể xác nhận đội hình tàu.' };
      }

      const myBoard = state.boards[actorSeatId];
      if (!myBoard) {
        return { valid: false, reason: 'Không tìm thấy bảng của người chơi.' };
      }
      if (myBoard.fleetReady) {
        return { valid: false, reason: 'Bạn đã xác nhận đội hình tàu rồi.' };
      }

      const fleetCheck = validateFleetPlacements(action.placements);
      if (!fleetCheck.valid) {
        return { valid: false, reason: fleetCheck.reason };
      }

      return { valid: true };
    }

    // phase === 'playing'
    if (action.type !== 'fire') {
      return { valid: false, reason: 'Trận đấu đã bắt đầu, chỉ có thể chọn tọa độ để bắn.' };
    }

    if (state.currentTurnSeatId !== actorSeatId) {
      return { valid: false, reason: 'Chưa tới lượt bắn của bạn.' };
    }

    if (
      !Number.isInteger(action.row) ||
      !Number.isInteger(action.col) ||
      action.row < 0 ||
      action.row >= GRID_SIZE ||
      action.col < 0 ||
      action.col >= GRID_SIZE
    ) {
      return { valid: false, reason: 'Tọa độ bắn nằm ngoài lưới 10×10.' };
    }

    const opponentSeatId = getOpponentSeatId(state.seatOrder, actorSeatId);
    if (!opponentSeatId) {
      return { valid: false, reason: 'Không tìm thấy đối thủ.' };
    }

    const opponentBoard = state.boards[opponentSeatId];
    const alreadyShot = opponentBoard.incomingShots.some(
      (shot) => shot.row === action.row && shot.col === action.col
    );
    if (alreadyShot) {
      return { valid: false, reason: `Ô ${formatCoord(action.row, action.col)} đã được bắn trước đó.` };
    }

    return { valid: true };
  },

  applyAction(state, action, actorSeatId) {
    if (state.phase === 'setup' && action.type === 'submit_fleet') {
      const fleetCheck = validateFleetPlacements(action.placements);
      if (!fleetCheck.valid) {
        return state;
      }

      const nextBoards: Record<string, PlayerBoardState> = {
        ...state.boards,
        [actorSeatId]: {
          ...state.boards[actorSeatId],
          fleetReady: true,
          ships: fleetCheck.ships,
        },
      };

      const allReady = state.seatOrder.every((seatId) => nextBoards[seatId]?.fleetReady);
      return {
        ...state,
        boards: nextBoards,
        phase: allReady ? 'playing' : 'setup',
        currentTurnSeatId: allReady ? state.seatOrder[0] ?? null : null,
      };
    }

    if (state.phase === 'playing' && action.type === 'fire') {
      const opponentSeatId = getOpponentSeatId(state.seatOrder, actorSeatId);
      if (!opponentSeatId) {
        return state;
      }

      const opponentBoard = state.boards[opponentSeatId];
      let hitShipId: ShipId | undefined;
      let sunkShipId: ShipId | undefined;

      const nextShips = opponentBoard.ships.map((ship) => {
        const cells = getShipCells(ship, ship.length);
        const isHit = cells.some((cell) => cell.row === action.row && cell.col === action.col);
        if (!isHit) {
          return ship;
        }
        hitShipId = ship.shipId;
        const nextHits = ship.hits + 1;
        const nextSunk = nextHits >= ship.length;
        if (nextSunk) {
          sunkShipId = ship.shipId;
        }
        return {
          ...ship,
          hits: nextHits,
          sunk: nextSunk,
        };
      });

      const result: ShotResult = hitShipId ? 'hit' : 'miss';
      const shotRecord: ShotRecord = {
        row: action.row,
        col: action.col,
        result,
        ...(sunkShipId ? { sunkShipId } : {}),
      };

      const nextOpponentBoard: PlayerBoardState = {
        ...opponentBoard,
        ships: nextShips,
        incomingShots: [...opponentBoard.incomingShots, shotRecord],
      };

      const allOpponentShipsSunk = nextShips.every((ship) => ship.sunk);
      const keepTurn = result === 'hit' && state.config.bonusShotOnHit && !allOpponentShipsSunk;

      return {
        ...state,
        boards: {
          ...state.boards,
          [opponentSeatId]: nextOpponentBoard,
        },
        phase: allOpponentShipsSunk ? 'finished' : 'playing',
        currentTurnSeatId: allOpponentShipsSunk
          ? null
          : keepTurn
            ? actorSeatId
            : opponentSeatId,
        winnerSeatId: allOpponentShipsSunk ? actorSeatId : null,
        turnCount: state.turnCount + 1,
        lastMove: {
          actorSeatId,
          targetSeatId: opponentSeatId,
          row: action.row,
          col: action.col,
          result,
          ...(sunkShipId ? { sunkShipId } : {}),
        },
      };
    }

    return state;
  },

  getPhaseStatus(state): GamePhaseStatus {
    if (state.phase === 'finished') {
      const winnerName = state.winnerSeatId
        ? state.playerNames[state.winnerSeatId] ?? 'Người chơi'
        : 'Không rõ';
      return {
        status: 'finished',
        activeSeatIds: [],
        winnerSeatIds: state.winnerSeatId ? [state.winnerSeatId] : [],
        resultSummary: `${winnerName} đã đánh chìm toàn bộ hạm đội đối phương sau ${state.turnCount} lượt bắn!`,
      };
    }

    if (state.phase === 'setup') {
      const activeSeatIds = state.seatOrder.filter(
        (seatId) => !state.boards[seatId]?.fleetReady
      );
      return {
        status: 'playing',
        activeSeatIds,
      };
    }

    return {
      status: 'playing',
      activeSeatIds: state.currentTurnSeatId ? [state.currentTurnSeatId] : [],
    };
  },

  getPlayerView(state, viewerSeatId) {
    if (state.phase === 'finished') {
      return state;
    }

    const filteredBoards: Record<string, PlayerBoardState> = {};
    for (const seatId of state.seatOrder) {
      const board = state.boards[seatId];
      if (!board) continue;

      if (seatId === viewerSeatId) {
        filteredBoards[seatId] = board;
      } else {
        // Ẩn toàn bộ tàu chưa chìm của đối thủ
        filteredBoards[seatId] = {
          fleetReady: board.fleetReady,
          ships: board.ships.filter((ship) => ship.sunk),
          incomingShots: board.incomingShots,
        };
      }
    }

    return {
      ...state,
      boards: filteredBoards,
    };
  },
};
