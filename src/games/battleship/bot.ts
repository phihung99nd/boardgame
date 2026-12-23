import { createSeededRng, type GameBotAdapter } from '@/core';
import {
  FLEET_SPECS,
  GRID_SIZE,
  generateRandomFleet,
  getShipCells,
  type BattleshipAction,
  type BattleshipState,
  type ShipPlacement,
} from './engine';

interface Coord {
  row: number;
  col: number;
}

function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

function countAdjacentShips(placements: readonly ShipPlacement[]): number {
  const cellToShip = new Map<string, string>();
  for (const placement of placements) {
    const spec = FLEET_SPECS.find((s) => s.id === placement.shipId);
    if (!spec) continue;
    for (const cell of getShipCells(placement, spec.length)) {
      cellToShip.set(coordKey(cell.row, cell.col), placement.shipId);
    }
  }

  let adjacencyPenalty = 0;
  for (const [key, shipId] of cellToShip.entries()) {
    const [rStr, cStr] = key.split(',');
    const r = Number(rStr);
    const c = Number(cStr);
    const neighbors = [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ];
    for (const [nr, nc] of neighbors) {
      const neighborShip = cellToShip.get(coordKey(nr, nc));
      if (neighborShip && neighborShip !== shipId) {
        adjacencyPenalty += 1;
      }
    }
  }
  return adjacencyPenalty;
}

function chooseStrategicFleet(rngSeed: number): ShipPlacement[] {
  let bestFleet = generateRandomFleet(rngSeed);
  let bestPenalty = countAdjacentShips(bestFleet);

  for (let attempt = 1; attempt <= 12; attempt += 1) {
    if (bestPenalty === 0) break;
    const candidate = generateRandomFleet(rngSeed + attempt * 7919);
    const penalty = countAdjacentShips(candidate);
    if (penalty < bestPenalty) {
      bestFleet = candidate;
      bestPenalty = penalty;
    }
  }

  return bestFleet;
}

function chooseNormalShot(
  state: BattleshipState,
  opponentSeatId: string,
  rngSeed: number
): Coord | null {
  const rng = createSeededRng(rngSeed);
  const opponentBoard = state.boards[opponentSeatId];
  if (!opponentBoard) return null;

  const shotMap = new Map<string, 'hit' | 'miss'>();
  for (const shot of opponentBoard.incomingShots) {
    shotMap.set(coordKey(shot.row, shot.col), shot.result);
  }

  const sunkShipIds = new Set<string>();
  const sunkCells = new Set<string>();
  for (const ship of opponentBoard.ships) {
    if (ship.sunk) {
      sunkShipIds.add(ship.shipId);
      for (const cell of getShipCells(ship, ship.length)) {
        sunkCells.add(coordKey(cell.row, cell.col));
      }
    }
  }

  const unsunkHits: Coord[] = [];
  for (const shot of opponentBoard.incomingShots) {
    const key = coordKey(shot.row, shot.col);
    if (shot.result === 'hit' && !sunkCells.has(key)) {
      unsunkHits.push({ row: shot.row, col: shot.col });
    }
  }

  const unshotCells: Coord[] = [];
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      if (!shotMap.has(coordKey(row, col))) {
        unshotCells.push({ row, col });
      }
    }
  }

  if (unshotCells.length === 0) {
    return null;
  }

  // Target mode: có ô trúng thuộc tàu chưa chìm
  if (unsunkHits.length > 0) {
    const unsunkHitSet = new Set(unsunkHits.map((c) => coordKey(c.row, c.col)));
    const lineTargets: Coord[] = [];
    const adjacentTargets: Coord[] = [];

    for (const hit of unsunkHits) {
      const hasHorizNeighbor =
        unsunkHitSet.has(coordKey(hit.row, hit.col - 1)) ||
        unsunkHitSet.has(coordKey(hit.row, hit.col + 1));
      const hasVertNeighbor =
        unsunkHitSet.has(coordKey(hit.row - 1, hit.col)) ||
        unsunkHitSet.has(coordKey(hit.row + 1, hit.col));

      const dirs: Array<[number, number, boolean]> = [
        [0, -1, hasHorizNeighbor],
        [0, 1, hasHorizNeighbor],
        [-1, 0, hasVertNeighbor],
        [1, 0, hasVertNeighbor],
      ];

      for (const [dr, dc, isLineDir] of dirs) {
        const nr = hit.row + dr;
        const nc = hit.col + dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        if (shotMap.has(coordKey(nr, nc))) continue;

        if (isLineDir) {
          lineTargets.push({ row: nr, col: nc });
        } else {
          adjacentTargets.push({ row: nr, col: nc });
        }
      }
    }

    if (lineTargets.length > 0) {
      return rng.pick(lineTargets);
    }
    if (adjacentTargets.length > 0) {
      return rng.pick(adjacentTargets);
    }
  }

  // Hunt mode: tính mật độ xác suất đặt các tàu chưa chìm
  const remainingLengths = FLEET_SPECS.filter((s) => !sunkShipIds.has(s.id)).map((s) => s.length);
  const scores: number[][] = Array.from({ length: GRID_SIZE }, () =>
    Array<number>(GRID_SIZE).fill(0)
  );

  for (const length of remainingLengths) {
    // Ngang
    for (let row = 0; row < GRID_SIZE; row += 1) {
      for (let col = 0; col <= GRID_SIZE - length; col += 1) {
        let valid = true;
        for (let i = 0; i < length; i += 1) {
          const key = coordKey(row, col + i);
          const prev = shotMap.get(key);
          if (prev === 'miss' || sunkCells.has(key)) {
            valid = false;
            break;
          }
        }
        if (valid) {
          for (let i = 0; i < length; i += 1) {
            scores[row][col + i] += 1;
          }
        }
      }
    }
    // Dọc
    for (let row = 0; row <= GRID_SIZE - length; row += 1) {
      for (let col = 0; col < GRID_SIZE; col += 1) {
        let valid = true;
        for (let i = 0; i < length; i += 1) {
          const key = coordKey(row + i, col);
          const prev = shotMap.get(key);
          if (prev === 'miss' || sunkCells.has(key)) {
            valid = false;
            break;
          }
        }
        if (valid) {
          for (let i = 0; i < length; i += 1) {
            scores[row + i][col] += 1;
          }
        }
      }
    }
  }

  let maxScore = -1;
  let bestCells: Coord[] = [];
  for (const cell of unshotCells) {
    const score = scores[cell.row][cell.col];
    if (score > maxScore) {
      maxScore = score;
      bestCells = [cell];
    } else if (score === maxScore) {
      bestCells.push(cell);
    }
  }

  return rng.pick(bestCells.length > 0 ? bestCells : unshotCells);
}

export const battleshipBot: GameBotAdapter<BattleshipState, BattleshipAction> = {
  async chooseAction({ state, botSeatId, difficulty, rngSeed, signal }) {
    if (signal.aborted) {
      return null;
    }

    if (state.phase === 'finished') {
      return null;
    }

    if (state.phase === 'setup') {
      if (state.boards[botSeatId]?.fleetReady) {
        return null;
      }
      const placements =
        difficulty === 'normal'
          ? chooseStrategicFleet(rngSeed)
          : generateRandomFleet(rngSeed);
      return {
        type: 'submit_fleet',
        placements,
      };
    }

    if (state.currentTurnSeatId !== botSeatId) {
      return null;
    }

    const opponentSeatId = state.seatOrder.find((id) => id !== botSeatId);
    if (!opponentSeatId) {
      return null;
    }

    if (difficulty === 'normal') {
      const target = chooseNormalShot(state, opponentSeatId, rngSeed);
      if (!target) return null;
      return { type: 'fire', row: target.row, col: target.col };
    }

    // Easy: chọn ngẫu nhiên trong các ô chưa bắn
    const rng = createSeededRng(rngSeed);
    const opponentBoard = state.boards[opponentSeatId];
    const shotSet = new Set(
      opponentBoard.incomingShots.map((s) => coordKey(s.row, s.col))
    );
    const unshot: Coord[] = [];
    for (let row = 0; row < GRID_SIZE; row += 1) {
      for (let col = 0; col < GRID_SIZE; col += 1) {
        if (!shotSet.has(coordKey(row, col))) {
          unshot.push({ row, col });
        }
      }
    }

    if (unshot.length === 0) {
      return null;
    }

    const chosen = rng.pick(unshot);
    return {
      type: 'fire',
      row: chosen.row,
      col: chosen.col,
    };
  },
};
