import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AVATARS, getThemeById, type GamePlayer } from '@/core';
import { loveLetterEngine } from '../engine';
import { LoveLetterBoard } from '../ui';

afterEach(cleanup);
beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  }
});

const players: GamePlayer[] = [0, 1].map((i) => ({
  seatId: `s${i}`, seatIndex: i, displayName: `Người ${i}`, avatarId: AVATARS[i].id, isBot: false,
}));

describe('Bàn Love Letter', () => {
  it('chọn Cận vệ, mục tiêu và lá đoán trước khi gửi', async () => {
    const base = loveLetterEngine.createInitialState({ players, config: {}, rngSeed: 12 });
    const state = { ...base, drawn: 4 as const,
      players: base.players.map((p, i) => ({ ...p, hand: i === 0 ? 1 as const : 5 as const })) };
    const dispatchAction = vi.fn().mockResolvedValue({ ok: true });
    render(createElement(LoveLetterBoard, {
      state: loveLetterEngine.getPlayerView!(state, 's0'), players, mySeatId: 's0',
      phaseStatus: loveLetterEngine.getPhaseStatus(state), config: {}, isHost: true,
      theme: getThemeById('midnight-arcade'), dispatchAction,
    }));
    fireEvent.click(screen.getByRole('button', { name: /Lá đang giữ.*Cận vệ/ }));
    const confirm = screen.getByRole('button', { name: 'Xác nhận đánh bài' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Chọn người chơi'), { target: { value: 's1' } });
    fireEvent.change(screen.getByLabelText('Đoán lá bài'), { target: { value: '5' } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => expect(dispatchAction).toHaveBeenCalledWith({
      type: 'play', cardIndex: 0, targetSeatId: 's1', guess: 5,
    }));
  });

  it('ẩn bài của đối thủ khi chờ lượt', () => {
    const base = loveLetterEngine.createInitialState({ players, config: {}, rngSeed: 12 });
    render(createElement(LoveLetterBoard, {
      state: loveLetterEngine.getPlayerView!(base, 's1'), players, mySeatId: 's1',
      phaseStatus: loveLetterEngine.getPhaseStatus(base), config: {}, isHost: false,
      theme: getThemeById('sunburst'), dispatchAction: vi.fn(),
    }));
    expect(screen.queryByRole('button', { name: /Xác nhận đánh bài/ })).toBeNull();
    expect(screen.getByText(/Lượt của Người 0/)).toBeTruthy();
    expect(screen.getByText('Ô chờ rút bài')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Theo dõi bộ bài' }));
    expect(screen.getByRole('dialog', { name: 'Theo dõi bộ bài' })).toBeTruthy();
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Chưa lộ' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('mở danh mục ảnh với tên và hiệu ứng tiếng Việt', () => {
    const base = loveLetterEngine.createInitialState({ players, config: {}, rngSeed: 12 });
    const { container } = render(createElement(LoveLetterBoard, {
      state: loveLetterEngine.getPlayerView!(base, 's1'), players, mySeatId: 's1',
      phaseStatus: loveLetterEngine.getPhaseStatus(base), config: {}, isHost: false,
      theme: getThemeById('sunburst'), dispatchAction: vi.fn(),
    }));
    expect(screen.getByText(/Đoán một lá từ 2 đến 8/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu thẻ bài' }));
    const dialog = screen.getByRole('dialog', { name: 'Tra cứu thẻ bài' });
    expect(dialog.querySelectorAll('img')).toHaveLength(8);
    expect(within(dialog).getByText(/Đoán một lá từ 2 đến 8/)).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: '8 · Công chúa' })).toBeTruthy();
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.querySelectorAll('svg').length).toBe(0);
  });

  it('hiển thị lá đã xem cho Tu sĩ (2) và 2 lá VS nhau cho Nam tước (3) trước khi xác nhận', async () => {
    const base = loveLetterEngine.createInitialState({ players, config: {}, rngSeed: 12 });
    const priestReady = {
      ...base,
      drawn: 2 as const,
      players: base.players.map((p, i) => ({ ...p, hand: i === 0 ? 4 as const : 6 as const })),
    };
    const priestState = loveLetterEngine.applyAction(priestReady, { type: 'play', cardIndex: 1, targetSeatId: 's1' }, 's0');
    const dispatchPriest = vi.fn().mockResolvedValue({ ok: true });
    render(createElement(LoveLetterBoard, {
      state: loveLetterEngine.getPlayerView!(priestState, 's0'), players, mySeatId: 's0',
      phaseStatus: loveLetterEngine.getPhaseStatus(priestState), config: {}, isHost: true,
      theme: getThemeById('sunburst'), dispatchAction: dispatchPriest,
    }));
    expect(screen.getByText(/Bạn đang xem lá bài trên tay của/i)).toBeTruthy();
    expect(screen.getByText('6 · Quốc vương')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đã xem, tiếp tục' }));
    await waitFor(() => expect(dispatchPriest).toHaveBeenCalledWith({ type: 'ack_resolution' }));

    cleanup();
    const baronReady = {
      ...base,
      drawn: 3 as const,
      players: base.players.map((p, i) => ({ ...p, hand: i === 0 ? 8 as const : 5 as const })),
    };
    const baronState = loveLetterEngine.applyAction(baronReady, { type: 'play', cardIndex: 1, targetSeatId: 's1' }, 's0');
    const dispatchBaron = vi.fn().mockResolvedValue({ ok: true });
    render(createElement(LoveLetterBoard, {
      state: loveLetterEngine.getPlayerView!(baronState, 's1'), players, mySeatId: 's1',
      phaseStatus: loveLetterEngine.getPhaseStatus(baronState), config: {}, isHost: false,
      theme: getThemeById('sunburst'), dispatchAction: dispatchBaron,
    }));
    expect(screen.getByText('VS')).toBeTruthy();
    expect(screen.getByText(/Người 0 thắng \(8 > 5\) — Người 1 bị loại!/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu, tiếp tục' }));
    await waitFor(() => expect(dispatchBaron).toHaveBeenCalledWith({ type: 'ack_resolution' }));
  });
});
