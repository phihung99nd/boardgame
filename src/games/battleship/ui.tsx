import { Fragment, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { getSeatColor, type GameBoardProps } from '@/core';
import { BrutalBadge, BrutalButton, BrutalCard } from '@/shared/ui';
import {
  COL_LABELS,
  FLEET_SPECS,
  GRID_SIZE,
  formatCoord,
  generateRandomFleet,
  getShipCells,
  getShipSpec,
  validateFleetPlacements,
  type BattleshipAction,
  type BattleshipState,
  type Orientation,
  type PlacedShip,
  type ShipId,
  type ShipPlacement,
  type ShotRecord,
} from './engine';
import type { BattleshipConfig } from './manifest';

const BOARD_WRAPPER_STYLE: CSSProperties = {
  maxWidth: '400px',
  width: '100%',
  marginInline: 'auto',
};

const BOARD_TRAY_STYLE: CSSProperties = {
  border: '3px solid var(--color-border)',
  boxShadow: '4px 4px 0px var(--color-shadow)',
  borderRadius: '10px',
  padding: '8px',
};

const BOARD_GRID_STYLE: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '24px repeat(10, minmax(0, 1fr))',
  gap: '4px',
  alignItems: 'center',
};

const CELL_SHADOW_RAISED = '2px 2px 0px var(--color-shadow)';
const CELL_SHADOW_SELECTED = '3px 3px 0px var(--color-shadow)';

const BOARD_CELL_STYLE: CSSProperties = {
  aspectRatio: '1 / 1',
  width: '100%',
  minHeight: '22px',
  boxShadow: CELL_SHADOW_RAISED,
};

const BOARD_CELL_PRESSED_STYLE: CSSProperties = {
  aspectRatio: '1 / 1',
  width: '100%',
  minHeight: '22px',
  boxShadow: 'none',
};

function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

interface ShipCellMapEntry {
  shipId: ShipId;
  sunk: boolean;
}

function buildShipCellMap(ships: readonly PlacedShip[]): Map<string, ShipCellMapEntry> {
  const map = new Map<string, ShipCellMapEntry>();
  for (const ship of ships) {
    for (const cell of getShipCells(ship, ship.length)) {
      map.set(coordKey(cell.row, cell.col), { shipId: ship.shipId, sunk: ship.sunk });
    }
  }
  return map;
}

function buildShotMap(shots: readonly ShotRecord[]): Map<string, ShotRecord> {
  const map = new Map<string, ShotRecord>();
  for (const shot of shots) {
    map.set(coordKey(shot.row, shot.col), shot);
  }
  return map;
}

function FleetStatusList({
  ships,
  hideUnsunkDetails,
}: {
  ships: readonly PlacedShip[];
  hideUnsunkDetails: boolean;
}) {
  const sunkIds = new Set(ships.filter((s) => s.sunk).map((s) => s.shipId));

  return (
    <div className="flex flex-wrap gap-1.5">
      {FLEET_SPECS.map((spec) => {
        const isSunk = sunkIds.has(spec.id);
        const ship = ships.find((s) => s.shipId === spec.id);
        const label = hideUnsunkDetails && !isSunk ? `Tàu ${spec.length} ô` : spec.name;

        return (
          <span
            key={spec.id}
            className={[
              'inline-flex items-center gap-1 rounded-md border-2 border-border px-2 py-0.5 text-[11px] font-sans font-bold',
              isSunk
                ? 'bg-danger/20 text-ink line-through opacity-75'
                : 'bg-surface-alt text-ink',
            ].join(' ')}
          >
            <span>{label}</span>
            <span className="font-mono text-[10px] text-ink-muted">
              ({ship && !hideUnsunkDetails ? `${ship.hits}/${spec.length}` : `${spec.length}`})
            </span>
          </span>
        );
      })}
    </div>
  );
}

function canPlaceShip(
  placements: readonly ShipPlacement[],
  shipId: ShipId,
  row: number,
  col: number,
  orientation: Orientation
): boolean {
  const spec = getShipSpec(shipId);
  if (!spec) return false;

  const otherOccupied = new Set<string>();
  for (const p of placements) {
    if (p.shipId === shipId) continue;
    const s = getShipSpec(p.shipId);
    if (!s) continue;
    for (const c of getShipCells(p, s.length)) {
      otherOccupied.add(coordKey(c.row, c.col));
    }
  }

  const cells = getShipCells({ shipId, row, col, orientation }, spec.length);
  return cells.every(
    (c) =>
      c.row >= 0 &&
      c.row < GRID_SIZE &&
      c.col >= 0 &&
      c.col < GRID_SIZE &&
      !otherOccupied.has(coordKey(c.row, c.col))
  );
}

function SetupPhaseView({
  mySeatId,
  myBoardReady,
  myShips,
  opponentName,
  opponentReady,
  dispatchAction,
  myColor,
}: {
  mySeatId: string;
  myBoardReady: boolean;
  myShips: readonly PlacedShip[];
  opponentName: string;
  opponentReady: boolean;
  dispatchAction: (action: BattleshipAction) => Promise<{ ok: boolean; reason?: string }>;
  myColor: string;
}) {
  const [placements, setPlacements] = useState<ShipPlacement[]>(() =>
    generateRandomFleet(mySeatId.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17))
  );
  const [selectedShipId, setSelectedShipId] = useState<ShipId>('carrier');
  const [orientation, setOrientation] = useState<Orientation>('H');
  const [hoverCell, setHoverCell] = useState<{ row: number; col: number } | null>(null);
  const [draggingShipId, setDraggingShipId] = useState<ShipId | null>(null);
  const [randomCounter, setRandomCounter] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeShipId = draggingShipId ?? selectedShipId;

  const rotateShipInPlace = useCallback(
    (shipId: ShipId) => {
      setErrorMsg(null);
      const current = placements.find((p) => p.shipId === shipId);
      const nextOrientation: Orientation = current
        ? current.orientation === 'H'
          ? 'V'
          : 'H'
        : orientation === 'H'
          ? 'V'
          : 'H';

      setOrientation(nextOrientation);

      if (!current) {
        return;
      }

      const spec = getShipSpec(shipId);
      if (!spec) return;

      if (canPlaceShip(placements, shipId, current.row, current.col, nextOrientation)) {
        setPlacements((prev) =>
          prev.map((p) =>
            p.shipId === shipId ? { ...p, orientation: nextOrientation } : p
          )
        );
        return;
      }

      // Thử lùi nhẹ tọa độ nếu sát mép lưới
      const maxRow = nextOrientation === 'V' ? GRID_SIZE - spec.length : GRID_SIZE - 1;
      const maxCol = nextOrientation === 'H' ? GRID_SIZE - spec.length : GRID_SIZE - 1;
      const clampedRow = Math.min(current.row, maxRow);
      const clampedCol = Math.min(current.col, maxCol);
      if (canPlaceShip(placements, shipId, clampedRow, clampedCol, nextOrientation)) {
        setPlacements((prev) =>
          prev.map((p) =>
            p.shipId === shipId
              ? { ...p, row: clampedRow, col: clampedCol, orientation: nextOrientation }
              : p
          )
        );
        return;
      }

      setErrorMsg(`Không đủ chỗ để xoay ${spec.name} ngay tại vị trí này.`);
    },
    [orientation, placements]
  );

  const toggleOrientation = useCallback(() => {
    rotateShipInPlace(selectedShipId);
  }, [rotateShipInPlace, selectedShipId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        toggleOrientation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleOrientation]);

  const placedCellMap = useMemo(() => {
    const map = new Map<string, ShipId>();
    const activeList: readonly ShipPlacement[] = myBoardReady ? myShips : placements;
    for (const p of activeList) {
      const spec = getShipSpec(p.shipId);
      if (!spec) continue;
      for (const c of getShipCells(p, spec.length)) {
        map.set(coordKey(c.row, c.col), p.shipId);
      }
    }
    return map;
  }, [myBoardReady, myShips, placements]);

  const selectShip = (shipId: ShipId) => {
    setErrorMsg(null);
    setSelectedShipId(shipId);
    const placed = placements.find((p) => p.shipId === shipId);
    if (placed) {
      setOrientation(placed.orientation);
    }
  };

  const removeShip = (shipId: ShipId) => {
    setErrorMsg(null);
    setPlacements((prev) => prev.filter((p) => p.shipId !== shipId));
    setSelectedShipId(shipId);
  };

  const previewInfo = useMemo(() => {
    if (myBoardReady || !hoverCell) {
      return { cells: new Set<string>(), valid: false };
    }
    const spec = getShipSpec(activeShipId);
    if (!spec) return { cells: new Set<string>(), valid: false };

    const activePlacement = placements.find((p) => p.shipId === activeShipId);
    const previewOrientation =
      draggingShipId && activePlacement ? activePlacement.orientation : orientation;

    const candidate: ShipPlacement = {
      shipId: activeShipId,
      row: hoverCell.row,
      col: hoverCell.col,
      orientation: previewOrientation,
    };
    const cells = getShipCells(candidate, spec.length);
    const cellKeys = new Set<string>();
    let valid = true;

    for (const c of cells) {
      if (c.row < 0 || c.row >= GRID_SIZE || c.col < 0 || c.col >= GRID_SIZE) {
        valid = false;
      } else {
        const key = coordKey(c.row, c.col);
        cellKeys.add(key);
        const owner = placedCellMap.get(key);
        if (owner && owner !== activeShipId) {
          valid = false;
        }
      }
    }

    return { cells: cellKeys, valid };
  }, [activeShipId, draggingShipId, hoverCell, myBoardReady, orientation, placedCellMap, placements]);

  const placeShipAt = (shipId: ShipId, row: number, col: number, targetOrientation: Orientation) => {
    const spec = getShipSpec(shipId);
    if (!spec) return false;

    if (!canPlaceShip(placements, shipId, row, col, targetOrientation)) {
      setErrorMsg(`Không thể đặt ${spec.name} tại ${formatCoord(row, col)} theo hướng này.`);
      return false;
    }

    const candidate: ShipPlacement = {
      shipId,
      row,
      col,
      orientation: targetOrientation,
    };
    const nextPlacements = [...placements.filter((p) => p.shipId !== shipId), candidate];
    setPlacements(nextPlacements);

    const nextUnplaced = FLEET_SPECS.find(
      (s) => !nextPlacements.some((p) => p.shipId === s.id)
    );
    if (nextUnplaced) {
      setSelectedShipId(nextUnplaced.id);
    } else {
      setSelectedShipId(shipId);
    }
    return true;
  };

  const handleCellClick = (row: number, col: number) => {
    if (myBoardReady) return;
    setErrorMsg(null);

    const existingShipAtCell = placedCellMap.get(coordKey(row, col));

    // Bấm vào tàu khác -> chọn tàu đó để di chuyển hoặc xoay
    if (existingShipAtCell && existingShipAtCell !== selectedShipId) {
      selectShip(existingShipAtCell);
      return;
    }

    // Bấm vào chính tàu đang chọn trên lưới -> xoay ngay tại chỗ
    if (existingShipAtCell && existingShipAtCell === selectedShipId) {
      rotateShipInPlace(selectedShipId);
      return;
    }

    placeShipAt(selectedShipId, row, col, orientation);
  };

  const handleDropOnCell = (row: number, col: number, rawShipId?: string) => {
    if (myBoardReady) return;
    const shipId = (rawShipId as ShipId) || draggingShipId;
    setDraggingShipId(null);
    setHoverCell(null);
    if (!shipId || !getShipSpec(shipId)) return;

    setErrorMsg(null);
    const existing = placements.find((p) => p.shipId === shipId);
    const targetOrientation = existing ? existing.orientation : orientation;
    placeShipAt(shipId, row, col, targetOrientation);
  };

  const handleRandomize = () => {
    setErrorMsg(null);
    const nextSeed = randomCounter * 9973 + (Date.now() % 10000);
    setRandomCounter((c) => c + 1);
    setPlacements(generateRandomFleet(nextSeed));
  };

  const handleClear = () => {
    setErrorMsg(null);
    setPlacements([]);
    setSelectedShipId('carrier');
  };

  const fleetValidation = useMemo(() => validateFleetPlacements(placements), [placements]);

  const handleConfirm = async () => {
    if (!fleetValidation.valid || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await dispatchAction({
      type: 'submit_fleet',
      placements,
    });
    if (!res.ok) {
      setErrorMsg(res.reason ?? 'Không thể xác nhận đội hình.');
    }
    setSubmitting(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <BrutalCard variant="alt" elevation="sm" className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
        <div className="flex flex-col gap-0.5">
          <span className="font-display text-base font-bold text-ink sm:text-lg">
            {myBoardReady ? 'Đã dàn trận xong!' : 'Giai đoạn dàn trận (Bí mật)'}
          </span>
          <span className="text-xs text-ink-muted sm:text-sm">
            {myBoardReady
              ? `Đang chờ ${opponentName} hoàn tất bố trí tàu...`
              : 'Kéo thả tàu trực tiếp lên lưới, hoặc chọn tàu rồi bấm vào ô để đặt. Bấm lên tàu đang chọn (hoặc phím R) để xoay.'}
          </span>
        </div>
        <BrutalBadge tone={opponentReady ? 'success' : 'warning'}>
          {opponentName}: {opponentReady ? 'Đã sẵn sàng' : 'Đang xếp tàu'}
        </BrutalBadge>
      </BrutalCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <BrutalCard className={myBoardReady ? 'p-3 sm:p-5 lg:col-span-12' : 'p-3 sm:p-5 lg:col-span-7'}>
          <div style={BOARD_WRAPPER_STYLE}>
            <div style={BOARD_TRAY_STYLE} className="bg-surface-alt">
              <div style={BOARD_GRID_STYLE}>
                <div />
                {COL_LABELS.map((label) => (
                  <div
                    key={label}
                    className="flex items-center justify-center font-mono text-xs font-extrabold text-ink"
                  >
                    {label}
                  </div>
                ))}

                {Array.from({ length: GRID_SIZE }, (_, row) => (
                  <Fragment key={`row-${row}`}>
                    <div className="flex items-center justify-center font-mono text-xs font-extrabold text-ink">
                      {row + 1}
                    </div>
                    {Array.from({ length: GRID_SIZE }, (_, col) => {
                      const key = coordKey(row, col);
                      const shipId = placedCellMap.get(key);
                      const isPreview = previewInfo.cells.has(key);
                      const isSelectedShipCell = shipId === selectedShipId && !myBoardReady;

                      let bgClass = 'bg-surface hover:bg-primary/35';
                      let inlineStyle: CSSProperties = { ...BOARD_CELL_STYLE };

                      if (shipId) {
                        bgClass = 'text-primary-ink';
                        inlineStyle = {
                          ...BOARD_CELL_STYLE,
                          backgroundColor: myColor,
                          boxShadow: isSelectedShipCell
                            ? CELL_SHADOW_SELECTED
                            : CELL_SHADOW_RAISED,
                          opacity: draggingShipId === shipId ? 0.5 : 1,
                        };
                      }
                      if (isPreview) {
                        bgClass = previewInfo.valid ? 'bg-success text-primary-ink' : 'bg-danger text-danger-ink';
                        inlineStyle = { ...BOARD_CELL_STYLE };
                      }

                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={myBoardReady}
                          draggable={!myBoardReady && Boolean(shipId)}
                          onDragStart={(e) => {
                            if (!shipId || myBoardReady) return;
                            setDraggingShipId(shipId);
                            setSelectedShipId(shipId);
                            const placed = placements.find((p) => p.shipId === shipId);
                            if (placed) setOrientation(placed.orientation);
                            e.dataTransfer.setData('text/plain', shipId);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggingShipId(null);
                            setHoverCell(null);
                          }}
                          onDragOver={(e) => {
                            if (myBoardReady) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (hoverCell?.row !== row || hoverCell?.col !== col) {
                              setHoverCell({ row, col });
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const rawId = e.dataTransfer.getData('text/plain');
                            handleDropOnCell(row, col, rawId);
                          }}
                          onMouseEnter={() => setHoverCell({ row, col })}
                          onMouseLeave={() => setHoverCell(null)}
                          onClick={() => handleCellClick(row, col)}
                          aria-label={`Ô ${formatCoord(row, col)}`}
                          style={inlineStyle}
                          className={[
                            'rounded-sm border-2 border-border transition-transform duration-100',
                            'flex items-center justify-center font-mono text-xs font-extrabold leading-none select-none',
                            myBoardReady
                              ? 'cursor-default'
                              : 'cursor-pointer hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px]',
                            isSelectedShipCell ? 'ring-2 ring-ink ring-offset-1 ring-offset-surface-alt' : '',
                            bgClass,
                          ].join(' ')}
                        >
                          {shipId ? '■' : ''}
                        </button>
                      );
                    })}
                  </Fragment>
                ))}
              </div>
            </div>
          </div>
        </BrutalCard>

        {!myBoardReady && (
          <BrutalCard className="flex flex-col justify-between gap-4 p-3 sm:p-4 lg:col-span-5">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold uppercase tracking-wider text-ink">
                  Hạm đội ({placements.length}/5 tàu)
                </span>
                <BrutalButton variant="secondary" size="sm" onClick={toggleOrientation}>
                  Xoay: {orientation === 'H' ? 'Ngang ↔' : 'Dọc ↕'}
                </BrutalButton>
              </div>

              <div className="flex flex-col gap-2">
                {FLEET_SPECS.map((spec) => {
                  const placed = placements.find((p) => p.shipId === spec.id);
                  const isSelected = selectedShipId === spec.id;
                  return (
                    <div
                      key={spec.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingShipId(spec.id);
                        selectShip(spec.id);
                        e.dataTransfer.setData('text/plain', spec.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingShipId(null);
                        setHoverCell(null);
                      }}
                      onClick={() => selectShip(spec.id)}
                      className={[
                        'flex cursor-pointer items-center justify-between gap-2 rounded-md border-2 border-border px-3 py-2 text-xs font-bold transition-transform duration-100',
                        isSelected
                          ? 'bg-primary text-primary-ink shadow-brutal-sm -translate-x-0.5 -translate-y-0.5'
                          : 'bg-surface text-ink hover:bg-surface-alt',
                      ].join(' ')}
                    >
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate">{spec.name}</span>
                          {placed ? (
                            <span className="font-mono text-[10px] opacity-80">
                              ({formatCoord(placed.row, placed.col)} · {placed.orientation === 'H' ? '↔' : '↕'})
                            </span>
                          ) : (
                            <span className="text-[10px] text-ink-muted">(chưa đặt)</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: spec.length }, (_, idx) => (
                            <span
                              key={idx}
                              style={placed ? { backgroundColor: myColor } : undefined}
                              className={[
                                'inline-block h-3 w-3 rounded-[2px] border border-border',
                                placed ? '' : 'bg-surface-alt',
                              ].join(' ')}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {placed && (
                          <>
                            <button
                              type="button"
                              title="Xoay tàu"
                              aria-label={`Xoay ${spec.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedShipId(spec.id);
                                rotateShipInPlace(spec.id);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded border-2 border-border bg-surface text-xs font-extrabold text-ink shadow-brutal-sm hover:bg-secondary hover:text-secondary-ink active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                            >
                              ↻
                            </button>
                            <button
                              type="button"
                              title="Gỡ tàu khỏi bảng"
                              aria-label={`Gỡ ${spec.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                removeShip(spec.id);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded border-2 border-border bg-surface text-xs font-extrabold text-ink shadow-brutal-sm hover:bg-danger hover:text-danger-ink active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                            >
                              ×
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <BrutalButton variant="surface" size="sm" onClick={handleRandomize}>
                  Xếp ngẫu nhiên
                </BrutalButton>
                <BrutalButton variant="surface" size="sm" onClick={handleClear}>
                  Xóa hết để tự xếp
                </BrutalButton>
              </div>

              {errorMsg && (
                <p className="rounded-md border-2 border-danger bg-danger/15 px-2.5 py-1.5 text-xs font-bold text-ink">
                  {errorMsg}
                </p>
              )}
            </div>

            <BrutalButton
              variant="primary"
              size="lg"
              disabled={!fleetValidation.valid || submitting}
              onClick={handleConfirm}
              className="w-full"
            >
              {submitting ? 'Đang gửi...' : 'Xác nhận đội hình'}
            </BrutalButton>
          </BrutalCard>
        )}
      </div>
    </div>
  );
}

function BattleGrid({
  title,
  badgeText,
  badgeTone,
  ships,
  shots,
  isTargetBoard,
  canFire,
  hideUnsunkShips,
  lastShotCoord,
  shipColor,
  onFire,
}: {
  title: string;
  badgeText: string;
  badgeTone: 'primary' | 'secondary' | 'accent' | 'success' | 'warning' | 'danger' | 'neutral';
  ships: readonly PlacedShip[];
  shots: readonly ShotRecord[];
  isTargetBoard: boolean;
  canFire: boolean;
  hideUnsunkShips: boolean;
  lastShotCoord: { row: number; col: number } | null;
  shipColor: string;
  onFire?: (row: number, col: number) => void;
}) {
  const shipMap = useMemo(() => buildShipCellMap(ships), [ships]);
  const shotMap = useMemo(() => buildShotMap(shots), [shots]);

  return (
    <BrutalCard className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base font-bold text-ink">{title}</h3>
        <BrutalBadge tone={badgeTone}>{badgeText}</BrutalBadge>
      </div>

      <div style={BOARD_WRAPPER_STYLE}>
        <div style={BOARD_TRAY_STYLE} className="bg-surface-alt">
          <div style={BOARD_GRID_STYLE}>
            <div />
            {COL_LABELS.map((label) => (
              <div
                key={label}
                className="flex items-center justify-center font-mono text-xs font-extrabold text-ink"
              >
                {label}
              </div>
            ))}

            {Array.from({ length: GRID_SIZE }, (_, row) => (
              <Fragment key={`r-${row}`}>
                <div className="flex items-center justify-center font-mono text-xs font-extrabold text-ink">
                  {row + 1}
                </div>
                {Array.from({ length: GRID_SIZE }, (_, col) => {
                  const key = coordKey(row, col);
                  const shot = shotMap.get(key);
                  const shipInfo = shipMap.get(key);
                  const isLast =
                    lastShotCoord !== null &&
                    lastShotCoord.row === row &&
                    lastShotCoord.col === col;

                  const isDisabled = !isTargetBoard || !canFire || Boolean(shot);

                  let cellClass = 'bg-surface text-ink';
                  let cellStyle: CSSProperties = { ...BOARD_CELL_STYLE };
                  let symbol = '';

                  if (shipInfo && (!hideUnsunkShips || shipInfo.sunk)) {
                    cellStyle = { ...BOARD_CELL_STYLE, backgroundColor: shipColor };
                    cellClass = 'text-primary-ink';
                  }

                  if (shot?.result === 'miss') {
                    cellClass = 'bg-secondary/35 text-ink';
                    cellStyle = { ...BOARD_CELL_PRESSED_STYLE };
                    symbol = '•';
                  } else if (shot?.result === 'hit') {
                    if (shipInfo?.sunk) {
                      cellClass = 'bg-danger text-danger-ink';
                      cellStyle = { ...BOARD_CELL_STYLE };
                      symbol = '✕';
                    } else {
                      cellClass = 'bg-accent text-accent-ink';
                      cellStyle = { ...BOARD_CELL_STYLE };
                      symbol = '💥';
                    }
                  } else if (isTargetBoard && canFire) {
                    cellClass =
                      'bg-surface text-ink hover:bg-primary hover:text-primary-ink hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] cursor-pointer';
                  } else if (!shipInfo) {
                    cellStyle = { ...BOARD_CELL_PRESSED_STYLE, opacity: 0.7 };
                  }

                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => onFire?.(row, col)}
                      aria-label={`${title} ${formatCoord(row, col)}`}
                      style={cellStyle}
                      className={[
                        'rounded-sm border-2 border-border transition-transform duration-100',
                        'flex items-center justify-center font-mono text-xs font-extrabold leading-none select-none',
                        isLast ? 'ring-2 ring-ink ring-offset-1 ring-offset-surface-alt' : '',
                        cellClass,
                      ].join(' ')}
                    >
                      {symbol}
                    </button>
                  );
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>

      <FleetStatusList ships={ships} hideUnsunkDetails={hideUnsunkShips} />
    </BrutalCard>
  );
}

export function BattleshipBoard({
  state,
  players,
  mySeatId,
  phaseStatus,
  theme,
  dispatchAction,
}: GameBoardProps<BattleshipState, BattleshipAction, BattleshipConfig>) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [firing, setFiring] = useState(false);

  const myPlayer = players.find((p) => p.seatId === mySeatId);
  const opponentPlayer = players.find((p) => p.seatId !== mySeatId);
  const opponentSeatId = opponentPlayer?.seatId ?? state.seatOrder.find((id) => id !== mySeatId) ?? '';

  const myBoard = state.boards[mySeatId];
  const opponentBoard = state.boards[opponentSeatId];

  const myColor = getSeatColor(theme, myPlayer?.seatIndex ?? 0);
  const opponentColor = getSeatColor(theme, opponentPlayer?.seatIndex ?? 1);
  const opponentName = opponentPlayer?.displayName ?? state.playerNames[opponentSeatId] ?? 'Đối thủ';

  if (!myBoard || !opponentBoard) {
    return (
      <BrutalCard className="p-4 text-center text-sm text-ink-muted">
        Đang đồng bộ dữ liệu bàn chơi...
      </BrutalCard>
    );
  }

  if (state.phase === 'setup') {
    return (
      <SetupPhaseView
        mySeatId={mySeatId}
        myBoardReady={myBoard.fleetReady}
        myShips={myBoard.ships}
        opponentName={opponentName}
        opponentReady={opponentBoard.fleetReady}
        dispatchAction={dispatchAction}
        myColor={myColor}
      />
    );
  }

  const isMyTurn = state.phase === 'playing' && state.currentTurnSeatId === mySeatId;
  const isFinished = state.phase === 'finished';
  const iWon = isFinished && state.winnerSeatId === mySeatId;

  const handleFire = async (row: number, col: number) => {
    if (!isMyTurn || firing) return;
    setFiring(true);
    setActionError(null);
    const res = await dispatchAction({ type: 'fire', row, col });
    if (!res.ok) {
      setActionError(res.reason ?? 'Không thể bắn vào tọa độ này.');
    }
    setFiring(false);
  };

  const lastMove = state.lastMove;
  const lastMoveText = lastMove
    ? `${state.playerNames[lastMove.actorSeatId] ?? 'Người chơi'} bắn ${formatCoord(lastMove.row, lastMove.col)}: ${
        lastMove.sunkShipId
          ? `CHÌM ${getShipSpec(lastMove.sunkShipId)?.name ?? 'Tàu'}!`
          : lastMove.result === 'hit'
            ? 'TRÚNG!'
            : 'TRƯỢT'
      }`
    : 'Trận đấu bắt đầu! Hãy chọn tọa độ để khai hỏa.';

  const myRemainingShips = FLEET_SPECS.length - myBoard.ships.filter((s) => s.sunk).length;
  const oppSunkCount = opponentBoard.ships.filter((s) => s.sunk).length;
  const oppRemainingShips = FLEET_SPECS.length - oppSunkCount;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-3">
      <BrutalCard
        variant={isFinished ? 'primary' : 'alt'}
        elevation="sm"
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3"
      >
        <div className="flex flex-col gap-0.5">
          <span className="font-display text-base font-bold sm:text-lg">
            {isFinished
              ? iWon
                ? 'Chiến thắng! Bạn đã đánh chìm toàn bộ hạm đội địch!'
                : `${phaseStatus.resultSummary ?? 'Trận đấu kết thúc!'}`
              : isMyTurn
                ? 'Lượt của bạn — Chọn 1 ô trên bảng đối phương để bắn!'
                : `Đang chờ ${opponentName} khai hỏa...`}
          </span>
          <span className="text-xs font-medium opacity-85 sm:text-sm">{lastMoveText}</span>
        </div>

        <div className="flex items-center gap-2">
          <BrutalBadge tone={isMyTurn ? 'primary' : 'neutral'}>
            Lượt #{state.turnCount + (isFinished ? 0 : 1)}
          </BrutalBadge>
        </div>
      </BrutalCard>

      {actionError && (
        <div className="rounded-md border-2 border-danger bg-danger/15 px-3 py-2 text-xs font-bold text-ink">
          {actionError}
        </div>
      )}

      <div
        className="w-full overflow-x-auto"
        style={{ padding: '2px 6px 6px 2px' }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(300px, 1fr))',
            gap: '16px',
            alignItems: 'start',
          }}
        >
          <div className="min-w-0">
            <BattleGrid
              title={`Hạm đội ${opponentName}`}
              badgeText={`Còn ${oppRemainingShips}/5 tàu`}
              badgeTone={isMyTurn ? 'primary' : 'neutral'}
              ships={opponentBoard.ships}
              shots={opponentBoard.incomingShots}
              isTargetBoard={true}
              canFire={isMyTurn && !firing}
              hideUnsunkShips={!isFinished}
              lastShotCoord={
                lastMove && lastMove.targetSeatId === opponentSeatId
                  ? { row: lastMove.row, col: lastMove.col }
                  : null
              }
              shipColor={opponentColor}
              onFire={handleFire}
            />
          </div>

          <div className="min-w-0">
            <BattleGrid
              title="Hạm đội của bạn"
              badgeText={`Còn ${myRemainingShips}/5 tàu`}
              badgeTone="secondary"
              ships={myBoard.ships}
              shots={myBoard.incomingShots}
              isTargetBoard={false}
              canFire={false}
              hideUnsunkShips={false}
              lastShotCoord={
                lastMove && lastMove.targetSeatId === mySeatId
                  ? { row: lastMove.row, col: lastMove.col }
                  : null
              }
              shipColor={myColor}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3.5 w-3.5 rounded-[2px] border border-border bg-secondary/30 text-center text-[10px] leading-3">
            •
          </span>
          Trượt
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3.5 w-3.5 rounded-[2px] border border-border bg-accent text-center text-[9px] leading-3">
            💥
          </span>
          Trúng
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3.5 w-3.5 rounded-[2px] border border-border bg-danger text-center text-[10px] leading-3 text-danger-ink">
            ✕
          </span>
          Chìm tàu
        </span>
      </div>
    </div>
  );
}

export function BattleshipConfigEditor({
  config,
  onChange,
  disabled,
}: {
  config: BattleshipConfig;
  onChange: (next: BattleshipConfig) => void;
  disabled: boolean;
}) {
  const isEnabled = Boolean(config.bonusShotOnHit);

  return (
    <div className="flex items-center justify-between gap-2 pt-1">
      <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
        Bắn trúng được bắn tiếp
      </span>
      <BrutalButton
        type="button"
        size="sm"
        variant={isEnabled ? 'secondary' : 'surface'}
        disabled={disabled}
        onClick={() => onChange({ ...config, bonusShotOnHit: !isEnabled })}
        className="text-xs"
      >
        {isEnabled ? 'Đang bật' : 'Đang tắt'}
      </BrutalButton>
    </div>
  );
}
