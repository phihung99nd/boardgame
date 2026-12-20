export interface SeededRng {
  /** Trả về số thực trong khoảng [0, 1). */
  next(): number;
  /** Trả về số nguyên trong khoảng [min, max] (bao gồm cả 2 đầu). */
  nextInt(min: number, max: number): number;
  /** Chọn ngẫu nhiên 1 phần tử từ mảng không rỗng. */
  pick<T>(items: readonly T[]): T;
  /** Trả về bản sao mảng đã xáo trộn theo Fisher-Yates (không mutate mảng gốc). */
  shuffle<T>(items: readonly T[]): T[];
}

/** Bộ sinh số giả ngẫu nhiên tất định theo thuật toán Mulberry32. */
export function createSeededRng(seed: number): SeededRng {
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function nextInt(min: number, max: number): number {
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      throw new Error('Range bounds must be finite numbers');
    }
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (lo > hi) {
      throw new Error(`Invalid integer range: [${min}, ${max}]`);
    }
    return lo + Math.floor(next() * (hi - lo + 1));
  }

  function pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array');
    }
    return items[nextInt(0, items.length - 1)];
  }

  function shuffle<T>(items: readonly T[]): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = nextInt(0, i);
      const tmp = result[i];
      result[i] = result[j];
      result[j] = tmp;
    }
    return result;
  }

  return { next, nextInt, pick, shuffle };
}
