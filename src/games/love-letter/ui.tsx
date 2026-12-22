import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { GameBoardProps } from '@/core';
import { BrutalBadge, BrutalButton, BrutalCard } from '@/shared/ui';
import {
  CARD_EFFECTS, CARD_NAMES, CARD_VALUES, TOKEN_GOALS, legalActions, playableCards,
  type CardValue, type LoveLetterAction, type LoveLetterState, type PendingResolution,
} from './engine';
import { CARD_IMAGES } from './card-images';
import { getCardPool } from './card-pool';

function CardFace({ card, decorative = false }: { card: CardValue; decorative?: boolean }) {
  return (
    <span className="block w-full overflow-hidden rounded-lg bg-surface shadow-brutal">
      <img
        src={CARD_IMAGES[card]}
        alt={decorative ? '' : `${card} · ${CARD_NAMES[card]} — ${CARD_EFFECTS[card]}`}
        className="block aspect-[370/410] h-auto w-full select-none object-contain"
        draggable={false}
      />
    </span>
  );
}

function ReferenceWindow({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto max-h-[88dvh] w-[calc(100%_-_1.5rem)] max-w-3xl overflow-y-auto overscroll-contain rounded-lg border-[3px] border-border bg-surface p-0 text-ink shadow-brutal-lg backdrop:bg-shadow/60">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b-2 border-border bg-surface-alt p-3 sm:p-4">
        <h2 id={titleId} className="font-display text-lg font-bold text-ink sm:text-xl">{title}</h2>
        <BrutalButton variant="surface" size="sm" onClick={onClose}>Đóng</BrutalButton>
      </div>
      <div className="p-3 sm:p-5">{children}</div>
    </dialog>
  );
}

function CardReference() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {CARD_VALUES.map((card) => (
        <BrutalCard
          key={card}
          elevation="sm"
          className="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-3 p-3 sm:grid-cols-1"
        >
          <div className="w-full sm:mx-auto sm:max-w-[160px]">
            <CardFace card={card} decorative />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-ink">{card} · {CARD_NAMES[card]}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink">{CARD_EFFECTS[card]}</p>
          </div>
        </BrutalCard>
      ))}
    </div>
  );
}

function HandCardCaption({ card }: { card: CardValue }) {
  return (
    <span className="mt-2 block rounded-md border-2 border-border bg-surface-alt px-2.5 py-2 text-left text-ink">
      <span className="block font-display text-sm font-bold leading-tight">
        {card} · {CARD_NAMES[card]}
      </span>
      <span className="mt-1 block text-xs leading-snug text-ink-muted">
        {CARD_EFFECTS[card]}
      </span>
    </span>
  );
}

function EmptyHandSlot() {
  return (
    <span className="flex aspect-[370/410] w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-surface-alt p-2 text-center text-ink-muted">
      <span aria-hidden="true" className="text-2xl font-bold">＋</span>
      <span className="text-sm font-semibold">Ô chờ rút bài</span>
    </span>
  );
}

function CardPool({ state, viewer }: { state: LoveLetterState; viewer: string }) {
  const pool = getCardPool(state, viewer);
  return (
    <BrutalCard variant="alt" elevation="sm" className="p-3 sm:p-4">
      <h3 className="font-display text-lg font-bold text-ink">Theo dõi bộ bài</h3>
      <p className="mt-1 text-sm text-ink-muted">Đối chiếu số lá để suy đoán bài đối thủ. Lá chưa lộ có thể nằm trên tay người khác, trong chồng rút hoặc là lá úp đầu vòng.</p>
      <div className="mt-3 overflow-x-auto rounded-md border-2 border-border bg-surface">
        <table className="w-full min-w-[440px] table-fixed text-center text-sm text-ink">
          <thead className="bg-surface-alt text-xs font-bold">
            <tr>
              <th scope="col" className="w-[34%] px-2 py-2 text-left">Lá bài</th>
              <th scope="col" className="px-1 py-2">Đã đánh/bỏ</th>
              <th scope="col" className="px-1 py-2">Loại đầu</th>
              <th scope="col" className="px-1 py-2">Bạn biết</th>
              <th scope="col" className="px-1 py-2">Chưa lộ</th>
            </tr>
          </thead>
          <tbody>
            {pool.map(({ card, total, discarded, faceUp, held, peeked, unseen }) => (
              <tr key={card} className="border-t-2 border-border">
                <th scope="row" className="px-2 py-1.5 text-left font-semibold">
                  <span className="font-mono font-bold">{card}</span> · {CARD_NAMES[card]}
                  <span className="block text-xs font-normal text-ink-muted">Tổng {total} lá</span>
                </th>
                <td className="font-mono">{discarded}</td>
                <td className="font-mono">{faceUp}</td>
                <td className="font-mono">{held + peeked}</td>
                <td className="bg-surface-alt font-mono font-bold">{unseen}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-muted">Đã bỏ gồm bài đã đánh hoặc bị buộc bỏ. Bạn biết gồm bài trên tay bạn và bài đã xem bằng Tu sĩ.</p>
    </BrutalCard>
  );
}

function PlayControls({ state, seatId, dispatchAction }: {
  state: LoveLetterState;
  seatId: string;
  dispatchAction: GameBoardProps<LoveLetterState, LoveLetterAction>['dispatchAction'];
}) {
  const [index, setIndex] = useState<0 | 1 | null>(null);
  const [target, setTarget] = useState('');
  const [guess, setGuess] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actions = legalActions(state, seatId).filter((a): a is Extract<LoveLetterAction, { type: 'play' }> => a.type === 'play');
  const choices = actions.filter((a) => a.cardIndex === index);
  const targets = [...new Set(choices.flatMap((a) => a.targetSeatId ? [a.targetSeatId] : []))];
  const needsGuess = choices.some((a) => a.guess !== undefined);
  const chosen = choices.find((a) => (a.targetSeatId ?? '') === target && String(a.guess ?? '') === guess);

  async function send(action: LoveLetterAction) {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await dispatchAction(action);
      if (!result.ok) setError(result.reason ?? 'Không thể đánh lá bài này.');
    } catch {
      setError('Không thể gửi nước đi. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-muted">Chọn một lá để đánh. Lá còn lại sẽ ở trên tay bạn.</p>
      <div className="grid w-full max-w-[430px] grid-cols-2 gap-3 max-[319px]:grid-cols-1 sm:gap-4">
        {playableCards(state).map((card, i) => card !== null ? (
          <button key={i} type="button" aria-pressed={index === i}
            disabled={pending || !actions.some((a) => a.cardIndex === i)}
            className={`flex h-full w-full flex-col rounded-lg text-left transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:opacity-60 ${index === i ? 'ring-4 ring-accent ring-offset-2 ring-offset-bg' : ''}`}
            onClick={() => { setIndex(i as 0 | 1); setTarget(''); setGuess(''); setError(null); }}>
            <span className="mb-1.5 block text-center text-xs font-bold uppercase tracking-wider text-ink-muted">{i === 0 ? 'Lá đang giữ' : 'Lá vừa rút'}</span>
            <CardFace card={card} decorative />
            <HandCardCaption card={card} />
          </button>
        ) : <div key={i}><span className="mb-1.5 block text-center text-xs font-bold text-ink-muted">Ô trống</span><EmptyHandSlot /></div>)}
      </div>
      {index !== null && (
        <div className="flex flex-col gap-3 rounded-lg border-2 border-border bg-surface-alt p-3">
          {targets.length > 0 && (
            <label className="flex flex-col gap-1 text-sm font-bold text-ink">Chọn người chơi
              <select value={target} onChange={(e) => { setTarget(e.target.value); setGuess(''); }} className="min-h-11 rounded-md border-2 border-border bg-surface px-3 text-ink">
                <option value="">Chọn mục tiêu</option>
                {targets.map((id) => <option key={id} value={id}>{state.players.find((p) => p.seatId === id)?.displayName}{id === seatId ? ' (Bạn)' : ''}</option>)}
              </select>
            </label>
          )}
          {needsGuess && (
            <label className="flex flex-col gap-1 text-sm font-bold text-ink">Đoán lá bài
              <select value={guess} onChange={(e) => setGuess(e.target.value)} className="min-h-11 rounded-md border-2 border-border bg-surface px-3 text-ink">
                <option value="">Chọn lá từ 2 đến 8</option>
                {CARD_VALUES.filter((c) => c !== 1).map((c) => <option key={c} value={c}>{c} · {CARD_NAMES[c]}</option>)}
              </select>
            </label>
          )}
          {!targets.length && choices.length > 0 && <p className="text-sm text-ink">Lá này không cần chọn mục tiêu.</p>}
          <BrutalButton size="lg" disabled={!chosen || pending} onClick={() => chosen && void send(chosen)}>Xác nhận đánh bài</BrutalButton>
        </div>
      )}
      {error && <p role="alert" className="font-semibold text-ink">{error}</p>}
    </div>
  );
}

function ResolutionPanel({
  resolution,
  state,
  mySeatId,
  pending,
  error,
  onAck,
}: {
  resolution: PendingResolution;
  state: LoveLetterState;
  mySeatId: string;
  pending: boolean;
  error: string | null;
  onAck: () => void;
}) {
  const nameOf = (seatId: string) => state.players.find((p) => p.seatId === seatId)?.displayName ?? 'Người chơi';
  const needsMyAck = resolution.ackSeatIds.includes(mySeatId);
  const actorName = nameOf(resolution.actorSeatId);
  const targetName = nameOf(resolution.targetSeatId);

  if (resolution.kind === 'priest') {
    const canSee = resolution.actorSeatId === mySeatId && resolution.targetCard !== null;
    return (
      <BrutalCard variant="primary" className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold sm:text-xl">2 · Tu sĩ — Xem bài đối thủ</h3>
          <BrutalBadge tone="secondary">Chờ xác nhận</BrutalBadge>
        </div>
        {canSee ? (
          <>
            <p className="text-sm font-semibold">
              Bạn đang xem lá bài trên tay của <span className="underline">{targetName}</span>:
            </p>
            <div className="w-[165px] sm:w-[190px]">
              <CardFace card={resolution.targetCard!} decorative />
              <HandCardCaption card={resolution.targetCard!} />
            </div>
            {needsMyAck ? (
              <div>
                <BrutalButton size="lg" disabled={pending} onClick={onAck}>
                  Đã xem, tiếp tục
                </BrutalButton>
              </div>
            ) : (
              <p className="text-sm font-medium">Đang tiếp tục ván đấu...</p>
            )}
          </>
        ) : (
          <p className="text-sm font-semibold">
            {actorName} đang xem bài trên tay của {targetName}...
          </p>
        )}
        {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
      </BrutalCard>
    );
  }

  const isParticipant = resolution.actorSeatId === mySeatId || resolution.targetSeatId === mySeatId;
  const canSeeCards = isParticipant && resolution.actorCard !== null && resolution.targetCard !== null;
  const winnerName = resolution.winnerSeatId ? nameOf(resolution.winnerSeatId) : null;
  const loserName = resolution.loserSeatId ? nameOf(resolution.loserSeatId) : null;

  return (
    <BrutalCard variant="alt" className="flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold text-ink sm:text-xl">3 · Nam tước — So bài đối đầu</h3>
        <BrutalBadge tone="warning">So bài</BrutalBadge>
      </div>
      {canSeeCards ? (
        <>
          <div className="grid w-full max-w-[480px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="truncate text-center text-xs font-bold uppercase tracking-wider text-ink">
                {actorName}{resolution.actorSeatId === mySeatId ? ' (Bạn)' : ''}
              </span>
              <CardFace card={resolution.actorCard!} decorative />
              <HandCardCaption card={resolution.actorCard!} />
            </div>
            <div className="flex flex-col items-center justify-center">
              <BrutalBadge tone="accent" className="px-3 py-1 text-sm">VS</BrutalBadge>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="truncate text-center text-xs font-bold uppercase tracking-wider text-ink">
                {targetName}{resolution.targetSeatId === mySeatId ? ' (Bạn)' : ''}
              </span>
              <CardFace card={resolution.targetCard!} decorative />
              <HandCardCaption card={resolution.targetCard!} />
            </div>
          </div>
          <p className="rounded-md border-2 border-border bg-surface px-3 py-2 text-sm font-bold text-ink">
            {winnerName && loserName
              ? `${winnerName} thắng (${Math.max(resolution.actorCard!, resolution.targetCard!)} > ${Math.min(resolution.actorCard!, resolution.targetCard!)}) — ${loserName} bị loại!`
              : `Hòa nhau (${resolution.actorCard} = ${resolution.targetCard}) — Không ai bị loại!`}
          </p>
          {needsMyAck ? (
            <div>
              <BrutalButton size="lg" disabled={pending} onClick={onAck}>
                Đã hiểu, tiếp tục
              </BrutalButton>
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Đang chờ người chơi còn lại xác nhận...</p>
          )}
        </>
      ) : (
        <p className="text-sm font-semibold text-ink">
          {actorName} và {targetName} đang so bài với nhau.{' '}
          {loserName ? `${loserName} bị loại khỏi vòng!` : 'Hai lá bằng nhau, không ai bị loại.'}
        </p>
      )}
      {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
    </BrutalCard>
  );
}

export function LoveLetterBoard({ state, mySeatId, phaseStatus, theme, dispatchAction }:
  GameBoardProps<LoveLetterState, LoveLetterAction>) {
  const [activeWindow, setActiveWindow] = useState<'cards' | 'pool' | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = phaseStatus.activeSeatIds[0];
  const myTurn = state.stage === 'playing' && active === mySeatId;
  const me = state.players.find((p) => p.seatId === mySeatId);
  const peek = state.peeks.find((p) => p.viewer === mySeatId);
  const goal = TOKEN_GOALS[state.players.length];

  async function nextRound() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await dispatchAction({ type: 'next_round' });
      if (!result.ok) setError(result.reason ?? 'Không thể bắt đầu vòng mới.');
    } catch {
      setError('Không thể bắt đầu vòng mới. Vui lòng thử lại.');
    } finally { setPending(false); }
  }

  async function ackResolution() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await dispatchAction({ type: 'ack_resolution' });
      if (!result.ok) setError(result.reason ?? 'Không thể xác nhận.');
    } catch {
      setError('Không thể gửi xác nhận. Vui lòng thử lại.');
    } finally { setPending(false); }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 pb-2">
      <BrutalCard variant="alt" className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold tracking-tight text-ink">Love Letter</h2>
          <div className="flex flex-wrap gap-2"><BrutalBadge tone="primary">Vòng {state.round}</BrutalBadge><BrutalBadge>Bài còn {state.deck.length}</BrutalBadge></div>
        </div>
        <p className="mt-2 font-semibold text-ink" aria-live="polite">
          {state.stage === 'finished' ? phaseStatus.resultSummary : state.stage === 'roundEnd'
            ? `${state.players.filter((p) => state.roundWinners.includes(p.seatId)).map((p) => p.displayName).join(', ')} thắng vòng!`
            : state.stage === 'resolving'
              ? 'Đang xem kết quả lá bài trước khi chuyển lượt.'
              : myTurn ? 'Tới lượt bạn chọn bài.' : `Lượt của ${state.players.find((p) => p.seatId === active)?.displayName ?? 'người chơi'}.`}
        </p>
        {state.lastEvent && (
          <div
            key={state.lastEvent.id}
            role="status"
            className="mt-2 flex flex-wrap items-center gap-2 rounded-md border-2 border-border bg-surface px-3 py-2 text-sm font-semibold text-ink shadow-brutal-sm"
          >
            <BrutalBadge tone={state.lastEvent.tone === 'info' ? 'secondary' : state.lastEvent.tone}>
              {state.lastEvent.card} · {CARD_NAMES[state.lastEvent.card]}
            </BrutalBadge>
            <span>{state.lastEvent.summary}</span>
          </div>
        )}
        {state.faceUp.length > 0 && <p className="mt-1.5 text-sm text-ink-muted">Bài mở đầu đã loại: {state.faceUp.map((c) => `${CARD_NAMES[c]} (${c})`).join(', ')}.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <BrutalButton variant="surface" onClick={() => setActiveWindow('cards')}>Tra cứu thẻ bài</BrutalButton>
          {(state.stage === 'playing' || state.stage === 'resolving') && (
            <BrutalButton variant="surface" onClick={() => setActiveWindow('pool')}>Theo dõi bộ bài</BrutalButton>
          )}
        </div>
      </BrutalCard>

      {state.stage === 'resolving' && state.pendingResolution && (
        <ResolutionPanel
          resolution={state.pendingResolution}
          state={state}
          mySeatId={mySeatId}
          pending={pending}
          error={error}
          onAck={() => void ackResolution()}
        />
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {state.players.map((p) => (
          <BrutalCard key={p.seatId} elevation="sm" className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-border" style={{ backgroundColor: theme.seatColors[p.seatIndex] }} />
              <span className="font-bold text-ink">{p.displayName}</span>
              {p.seatId === mySeatId && <BrutalBadge>Bạn</BrutalBadge>}
              {p.eliminated && <BrutalBadge tone="danger">Đã bị loại</BrutalBadge>}
              {p.protected && <BrutalBadge tone="success">Bảo hộ</BrutalBadge>}
              {state.stage === 'playing' && active === p.seatId && <BrutalBadge tone="warning">Đang đi</BrutalBadge>}
            </div>
            <span className="font-mono font-bold text-ink">{p.tokens} / {goal} token</span>
            <p className="w-full text-sm text-ink-muted">Đã đánh {p.discards.length} lá{p.discards.length ? ` · ${p.discards.map((c) => CARD_NAMES[c]).join(', ')}` : ''}</p>
          </BrutalCard>
        ))}
      </div>

      <BrutalCard className="flex flex-col gap-3 p-4 sm:p-5">
        <h3 className="font-display text-xl font-bold text-ink">{state.stage === 'playing' || state.stage === 'resolving' ? 'Bài trên tay bạn' : 'Kết quả vòng'}</h3>
        {myTurn ? (
          <PlayControls key={`${state.round}-${state.turnIndex}-${me?.discards.length}`} state={state} seatId={mySeatId} dispatchAction={dispatchAction} />
        ) : state.stage === 'playing' || state.stage === 'resolving' ? (
          <>
            <div className="grid w-full max-w-[430px] grid-cols-2 gap-3 max-[319px]:grid-cols-1 sm:gap-4">
              <div>{me?.hand ? <><CardFace card={me.hand} /><HandCardCaption card={me.hand} /></> : <EmptyHandSlot />}</div>
              <EmptyHandSlot />
            </div>
            {me?.eliminated && <p className="text-ink-muted">Bạn đã bị loại khỏi vòng này.</p>}
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              {state.revealed.map((r) => <div key={r.seatId} className="flex w-[135px] flex-col gap-1.5 sm:w-[160px]">
                <span className="truncate text-sm font-bold text-ink">{state.players.find((p) => p.seatId === r.seatId)?.displayName}</span><CardFace card={r.card} />
              </div>)}
            </div>
            {state.stage === 'roundEnd' && active === mySeatId && <BrutalButton size="lg" disabled={pending} onClick={() => void nextRound()}>Bắt đầu vòng tiếp theo</BrutalButton>}
            {state.stage === 'roundEnd' && active !== mySeatId && <p className="text-sm text-ink-muted">Chờ người thắng bắt đầu vòng tiếp theo.</p>}
            {error && <p role="alert" className="text-ink">{error}</p>}
          </>
        )}
        {state.stage === 'playing' && peek && <p className="rounded-md border-2 border-border bg-surface-alt p-3 text-sm font-semibold text-ink">Bạn đã xem bài của {state.players.find((p) => p.seatId === peek.target)?.displayName} · {CARD_NAMES[peek.card]} ({peek.card}).</p>}
      </BrutalCard>

      <BrutalCard variant="alt" elevation="sm" className="p-3">
        <h3 className="font-display font-bold text-ink">Diễn biến gần đây</h3>
        <ol className="mt-2 flex flex-col gap-1 text-sm text-ink" aria-live="polite">
          {state.log.slice(-5).map((line, i) => <li key={`${i}-${line}`}>• {line}</li>)}
        </ol>
      </BrutalCard>
      {activeWindow && <ReferenceWindow title={activeWindow === 'cards' ? 'Tra cứu thẻ bài' : 'Theo dõi bộ bài'} onClose={() => setActiveWindow(null)}>
        {activeWindow === 'cards' ? <CardReference /> : <CardPool state={state} viewer={mySeatId} />}
      </ReferenceWindow>}
    </div>
  );
}
